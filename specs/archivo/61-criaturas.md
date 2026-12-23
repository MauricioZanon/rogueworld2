# Especificación: criaturas

Punto 61 de la hoja de ruta (`../hoja-de-ruta.md`). Hoy hay 30 actores, y los enemigos de verdad son el goblin y sus variantes, el bandido, el zombi, el esqueleto, el nigromante y la fauna: todo es de los primeros niveles, y lo único que distingue a uno de otro son sus números. Para una partida larga, cada nivel del mundo tiene que tener enemigos propios que pidan algo distinto, como en CDDA:

- Un trol que solo muere con fuego.
- Un espectro que pide plata o magia.
- Un esqueleto acorazado que pide un arma contundente.
- Una araña que embosca.
- Una manada de lobos terribles.
- Un jefe con nombre.

Esta spec agrega los **rasgos** que hacen falta, en datos, y **unas 25 criaturas** repartidas por nivel, facción y bioma, con sus encuentros (57).

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Rasgos nuevos | Hecha | — |
| 2 | Jefes | Hecha | 1 |
| 3 | Goblins y bandidos | Hecha | 1, 2 |
| 4 | No muertos | Hecha | 1, 2 |
| 5 | Bestias | Hecha | 1 |
| 6 | Criaturas del subsuelo y del pantano | Hecha | 1, 2 |
| 7 | Encuentros, fauna y escenarios | Hecha | 3 a 6 |
| 8 | Interfaz | Hecha | 1 a 7 |

Depende de:

- La stamina y la velocidad (49).
- Los cuerpos y los tipos de daño (50).
- La IA táctica (51): manadas, emboscadas, nocturnos y rastreo.
- Los encuentros y el botín (57).
- El equipo (60).
- El subsuelo profundo (63), para las criaturas de ahí. Los datos se pueden cargar antes, y los encuentros del subsuelo se activan con el 63.

### Decisiones de diseño (diciembre 2026)

- **Los rasgos son datos de la definición** (en `combateComp` o en `aiComp`), y cada uno es una regla chica en el combate o la IA:
  - **Resistencias** (`combateComp.resistencias`): un multiplicador por tipo de daño (`corte`, `perforacion`, `contundente`, `fuego`, `frio`, `magia`). El esqueleto resiste el corte y la perforación (0,5) y es débil a lo contundente (1,5); el gólem, más. Así "pide un arma contundente" es una consecuencia, no una regla aparte.
  - **Daño de fuego, frío y magia**: el fuego (el terreno, el efecto `burning`), la espada llameante y los hechizos de fuego son de tipo `fuego`; la escarcha, `frio`; los demás hechizos, `magia`. Un ataque con un efecto de fuego aplica la resistencia de `fuego` al daño del efecto.
  - **Solo lo daña** (`combateComp.soloLoDaña: ['PLATA', 'magia']`): un golpe que no es de plata (MTL-4 de `60-materiales-y-equipo.md`) ni mágico hace `DAÑO_SIN_LO_QUE_PIDE` (0,2) del daño. No es inmune: es casi.
  - **Se regenera salvo** (`combateComp.regenera: { porTurno, salvo: ['fuego'] }`): cura `porTurno` cada turno, salvo si en los últimos `TURNOS_SIN_REGENERAR` (10) recibió daño de un tipo de `salvo` o tiene `burning`. Al morir, si no fue con fuego, **se levanta** a los `TURNOS_PARA_LEVANTARSE` (20) con la mitad de la vida, salvo que su cadáver se queme o se carnee. El trol del pantano.
  - **Vuela** (`movimientoComp.vuela`): pisa el agua, el barro y los peligros del suelo sin sufrirlos (los pozos con estacas, 56), y no lo frena el terreno (costo 1). No cruza muros. Los murciélagos y el guiverno.
  - **Emboscada**, **manada**, **rastrea**, **horario** e **incansable**: los del 51.
  - **Aterra** (`combateComp.aterra: { radio, chance }`): al verlo por primera vez, el jugador tira su `WIS` contra la chance; si falla, `frightened` (−2 a `punteria` y a `percepcion`, 1 min). El espectro y el señor del túmulo.
- **Los jefes** son actores con `jefe` (`{ nombre, botin }`):
  - Un **nombre propio** de los datos (con identidad propia, no tomado de otras obras): `Skarra Bonegrinder, the goblin warchief`.
  - **Uno solo por locación**: lo pone la fábrica con su encuentro.
  - **Más vida** (`MULTIPLICADOR_DE_VIDA_DE_JEFE`, 2).
  - Un **botín asegurado** (la tabla de `botin` del jefe, con lo mejor de su nivel), que deja al morir.
  - **No huyen**.
  - **Al morir**, la consola lo cuenta (`Skarra Bonegrinder is dead.`) y la enciclopedia lo anota en `Foes`.
- **Las facciones nuevas**: `troglodytes` (los trogloditas del subsuelo: hostiles con todos) y `constructs` (los gólems de las ruinas enanas: hostiles con todos, no se los puede sobornar ni asustar). Los demás van en las facciones de hoy: `goblins`, `bandits`, `undead`, `predators`, `animals`.
- **Valores iniciales**: la tabla de cada sección da el nivel, los atributos más importantes, el ataque y los rasgos. El ajuste fino es del 64, con la arena (48): cada criatura tiene que caer en la curva de su nivel (un enemigo típico de su nivel contra el perfil de su nivel). Los nombres son provisorios (en inglés, en los datos).
- **El equipo de las criaturas** sale de su definición (`equipoInicial`) y su `botin` (57): el hobgoblin lleva hierro, el caballero desertor acero, el señor del túmulo la espada de escarcha.
- **Nada usa el `RNG` aparte** de lo que ya lo usa (los golpes, la tirada de aterrar).
- **Guardar y cargar conserva** el estado de los rasgos que tienen estado: cuándo recibió fuego el trol (`ultimoFuegoEn`, en turnos), un trol caído que va a levantarse (su cadáver guarda cuándo: `seLevantaEn`) y si el jugador ya se aterró de un actor (`actor.yaAterro`). Los campos son opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Cambios al implementar

- **Los niveles de los grupos** se estiran hasta el 8 donde una facción necesita un grupo en cada nivel (los hobgoblins, los caballeros, los necrófagos...).
- **Un rol más en los encuentros**, `unico`: el grupo de un lugar en particular (el túmulo, la reina araña), que se pide por su id con `grupo`.
- **`ENCANTADO`**: un flag para las armas mágicas (la espada de escarcha, la llameante). Cualquier hechizo, sea del tipo que sea, cuenta como `magia` para `soloLoDaña`.
- **El caudillo, el señor del túmulo, la reina araña, los trogloditas y los gólems** tienen sus datos y sus grupos, y el `deep_lurker` sus datos, pero ninguna locación los pone hasta el 62 y el 63. Mientras tanto, el caudillo y el túmulo se pelean en un salón de la arena.
- **Las curvas** de los niveles 5 a 8 y de los jefes se miden, y las que no se cumplen quedaron en `CURVAS_PENDIENTES` para el 64.

### Por qué este orden

1. **Los rasgos**: las reglas que usan las criaturas.
2. **Los jefes**: una regla más, que usan varias facciones.
3. **Las criaturas**, por facción (3 a 6).
7. **Los encuentros y la fauna**: dónde aparecen.
8. **La interfaz**.

---

## 1. Rasgos nuevos

Archivos: `src/datos/esquemas/componentes.ts`, `src/entidades/combate.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/regeneracion.ts`, `src/entidades/rasgos.ts` (nuevo), `src/entidades/transitabilidad.ts`, `src/entidades/acciones/Morir.ts`, `src/entidades/fuego/`, `src/entidades/magia/`, `src/datos/efectos.json`.

### Requisitos

- **CRR-1**: `TIPOS_DE_DAÑO` amplía los de 50 con `fuego`, `frio` y `magia`. Los ataques de los hechizos, el fuego y los efectos que dañan dicen su tipo (`hace.tipo` en `hechizos.json`, `periodico.tipo` en `efectos.json`; por defecto `magia` y ninguno).
- **CRR-2**: `combateComp.resistencias` (`{ [tipo]: multiplicador }`, opcional): `resolverAtaque` y el daño de los efectos multiplican por la del tipo, antes de la armadura.
- **CRR-3**: `combateComp.soloLoDaña` (lista de `PLATA` y tipos): un golpe que no tiene ninguno multiplica por `DAÑO_SIN_LO_QUE_PIDE`.
- **CRR-4**: `combateComp.regenera` (`{ porTurno, salvo }`): `regenerar` la suma cada turno salvo en las condiciones de las decisiones. Al morir sin daño de `salvo` en el último golpe, el cadáver guarda `seLevantaEn` y, si sigue entero (no se carneó ni se quemó) al llegar ese turno, la criatura vuelve en su tile con la mitad de la vida.
- **CRR-5**: `movimientoComp.vuela`: `puedePisar` acepta cualquier terreno transitable o con `AGUA`, sin `costoMovimiento` ni `peligro`.
- **CRR-6**: `combateComp.aterra` y el efecto `frightened`; la tirada (del `RNG`) la primera vez que el jugador ve a ese actor.
- **CRR-7**: El esqueleto y los no muertos de hueso pasan a tener `resistencias` (corte y perforación 0,5, contundente 1,5).

### Criterios de aceptación

- Un esqueleto recibe la mitad de un golpe de espada y 1,5 veces el de un garrote.
- Un espectro recibe el 20 % de un golpe de espada de acero y todo el de una espada de plata o un dardo de fuego.
- Un trol herido se cura cada turno; con `burning` no. Muerto a espadazos, se levanta a los 20 turnos; quemado o carneado, no.
- Un murciélago cruza el agua profunda.
- Guardar y cargar con un trol caído conserva cuándo se levanta.

---

## 2. Jefes

Archivos: `src/datos/esquemas/componentes.ts`, `src/entidades/EntidadFactory.ts`, `src/entidades/acciones/Morir.ts`, `src/entidades/AI-states/HuirAI.ts`, `src/mapa/locaciones/plano.ts`, `src/vistas/gamescreen/utils/describirTile.ts`.

### Requisitos

- **CRJ-1**: `jefe` (`{ nombre, botin: { tabla, cuantos } }`, opcional) en los actores. Al crearse, la vida máxima se multiplica por `MULTIPLICADOR_DE_VIDA_DE_JEFE` (un modificador de fuente `jefe`) y se le da su botín; no huye (`huyeConVida` no aplica).
- **CRJ-2**: El nombre del jefe es su `nombrePropio` y la descripción lo usa (`Skarra Bonegrinder, the goblin warchief`).
- **CRJ-3**: Al morir emite `muerte` con `jefe: true`.

### Criterios de aceptación

- El caudillo goblin tiene el doble de vida que su definición, no huye con poca vida y deja su botín al morir.

---

## 3. Goblins y bandidos

Archivos: `src/datos/actores.json`, `src/datos/items.json` (lo que llevan).

### Requisitos

- **CRF-1**: Goblins (`goblins`):

  | Id | Niveles | Qué es | Rasgos |
  |---|---|---|---|
  | `goblin_scout` | 1–3 | rápido (120), arco corto, huye y avisa | `radioDeAviso` 12 |
  | `hobgoblin` | 3–6 | soldado: hierro, escudo, `CON` alta | no huye hasta el 10 % |
  | `war_wolf` | 3–6 | lobo de los goblins | `manada`, `rastrea`, 130 |
  | `goblin_warchief` | 5–6 | jefe: hacha de batalla, cota | `jefe` |

- **CRF-2**: Bandidos (`bandits`):

  | Id | Niveles | Qué es | Rasgos |
  |---|---|---|---|
  | `bandit_ambusher` | 2–4 | salteador de los caminos y el bosque | `emboscada` |
  | `bandit_veteran` | 3–5 | hierro, cuero endurecido | — |
  | `deserter_knight` | 5–7 | acero, placas, escudo de cometa: lento y muy duro | estorbo alto |
  | `bandit_captain` | 4–6 | jefe: espada de acero, ballesta | `jefe` |

### Criterios de aceptación

- Los datos cargan; cada uno con su equipo y su `botin`.
- En la arena, cada uno cae en la curva de su nivel o el reporte lo marca (el ajuste es del 64).

---

## 4. No muertos

Archivos: `src/datos/actores.json`.

### Requisitos

- **CRN-1**: No muertos (`undead`, todos `incansable` y `NO_MUERTO`):

  | Id | Niveles | Qué es | Rasgos |
  |---|---|---|---|
  | `skeleton_warrior` | 3–5 | esqueleto con escudo y cota | resistencias del esqueleto, armadura |
  | `ghoul` | 3–6 | rápido (110), come cadáveres, garras que paralizan | `rastrea`, `alGolpear`: `dazed` 25 % y `feverish` |
  | `wraith` | 5–8 | espectro: frío, atraviesa | `soloLoDaña: ['PLATA', 'magia']`, `aterra`, toque de `frio` con `frost_chilled`, `horario: 'noche'` |
  | `barrow_lord` | 6 | jefe del túmulo: espada de escarcha, armadura de los antiguos | `jefe`, `aterra`, resistencias del esqueleto |

### Criterios de aceptación

- El espectro casi no recibe daño de una espada de acero y sí de una de plata.
- El señor del túmulo deja la espada de escarcha.

---

## 5. Bestias

Archivos: `src/datos/actores.json`, `src/datos/items.json` (los cadáveres y lo que dan).

### Requisitos

- **CRB-1**: Bestias (`predators`, con cadáver que se carnea y da carne, cuero, hueso y tendón):

  | Id | Niveles | Biomas | Rasgos |
  |---|---|---|---|
  | `giant_boar` | 3–5 | bosque, bosque profundo | 110, `alGolpear` sangrado |
  | `dire_wolf` | 4–6 | tundra, bosque profundo, montaña | `manada`, `rastrea`, 135 |
  | `night_stalker` | 3–6 | bosque, bosque profundo, pantano | felino nocturno: `emboscada`, `horario: 'noche'`, 140 |
  | `cave_bear` | 5–7 | montaña, el subsuelo 1–2 | `STR` y `CON` muy altas, armadura natural 2 |
  | `wyvern` | 7–8 | montaña | `vuela`, aguijón con `poisoned` fuerte, 120 |

### Criterios de aceptación

- El acechador nocturno de día se esconde (51) y de noche embosca.
- El guiverno cruza el lago volando.

---

## 6. Criaturas del subsuelo y del pantano

Archivos: `src/datos/actores.json`, `src/datos/facciones.json`, `src/datos/items.json`.

### Requisitos

- **CRS-1**: Las facciones `troglodytes` y `constructs` (hostiles con todos).
- **CRS-2**: Del subsuelo:

  | Id | Facción | Niveles | Rasgos |
  |---|---|---|---|
  | `troglodyte` | `troglodytes` | 2–5 (subsuelo) | ve en la oscuridad 8, lanza y escudo, se molesta con la luz (−2 `punteria` en un tile iluminado) |
  | `troglodyte_shaman` | `troglodytes` | 3–5 | `mago` (oscuridad, toque marchito) |
  | `cave_crawler` | `predators` | 2–5 | `emboscada`, veneno, cuerpo `simple` |
  | `spider_queen` | `predators` | 5–6 | jefe de las cavernas de hongos: `jefe`, veneno, crías (`giant_spider`) a su alrededor |
  | `deep_lurker` | `predators` | 6–8 | `emboscada`, enorme (vida alta), en el lago subterráneo |
  | `rune_golem` | `constructs` | 7–8 | lento (70), resiste el corte y la perforación (0,25) y la magia (0,5), `incansable`, no huye |
- **CRS-3**: Del pantano:

  | Id | Facción | Niveles | Rasgos |
  |---|---|---|---|
  | `giant_leech` | `predators` | 1–3 | en el agua, `emboscada`, `alGolpear` sangrado; `simple` |
  | `bog_troll` | `predators` | 4–6 | `regenera` salvo fuego, se levanta |

### Criterios de aceptación

- Un troglodita en un tile iluminado apunta peor.
- El gólem rúnico recibe un cuarto de un espadazo y todo un martillazo.

---

## 7. Encuentros, fauna y escenarios

Archivos: `src/datos/encuentros.json`, `src/datos/biomas.json`, `tests/balance/escenarios.ts`, `tests/balance/curvas.ts`.

### Requisitos

- **CRE-1**: Grupos de encuentros (57) para cada facción y nivel, con las criaturas nuevas:
  - **Goblins**: de 1–2, goblins y exploradores; de 3–4, con hobgoblins y lobos de guerra; de 5–6, con hobgoblins y el caudillo como jefe.
  - **Bandidos**: de 2–4, salteadores; de 3–5, veteranos; de 5–7, caballeros, con el capitán como jefe desde el 4.
  - **No muertos**: de 3 a 6, con necrófagos y guerreros esqueleto; de 5–8, con espectros; el túmulo, con el señor del túmulo como jefe.
  - **Trogloditas**, **gólems** y la **reina araña**, en el subsuelo (63).
- **CRE-2**: La fauna de los biomas (`biomas.json`) suma el jabalí gigante, el lobo terrible, el acechador nocturno, el oso de las cavernas, el guiverno y las sanguijuelas, con sus `niveles` (57).
- **CRE-3**: Escenarios de la arena (48) con los jefes (`caudillo`, `capitan`, `tumulo`) y las curvas de los jefes activadas para los niveles que tienen contenido.

### Criterios de aceptación

- Cada facción tiene al menos un grupo en cada nivel en que aparece (la validación del 57 lo comprueba).
- Con una semilla, un campamento de bandidos de nivel 5 tiene veteranos o caballeros.

---

## 8. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/entradaDeLaEnciclopedia.ts`, `src/vistas/gamescreen/utils/mensajesDeCombate.ts`, `src/vistas/gamescreen/utils/consejos.ts`.

### Requisitos

- **CRU-1**: La enciclopedia dice lo que el jugador **descubrió** de cada criatura, no todo: una resistencia se anota al ver un golpe resistido (`Shrugs off cutting blows.`), `soloLoDaña` al ver un golpe casi sin efecto (`Your weapon passes through it. Silver or magic might work.`), `regenera` al verla curarse y `se levanta` al verla levantarse.
- **CRU-2**: La consola: `The skeleton shrugs off the blow.`, `Your sword passes through the wraith!`, `The bog troll's wounds close.`, `The bog troll rises again!`, `You are frightened!`.
- **CRU-3**: Consejo de primera vez al primer golpe resistido: `Tip: Some creatures resist certain weapons. Check the encyclopedia.`

### Criterios de aceptación

- Golpear a un esqueleto con la espada anota en la enciclopedia que resiste los cortes.
- La consola dice que el trol se levanta.

### Fuera de alcance

Dragones y criaturas de varios tiles, criaturas que se dividen o se transforman, mutaciones y evolución con el tiempo, domar y montar criaturas salvajes, criaturas aliadas o mercenarios, criaturas que roban items, invocaciones de los magos enemigos, y diálogo o soborno con los jefes.

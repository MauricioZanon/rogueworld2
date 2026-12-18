# Especificación: maná y hechizos

Punto 34 de la hoja de ruta (`hoja-de-ruta.md`), el primero de la Fase 6. Hasta acá el personaje sobrevive con lo que lleva y lo que fabrica; con esto aparece la magia: un **maná** que sale de la inteligencia y la sabiduría y se recupera con el tiempo, **hechizos** definidos en datos que solo combinan lo que ya existe (efectos, daño, curación, transformar terrenos, prender fuego, luz), cinco **escuelas** que son skills y suben al lanzar, una chance de **fallar** que depende de la escuela, con un contragolpe que lastima al que falla, y los **pergaminos**, la única forma de lanzar hasta el punto 35: llevan escrito un hechizo y se gastan al lanzarlo bien.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Maná | Hecho | — |
| 2 | Escuelas y datos de los hechizos | Hecho | — |
| 3 | Lanzar | Hecho | 1, 2 |
| 4 | Pergaminos y contenido | Hecho | 3 |
| 5 | Interfaz | Hecho | 3, 4 |

### Decisiones de diseño (diciembre 2026)

- **Cinco escuelas, que son skills** (decidido con el usuario): elementos (fuego, escarcha, luz), vida (curar, purificar), mente (los sentidos, aturdir), tierra (la piedra, la tierra) y sombra (debilitar, marchitar). Son skills de `skills.json` con `aplica: 'hechizo'`: dan su bonificación solo al lanzar un hechizo de su escuela (como las de crafteo con sus recetas) y suben al lanzar. Aprender hechizos (libros, maestros, santuarios) es el punto 35.
- **Hasta el punto 35, se lanza con pergaminos** (decidido con el usuario): nadie conoce hechizos todavía. Un pergamino lleva escrito un hechizo y lo lanza quien lo lee, con su maná y su escuela: si sale bien, el pergamino se deshace; si falla, queda (las palabras no prendieron). Leer pide saber leer y luz, como un libro. La lógica de lanzar recibe el hechizo y, aparte, de dónde sale (`{ hechizo, pergamino? }`): el 35 agrega los conocidos sin cambiarla.
- **Fallar cuesta** (decidido con el usuario): el turno, la mitad del maná y, a veces, un **contragolpe**: más probable cuanto más difícil es el hechizo para quien lo lanza (la chance de contragolpe es la de fallar). El contragolpe es de cada hechizo (`contragolpe`: daño o efectos sobre el que lo lanza), así que cada escuela lastima a su manera.
- **El maná es un stat derivado y un estado**: el máximo (`manaMaximo`, `INT + WIS`) y la recuperación (`regeneracionDeMana`, por minuto de juego, de `WIS`) son stats derivados, que los efectos y los traits pueden cambiar; el maná actual es estado del actor. Sin el campo, está lleno; se lee siempre recortado al máximo (si el máximo baja, el actual baja con él sin guardar nada). Se recupera con el reloj, como la vida (`regenerar`).
- **La magia no tira para acertar**: un hechizo que sale bien alcanza a quien apunta. La dificultad está en lanzarlo. El daño mágico no lo frena la armadura.
- **Los objetivos son cinco** y dicen qué alcanza el hechizo: `propio` (el que lo lanza y su tile), `actor` (un actor que ve, a su alcance: la magia no la frena quien está en el medio), `tile` (un tile que ve, a su alcance, y quien esté en él), `area` (los tiles a `radio` de un tile que ve a su alcance, con línea de visión desde el centro, y quienes estén en ellos, salvo el que lo lanza) y `direccion` (los tiles de la línea hacia un tile que ve, hasta su alcance, cortada por el primer tile opaco, que también alcanza, y quienes estén en ella).
- **Lo que hace un hechizo** (`hace`) es una combinación de lo que ya existe: a los actores alcanzados les quita efectos, les hace daño, los cura y les aplica efectos; a los tiles alcanzados, les cambia el terreno (`transforma`) o les prende fuego (`incendia`). La luz es un efecto con `luz` (el radio): quien lo tiene ilumina como si llevara una antorcha, sin ocupar una mano.
- **Lastimar con magia es atacar**: el daño y los efectos perjudiciales provocan, ofenden a la facción de un neutral y hacen que el NPC busque al que lo lanzó, como un disparo (`golpear`). El modo apuntar pide confirmación antes de lastimar a un neutral.
- **Sin estado global nuevo**: el maná es del actor y se guarda con él (opcional: sin el campo, lleno), los efectos ya se guardan y los pergaminos son items. `VERSION_DEL_GUARDADO` no cambia.

### Por qué este orden

1. **El maná**: sin él no hay costo.
2. **Los datos**: las escuelas y `hechizos.json`, con su validación.
3. **Lanzar**: la chance, el costo, lo que alcanza cada objetivo, lo que hace, el fallo y el contragolpe.
4. **Los pergaminos**: la forma de lanzar del 34, y el contenido en el mundo.
5. **La interfaz**: la barra de hechizos, el comando, el modo apuntar con el área y lo que muestran el sidebar, el inventario y la consola.

---

## 1. Maná

Archivos: `src/entidades/stats/tipos.ts`, `src/entidades/stats/derivados.ts`, `src/entidades/magia/mana.ts` (nuevo), `src/entidades/regeneracion.ts`, `src/entidades/Actor.ts`, `src/entidades/Entidad.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **MAN-1**: Stats derivados nuevos: `manaMaximo` = `INT + WIS` (mínimo 0), `regeneracionDeMana` = `⌊WIS × REGENERACION_DE_MANA_POR_WIS⌋` (0,2: 2 por minuto con `WIS` 10; mínimo 0) y `lanzarHechizos` = `LANZAR_HECHIZOS_BASE` (70) + `LANZAR_HECHIZOS_POR_INT` (5) × (`INT` − 10), en % (mínimo 0).
- **MAN-2**: El actor tiene `mana` (estado: el maná actual, puede tener decimales; sin el campo, lleno). `Mana.actual(actor)` (el guardado recortado a `manaMaximo`, o el máximo sin el campo), `Mana.maximo(actor)`, `Mana.gastar(actor, cantidad)` (no baja de 0), `Mana.recuperar(actor, ms)` (`regeneracionDeMana` por minuto de juego, sin pasar del máximo; con el máximo, quita el campo), `Mana.llenar(actor)`.
- **MAN-3**: `regenerar(actor, ms)` (lo llama el `EventManager` al reprogramar y al poner al día a un actor que despierta) recupera también el maná, aunque la vida esté llena.
- **MAN-4**: `serializar` guarda `mana` si no está lleno; `deserializar` lo restaura (sin el campo, lleno).

### Criterios de aceptación

- Con `INT` 12 y `WIS` 10, `manaMaximo` 22; un modificador de +2 a `WIS` lo sube a 24 y la regeneración no cambia (2) hasta `WIS` 15 (3).
- Un actor nuevo tiene el maná lleno; gastar 5 lo deja en 17; un minuto de juego (reprogramar con 60 000 ms) lo sube 2; no pasa del máximo.
- Si un modificador baja el máximo por debajo del actual, el actual es el máximo.
- Guardar y cargar conserva el maná gastado; sin el campo, lleno.

---

## 2. Escuelas y datos de los hechizos

Archivos: `src/datos/esquemas/skills.ts`, `src/datos/skills.json`, `src/entidades/skills/bonificaciones.ts`, `src/datos/esquemas/hechizos.ts` (nuevo), `src/datos/hechizos.json` (nuevo), `src/datos/cargarHechizos.ts` (nuevo), `src/datos/cargarDefiniciones.ts`, `src/datos/index.ts`, `src/datos/esquemas/generarEsquemasJson.ts`, `.vscode/settings.json`, `src/entidades/magia/RegistroDeHechizos.ts` (nuevo), `src/entidades/Definiciones.ts`, `src/datos/esquemas/efectos.ts`, `src/datos/efectos.json`.

### Requisitos

- **HEZD-1**: `aplica` de las skills acepta `hechizo`: la skill da su bonificación solo en la vista de lectura de un lanzamiento de su escuela (`vistaDelLanzamiento(actor, hechizo)`, que pone `lanzando`: el id de la escuela). Las escuelas son `elementos`, `vida`, `mente`, `tierra` y `sombra`, cada una con +10 por nivel a `lanzarHechizos`.
- **HEZD-2**: `hechizos.json` (no son definiciones: no tienen `tipo` ni heredan), cada uno con `id`, `nombre` (en minúscula), `descripcion`, `escuela` (una skill con `aplica: 'hechizo'`), `costo` (maná, entero ≥ 0), `dificultad` (entero de 0 a 100: se resta de `lanzarHechizos`), `tiempo` opcional (segundos de juego, entero ≥ 1; sin él, 1: multiplica el costo del turno), `objetivo` (`propio`, `actor`, `tile`, `area`, `direccion`), `alcance` (tiles, entero ≥ 1: obligatorio salvo en `propio`, que no lo lleva), `radio` (solo en `area` y obligatorio ahí, de 1 a `RADIO_MAXIMO_DE_HECHIZO`, 3), `hace` y `contragolpe`.
- **HEZD-3**: `hace` (al menos uno): `daño` `{ min, max }`, `curacion` (vida), `aplica` y `quita` (ids de efectos), `transforma` (`[{ de, a }]`: ids de terrenos) e `incendia` (`true`). `contragolpe` (al menos uno): `daño` `{ min, max }` y `aplica`.
- **HEZD-4**: `cargarHechizos` valida cada uno con su esquema, que los ids no se repitan, que la escuela sea una skill de `hechizo` y que los efectos y los terrenos existan, con el archivo, el id y el campo (`hechizos.json: luz: escuela: no es una escuela: arcos`). `Definiciones.recargar` los carga en `RegistroDeHechizos` (`obtener`, `existe`, `todos`; `Hechizo desconocido: <id>`).
- **HEZD-5**: Un efecto puede tener `luz` (`{ radio }`, de 1 a `RADIO_MAXIMO_DE_LUZ`): quien lo tiene es una fuente de luz con ese radio (ver HEZ-7).

### Criterios de aceptación

- Los datos cargan; hay cinco escuelas; cada hechizo tiene una escuela de `hechizo`.
- No cargan, y el error nombra el archivo, el id y el campo: una escuela que no es de `hechizo`, un efecto o un terreno que no existe, un `propio` con alcance, un `area` sin radio, un `hace` vacío, un costo negativo, una dificultad de 120, un id repetido.
- La skill de una escuela suma a `lanzarHechizos` en la vista de un hechizo suyo y no en la de otra escuela ni fuera de un lanzamiento.

---

## 3. Lanzar

Archivos: `src/entidades/magia/hechizos.ts` (nuevo), `src/entidades/magia/lanzar.ts` (nuevo), `src/entidades/acciones/Lanzar.ts` (nuevo), `src/entidades/acciones/Acciones.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/luces.ts`, `src/entidades/efectos/Efectos.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **HEZ-1**: `chanceDeLanzar(actor, hechizo)`: `lanzarHechizos` en la vista del lanzamiento, menos la `dificultad`, entre `CHANCE_MINIMA_DE_LANZAR` (5) y `CHANCE_MAXIMA_DE_LANZAR` (95), en %. `esDañino(hechizo)`: hace daño o aplica un efecto perjudicial.
- **HEZ-2**: `motivoParaLanzar(actor, como, tile?)` (`como`: `{ hechizo, pergamino? }`), en este orden: sin pergamino, `You don't know that spell.`; un pergamino que no lleva en el inventario, `You aren't carrying it.`; no sabe leer, `You can't read.`; su tile a oscuras, `It's too dark to read.`; poco maná, `Not enough mana: 3/8.`. Con un tile, además, lo del objetivo (HEZ-3). Sin motivo, `undefined`.
- **HEZ-3**: El objetivo: `propio` no lleva tile (lo alcanzado es el actor y su tile). Los demás: el tile tiene que verse (`You can't see there.`) y estar a `alcance` o menos (`It's out of range (6 tiles).`); `direccion`, no ser el propio (`Choose a direction.`); `actor`, tener a alguien (`There's nobody there.`) y, si el hechizo es dañino, alguien a quien puede atacar (`motivoParaNoAtacar`); `tile`, con `transforma` y sin otra cosa que hacer, un terreno de sus `de` (`The spell can't shape the granite wall.`) y, con `incendia` y nada más, uno que arde y no bajo la lluvia (`That won't burn.`, `It's too wet to start a fire.`).
- **HEZ-4**: `alcanzados(actor, hechizo, tile?)`: `{ tiles, actores }` según el objetivo (ver las decisiones): `area`, los tiles a distancia euclídea `radio + 0.5` o menos del centro con línea de visión desde él; `direccion`, los de la línea de Bresenham desde el actor que pasa por el tile, hasta `alcance`, sin pasar el primer tile opaco (que sí cuenta). Los actores, en el orden de los tiles, sin el que lanza en `area` y `direccion`.
- **HEZ-5**: `Acciones.lanzar(actor, como, tile?, tiradas?)`: con motivo, no hace nada y devuelve `false`. Si no, pone `multiplicadorDeCosto` en el `tiempo` del hechizo, practica la escuela (1 punto, acierte o no) y tira (`RNG`, o `tiradas.lanzar` en los tests): **sale bien** con una tirada menor que la chance; gasta todo el costo; a cada actor alcanzado (en orden) le quita los efectos de `quita`, le hace el daño (una tirada por actor; sin armadura), lo cura sin pasar de su máximo y le aplica los de `aplica`; a cada tile alcanzado le cambia el terreno si es de un `de` (refrescando la visión del jugador) y le prende fuego si `incendia` y puede arder (y no llueve); con un pergamino, gasta una unidad. **Falla**: gasta `⌈costo / 2⌉` y, con otra tirada menor que la chance de fallar (`100 − chance`), el **contragolpe**: el daño (otra tirada) y los efectos al que lanzó. Devuelve `true` (consumió el turno).
- **HEZ-6**: Lastimar a otro con un hechizo (daño o un efecto perjudicial) es atacarlo: ofende a la facción de un neutral (`ofensaDeAtacar`), lo provoca, despierta al aldeano dormido y el NPC que sobrevive va a buscar al que lanzó (`buscarAlAtacante`, como un disparo). Si el daño mata, `Morir` y `muerte` con el `atacante`. El contragolpe que mata emite `muerte` con la `causa` `a backfiring spell`.
- **HEZ-7**: Un efecto con `luz` hace del actor un portador de luz (`radioDeLuz`: el mayor entre la luz encendida que lleva y la de sus efectos), que se registra al aplicarse el efecto y se quita al terminar (y al reconstruir un actor guardado).
- **HEZ-8**: Eventos: `lanzamiento` (`actor`, `hechizo`, `exito`, `contragolpe` si lo hubo con su `daño` y `efectos`, `pergamino` si se leyó uno, `tile` si tenía) y, por cada actor alcanzado, `hechizoAlcanzo` (`lanzador`, `objetivo`, `hechizo`, `daño`, `curado`, `efectos` aplicados, `mata`).

### Criterios de aceptación

- Con `INT` 10 y sin práctica, la chance de un hechizo de dificultad 15 es 55 %; con la escuela en 2, 75 %; nunca pasa de 95 ni baja de 5.
- Los motivos, en orden: sin pergamino; sin saber leer; a oscuras; sin maná; fuera de alcance; un `actor` sin nadie; un hechizo dañino contra un aliado; un `tile` que no se puede moldear.
- Un hechizo de daño a un goblin que sale bien le quita una vida entre `min` y `max` sin que la armadura reste, gasta el maná y el pergamino, y emite `lanzamiento` y `hechizoAlcanzo`; si lo mata, `muerte`.
- Un hechizo de curar sobre uno mismo cura sin pasar del máximo y quita el sangrado.
- Un `area` de radio 1 alcanza a los actores a 1 del centro y no a uno a 2 ni al que lo lanza; una pared corta el área.
- Una `direccion` alcanza a los dos goblins de la línea y para en la pared.
- Moldear la tierra convierte una pared de tierra en piso y refresca la visión del jugador.
- La luz: el jugador sin antorcha, con el efecto, ilumina 4 tiles alrededor; al vencer, no.
- Fallar gasta la mitad del maná (redondeada hacia arriba), no gasta el pergamino ni alcanza a nadie; con la tirada del contragolpe, lastima al que lanzó.
- Lanzar practica la escuela, salga bien o no; consume el turno con el tiempo del hechizo.
- Atacar con un hechizo a un aldeano baja la reputación con los aldeanos y lo hace buscar al jugador.

---

## 4. Pergaminos y contenido

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/items.json`, `src/datos/hechizos.json`, `src/datos/skills.json`, `src/datos/efectos.json`, `src/datos/cargarDefiniciones.ts`, `src/entidades/magia/pergaminos.ts` (nuevo), `src/mapa/builder/WorldBuilder.ts`, `src/mapa/dungeon/DungeonFactory.ts`, `src/mapa/locaciones/botin.ts`, `src/datos/actores.json`.

### Requisitos

- **PERG-1**: Un item con `pergaminoComp` (`{ hechizo }`: el id, validado al cargar) es un pergamino; es apilable y no tiene `usoComp`, `lecturaComp`, `armaComp` ni `armaduraComp`.
- **PERG-2**: `hechizosDisponibles(actor)`: un hechizo por cada id de los pergaminos que lleva en el inventario, en el orden del inventario, con la primera pila (`pergamino`) y cuántos lleva en total; es la barra de hechizos (a lo sumo `MAXIMO_EN_LA_BARRA`, 9).
- **PERG-3**: Contenido:

  | escuela | hechizo | objetivo | costo | dificultad | hace | contragolpe |
  |---|---|---|---|---|---|---|
  | elementos | `luz` (light) | propio | 3 | 0 | `luz_magica` (radio 4, 10 min) | 1–3 de daño |
  | elementos | `chispa` (kindle) | tile, 6 | 3 | 5 | prende fuego | `quemado` |
  | elementos | `dardo_de_fuego` (fire dart) | actor, 8 | 5 | 15 | 4–9 de daño | 2–5 de daño |
  | elementos | `rafaga_de_escarcha` (frost blast) | dirección, 5 | 7 | 25 | 3–6 y `helado` | `helado` |
  | vida | `curar_heridas` (mend wounds) | propio | 5 | 10 | cura 8, quita `sangrado` | `aturdido` |
  | vida | `purificar` (cleanse) | actor, 1 | 6 | 20 | quita `veneno`, `intoxicacion`, `fiebre_de_tumba` | `aturdido` |
  | mente | `ojos_de_gato` (cat's eyes) | propio | 4 | 10 | `ojos_de_gato` (+4 a ver en la oscuridad, 10 min) | `aturdido` |
  | mente | `aturdir` (daze) | actor, 6 | 5 | 15 | `aturdido` (−3 puntería y esquiva, 15 s) | `aturdido` |
  | tierra | `piel_de_piedra` (stoneskin) | propio | 6 | 15 | `piel_de_piedra` (+2 armadura, 2 min) | 2–4 de daño |
  | tierra | `moldear_tierra` (shape earth) | tile, 1 | 6 | 20 | pared de tierra y derrumbe → piso de tierra | 2–5 de daño |
  | tierra | `temblor` (tremor) | área 1, 6 | 8 | 30 | 2–5 de daño | 2–5 de daño |
  | sombra | `debilitar` (enfeeble) | actor, 6 | 5 | 15 | `debilitado` (−3 fuerza, 30 s) | `debilitado` |
  | sombra | `toque_marchito` (withering touch) | actor, 1 | 4 | 10 | 5–10 de daño | 2–4 de daño |

  Un pergamino de cada uno (`pergamino_<id>`, `scroll of light`), con la plantilla `pergamino` (peso 0,05 kg, `?` de color pergamino, valor por la dificultad).
- **PERG-4**: Dónde están: en el claro del inicio, uno de luz y uno de dardo de fuego (`PERGAMINOS_INICIALES`); en el dungeon, entre los items de las habitaciones; en el botín de las locaciones (los de dificultad baja desde el nivel 1, los demás desde el 2 y el 3); el mercader de la aldea vende algunos.

### Criterios de aceptación

- Los pergaminos cargan y cada uno nombra un hechizo que existe; uno con un hechizo inexistente no carga.
- `hechizosDisponibles` junta dos pilas del mismo pergamino separadas en el inventario y respeta el orden.
- En el claro hay un pergamino de luz y uno de dardo de fuego; en el dungeon, al menos uno.

---

## 5. Interfaz

Archivos: `src/vistas/gamescreen/controllers/teclas.ts`, `src/vistas/gamescreen/controllers/comandos.ts`, `src/vistas/gamescreen/controllers/barraDeAcciones.ts`, `src/vistas/gamescreen/controllers/lanzar.ts` (nuevo), `src/vistas/gamescreen/controllers/apuntar.ts`, `src/vistas/gamescreen/controllers/confirmarAtaque.ts`, `src/vistas/gamescreen/controllers/controlInventario.ts`, `src/vistas/gamescreen/components/BarraDeHechizos.tsx` (nuevo), `src/vistas/gamescreen/components/VentanaHechizos.tsx` (nuevo), `src/vistas/gamescreen/components/SideBarVC.tsx`, `src/vistas/gamescreen/GameScreenVC.tsx`, `src/vistas/gamescreen/utils/sincronizarSidebar.ts`, `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/utils/describirHechizo.ts` (nuevo), `src/vistas/gamescreen/utils/mensajesDeMagia.ts` (nuevo), `src/store/store.ts`.

### Requisitos

- **HEZI-1**: El sidebar muestra `Mana 14 / 20` debajo de la vida (como `Health`) (`manaJugador` en el store, de `sincronizarSidebar`), con el máximo y la recuperación explicados en el `title`. La pantalla del personaje muestra los stats nuevos (salen de la lista de derivados).
- **HEZI-2**: La **barra de hechizos** (`BarraDeHechizos`, debajo de la barra de acciones; solo si hay alguno): un botón por cada hechizo de `hechizosDisponibles`, con su tecla (`hechizo_1` a `hechizo_9`: `1` a `9`), su nombre, cuántos pergaminos y el costo (`1 Light ×2 · 3 mp`; la barra está en la grilla de la pantalla, debajo de la de acciones, y el botón `Cast` también está en la barra de acciones), deshabilitado con el motivo general (HEZ-2) en el `title`, o con la descripción y la chance. Un clic o la tecla lo lanzan.
- **HEZI-3**: El comando `lanzar` (`p`, `Cast`, grupo `Actions`, en la barra de acciones) abre la ventana `hechizos` (`Cast a spell`): los mismos hechizos, con letra y tecla, deshabilitados con el motivo, y al lado la descripción (`describirHechizo`: escuela, objetivo, alcance, lo que hace, costo, chance y el riesgo del contragolpe). Sin ninguno, la consola dice `You have no spells to cast. Spell scrolls can be found in old places.`
- **HEZI-4**: Lanzar uno (`empezarALanzar`): con motivo, la consola lo dice; `propio` lo lanza en el acto (en el turno del jugador); los demás entran en el **modo apuntar** (`tipo: 'hechizo'`, con el hechizo y el pergamino), con el cursor en el último objetivo o en el enemigo más cercano si es dañino, y si no en el jugador. El modo muestra `Casting: fire dart (scroll)`, la chance (`55% to cast`) o el motivo, el alcance y, en el mapa, lo que alcanzaría (`area`: los tiles del área o de la línea). Confirmar (Enter, la tecla del hechizo o el clic) lo lanza; un dañino contra un neutral pide confirmación (`Cast fire dart at the villager? The villagers will turn hostile.`).
- **HEZI-5**: En el inventario, un pergamino tiene la acción `Cast` (con el motivo general) y `describirItem` dice `Spell scroll: fire dart (elements).`, lo que hace, el costo, la chance y que se deshace al lanzarlo bien.
- **HEZI-6**: La consola (`mensajesDeMagia`): `You read the scroll of fire dart. The spell works.` / `You cast light.`, `The fire dart hits the goblin: 6 damage.`, `You heal 8 health.`, `The spell fails.`, `The spell backfires: 3 damage.`, y lo que el jugador ve lanzar a otros. La ayuda muestra los comandos nuevos (salen del registro).

### Criterios de aceptación

- El sidebar muestra el maná y cambia al gastarlo.
- Con un pergamino de luz, la barra de hechizos tiene `Light` con la tecla `1`; apretar `1` lo lanza (el jugador ilumina); sin pergaminos, la barra no está y `p` lo dice en la consola.
- Con uno de dardo de fuego y un goblin a la vista, `1` entra en el modo apuntar con el cursor en el goblin y la chance; Enter lo lanza; un objetivo fuera de alcance dice el motivo y sigue apuntando.
- Con temblor, el modo muestra los tiles del área.
- Un hechizo sin maná está deshabilitado en la barra con `Not enough mana`.
- El inventario ofrece `Cast` en un pergamino; `describirItem` dice el hechizo y la chance.

### Fuera de alcance

Conocer hechizos sin pergamino, aprenderlos (libros, maestros, santuarios), hechizos iniciales por trasfondo y que la escuela suba la potencia (35); NPC que lanzan hechizos (38); barreras mágicas, sellos, respirar bajo el agua y moldear la piedra (36, 37); concentración, hechizos sostenidos, invocaciones, teletransporte y hechizos que cambien la IA (miedo, sueño); que la armadura o el equipo estorben al lanzar; recuperar maná más rápido durmiendo o descansando hasta llenarlo; lanzar desde el menú contextual; crear pergaminos (alquimia y escritura, 38).

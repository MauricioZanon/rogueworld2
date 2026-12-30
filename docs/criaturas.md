# Criaturas

Spec `specs/archivo/61-criaturas.md`. Los rasgos que distinguen a una criatura de otra, los jefes con nombre y las criaturas de cada nivel del mundo. Todo está en los datos: una criatura nueva es una entrada de `actores.json` y un lugar en `encuentros.json` o en la `fauna` de un bioma (ver Niveles del mundo).

## Los rasgos

Campos opcionales de `actores.json` (`src/datos/esquemas/componentes.ts`). Las reglas están en `entidades/rasgos.ts`, sin dependencias de `Acciones`, salvo donde se dice.

| Dato | Qué hace | Quiénes |
|---|---|---|
| `combateComp.resistencias` | multiplica el daño de cada tipo, antes de la armadura | el esqueleto, el guerrero esqueleto y el señor del túmulo (corte y perforación 0,5; contundente 1,5), el gólem rúnico (corte y perforación 0,25; magia 0,5) |
| `combateComp.soloLoDaña` | un golpe que no tiene nada de la lista hace `DAÑO_SIN_LO_QUE_PIDE` (0,2) | el espectro (`PLATA`, `magia`) |
| `combateComp.regenera` | cura `porTurno` y se levanta de su cadáver | el trol del pantano (salvo `fuego`) |
| `combateComp.aterra` | asusta al jugador la primera vez que lo ve | el espectro, el señor del túmulo |
| `movimientoComp.vuela` | cruza el agua, el barro y las trampas | el murciélago gigante, el guiverno |
| `visionComp.molestaLaLuz` | lo que pierde de `punteria` en un tile iluminado | los trogloditas (2) |

Los de la IA (`manada`, `rastrea`, `emboscada`, `horario`, `incansable`) están en IA táctica.

**Tipos de daño**: a `corte`, `perforacion` y `contundente` se suman `fuego`, `frio` y `magia`. Lo dicen el arma o el ataque natural (`tipoDeDaño`), los hechizos (`hace.tipo`; por defecto, `magia`) y los efectos (`periodico.tipo`; por defecto, ninguno).

**Lo que cuenta como mágico** para `soloLoDaña`: cualquier hechizo, sea del tipo que sea, y un arma con el flag `ENCANTADO` (la espada de escarcha y la llameante). `contraLosRasgos(actor, golpe)` da el factor, si lo resistió (`resistido`) y si casi no le hizo nada (`atraviesa`); lo usan `resolverAtaque`, `Lanzar` y los efectos.

**Todo lo que resta vida** llama a `anotarDaño(actor, tipo)` y le pasa el tipo a `Morir`: así se sabe si el trol se regenera y si se va a levantar. Un sistema nuevo que dañe tiene que hacer lo mismo.

### Regenerarse y levantarse

`regenerarPorRasgo` (`regeneracion.ts`) cura `porTurno` cada segundo de juego, también las partes del cuerpo, salvo que arda o que haya recibido daño de un tipo de `salvo` hace menos de `TURNOS_SIN_REGENERAR` (10) turnos (`actor.ultimoFuegoEn`).

Si muere sin arder y el último golpe no fue de `salvo`, `Morir` marca el cadáver (`marcarCaido`, `mapa/caidos.ts`): `seLevantaEn`, a los `TURNOS_PARA_LEVANTARSE` (20), y `quienSeLevanta`. El `EventManager` llama a `levantarCaidos` cada vez que avanza el reloj: la criatura vuelve en su tile con la mitad de la vida y sin lo que llevaba, que quedó en el suelo. Con alguien encima, o mientras el jugador lo carnea, espera.

No se levanta si se lo carnea, si hay fuego en su tile o si se lo quema con algo para encender: la acción `Burn the bog troll corpse` (`Incendiar`), en un tile de al lado y si no está mojado. `RegistroDeCaidos` tiene los tiles con caídos de los chunks cargados, y se rearma al cargar un chunk.

### Aterrar

`asustarse` (`entidades/terror.ts`), al terminar cada turno del jugador: por cada enemigo con `aterra` que ve a `radio` tiles o menos por primera vez (`actor.yaAterro`), una tirada del `RNG` contra `chance` menos 5 por punto de `WIS` sobre 10 (entre 5 y 95 %). Si falla, `frightened`: −2 a `punteria` y a `percepcion` por un minuto.

### Volar

`puedePisar` acepta el agua, `costoDePisar` da 1 y ni los peligros del terreno ni las trampas lo tocan. No cruza muros ni puertas cerradas.

## Los jefes

Un actor con `jefe` (`{ nombre, botin: { tabla, cuantos } }`), ver `entidades/jefes.ts`:

- `crearEntidad` le da su nombre propio y el doble de vida (`MULTIPLICADOR_DE_VIDA_DE_JEFE`, un modificador de fuente `jefe`).
- Las fábricas le dan su botín con el nivel de la locación (`darBotin`, en `habitantes.ts`).
- No huye (`debeHuir`).
- Se describe `Skarra Bonegrinder, the goblin warchief`, y al morir la consola dice además `Skarra Bonegrinder is dead.` (`muerte` lleva `jefe: true`).

| Jefe | Nombre | Dónde |
|---|---|---|
| `bandit_captain` | Rusk Halloway (pelea cuerpo a cuerpo, con espada y escudo) | los campamentos de bandidos desde el nivel 4 y el cuartel del fortín (`deserter_garrison`) |
| `goblin_warchief` | Skarra Bonegrinder | el fondo de la fortaleza goblin (`warchiefs_guard`) |
| `barrow_lord` | Othric Palehand | la cámara del túmulo real (`barrow_court`) |
| `old_bog_troll` | Grandmother Mirebone | la guarida del trol (`troll_lair`) |
| `elder_wyvern` | Veshkara the Pale | el nido de guivernos (`wyvern_flight`) |
| `spider_queen` | Vexthra | su guarida, en las cavernas de hongos (`spider_queens_brood`) |

## Las criaturas

| Facción | Criaturas nuevas (niveles) |
|---|---|
| `goblins` | `goblin_scout` (1 a 4), `hobgoblin` y `war_wolf` (3 a 8), `goblin_warchief` (5 a 8) |
| `bandits` | `bandit_ambusher` (2 a 4), `bandit_veteran` (3 a 8), `deserter_knight` (5 a 8), `bandit_captain` (4 a 8) |
| `undead` | `skeleton_warrior` y `ghoul` (3 a 8), `wraith` y `barrow_lord` (5 a 8) |
| `predators`, en la superficie | `giant_boar` (3 a 5), `dire_wolf` (4 a 6), `night_stalker` (3 a 6), `cave_bear` (6 a 8), `wyvern` (7 y 8); en el pantano, `giant_leech` (1 a 3) y `bog_troll` (4 a 6) |
| `predators`, en las cuevas | `cave_crawler` (4 a 7), `cave_bear` (6 a 8), `spider_queen` (5 a 8), `deep_lurker` |
| `troglodytes` | `troglodyte` (1 a 8), `troglodyte_shaman` (3 a 8) |
| `constructs` | `rune_golem` |

Los niveles son los de sus grupos o su fauna: se estiran hasta el 8 donde una facción necesita un grupo en cada nivel. Los trogloditas, los gólems, el `deep_lurker`, el reptador y el pez ciego (`blind_fish`) viven en el subsuelo profundo (ver El subsuelo profundo).

Los números son un punto de partida, medido en la arena; el ajuste fino es de la spec 64 (ver las curvas pendientes en Herramientas de balance).

## Interfaz

- **La consola**: el golpe dice qué pasó: `... The skeleton shrugs off the blow.`, `... Your steel longsword passes through the wraith!`. También `The bog troll's wounds close.`, `The bog troll rises again!`, `The bog troll corpse burns. It won't rise again.` y `You are frightened!`.
- **La enciclopedia** dice solo lo que el jugador descubrió: `descubrirRasgo` lo anota en `actor.rasgosDescubiertos` cuando lo ve pasar (un golpe resistido, uno que atraviesa, una herida que se cierra, un cadáver que se levanta).
- **Consejo** `resistencia`, al primer golpe resistido (ver Ayuda en el juego).

## Guardado

Campos opcionales, así que `VERSION_DEL_GUARDADO` no cambió: en el actor, `ultimoFuegoEn`, `yaAterro` y `rasgosDescubiertos`; en el cadáver, `seLevantaEn` y `quienSeLevanta` (también en `esquemaItem` de `guardado.ts`, que descarta los campos que no conoce).

## Tests

`tests/criaturas/`: `rasgos.test.ts`, `criaturas.test.ts` e `interfaz.test.ts`. Los escenarios de los jefes, en `tests/balance/escenarios.test.ts`.

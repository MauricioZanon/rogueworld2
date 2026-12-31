# IA táctica

Cómo pelean en grupo, persiguen y acechan los NPC (spec `specs/archivo/51-ia-tactica.md`). Los estados de la IA están en `src/entidades/AI-states/CLAUDE.md`; la sospecha, en Sigilo.

No hay un jefe del grupo: cada actor decide con lo que ve. Solo la emboscada usa el `RNG`. Los módulos con las reglas (`tactica.ts`, `manada.ts`, `rastro.ts`, `emboscada.ts`, en `entidades/AI-states/`) no dependen de `Acciones`; los turnos los hacen los estados, `emboscar.ts` y `horario.ts`.

**Datos** (todos opcionales, en `aiComp`): `manada`, `rastrea`, `emboscada`, `incansable` (`true`) y `horario` (`'noche'` o `'dia'`).

| Dato | Quiénes |
|---|---|
| `manada` | el lobo, el lobo de guerra y el lobo terrible |
| `rastrea` | los tres lobos, el oso, el oso de las cavernas, el zombi, el necrófago y el trol del pantano |
| `emboscada` | la araña gigante, el salteador, el acechador nocturno, el reptador de las cavernas, la sanguijuela gigante y el `deep_lurker` |
| `horario: 'noche'` | el murciélago gigante, el acechador nocturno y el espectro |
| `incansable` | los no muertos y el gólem rúnico |

## Rodear (`tactica.ts`)

`perseguir` (`MeleeCombatAI`, que también usan los que pelean a distancia cuando se acercan) cambia solo si el actor ve aliados en combate (`aliadosEnCombate`); solo, va derecho al enemigo con el A\* de siempre. Para quien sigue a alguien, su jefe cuenta si tiene a un enemigo al lado (ver Seguidores).

- `tileParaRodear(actor, enemigo)`: de los tiles libres al lado del enemigo, el que tiene menos aliados al lado y, a igualdad, el más cercano por el A\* (`MAX_NODOS_PERSECUCION`, 500). El camino rodea a los demás actores y lo que quema.
- Sin ninguno, se acerca hasta 2 tiles sin pararse donde dejaría a un aliado sin camino (`tapaAUnAliado`). En un pasillo pelean de a uno.
- **Se turnan** (`leConvieneRetroceder`): un agitado (ver Stamina) que no está al lado del enemigo, con un aliado que sí, se aleja hasta `DISTANCIA_DE_RESPIRO` (3) tiles y espera ahí hasta recuperarse.

Un `incansable` no gasta stamina (`stamina.ts`). Un jefe nunca huye (ver Criaturas).

## Manadas (`manada.ts`)

`manadaDe(actor)`: los aliados de la misma definición a `RADIO_DE_MANADA` (8) tiles o menos que ve, sin los que huyen.

- **Acecha** (`debeAcechar`, `pasoDeAcecho`): en combate, con menos de la mitad de su manada a `DISTANCIA_DE_LA_MANADA_JUNTA` (4) tiles, da vueltas a `DISTANCIA_DE_ACECHO` (4) tiles del enemigo, hacia el lado donde están los que le faltan. Sin ninguno de los suyos a la vista pelea como siempre.
- **Ataca**: con la mitad o más cerca, él y los que ve atacan (evento `manadaAtaca`). Si lo atacan mientras acecha, también (`defenderse`, desde `golpear`). En esa pelea no vuelve a acechar.
- **Se retira** (`retirarseConLaManada`): si la mitad o más de los que pelearon están muertos o con media vida o menos, los demás pasan a `flee` (evento `aviso` con el motivo `manada`). Los malheridos no vuelven hasta reponerse (`seReponeEscondido`).

El estado (`aiComp.enManada`) es de la pelea: se borra al volver a `idle`.

## Rastrear (`rastro.ts`, `BuscandoAI.ts`)

`Avanzar` anota por dónde pasó el jugador y cuándo (`Rastro.dejarRastro`). Una pisada dura `TURNOS_DE_RASTRO` (100) turnos; el agua no guarda ninguna y cambiar de nivel las borra.

Quien busca (`searching`) va, en este orden: a la última posición donde lo vio; si `rastrea`, al tile de al lado con la pisada más nueva (`Rastro.siguientePisada`); adonde lo perdió u oyó algo (`aiComp.busqueda`); y al azar alrededor. `TURNOS_DE_BUSQUEDA` cuenta desde que perdió el rastro. La primera vez que un actor lo encuentra emite `rastro`.

## Emboscadas (`emboscada.ts`, `emboscar.ts`)

Un actor con `emboscada` se crea **oculto** (`aiComp.oculto`), solo para el jugador: los demás NPC lo ven.

- **Mientras está oculto** no se mueve, ni por un ruido. `tile.actorVisible` es `null`: con eso dibuja el mapa, y las vistas y las acciones lo usan en lugar de `tile.actor`. `puedeVer` da `false` para el jugador.
- **Descubrirlo** (`buscarEmboscadas`, al terminar cada turno del jugador): a `DISTANCIA_DE_EMBOSCADA` (3) tiles o menos, si ve el tile y no duerme, una tirada de 50 % + `percepcion` − `sigilo` del emboscador, entre 5 y 95 %.
- **Atacar**: con un enemigo al lado, lo golpea a traición (crítico y sin esquivar, ver Sigilo) y pasa a `combat`.
- **Otras formas de revelarlo** (`revelar`, evento `revelado` con `como`): recibir daño, que el jugador se lo choque (gasta el turno) o una luz en su mismo tile. Que lo alcance la antorcha del jugador no alcanza.

## Horario (`horario.ts`)

Fuera de su hora, en `idle` y en la superficie, el actor va al refugio más cercano a `RADIO_DE_REFUGIO` (15) tiles o menos y espera ahí (`refugiarse`). Un refugio es un tile con el flag `TECHADO` (`wooden_floor`, `brick_floor` y lo que techa el jugador) o sin luz natural. Si no llega a ninguno, se queda quieto. Bajo tierra siempre es su hora. Si ve a un enemigo, pelea igual.

`quieto`, `deambular` y `randomWalk` llaman al empezar a `emboscar` y a `refugiarse`: un estado tranquilo nuevo tiene que hacer lo mismo.

## Guardado

Solo `oculto` (`entidades/serializacion.ts`, opcional: no cambió `VERSION_DEL_GUARDADO`). El rastro y el estado de la manada no se guardan: al cargar, quien busca tiene la última posición, y la manada se vuelve a formar con lo que cada uno ve.

## Interfaz

- **La descripción de un actor**: `stalking`, `hiding`, `tracking you` y `winded` (`describirTile.ts`).
- **La consola** (`mensajesDeIA.ts`): `The wolves close in.`, `The wolves break off and flee.`, `You spot a giant spider lurking!`, `You stumble into a giant spider!` y `Something is following your trail.` (una vez por actor, si no lo ve). El plural sale de `nombreComp.plural`. El golpe de un emboscador (`mensajesDeCombate.ts`): `Ambush! The giant spider bites you: 8 damage.`
- **Consejo** `manada`, al ver una acechando (ver Ayuda en el juego).

## Tests

`tests/entidades/AI-states/` (`tactica`, `manada`, `rastro`, `emboscada` y `horario`), `tests/vistas/mensajesDeIA.test.ts`, `mensajesDeCombate.test.ts` y `consejos.test.tsx`. Lo que cambió en las peleas está en `docs/herramientas-de-balance.md`.

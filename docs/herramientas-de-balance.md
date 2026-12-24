# Herramientas de balance

Spec `specs/archivo/48-herramientas-de-balance.md`. Miden qué tan difícil es pelear: una **arena** con turnos de verdad, dos **bots** que juegan por el jugador, **perfiles** del jugador por nivel del mundo, **escenarios** en locaciones, un **reporte** y unas **curvas objetivo** que defiende el CI. Todo vive en `tests/balance/`: no es parte del juego, no se ve ni se guarda.

## La arena (`tests/balance/arena.ts`)

- `crearArena(opciones)` reinicia la partida (`reiniciarEstadoDePartida`: el `Mapa`, el `EventManager`, el reloj y los ids) y levanta una sala de `ancho × alto` (15 × 15) de piso con paredes bajo tierra (el tile 0, 0 de la sala está en la posición global 2, 2, 1), con la luz natural fija (`luz`, por defecto 1: se ve todo). El jugador va en el medio del lado oeste y los enemigos en el este (o donde se diga, `{ id, x, y }`), todos en la cola, el jugador primero. `jugador` es un nivel (su perfil), un perfil o una función que lo crea. `salidas` abre tiles de la pared, cada uno con un pasillo recto de `LARGO_DEL_PASILLO_DE_SALIDA` tiles hacia afuera. Con `alerta` (por defecto) los enemigos ya descubrieron al jugador (y un emboscador ya no está oculto): es una pelea, no una prueba del sigilo. La arena devuelve `tile(x, y)`, `posicion(x, y)` y `terreno(x, y, id)` en coordenadas de la sala, para armar paredes y puertas en un test.
- `pelear(pelea)` hace `EventManager.avanzar()` hasta el turno del jugador y ahí lo hace actuar con su bot (`accionDelJugador`; si el bot no consume el turno, espera), hasta que muere el jugador, quedan fuera de la pelea todos los enemigos (muertos o fuera de la zona: `dentro`), el jugador sale de la zona (escapa) o pasan los turnos del límite (`MAX_TURNOS_DE_ARENA`, 2000) o `TURNOS_SIN_NADA_QUE_HACER` (50) turnos en que el bot no tiene a quién atacar ni adónde ir (empate). Devuelve un `ResultadoDePelea`: `gano`, `murio`, `empate`, `escapo`, `vidaPerdida` (la que falta al terminar, en fracción de la máxima), `turnos`, `tiempo` (ms de juego), `consumibles` (cuántas veces usó cada item), `golpesRecibidos` y `partesDañadas` (vacío hasta las partes del cuerpo, 50). Los golpes y lo usado los cuenta escuchando el bus de eventos; no hay store.
- `simular(armar, veces, semilla)` fija la semilla `semilla:n` (`semillaDePelea`) antes de armar la pelea `n`, así que cualquier pelea se reproduce suelta, y devuelve las fracciones de victorias, muertes, empates y escapes, el promedio y la mediana de la vida perdida, los turnos, el tiempo y los golpes, y los consumibles por pelea.
- Una `Pelea` es lo que `pelear` necesita (`jugador`, `enemigos`, `bot`, `dentro`, `maxTurnos`): la arena y los escenarios la arman.
- Cien peleas de nivel 1 contra un goblin tardan ≈ 1 s.

## Los perfiles (`tests/balance/perfiles.json`, `perfiles.ts`)

Un perfil por nivel del mundo (1 a 8): con qué llega a ese nivel un jugador que juega bien. Es la expectativa contra la que se balancea el contenido (no lo que da un trasfondo) y se revisa con él (64). Campos: `nivel`, `descripcion` (`Level 3: ...`, para el reporte), `personaje` (el de `personajes.json` del que parte), `raza`, `traits` y `atributos` (reemplazan a los del personaje), `skills` (el nivel de cada una), `equipo` (un id por ranura: lo que reemplaza deja de llevarlo) e `inventario` (lo que lleva además de lo de siempre). `cargarPerfiles` los valida con zod y las referencias, y un error nombra el nivel y el campo (`Perfil de nivel 3, equipo.torso: no existe el item iron_mail`). `jugadorDePerfil(nivel)` crea al jugador con `crearEntidad` y le aplica el perfil.

Hoy: el 1 es el soldado sin cambios; del 2 al 4, la espada larga, la cota de malla, el escudo y skills de combate de 2 a 4, con hierbas y una poción; del 5 al 6, acero (la espada larga, la brigandina y después las placas), skills 5 y 6 y pociones; del 7 al 8, mithril y adamantino, skills 7 y 8 (ver Materiales y equipo). Se ajustan en el 64.

## Los bots (`tests/balance/BotAI.ts`)

`BotAI` es un estado de IA (`AIState`) que la arena le pone al jugador en todos sus estados (`ponerBot`), con una política. Ve lo que ve el jugador (`enemigosALaVista` y los rivales de la pelea que `puedeVer`: un conejo no es enemigo, pero en la arena es el rival) y solo actúa con `Acciones`. De la vida de los rivales sabe lo que dice `describirTile` (`estadoDeSalud`: `wounded`, `badly wounded`) y `peligrosidad`.

- **Temerario**: ataca al rival más cercano que ve (si tiene un arma a distancia con munición y no está al lado, dispara) o da un paso hacia él por el A\* (`siguientePaso` de `MeleeCombatAI`). Nunca usa consumibles ni huye. No prende correr (siempre corriendo pierde mucho más: pelea sin stamina), pero tampoco lo apaga.
- **Prudente**:
  - con la vida en la mitad o menos o con un efecto perjudicial, usa lo que la IA elegiría (`necesitaCura` e `itemParaCurar` de `consumibles.ts`);
  - si la peligrosidad del grupo que ve (`peligrosidadDeGrupo`) es `parejo`, `masFuerte` o `mortal` (`PELIGROS_DE_LOS_QUE_SE_ALEJA`) y nadie está a su lado, da el paso hacia el tile que ve más lejos de ellos (con uno al lado no puede romper el contacto: pelea). Si se alejó con la vida entera, no vuelve a buscarlos (`evitados`);
  - pelea desde un paso estrecho (una puerta, un tile `ESTRECHO` o un tile con dos vecinos caminables) a `DISTANCIA_AL_PASO_ESTRECHO` (5) tiles o menos: de esos tiles y los de al lado elige el de menor **frente** (`frente`: cuántos rivales le pueden pegar a la vez, contando los vecinos a los que llegan sin pasar por otro vecino; detrás de una puerta, 1) y espera ahí;
  - ataca primero al más herido de los que tiene al lado;
  - si no ve a nadie, descansa hasta curarse (la regeneración es lenta: puede tardar miles de turnos).
- Sin rivales a la vista, los dos van adonde vieron uno y, si no, a explorar: el tile recordado más cercano al lado de uno que nunca vieron (`fronteraMasCercana`). Si no tienen nada de eso, esperan y lo cuentan (`turnosSinNadaQueHacer`).
- El prudente que huye ileso de alguien que no lo alcanza también lo cuenta (`turnosHuyendoIleso`): a los `TURNOS_HUYENDO_ILESO` (200) la pelea es un empate. Pasa con los jefes, en una sala sin salida.

## Los escenarios (`tests/balance/escenarios.ts`)

`escenario(id, nivel, opciones)` arma una pelea en una locación construida por su fábrica (`FABRICAS`) con ese nivel, en un mundo de prueba (sin otras locaciones ni fauna, con el tiempo despejado), y pone al jugador en la entrada, con su perfil y una antorcha encendida bajo tierra o de noche. Los enemigos son los actores que son enemigos del jugador; los lejanos quedan dormidos, como en el juego. Se gana al matar o hacer huir a todos: salir del radio de la locación en la superficie o, bajo tierra, de los pisos de su estructura (subir la escalera); el jugador no escapa. El límite es `MAX_TURNOS_DE_ESCENARIO` (20 000).

- `campamento`: el campamento de bandidos, con un grupo de su nivel; el jugador, al sur del portón.
- `cueva`: la cueva de goblins (`goblin_cave`), con su contenido; el jugador, al lado de la escalera de subida.
- `cripta`: el cementerio y su cripta; el jugador, al lado de la escalera. Los esqueletos del osario están detrás de los rastrillos de la palanca: los bots no los abren, así que termina en empate.
- `manada`: un claro de pasto de radio 15 a las 22 h, con 3 lobos más uno por nivel a 9 tiles al norte.
- `capitan`: el campamento con el capitán de los bandidos (nivel 4 o más).
- `fortin` (nivel 3 o más), `fortaleza` (5 o más) y `tumulo` (6 o más), de `specs/archivo/62-locaciones-por-nivel.md` (LPI-2): las locaciones de verdad, con su jefe. El fortín se ataca por la brecha, ya despejada; de la fortaleza se juega el nivel del caudillo, desde su escalera (el de arriba, vacío), y el túmulo, entero, por la entrada lateral (sin los pozos: el bot no los pisa). Su límite es más corto (`MAX_TURNOS_CONTRA_UN_JEFE`, 2000).

## El reporte (`npm run balance`)

`node herramientas/balance.js [--nivel N] [--enemigo id] [--peleas N] [--semilla s]` corre `tests/balance/reporte.ts` con Jest (la configuración de `jest.balance.config.js`, con otro `testMatch`; las opciones van por variables de entorno `BALANCE_*`) y escribe `.balance/reporte.md` (ignorado por git). Por cada nivel: el perfil, una tabla con cada enemigo del nivel contra el perfil con los dos bots (victorias, muertes, empates, escapes, mediana de la vida perdida y de los turnos, consumibles por pelea), otra con los grupos de 2 y 3 del enemigo típico, la tabla de las curvas (lo que pide, lo que dio y `✓` o `⚠`) y la de los escenarios (una pelea por cada 100 de las demás, al menos una). Las filas que son una curva y quedan afuera llevan `⚠`. Con 1000 peleas y todos los niveles tarda varios minutos; `--nivel 1 --peleas 50`, ≈ 30 s.

Los enemigos de cada nivel (`enemigosDelNivel` en `curvas.ts`) son el típico, los de los grupos de `encuentros.json` que aceptan el nivel y la fauna de los biomas que pelea y lo acepta (ver Niveles del mundo). El típico, con el que se miden las curvas, es fijo (`ENEMIGO_TIPICO`): un grupo nuevo no las cambia.

## Las curvas (`tests/balance/curvas.ts`, `curvas.test.ts`)

Constantes con nombre (`UN_ENEMIGO_TIPICO`, `DOS_A_LA_VEZ`, `TRES_A_LA_VEZ`, `DOS_NIVELES_MAS` —en una sala con salida: escapar también vale— y `EL_JEFE`), cada una con lo que se pide a cada bot:

| Pelea | Temerario | Prudente |
|---|---|---|
| 1 enemigo típico de nivel `N` | gana ≥ 85 %, pierde 30 a 60 % de la vida (mediana) | gana ≥ 95 % |
| 2 a la vez | gana 40 a 70 % | gana ≥ 80 % |
| 3 a la vez | gana ≤ 15 % | gana ≥ 50 % |
| 1 enemigo de nivel `N + 2` | gana ≤ 20 % | gana o escapa ≥ 70 % |
| el jefe de nivel `N` (`JEFES_POR_NIVEL`: 4, 5, 6 y 8) | gana ≤ 10 % | gana ≥ 40 % |

**Los jefes en su locación** (`CURVAS_DE_ESCENARIOS`, spec `specs/archivo/62-locaciones-por-nivel.md`): el fortín (nivel 3), la fortaleza (5) y el túmulo (6), con `PELEAS_DE_LOS_ESCENARIOS` (30) peleas y lo mismo que se pide contra el jefe solo. El reporte marca con `⚠` la fila del escenario que no las cumple.

`curvas.test.ts` corre cada una con `PELEAS_DE_LAS_CURVAS` (100) peleas y `TOLERANCIA_DE_LAS_CURVAS` (10 puntos). Las que el contenido no puede pelear todavía (no hay enemigo típico del nivel, del nivel `N + 2` o jefe) son `test.todo` con lo que falta, y las que el contenido de hoy no cumple están en `CURVAS_PENDIENTES` (también `test.todo`, con lo que dan): el 64 las ajusta y vacía la lista. Van en el proyecto `balance` de Jest (`jest.balance.config.js`, `npm run test:balance`, ≈ 3 min), que corre en el CI pero no con `npm test` (`jest.config.js` lo ignora). Un test cambia los datos (el doble de daño del oso, con `spyOn` sobre `EntidadRepository.obtenerDefiniciones` y `Definiciones.recargar`) y comprueba que, contra un oso de nivel 3, el temerario sale de lo que da hoy (gana el 43 %; entre 40 y 70 %: los límites de `DOS_A_LA_VEZ`).

**Diciembre 2026**, con la stamina y la velocidad por especie: se cumplen las del prudente en los niveles 1 y 2 y la del temerario de nivel 1 contra un oso (gana el 18 %; antes, el 81 %). En los niveles 1 y 2 el temerario gana todo lo demás (el soldado pierde un 1 % de la vida contra un goblin y le gana a tres). En el 3, el oso pasó a ser demasiado: contra uno, el temerario gana el 66 % y el prudente el 37 % (se aleja de algo que lo alcanza), y contra dos, casi nunca. En el 4, los nigromantes también son demasiado. El soldado mata de un crítico al goblin, al esqueleto y al bandido.

**Diciembre 2026**, con las partes del cuerpo y el dolor (las curvas activas se siguen cumpliendo):

| Nivel | Temerario | Prudente |
|---|---|---|
| 1 y 2 | gana todo: pierde el 3 % de la vida contra uno, y les gana a tres; contra el oso, el 10 % | gana todo |
| 3 (oso) | uno, 43 %; dos, 0 % | uno, 45 %; dos, 0 % |
| 4 (nigromante) | uno, 100 % perdiendo el 46 %; dos, 15 %; tres, 0 % | uno, 100 %; dos, 57 %; tres, 0 % |

Quien más lo nota es el que pelea sin arma ni armadura, porque el dolor de cada golpe le hace errar los suyos: el jugador base le gana a un lobo el 60 % de las veces (antes, el 99 %), a un jabalí el 34 % (antes, el 84 %) y a tres goblins el 59 %. Los topes de `tests/entidades/balance.test.ts` bajaron con eso; los ajusta el 64.

**Diciembre 2026**, con la IA táctica (51): las curvas activas se siguen cumpliendo, y los grupos son más peligrosos que antes. Cuántas veces gana el jugador y qué fracción de la vida pierde en promedio (120 peleas de cada una):

| Pelea | Temerario, antes | Temerario, ahora | Prudente, antes | Prudente, ahora |
|---|---|---|---|---|
| 3 goblins, nivel 1 | 100 %, 0,11 | 100 %, 0,12 | 100 %, 0,13 | 99 %, 0,17 |
| 3 goblins, nivel 2 | 100 %, 0,09 | 100 %, 0,09 | 100 %, 0,06 | 100 %, 0,07 |
| 3 bandidos, nivel 2 | 100 %, 0,21 | 100 %, 0,24 | 100 %, 0,17 | 98 %, 0,22 |
| 3 esqueletos, nivel 2 | 100 %, 0,15 | 99 %, 0,28 | 100 %, 0,17 | 93 %, 0,45 |
| 3 zombis, nivel 2 | 95 %, 0,52 | 79 %, 0,60 | 82 %, 0,63 | 42 %, 0,74 |
| 3 lobos, nivel 1 | 23 %, 0,91 | 7 %, 0,96 | 13 %, 0,96 | 3 %, 0,99 |
| 3 lobos, nivel 2 | 78 %, 0,64 | 55 %, 0,79 | 73 %, 0,65 | 30 %, 0,87 |
| 4 lobos, nivel 2 | 27 %, 0,92 | 5 %, 0,98 | 13 %, 0,95 | 1 %, 1,00 |

- Los goblins y los bandidos casi no cambian: mueren de uno o dos golpes, antes de rodear.
- De a uno, lo que pesa es que los no muertos no se cansan. Con el perfil de nivel 1 no se nota, pero sin arma las peleas son largas: el semielfo base pasó de ganarle al esqueleto el 89 % de las veces al 32 %, y el humano frágil y torpe, del 95 % al 63 %.

## `tests/entidades/balance.test.ts`

Los tests de balance de antes (los monstruos, los animales, las razas, los traits y los personajes armados) pelean en la arena con el temerario, 100 veces: los duelos con el perfil de nivel 1 y lo demás con el jugador base (sin arma ni trasfondo) y sus opciones. Con turnos de verdad, contra tres goblins el jugador base ganaba el 92 % (con el bucle simplificado del 09, el 62 %; con las partes del cuerpo, el 59 %): los goblins huyen con poca vida y llegan de a uno.

**Diciembre 2026**, con las criaturas (cada nivel tiene su enemigo típico, y los niveles 4, 5, 6 y 8, un jefe). Las que no se cumplen están en `CURVAS_PENDIENTES`:

| Nivel | Temerario | Prudente |
|---|---|---|
| 5 (`deserter_knight`) | uno, 56 % perdiendo el 86 %; dos, 0 % | uno, 66 %; dos, 0 % |
| 6 (`cave_bear`) | uno, 90 % perdiendo el 49 %; dos, 0 % | uno, 66 %; dos, 4 % |
| 7 (`wyvern`) | uno, 68 % perdiendo el 72 %; dos, 0 % | uno, 59 %; dos, 1 % |
| 8 (`wyvern`) | uno, 97 % perdiendo el 30 %; dos, 4 % | uno, 75 %; dos, 1 % |
| jefes, solos | capitán, 89 %; caudillo, 26 %; señor del túmulo, 5 %; guiverno mayor, 35 % | capitán, 0 %; caudillo y señor del túmulo, siempre empata; guiverno mayor, 30 % |
| jefes, en su locación | nunca gana (así se pide) | nunca gana |

Lo que queda para el 64: dos enemigos a la vez son demasiado desde el nivel 3, el capitán solo es poco, y el prudente no sabe pelear contra un jefe.

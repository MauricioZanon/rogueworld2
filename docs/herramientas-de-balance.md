# Herramientas de balance

Spec `specs/archivo/48-herramientas-de-balance.md`. Miden qué tan difícil es pelear: una **arena** con turnos de verdad, dos **bots** que juegan por el jugador, **perfiles** del jugador por nivel del mundo, **escenarios** en locaciones, un **reporte** y unas **curvas objetivo** que defiende el CI. Qué tiene que dar cada pelea, y qué hacer al agregar una criatura o un arma, está en `docs/balance.md`. Todo vive en `tests/balance/`: no es parte del juego, no se ve ni se guarda.

## La arena (`tests/balance/arena.ts`)

- `crearArena(opciones)` reinicia la partida (`reiniciarEstadoDePartida`: el `Mapa`, el `EventManager`, el reloj y los ids) y levanta una sala de `ancho × alto` (15 × 15) de piso con paredes bajo tierra (el tile 0, 0 de la sala está en la posición global 2, 2, 1), con la luz natural fija (`luz`, por defecto 1: se ve todo). El jugador va en el medio del lado oeste y los enemigos en el este (o donde se diga, `{ id, x, y }`), todos en la cola, el jugador primero. `jugador` es un nivel (su perfil), un perfil o una función que lo crea. `tabique: { x, paso }` levanta una pared de norte a sur con un hueco de un tile. `salidas` abre tiles de la pared, cada uno con un pasillo recto de `LARGO_DEL_PASILLO_DE_SALIDA` tiles hacia afuera. Con `alerta` (por defecto) los enemigos ya descubrieron al jugador (y un emboscador ya no está oculto): es una pelea, no una prueba del sigilo. La arena devuelve `tile(x, y)`, `posicion(x, y)` y `terreno(x, y, id)` en coordenadas de la sala, para armar paredes y puertas en un test.
- `pelear(pelea)` hace `EventManager.avanzar()` hasta el turno del jugador y ahí lo hace actuar con su bot (`accionDelJugador`; si el bot no consume el turno, espera), hasta que muere el jugador, quedan fuera de la pelea todos los enemigos (muertos o fuera de la zona: `dentro`), el jugador sale de la zona (escapa) o pasan los turnos del límite (`MAX_TURNOS_DE_ARENA`, 2000) o `TURNOS_SIN_NADA_QUE_HACER` (50) turnos en que el bot no tiene a quién atacar ni adónde ir (empate). Devuelve un `ResultadoDePelea`: `gano`, `murio`, `empate`, `escapo`, `vidaPerdida` (la que falta al terminar, en fracción de la máxima), `turnos`, `tiempo` (ms de juego), `consumibles` (cuántas veces usó cada item), `golpesRecibidos` y `partesDañadas` (los ids de las que quedaron malheridas o peor) y `retiradas`. Los golpes y lo usado los cuenta escuchando el bus de eventos; no hay store.
- `simular(armar, veces, semilla)` fija la semilla `semilla:n` (`semillaDePelea`) antes de armar la pelea `n`, así que cualquier pelea se reproduce suelta, y devuelve las fracciones de victorias, muertes, empates y escapes, el promedio y la mediana de la vida perdida, los turnos, el tiempo y los golpes, y los consumibles por pelea.
- Una `Pelea` es lo que `pelear` necesita (`jugador`, `enemigos`, `bot`, `dentro`, `maxTurnos`): la arena y los escenarios la arman.
- Cien peleas de nivel 1 contra un goblin tardan ≈ 1 s.

## Los perfiles (`tests/balance/perfiles.json`, `perfiles.ts`)

Un perfil por nivel del mundo (1 a 8): con qué llega a ese nivel un jugador que juega bien. Es la expectativa contra la que se balancea el contenido (no lo que da un trasfondo) y se revisa con él (64). Campos: `nivel`, `descripcion` (`Level 3: ...`, para el reporte), `personaje` (el de `personajes.json` del que parte), `raza`, `traits` y `atributos` (reemplazan a los del personaje), `skills` (el nivel de cada una), `equipo` (un id por ranura: lo que reemplaza deja de llevarlo) e `inventario` (lo que lleva además de lo de siempre). `cargarPerfiles` los valida con zod y las referencias, y un error nombra el nivel y el campo (`Perfil de nivel 3, equipo.torso: no existe el item iron_mail`). `jugadorDePerfil(nivel)` crea al jugador con `crearEntidad` y le aplica el perfil.

Qué lleva cada uno: `docs/balance.md`.

## Los bots (`tests/balance/BotAI.ts`)

`BotAI` es un estado de IA (`AIState`) que la arena le pone al jugador en todos sus estados (`ponerBot`), con una política. Ve lo que ve el jugador (`enemigosALaVista` y los rivales de la pelea que `puedeVer`: un conejo no es enemigo, pero en la arena es el rival) y solo actúa con `Acciones`. De la vida de los rivales sabe lo que dice `describirTile` (`estadoDeSalud`: `wounded`, `badly wounded`) y `peligrosidad`.

- **Temerario**: ataca al rival más cercano que ve (si tiene un arma a distancia con munición y no está al lado, dispara) o da un paso hacia él por el A\* (`siguientePaso` de `MeleeCombatAI`). Nunca usa consumibles ni huye. No prende correr (siempre corriendo pierde mucho más: pelea sin stamina), pero tampoco lo apaga.
- **Prudente**:
  - con la vida en la mitad o menos o con un efecto perjudicial, usa lo que la IA elegiría (`necesitaCura` e `itemParaCurar` de `consumibles.ts`); con uno al lado, solo si cura `CURACION_QUE_VALE_UN_TURNO` o más;
  - si la pelea tiene una **salida** (`OpcionesDeBot.salida`), se retira por ella con la vida o el aliento bajos (`VIDA_PARA_RETIRARSE`, `STAMINA_PARA_RETIRARSE`) o si espera perder demasiado (`riesgo` > `RIESGO_PARA_RETIRARSE`: con valores esperados, la vida que le costaría matarlos de a uno), salvo que el que tiene al lado sea mucho más rápido (`VENTAJA_QUE_ALCANZA`). Sin salida, pelea;
  - arroja lo que lleva para eso (`PARA_ARROJAR`) mientras se le acercan;
  - contra más de uno, pelea desde un paso estrecho (una puerta, un tile `ESTRECHO`, un hueco en una pared) a `DISTANCIA_AL_PASO_ESTRECHO` (5) tiles o menos: elige el de menor **frente** (`frente`: cuántos le pueden pegar a la vez) y espera ahí. Si en `PACIENCIA` (15) turnos no vienen, los va a buscar; a los que atacan de lejos no los espera;
  - ataca primero al más herido de los que tiene al lado, y persigue a los que huyen;
  - si no ve a nadie, descansa hasta `VIDA_PARA_SEGUIR` (60 %).
- Sin rivales a la vista, los dos van adonde vieron uno y, si no, a explorar: el tile recordado más cercano al lado de uno que nunca vieron (`fronteraMasCercana`). Si no tienen nada de eso, esperan y lo cuentan (`turnosSinNadaQueHacer`).

## Los escenarios (`tests/balance/escenarios.ts`)

`escenario(id, nivel, opciones)` arma una pelea en una locación construida por su fábrica (`FABRICAS`) con ese nivel, en un mundo de prueba (sin otras locaciones ni fauna, con el tiempo despejado), y pone al jugador en la entrada, con su perfil y una antorcha encendida bajo tierra o de noche. Los enemigos son los actores que son enemigos del jugador; los lejanos quedan dormidos, como en el juego. Se gana al matar o hacer huir a todos: salir del radio de la locación en la superficie o, bajo tierra, de los pisos de su estructura (subir la escalera); el jugador no escapa. El límite es `MAX_TURNOS_DE_ESCENARIO` (20 000).

El prudente puede **retirarse** (`Pelea.retirada`): por la escalera, bajo tierra, o a `DISTANCIA_DE_RETIRADA` tiles de la locación. Ahí descansa unos días: se cura, junta lo que arrojó (los consumibles no vuelven) y entra otra vez; los enemigos que quedan se curan y vuelven a su lugar, y los muertos no. Después de `MAX_RETIRADAS` (10) la da por perdida, y es un empate.

- `campamento`: el campamento de bandidos, con un grupo de su nivel; el jugador, al sur del portón.
- `cueva`: la cueva de goblins (`goblin_cave`), con su contenido; el jugador, al lado de la escalera de subida.
- `cripta`: el cementerio y su cripta; el jugador, al lado de la escalera. Los esqueletos del osario están detrás de los rastrillos de la palanca: los bots no los abren, así que termina en empate.
- `manada`: un claro de pasto de radio 15 a las 22 h, con 3 lobos más uno por nivel a 9 tiles al norte.
- `capitan`: el campamento con el capitán de los bandidos (nivel 4 o más).
- `fortin` (nivel 3 o más), `fortaleza` (5 o más) y `tumulo` (6 o más), de `specs/archivo/62-locaciones-por-nivel.md` (LPI-2): las locaciones de verdad, con su jefe. El fortín se ataca por la brecha, ya despejada; de la fortaleza se juega el nivel del caudillo, desde su escalera (el de arriba, vacío), y el túmulo, entero, por la entrada lateral (sin los pozos: el bot no los pisa). Su límite es más corto (`MAX_TURNOS_CONTRA_UN_JEFE`, 2000).

## El reporte (`npm run balance`)

`node herramientas/balance.js [--nivel N] [--enemigo id] [--peleas N] [--semilla s]` corre `tests/balance/reporte.ts` con Jest (la configuración de `jest.balance.config.js`, con otro `testMatch`; las opciones van por variables de entorno `BALANCE_*`) y escribe `.balance/reporte.md` (ignorado por git). Por cada nivel: el perfil, una tabla con cada enemigo del nivel contra el perfil con los dos bots (victorias, muertes, empates, escapes, mediana de la vida perdida y de los turnos, consumibles por pelea), otra con los grupos de 2 y 3 del enemigo típico, la tabla de las curvas (lo que pide, lo que dio y `✓` o `⚠`) y la de los escenarios (una pelea por cada 100 de las demás, al menos una). Las filas que son una curva y quedan afuera llevan `⚠`. Con 1000 peleas y todos los niveles tarda varios minutos; `--nivel 1 --peleas 50`, ≈ 30 s.

Los enemigos de cada nivel (`enemigosDelNivel` en `curvas.ts`) son el típico, los de los grupos de `encuentros.json` que aceptan el nivel y la fauna de los biomas que pelea y lo acepta (ver Niveles del mundo). El típico, con el que se miden las curvas, es fijo (`ENEMIGO_TIPICO`): un grupo nuevo no las cambia.

## Las curvas (`tests/balance/curvas.ts`)

Cada curva es una constante con nombre (`UN_ENEMIGO_TIPICO`, `DOS_A_LA_VEZ`, `EL_JEFE`...) con lo que se pide a cada bot (`Criterio`: una medición entre `min` y `max`). La tabla y los porqués están en `docs/balance.md`. Las defienden, en el proyecto `balance` de Jest (`jest.balance.config.js`, `npm run test:balance`), que corre en el CI pero no con `npm test`:

- `curvas.test.ts` (niveles 1 a 4) y `curvasAltas.test.ts` (5 a 8), partidas para que corran a la vez. Un test de la primera duplica el daño de un enemigo (con `spyOn` sobre `EntidadRepository.obtenerDefiniciones` y `Definiciones.recargar`) y comprueba que las curvas lo notan.
- `curvasDeCriaturas.test.ts`: cada criatura en su primer nivel (`criaturasPorNivel`), la fauna y los personajes armados.
- `curvasDeEscenarios.test.ts` (niveles 1 y 2) y `curvasDeEscenariosAltos.test.ts` (4 a 6): las locaciones, por las muertes, con `PELEAS_DE_LOS_ESCENARIOS` (30).
- `equipo.test.ts`: los escalones de daño, el estorbo y la durabilidad.

Con `npm test` corre `ritmoDeSkills.test.ts`, que no pelea.

## `tests/entidades/balance.test.ts`

Lo que no es una curva: que ningún monstruo del nivel 1 muera de un golpe (BAL-1), los animales, las razas, los traits y los personajes armados. Pelean en la arena con el temerario, 100 veces, con el perfil de nivel 1 o con el jugador base (un desertor recién creado, sin repartir atributos) y sus opciones.

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

RogueWorld 2: roguelike por turnos con gráficos ASCII. Electron + React 19 + TypeScript, renderizado del mapa con PIXI.js 7, estado global con Zustand 3. Todo el código, los nombres y los commits están en español; mantener esa convención.

## Comandos

- `npm run dev`: levanta el dev server de webpack (puerto 4000) y, cuando responde, compila y abre Electron. Es la forma normal de correr el juego.
- `npm run dev:react` / `npm run dev:electron`: las dos mitades por separado (siempre `dev:react` primero).
- Compilar sin levantar nada (útil para verificar cambios): `npx webpack --config webpack/react.webpack.js --mode development` y lo mismo con `webpack/electron.webpack.js`.
- `npm run lint`: ESLint con `--fix` sobre `src/` (modifica archivos). Para solo revisar: `npx eslint --ext .ts,.tsx src/`.
- `npm test`: todos los tests de `tests/`. Un archivo: `npx jest tests/mapa/Posicion.test.ts`; un test por nombre: `npx jest -t "nombre del test"`.
- `npm run typecheck`: `tsc --noEmit` sobre `src/`, `electron/` y `tests/`.

### Tests y tipos

- La compilación la hace Babel (`babel.config.js`), que solo quita los tipos: un error de tipos **no** rompe el build ni los tests. Después de cambiar código, correr `npm run typecheck` además de `npm test`.
- Jest usa `babel-jest` (la misma configuración de Babel que el build) con entorno `jsdom`.
- Para tests deterministas, fijar la semilla con `RNG.setSemilla(...)` y, si se regenera el mundo, llamar a `Mapa.reiniciar()` (ver `tests/mapa/GeneracionMundo.test.ts`).
- `EntidadFactory` carga los prototipos de `entidades.json` al importarse. Para usar entidades de prueba hay que mockear `EntidadRepository` con `jest.mock` a nivel de módulo (ver `tests/entidades/EntidadFactory.test.ts`); mockearlo dentro de un test no tiene efecto.

## Arquitectura

### Entidades (ECS simplificado)
- `Entidad` es un contenedor: `id`, `tipo` (`Tipo` en `entidades/Tipos.ts`: ACTOR, TERRENO, FEATURE, ITEM...), `flags: Set<Flag>`, `pisoEquivalente` opcional (en qué terreno se convierte al excavarlo) y componentes opcionales (`nombreComp`, `renderComp`, `statsComp`, `visionComp`, `aiComp`, `movimientoComp`).
- La lógica de juego identifica entidades por flags o campos, **nunca por el nombre** (el nombre es solo presentación). Flags (`FLAGS` en `src/types/types.ts`): `INTRANSITABLE`, `OPACO`, `PISO`, `SUBIDA`, `BAJADA`, `JUGADOR`.
- Los prototipos se definen en `src/assets/entidades.json`, que `EntidadRepository` importa (va en el bundle). El renderer de Electron corre sin acceso a Node (`nodeIntegration: false`, `contextIsolation: true`) y webpack lo compila con target `web`: no usar `fs` ni otros módulos de Node en `src/`. No hay editor de entidades: se editan en el JSON.
- Al cargarse, el JSON se valida y normaliza con `entidades/normalizarEntidades.ts`: un dato inválido (nombre repetido, tipo, flag o stat inválido…) lanza un error con la entidad y el campo, y los stats quedan como `number`.
- Siempre crear entidades con `EntidadFactory.crearEntidad(nombre)`: clona el prototipo (con su propio `Set` de flags), varía levemente el color de fondo según la semilla, instancia `AIComp` y registra en el `EventManager` a toda entidad con IA. Con un nombre que no existe lanza `Entidad desconocida: <nombre>`. Al agregar una entidad al JSON hay que agregar su nombre a `NOMBRES_ENTIDADES` en `src/types/types.ts` (un test lo verifica).

### Acciones
Toda la lógica de juego que modifica el mundo vive en `entidades/acciones/` y se invoca vía el objeto `Acciones` (`Acciones.bump(actor, direccion)`, etc.). `bump` es la acción central: ataca si hay actor en el destino, si no avanza. Después de moverse, las acciones llaman a `actualizarVision` (`utils/FOV/FOV.ts`), que recalcula el FOV solo del jugador: nadie usa el de los NPC, y calcularlo en cada paso era casi todo el costo de un turno. `crearMundoInicial(jugador)` lo calcula al ubicar al jugador. `visionComp.tilesVisibles` es un `Set<Tile>` nuevo en cada cálculo. `calcularFOV` también actualiza `visionComp.memoria` (`Map<Tile, string>`): el símbolo de cada tile que se vio alguna vez (feature o terreno, nunca actores), tal como estaba la última vez que se vio. El `visionComp` y el `movimientoComp` vienen del JSON como objetos planos: los campos que no están en el JSON (`tilesVisibles`, `memoria`, `path`) pueden ser `undefined` hasta que se asignan. Las acciones devuelven `true` si consumieron el turno (caminar contra una pared devuelve `false`) y no reprograman al actor ni avanzan el reloj: de eso se encarga el `EventManager`. `Acciones.esperar` consume el turno sin hacer nada.

La lógica de juego no conoce a la vista: avisa lo que pasa por el bus `utils/eventos/Eventos.ts` (`Eventos.emitir('muerte', datos)`; los tipos de evento y sus datos están en `EventosDeJuego`), y la vista se suscribe (`Eventos.suscribir` devuelve la función para desuscribirse). Ningún archivo de `entidades/` ni `mapa/` importa el store. En los tests, `Eventos.reiniciar()` quita los oyentes.

### Turnos e IA
- `utils/event-manager/eventManager.ts`: cola de turnos ordenada por `aiComp.proximoTurno` (estable a igual turno). Es lo único que reprograma entidades y avanza el reloj. `EventManager.avanzar()` se llama una vez por frame desde el game loop y hace actuar a las entidades hasta que le toca al jugador (flag `JUGADOR`); si el jugador tiene un `path` (clic), da un paso por frame. Una IA cuya acción no consume el turno reintenta un número limitado de veces y después espera.
- El input del jugador pasa por `EventManager.accionDelJugador((jugador) => ...)`, que lo ignora si no es su turno. `crearEntidad` agrega a la cola a las entidades con IA y `Morir` las quita. Si muere el jugador, `Morir` llama a `EventManager.terminarPartida()`: desde ahí `avanzar` y `accionDelJugador` no hacen nada hasta `reiniciar`, y el sidebar muestra "Has muerto". En los tests, llamar a `EventManager.reiniciar()` y armar la cola con `agregar` (ver `tests/utils/event-manager/EventManager.test.ts`).
- `aiComp` tiene estados `idle` / `combat` / `searching` mapeados a implementaciones de `AIState` por `AIStateFactory` según los strings del JSON. Solo existen `PlayerAI` (sigue `movimientoComp.path`) y `RandomWalkAI`; `meleeCombat` y `searching` todavía no existen: al cargar las entidades se avisa una vez por cada uno y esas entidades usan su estado `idle`. Al crear un estado, agregarlo en `AIStateFactory` y en `AI-states/estados.ts`.
- Todo el azar sale de `utils/RNG/RNG.ts`; nunca usar `Math.random` en otro lugar. Con la misma semilla (`RNG.setSemilla`) el mundo y la IA son reproducibles. El ruido del terreno usa un generador propio derivado de la semilla, así que el terreno de un chunk depende solo de la semilla y sus coordenadas, no del momento en que se genera. `getRandomEntre(min, max)` incluye `max`; `getRandomHasta(max)` lo excluye (sirve como índice).
- `utils/tiempo/Tiempo.ts`: reloj global que también calcula la luz natural según la hora. Empieza en una fecha fija (`2000-01-01 12:00`, a plena luz) y avanza según el `proximoTurno` de quien actúa (cada acción ≈ 1 segundo), así que no corre más rápido con más entidades.
- `utils/partida/nuevaPartida.ts` (`comenzarNuevaPartida`, llamada desde el menú): reinicia `EventManager`, `Mapa`, `Tiempo` y la consola, crea al jugador y arma el mundo inicial. Al agregar estado global nuevo, reiniciarlo ahí.

### Mapa
- Mundo infinito en chunks de 25×25 (`TAMAÑO_CHUNK`), generados bajo demanda por `Mapa.obtenerChunk` con ruido simplex (`RNG.getNoise`). `cz = 0` es superficie, `cz > 0` subsuelo (descender incrementa `cz`). `crearMundoInicial(jugador)` recibe al jugador (no lo lee del store). Como el terreno de la superficie es aleatorio, las entradas de la cueva y del dungeon van en el tile libre más cercano a su posición (`Mapa.buscarTileLibreCercano`), y alrededor del jugador se despeja un claro.
- Hay tres sistemas de coordenadas en `mapa/Posicion.ts`: `PosicionLocal` (chunk `cx,cy,cz` + tile `tx,ty`, la que se usa en casi todo), `PosicionGlobal` (`x,y,z`, usada por FOV y A*) y `ChunkPos`. Para mover posiciones usar `aplicarDireccion` / `modificarTx` / `modificarTy`, que corrigen el desborde entre chunks; no sumar a `tx`/`ty` directamente.
- `Tile` tiene tres slots: `terreno`, `feature` y `actor`. Los setters validan el `Tipo` de la entidad, recalculan el símbolo/colores cacheados y, en el caso de `actor`, le asignan al actor una copia de la posición del tile (la posición del actor la define el tile en el que está). Asignar un actor a un tile ocupado por otro lanza un error: el actor pisado quedaría en la cola de turnos sin estar en el mapa. Para mover actores usar `Acciones.avanzar` (también lo usan las escaleras), que comprueba `tile.estaLibre()`; en los tests, vaciar el tile (`actor = null`) antes de reutilizarlo. La posición de un tile está congelada: modificarla lanza `TypeError`; para calcular posiciones nuevas, copiarla (`{ ...tile.posicion }`) o usar `aplicarDireccion`.
- Las `Direccion` (`NORTE`, `SUDESTE`...) son constantes congeladas. Las funciones de `Direcciones` aceptan cualquier `{x, y}` y devuelven siempre una de esas constantes (`Direcciones.buscar(x, y)` convierte valores sueltos), así que se pueden comparar con `===`. `obtenerDireccionDesde` devuelve `null` si las posiciones son iguales.
- Generación procedural: `mapa/builder/WorldBuilder.ts` arma el mundo inicial:
  - el jugador empieza en el centro del chunk 0,0 (tile 12,12), en un claro de pasto con un tile de cada terreno (al agregar un terreno al JSON, agregarlo a `MUESTRARIO`: un test lo verifica);
  - la cueva con los goblins (`CuevaFactory` + excavadores) tiene la entrada 4 chunks al norte de (0,0);
  - el dungeon de habitaciones (`DungeonFactory`) tiene la entrada 4 chunks al sur del jugador.
  - Las dos están en el nivel 1, bajando por una escalera.
  - Los snapshots del FOV (`tests/utils/FOV/FOV.test.ts`) no usan `crearMundoInicial`: arman el mundo con el que se grabaron, para no depender de estos cambios.

### Vistas
- Rutas en `src/App.tsx` (HashRouter, react-router v5): menú principal y `game screen`.
- `vistas/gamescreen/GameScreenVC.tsx` contiene el game loop: un ticker de PIXI a 15 FPS que llama a `EventManager.avanzar()` y dibuja cada celda según `utils/queSeVe.ts`: los tiles visibles como son, los recordados (`visionComp.memoria`) en gris y sin actores, y el resto en negro. Solo redibuja lo que cambió: `utils/PlanificadorDeDibujado.ts` (sin PIXI, testeable) devuelve todas las celdas si cambió el `Set` de tiles visibles, la posición del jugador o la luz (`utils/DetectorDeCambios.ts`), y si no, solo las de los tiles modificados que están en pantalla. Los setters de `Tile` registran los tiles modificados y `Tile.tomarCambios()` los consume (con un tope: si son demasiados, por ejemplo al generar chunks, indica que cambió todo). El jugador se lee del store en cada frame. El sidebar muestra datos del store, no de los singletons ni de las entidades: en cada frame `utils/sincronizarSidebar.ts` copia la posición y la vida del jugador, la hora de `Tiempo` y si la partida terminó, solo si cambiaron. En la consola, cada `MensajeConsola` tiene un `id` que se usa como `key` (los mensajes nuevos van primero); `Atacar` emite `daño` y `muerte`, y `utils/mensajesDeCombate.ts` (al que `GameScreenVC` se suscribe mientras está montada) publica en la consola las muertes en las que el jugador participa o que ve. Las acciones no tocan el store de la vista. El estado del juego vive en singletons estáticos (`Mapa`, `EventManager`, `Tiempo`), no en React; React solo se re-renderiza por el store de Zustand (`src/store/store.ts`: player, mensajes de consola, centro de pantalla). Las acciones del store devuelven el estado nuevo desde `set`, sin mutar `state` (ver `tests/store/store.test.ts`).
- Input de teclado en `controllers/PlayerViewController.ts` (numpad para moverse, 5 del numpad para pasar el turno, `<` / shift+`<` para subir/bajar), registrado en un `useEffect` de `GameScreenVC` que lo quita al salir de la pantalla. Clic en un tile: `PlayerViewController.resolverClick` calcula un camino con `utils/path-finding/AStar.ts` (8 direcciones, sin incluir el origen, con un límite de nodos porque el mundo es infinito: devuelve `null` si no hay camino). Solo acepta tiles de la memoria del jugador y solo pasa por ellos (el filtro `puedePasar` de A*). Siguiendo un camino, el jugador no ataca: si el siguiente paso está ocupado o bloqueado, o si desde su turno anterior apareció un enemigo a la vista o recibió daño (`movimientoComp.vigilancia`), `PlayerAI` descarta el camino sin perder el turno. Mientras no haya facciones, cualquier otro actor cuenta como enemigo.

## Especificaciones

Las mejoras planificadas están en `specs/` y se implementan con spec driven development: tests de los criterios de aceptación primero, después la implementación, y actualizar el estado en la tabla de la especificación. Respetar el orden y las dependencias indicados ahí.

## Estilo

Indentación con tabs, comillas simples, comas finales en literales multilínea (ver `.eslintrc.json` y `.prettierrc`).

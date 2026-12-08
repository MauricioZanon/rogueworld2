# Especificación: mejoras técnicas

Mejoras detectadas en la revisión del código (diciembre 2026). Cada sección es una especificación independiente que se implementa por separado, en el orden indicado.

## Cómo usar este documento

Cada especificación tiene:

- **Problema**: qué falla hoy y dónde.
- **Requisitos**: comportamiento esperado, con un identificador (`TURNO-1`, `ASTAR-2`...). Están redactados para poder verificarse.
- **Criterios de aceptación**: casos concretos. Cada uno debería convertirse en un test de jest antes de implementar el cambio, salvo los marcados como *(manual)*.
- **Diseño propuesto**: una forma de implementarlo. Se puede cambiar si cumple los requisitos.
- **Tareas**: pasos en orden.
- **Fuera de alcance**: lo que no hay que tocar en esta especificación.

Flujo por especificación: leer los requisitos → escribir los tests de los criterios (deben fallar) → implementar → los tests pasan → marcar el estado como `Hecho`.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Herramientas: tests y chequeo de tipos | Hecho | — |
| 2 | Generación reproducible (semilla) | Hecho | 1 |
| 3 | Direcciones y posiciones | Hecho | 1 |
| 4 | Datos de entidades | Hecho | 1 |
| 5 | Sistema de turnos | Hecho | 3, 4 |
| 6 | Búsqueda de caminos (A*) | Hecho | 3, 5 |
| 7 | Rendimiento del FOV y el dibujado | Hecho | 1, 2 |
| 8 | Consola de mensajes | Hecho | 1 |

### Por qué este orden

1. **Herramientas** primero: sin tests ni chequeo de tipos no se puede aplicar spec driven development, y el resto de las especificaciones se apoya en ellos.
2. **Semilla** enseguida: es un cambio chico que vuelve deterministas la generación del mapa y el comportamiento aleatorio de la IA. Los tests de las especificaciones siguientes (FOV, turnos, A*) pueden usar mapas reales generados con una semilla fija en vez de armar mapas a mano.
3. **Direcciones y posiciones**: es la base del movimiento. Turnos y A* usan `obtenerDireccionDesde`, `bump` y las posiciones de los actores; arreglarlas antes evita reescribir tests después.
4. **Datos de entidades**: introduce el mecanismo de flags que turnos usa para identificar al jugador, y deja los stats como números, de los que dependen los tests de combate.
5. **Turnos**: el cambio más grande. Cambia la firma de las acciones, que A* necesita para validar los pasos del jugador.
6. **A\***: el núcleo del algoritmo es independiente, pero la parte de seguir el camino depende del nuevo sistema de turnos.
7. **Rendimiento**: es una refactorización que no cambia el comportamiento ni corrige errores visibles; se puede hacer en cualquier momento después de la 2, así que va al final.
8. **Consola**: cambio aislado de una línea; se puede hacer en cualquier hueco.

Las especificaciones 2, 3 y 4 no dependen entre sí: si se trabaja en paralelo, se pueden hacer a la vez.

---

## 1. Herramientas: tests y chequeo de tipos

### Problema

- `npm test` no funciona: `jest.config.js` usa el preset `ts-jest` 26, incompatible con jest 29.
- TypeScript está en 3.9, demasiado viejo para los tipos de React 19, así que `tsc` no puede chequear el proyecto. El build usa Babel, que solo quita los tipos: los errores de tipos nunca se detectan.
- Las instalaciones necesitan `--legacy-peer-deps` por dependencias viejas.

### Requisitos

- **HERR-1**: `npm test` debe ejecutar todos los tests de `tests/` y terminar sin errores de configuración.
- **HERR-2**: Debe existir un script `npm run typecheck` que ejecute `tsc --noEmit` sobre `src/` y `electron/`.
- **HERR-3**: `npm run typecheck` debe terminar sin errores. Si hay demasiados errores preexistentes para corregirlos en esta especificación, se permite ajustar `tsconfig.json` (por ejemplo `strict: false`, que ya está), pero no ignorar archivos enteros.
- **HERR-4**: Los tests deben transformarse con la misma configuración de Babel que el build, para que no haya diferencias entre lo que se testea y lo que corre.
- **HERR-5**: `npm install` (sin `--legacy-peer-deps`) debería funcionar. Si no es posible sin cambios grandes, documentar en `CLAUDE.md` qué paquete lo impide.

### Criterios de aceptación

- `npm test` corre los 4 archivos de test existentes. Los tests que fallen por errores reales del código se documentan, no se borran.
- `npx jest tests/mapa/Posicion.test.ts` corre un solo archivo.
- `npm run typecheck` termina con código 0.
- `npm run dev` sigue funcionando *(manual)*.

### Diseño propuesto

- Reemplazar `preset: 'ts-jest'` por `babel-jest` (viene con jest 29) y quitar `ts-jest`.
- Configurar `testEnvironment: 'jsdom'` (hace falta instalar `jest-environment-jsdom`, que jest 29 ya no incluye) porque `setupTests.ts` usa `@testing-library/jest-dom`.
- Actualizar `typescript` a 5.x, y `@typescript-eslint/*` a una versión compatible.
- Actualizar `@types/jest` a 29 y `@testing-library/react` y `@testing-library/jest-dom` a versiones compatibles con React 19.
- Quitar `@mui/styles` (obsoleto, sin soporte para React 19 y sin uso en el código).
- `EntidadRepository` lee el JSON con `fs` y una ruta relativa al directorio de trabajo; los tests deben correr desde la raíz del repo o mockear el repositorio.

### Tareas

1. Cambiar jest a `babel-jest` + jsdom y hacer correr los tests existentes.
2. Actualizar TypeScript y tipos; añadir el script `typecheck`.
3. Corregir los errores de tipos que aparezcan.
4. Limpiar dependencias que causan conflictos de peer dependencies.
5. Actualizar la sección "Comandos" de `CLAUDE.md`.

### Fuera de alcance

Actualizar ESLint a la configuración plana (v9), corregir vulnerabilidades de `npm audit` que no afecten a esto.

---

## 2. Generación reproducible (semilla)

### Problema

Archivo: `src/utils/RNG/RNG.ts`.

`RNG` usa `Math.random` sin semilla, y el generador de ruido simplex se crea sin semilla. Cada partida genera un mundo distinto y no hay forma de repetirlo. Esto impide:

- escribir tests deterministas sobre mapas reales y sobre la IA (`RandomWalkAI`);
- reproducir un error que apareció en una partida concreta;
- implementar "Load game" sin guardar el mapa entero.

### Requisitos

- **RNG-1**: `RNG` acepta una semilla (número o string). Con la misma semilla, la secuencia de valores de `getRandom`, `getRandomHasta`, `getRandomEntre`, `getElementoRandom` y `getNoise` es idéntica.
- **RNG-2**: Sin semilla explícita, `RNG` genera una al azar y la expone (por ejemplo `RNG.obtenerSemilla()`), para poder guardarla o mostrarla.
- **RNG-3**: Ningún archivo de `src/` usa `Math.random` directamente; todo pasa por `RNG`.
- **RNG-4**: Los tests pueden fijar la semilla antes de cada caso.

### Criterios de aceptación

- Con la misma semilla, generar el chunk `0,0,0` dos veces produce el mismo terreno en cada tile.
- Con la misma semilla, `crearMundoInicial` produce la misma cueva (mismos tiles excavados) y los mismos goblins en las mismas posiciones.
- Con semillas distintas, el chunk `0,0,0` es distinto.
- `grep -rn "Math.random" src/` solo encuentra usos dentro de `RNG.ts` (o ninguno).
- Los tests de `tests/utils/RNG/RNG.test.ts` siguen pasando.

### Diseño propuesto

- Un generador pseudoaleatorio con semilla simple (por ejemplo mulberry32 o sfc32, unas pocas líneas) o el `RNG` de `rot-js`, que ya es dependencia del proyecto y admite semilla.
- Crear el generador de ruido con una función aleatoria derivada de la semilla (`FastSimplexNoise` acepta una opción `random`).
- `RNG.setSemilla(semilla)` reinicia ambos generadores.

### Tareas

1. Tests de los criterios.
2. Generador con semilla y `setSemilla` / `obtenerSemilla`.
3. Reemplazar cualquier uso directo de `Math.random`.

### Fuera de alcance

Guardar y cargar partidas, mostrar la semilla en la interfaz.

---

## 3. Direcciones y posiciones

### Problema

Archivos: `src/mapa/Direcciones.ts`, `src/mapa/Tile.ts`, `src/mapa/Posicion.ts`.

- **Direcciones por referencia**: `rotarEnSentidoHorario` y `rotarEnSentidoAntihorario` comparan con `switch` sobre los objetos constantes (`NORTE`, `ESTE`...). `obtenerDireccionDesde` devuelve un objeto nuevo, así que rotar una dirección calculada no hace nada: ningún `case` coincide.
- **Dirección nula**: `obtenerDireccionDesde` puede devolver `{x: 0, y: 0}` (misma posición), que no es una `Direccion` válida, y el tipo lo oculta con `as Direccion`.
- **Posición compartida**: el setter `Tile.actor` hace `actor.posicion = this.posicion`, así que el actor y el tile comparten el mismo objeto. Si algún código modifica `actor.posicion` directamente (por ejemplo `actor.posicion.tx++`), también cambia la posición del tile, y el mapa queda inconsistente.

### Requisitos

- **DIR-1**: Las funciones de `Direcciones` funcionan con cualquier objeto `{x, y}` válido, no solo con las constantes.
- **DIR-2**: `obtenerDireccionDesde` devuelve siempre una de las 8 constantes exportadas, o `null` si las posiciones son iguales.
- **DIR-3**: Modificar la posición de un actor no cambia la posición de ningún tile.
- **DIR-4**: La posición de un tile no se puede modificar después de crearlo (`readonly` profundo, o copia defensiva).

### Criterios de aceptación

- `rotarEnSentidoHorario({x: 0, y: -1})` devuelve `NORESTE`.
- `obtenerDireccionDesde(p, p)` devuelve `null`.
- `obtenerDireccionDesde` entre dos posiciones de chunks distintos devuelve la constante correcta (por ejemplo de `tx: 24` en `cx: 0` a `tx: 0` en `cx: 1` → `ESTE`).
- Después de colocar un actor en un tile y hacer `actor.posicion.tx = 99`, el tile mantiene su posición original.
- Los tests de `tests/mapa/Posicion.test.ts` siguen pasando.

### Diseño propuesto

- Array ordenado de las 8 direcciones en sentido horario; rotar es buscar el índice por `x`/`y` y sumar o restar.
- `obtenerDireccionDesde` busca la constante con esos `x`/`y`.
- En `Tile.actor`, `actor.posicion = { ...this.posicion }`; en `Tile`, `Object.freeze(posicion)` en el constructor.

### Tareas

1. Tests de los criterios.
2. Reescribir rotación y `obtenerDireccionDesde`.
3. Copia y congelado de posiciones; revisar los usos que dependan de compartir la referencia (por ejemplo, comparaciones `===` de posiciones).

### Notas de implementación

- `Direcciones.buscar(x, y)` devuelve la constante con esos valores (o `null`); la rotación y `obtenerDireccionDesde` se apoyan en ella. Rotar algo que no es una dirección válida (por ejemplo `{x: 0, y: 0}`) lanza un error.
- Las constantes de dirección y las posiciones de los tiles están congeladas (`Object.freeze`): modificarlas lanza `TypeError` (los módulos corren en modo estricto).
- Como `obtenerDireccionDesde` ahora devuelve `null`, `PlayerAI` descarta los pasos del camino iguales a su posición y, si no queda ninguno, termina el turno sin moverse. Ver el efecto sobre la especificación 6.

### Fuera de alcance

Unificar los sistemas de coordenadas (`PosicionLocal` / `PosicionGlobal`).

---

## 4. Datos de entidades

### Problema

Archivos: `src/entidades/EntidadFactory.ts`, `src/entidades/EntidadRepository.ts`, `src/assets/entidades.json`, y las comparaciones de nombres en `acciones/Ascender.ts`, `acciones/Descender.ts`, `mapa/cueva/CuevaFactory.ts`, `mapa/cueva/Excavador.ts` y `mapa/dungeon/DungeonFactory.ts`.

- **Flags compartidos**: `crearEntidad` asigna `nuevaEntidad.flags = entidadAClonar.flags`; todas las entidades del mismo tipo comparten el mismo `Set`. Modificar los flags de una cambia los de todas.
- **Stats como texto**: en el JSON hay stats como strings (`"STR": "6"`, `"max": "10"`). Las restas funcionan por coerción de JavaScript, pero una suma concatenaría (`"10" + "1"` → `"101"`).
- **Sin validación**: un error en el JSON (nombre repetido, tipo inválido, componente mal formado) solo aparece cuando se usa la entidad, a veces muy lejos de la causa.
- **Nombres como lógica**: la lógica depende de nombres de entidad: `=== 'upstairs'`, `=== 'downstairs'`, `.includes('floor')` para saber si un tile es piso, y `.replace('wall', 'floor')` para obtener el piso equivalente a una pared. Renombrar una entidad rompe la lógica sin ningún error.
- **Núcleo acoplado a la interfaz**: `EntidadRepository` (núcleo del juego) importa el store del creador de entidades (`vistas/creadorentidades/store`) para obtener la entidad a guardar.
- **Estado de IA con nombre distinto**: el JSON define el estado `searching`, pero `AIComp` lee `infoEstados.seaching` (sin la "r"), así que ese estado nunca se carga y `AIStateFactory` recibe `undefined` (se ve en la consola de los tests: "No se encontró AIState para undefined").
- **Colores que nunca varían**: `EntidadFactory.randomizarColores` usa `RNG.getRandomHasta(0.14)`, que siempre devuelve 0 (`Math.floor` de un número menor que 1). La variación de color del fondo nunca ocurre.

### Requisitos

- **ENT-1**: Cada entidad creada tiene su propio `Set` de flags. Modificarlo no afecta al prototipo ni a otras entidades.
- **ENT-2**: Todos los stats numéricos de una entidad creada son de tipo `number`.
- **ENT-3**: `entidades.json` guarda los stats como números.
- **ENT-4**: Al cargar las entidades se valida cada una: nombre único y no vacío, `tipo` válido de `Tipo`, `renderComp` con `simbolo` y `colorSimbolo`, y stats numéricos (o strings convertibles a número). Una entidad inválida produce un error que indica el nombre de la entidad y el campo.
- **ENT-5**: Ninguna lógica de juego compara nombres de entidad. Las escaleras, los pisos y el piso equivalente a una pared se identifican con datos (flags o campos), no con el nombre.
- **ENT-6**: Cada nombre de `NombreEntidad` (`src/types/types.ts`) existe en el JSON. *(Se verifica con un test.)*
- **ENT-7**: `EntidadRepository.persistirEntidades` recibe la entidad y la lista como parámetros. Ningún archivo fuera de `src/vistas/` importa nada de `src/vistas/`, salvo `MensajeConsola` (o se mueve fuera de `vistas`).
- **ENT-8**: Existe un flag `JUGADOR` en la entidad `player`, que la especificación de turnos usa para identificarlo.
- **ENT-9**: Los nombres de los estados de IA son los mismos en el JSON y en `AIComp` (`searching`). Un estado no implementado en `AIStateFactory` (como `meleeCombat` hoy) produce un único aviso al cargar las entidades, no un `console.error` por cada entidad creada, y la entidad usa su estado `idle` en su lugar. No es un error, para que el juego pueda arrancar mientras haya estados pendientes de implementar.
- **ENT-10**: Las entidades con `colorFondo` reciben un color de fondo variado entre `colorFondo` y `colorSimbolo` (hasta un 14 % hacia `colorSimbolo`), determinado por la semilla.

### Criterios de aceptación

- Crear dos `stone wall`, quitar `OPACO` a una: la otra y el prototipo siguen teniendo `OPACO`.
- Para cada entidad del JSON con `statsComp`, la entidad creada tiene todos sus stats como `number`.
- Un JSON con dos entidades llamadas igual produce un error al cargar con el nombre repetido en el mensaje.
- Un goblin que ataca a otro con `STR` 6 y vida 10 le deja la vida en 4 (número, no string).
- Renombrar `upstairs` en el JSON (y en `NombreEntidad`) no rompe la subida de escaleras.
- `grep -rn "nombreComp.nombre" src/` solo encuentra usos de presentación (mensajes, `toString`, el creador de entidades) y los usos de `"player"` que elimina la especificación de turnos.
- `grep -rn "from '.*vistas" src/ --include=*.ts` fuera de `src/vistas/` solo encuentra `MensajeConsola`.
- Un goblin creado tiene los tres estados de IA cargados (ninguno `undefined`).
- Con una semilla fija, 50 `grass floor` creados no tienen todos el mismo `colorFondo`.

### Diseño propuesto

- `flags = new Set(entidadAClonar.flags)` en `crearEntidad`.
- Función de normalización en `EntidadRepository.obtenerEntidades` que convierte stats y valida; el JSON se corrige una vez.
- Flags nuevos, por ejemplo `JUGADOR`, `SUBIDA`, `BAJADA`, `PISO`, y un campo en las paredes del tipo `pisoEquivalente: "dirt floor"` para la excavación. La forma exacta se decide al implementar.
- El creador de entidades llama a `persistirEntidades(entidadSeleccionada, entidades)` con los datos de su store.

### Tareas

1. Tests de los criterios.
2. Copia de flags y normalización de stats.
3. Validación al cargar.
4. Corregir `entidades.json`.
5. Reemplazar las comparaciones de nombres por flags o campos (excepto `"player"`, que se reemplaza en la especificación de turnos).
6. Desacoplar `EntidadRepository` del store de la interfaz.

### Notas de implementación

- Validación y normalización en `src/entidades/normalizarEntidades.ts` (función pura, la llama `EntidadRepository.obtenerEntidades`). También valida que los flags existan en `FLAGS`, que `pisoEquivalente` sea una entidad existente y que el estado `idle` exista.
- `FLAGS` y `NOMBRES_ENTIDADES` en `src/types/types.ts` son listas en tiempo de ejecución de las que se derivan los tipos `Flag` y `NombreEntidad`.
- Flags nuevos: `PISO` (todos los `* floor`), `SUBIDA`, `BAJADA` y `JUGADOR`. Las paredes tienen `pisoEquivalente` con el nombre del piso en el que se convierten al excavarlas.
- Los estados de IA se listan en `AI-states/estados.ts`, separado de `AIStateFactory` para que la validación no genere un ciclo de imports. Al crear un estado nuevo hay que agregarlo ahí y en `AIStateFactory`.
- Excavar un terreno sin `pisoEquivalente` (un piso) ya no lo recrea. Esto consume menos números aleatorios, así que con la misma semilla las cuevas son distintas a las de antes de esta especificación.
- `persistirEntidades` ya no convierte los flags de las entidades en memoria a arrays; serializa copias.

### Fuera de alcance

Reescribir el creador de entidades, esquema JSON formal.

---

## 5. Sistema de turnos

### Problema

Archivos: `src/utils/event-manager/eventManager.ts`, `src/entidades/acciones/TerminarTurno.ts`, `src/entidades/acciones/Avanzar.ts`, `src/vistas/gamescreen/controllers/PlayerViewController.ts`, `src/vistas/gamescreen/GameScreenVC.tsx`.

- **Entidades que se pierden**: `EventManager.avanzar()` saca la entidad de la cola, y solo vuelve a entrar si su acción llama a `terminarTurno`. `Avanzar` no hace nada si el destino es `INTRANSITABLE`, así que un goblin con `RandomWalkAI` que intenta caminar hacia una pared sale de la cola para siempre.
- **Una entidad por acción del jugador**: después de que actúa cualquier entidad que no es el jugador, `setEsperandoAccionDelPlayer(nombre !== "player")` deja la bandera en `true`, y el `EventManager` se detiene hasta que el jugador actúe. Las entidades no actúan según su `proximoTurno`.
- **El teclado ignora la cola**: `PlayerViewController` ejecuta acciones del jugador en cualquier momento, sin que sea su turno. `terminarTurno` lo vuelve a agregar a la cola aunque ya esté en ella, así que puede quedar duplicado.
- **Jugador identificado por nombre**: se compara `nombreComp.nombre === "player"` en tres lugares.
- **Entidades muertas en la cola**: `Morir` marca `estaActivo = false` pero la entidad queda en la cola hasta que le toca.
- **Listener de teclado sin limpiar**: `GameScreenVC` agrega el listener de `keypress` en cada render y nunca lo quita, así que sigue activo al salir de la pantalla de juego.

### Requisitos

- **TURNO-1**: Las entidades deben actuar en orden creciente de `proximoTurno`. A igual `proximoTurno`, el orden debe ser estable (la primera en entrar actúa primero).
- **TURNO-2**: Toda acción debe informar si consumió el turno. Si no lo consumió (por ejemplo, caminar contra una pared), la entidad no pierde su turno y no sale de la cola.
- **TURNO-3**: Una entidad de IA cuya acción no consume el turno no debe bloquear el juego: si en un mismo turno no logra una acción válida tras un número limitado de intentos, debe esperar (consumir el turno sin hacer nada).
- **TURNO-4**: Cuando le toca al jugador, el `EventManager` debe detenerse hasta que el jugador realice una acción que consuma el turno, ya sea por teclado o siguiendo un camino.
- **TURNO-5**: El jugador solo puede actuar cuando es su turno. El input de teclado recibido cuando no es su turno se ignora.
- **TURNO-6**: Una entidad nunca debe estar más de una vez en la cola.
- **TURNO-7**: Solo el `EventManager` agrega entidades a la cola durante el juego (además de la creación de entidades nuevas).
- **TURNO-8**: El jugador se identifica con el flag `JUGADOR` (especificación 4), sin comparar su nombre.
- **TURNO-9**: Una entidad que muere sale de la cola y no vuelve a actuar.
- **TURNO-10**: El tiempo del juego (`Tiempo`) avanza según el `proximoTurno` de la entidad que actúa, no sumando el costo de cada acción por separado. Así, con muchas entidades, el reloj no avanza más rápido.
- **TURNO-11**: El listener de teclado se agrega al montar la pantalla de juego y se quita al salir de ella.

### Criterios de aceptación

- Con dos goblins con `proximoTurno` 0 y 500 y el jugador con 1000, el orden de actuación es goblin A, goblin B, jugador.
- Un goblin rodeado de paredes por los 8 lados sigue en la cola después de 100 llamadas a `avanzar()`.
- Con el jugador y 3 goblins, tras una acción del jugador, cada goblin cuyo `proximoTurno` sea menor que el próximo turno del jugador actúa antes de que el `EventManager` vuelva a esperar al jugador.
- Una tecla de movimiento pulsada mientras actúan otras entidades no mueve al jugador.
- Después de que el jugador camina 10 pasos con el teclado, aparece exactamente una vez en la cola.
- Un goblin muerto no aparece en la cola.
- Después de 10 turnos del jugador con 20 goblins vivos, `Tiempo` avanzó aproximadamente 10 segundos (no 200).
- Al volver al menú principal, pulsar teclas de movimiento no mueve al jugador *(manual)*.

### Diseño propuesto

- Las acciones devuelven `boolean` (`true` si consumieron el turno). `bump`, `avanzar`, `atacar`, `ascender` y `descender` dejan de llamar a `terminarTurno`.
- `EventManager.avanzar()`:
  1. Si espera al jugador, no hace nada.
  2. Toma la primera entidad sin quitarla. Si es el jugador y no tiene camino, pasa a esperar al jugador.
  3. Ejecuta la acción de su estado de IA. Si consumió el turno, actualiza `proximoTurno` y la reubica en la cola (inserción ordenada en vez de `sort` completo).
- `PlayerViewController` no llama a las acciones directamente: pide al `EventManager` ejecutar una acción del jugador (por ejemplo `EventManager.accionDelJugador(() => Acciones.bump(player, NORTE))`), que la rechaza si no es el turno del jugador.
- `Morir` llama a `EventManager.quitar(entidad)`.
- Es posible procesar varias entidades por frame (hasta que le toque al jugador) en lugar de una, para que el mundo no avance más lento con muchas entidades.
- En `GameScreenVC`, registrar el listener dentro de un `useEffect` que devuelva la función que lo quita.
- Con la semilla de la especificación 2, los tests de goblins con `RandomWalkAI` son deterministas.

### Tareas

1. Tests de los criterios con un mapa mínimo (mockear `Mapa`, crear tiles a mano o usar un mapa generado con semilla fija).
2. Cambiar la firma de las acciones a `boolean`.
3. Reescribir `EventManager` (cola, turno del jugador, quitar).
4. Adaptar `PlayerViewController`, `TerminarTurno` y `Morir`.
5. Reemplazar las comparaciones con `"player"` por el flag `JUGADOR`.
6. Mover el listener de teclado a un `useEffect` con limpieza.

### Notas de implementación

- `TerminarTurno` se reemplazó por `Acciones.esperar`, que no hace nada y consume el turno. El costo de la acción (entre 900 y 1100 ms, como antes) lo cobra el `EventManager` al reprogramar a la entidad.
- La espera del jugador ya no es una bandera: el `EventManager` espera cuando el primero de la cola es el jugador (flag `JUGADOR`) y no tiene camino. `EventManager.esTurnoDelJugador()` lo informa.
- `avanzar()` procesa entidades hasta que le toca al jugador, con un tope de 500 acciones por llamada (`MAX_ACCIONES_POR_AVANZAR`) para no colgarse si no hay jugador. Si el jugador sigue un camino, da un solo paso por llamada, para que el movimiento se vea.
- Una IA reintenta hasta 10 veces (`MAX_INTENTOS`) una acción que no consume el turno; después espera.
- `agregar` sube el `proximoTurno` de una entidad nueva al turno actual, para que no actúe muchas veces seguidas.
- Una acción por teclado cancela el camino que el jugador estuviera siguiendo.
- Se quitó el límite de 32 ms entre teclas de `PlayerViewController`: ahora lo pone el sistema de turnos.
- `MainScreen` reinicia el `EventManager` y el `Mapa` al empezar una partida, para que no queden entidades de la anterior en la cola.
- Parte de ASTAR-7 ya está hecha: si el siguiente paso es intransitable, `PlayerAI` descarta el camino y no consume el turno. Si el paso está ocupado por un actor, todavía lo ataca.

### Fuera de alcance

Nuevos estados de IA (`meleeCombat`, `searching`), velocidades distintas por entidad.

---

## 6. Búsqueda de caminos (A*)

### Problema

Archivos: `src/utils/path-finding/AStar.ts`, `src/entidades/AI-states/PlayerAI.ts`, `src/vistas/gamescreen/GameScreenVC.tsx` (`onClick`).

- **Bucle infinito**: el mundo es infinito y los chunks se generan al pedirlos. Si el destino es inalcanzable, A* nunca se queda sin nodos por revisar y genera chunks sin fin: el juego se cuelga.
- **El camino incluye el origen**: `reconstructPath` incluye la posición inicial. Antes de la especificación 3, `PlayerAI` tomaba ese primer paso, `obtenerDireccionDesde` devolvía `{x: 0, y: 0}` y el jugador se atacaba a sí mismo. Desde la especificación 3, `PlayerAI` descarta los pasos iguales a su posición (y espera un turno si el camino solo contenía su propio tile), así que el síntoma desapareció, pero `aStar` sigue devolviendo el origen.
- **Caminos no óptimos**: la heurística es Manhattan, pero las diagonales cuestan 1, así que la heurística sobrestima y A* puede devolver caminos más largos que el mínimo.
- **Sin control de nulos**: `onClick` hace `path.map` sin comprobar si `aStar` devolvió `null`.
- **Ignora el nivel**: la clave de los nodos es `x,y` sin `z`, y el `FIXME` de la línea de `Mapa.obtenerTile` menciona posiciones con `NaN`.
- **Ineficiente**: `MinHeap.has` recorre todo el heap.
- **Caminos obsoletos**: si aparece un obstáculo en el camino (por ejemplo, un goblin), el jugador lo ataca en vez de recalcular.

### Requisitos

- **ASTAR-1**: `aStar` debe terminar siempre. Debe abandonar la búsqueda y devolver `null` si revisa más de un número máximo de nodos (configurable, por defecto suficiente para cruzar la pantalla con desvíos, por ejemplo 2000).
- **ASTAR-2**: El camino devuelto no incluye la posición inicial: el primer elemento es el primer paso.
- **ASTAR-3**: El camino devuelto debe ser de longitud mínima con movimiento en 8 direcciones de costo 1 (heurística de Chebyshev).
- **ASTAR-4**: El camino solo atraviesa tiles sin el flag `INTRANSITABLE` y se mantiene en el mismo nivel (`z`) que el origen.
- **ASTAR-5**: Si el destino es el propio origen o es `INTRANSITABLE`, `aStar` devuelve `null` sin buscar.
- **ASTAR-6**: Al hacer clic en un tile sin camino posible no pasa nada (ni error, ni cuelgue, ni movimiento).
- **ASTAR-7**: Si el siguiente paso del camino del jugador está ocupado por un actor o es intransitable, el jugador no lo ataca: se descarta el camino y el jugador vuelve a esperar input (sin perder el turno).
- **ASTAR-8**: Al recibir daño o ver un enemigo nuevo, el jugador deja de seguir el camino. *(Opcional, se puede posponer.)*

### Criterios de aceptación

- En un área abierta, el camino entre (0,0) y (5,3) tiene 5 pasos.
- El camino entre dos puntos separados por una pared con un hueco pasa por el hueco.
- Con el destino encerrado por paredes, `aStar` devuelve `null` y la cantidad de chunks generados está acotada.
- El primer elemento del camino es adyacente al origen, no el origen.
- Hacer clic en un tile alejado mueve al jugador sin perder vida *(manual)*.
- Hacer clic en una pared o en un tile encerrado no cuelga el juego *(manual)*.

### Diseño propuesto

- Contador de nodos expandidos con límite.
- Mapa auxiliar `clave → índice en el heap`, o permitir duplicados en el heap ignorando los nodos ya cerrados, para quitar el `has` lineal.
- Claves de nodo con `x,y,z`.
- `PlayerAI` comprueba el siguiente paso antes de ejecutar `bump`, y devuelve `false` (turno no consumido, según la especificación 5) si descarta el camino.

### Tareas

1. Tests de los criterios con un mapa controlado (mockear `Mapa.obtenerTile`, fijar el terreno de un área o usar una semilla fija).
2. Límite de nodos, heurística, exclusión del origen, `z` en las claves.
3. Manejo de `null` en `onClick` y validación del paso en `PlayerAI`.
4. Investigar y resolver el `FIXME` de posiciones con `NaN`.

### Notas de implementación

- `aStar(origen, destino, maxNodos = 2000)`: el tercer parámetro es el límite de nodos (`MAX_NODOS_POR_DEFECTO`). Los vecinos se calculan en coordenadas globales con `Direcciones.TODAS` (las 8 direcciones), sin pasar por `Mapa.obtenerTilesAdyacentes`.
- El heap admite duplicados y los nodos ya cerrados se saltean al extraerlos; se eliminó `has`.
- `FIXME` del `NaN`: no se pudo reproducir. Con la implementación nueva, un test cruza chunks en coordenadas negativas sin problemas, y `aStar` lanza un error que muestra la posición si recibe coordenadas que no son números finitos, para encontrar el origen si vuelve a pasar.
- El clic pasó a `PlayerViewController.resolverClick(tile)`, que toma al jugador del store (antes usaba el del primer render) y no hace nada si no hay camino.
- `PlayerAI` descarta el camino sin consumir el turno si el siguiente paso no es adyacente, tiene un actor o es intransitable.
- ASTAR-8 (dejar de seguir el camino al recibir daño o ver un enemigo) queda pendiente.

### Fuera de alcance

Caminos entre niveles (usando escaleras), costos de terreno distintos.

---

## 7. Rendimiento del FOV y el dibujado

### Problema

Archivos: `src/entidades/componentes/VisionComp.ts`, `src/utils/FOV/FOV.ts`, `src/vistas/gamescreen/GameScreenVC.tsx`.

- `tilesVisibles` es un array. En cada frame `dibujarTiles` hace `tilesVisibles.includes(tile)` por cada tile de la pantalla: con una pantalla de unos 1.400 tiles y un FOV de radio 19 (unos 1.100 tiles visibles), son más de un millón de comparaciones por frame.
- `calcularFOV` también usa `includes` antes de cada `push`.
- `dibujarTiles` redibuja todos los tiles en cada frame aunque nada haya cambiado.

### Requisitos

- **REND-1**: Comprobar si un tile es visible debe ser una operación de tiempo constante.
- **REND-2**: `calcularFOV` no debe tener costo cuadrático en la cantidad de tiles visibles.
- **REND-3**: El conjunto de tiles visibles calculado no cambia respecto del algoritmo actual (mismo resultado, más rápido).
- **REND-4**: *(Opcional)* Solo se redibuja la pantalla si cambió algo (el jugador se movió, cambió algún tile visible, avanzó el tiempo).

### Criterios de aceptación

- Test que compara el FOV de una posición fija, en un mapa generado con semilla fija, con el resultado guardado del algoritmo actual (capturarlo antes del cambio).
- `calcularFOV` con rango 19 en un área abierta tarda menos que antes (medir antes y después con el mismo test).
- El juego se ve igual que antes *(manual)*.

### Diseño propuesto

- `tilesVisibles: Set<Tile>`.
- `dibujarTiles` usa `tilesVisibles.has(tile)`.

### Tareas

1. Capturar el resultado actual del FOV en un test.
2. Cambiar a `Set` en `VisionComp`, `FOV` y `GameScreenVC`.
3. *(Opcional)* Redibujado solo cuando cambia algo.

### Notas de implementación

- El resultado del algoritmo original quedó en snapshots (`tests/utils/FOV/__snapshots__/`), generados antes del cambio: grillas ASCII del FOV en la superficie y en la cueva, con rango 19 y 9.
- Mediciones en jest (área abierta, rango 19, 1.521 tiles visibles):
  - `calcularFOV`: 0,59 ms antes, 0,35 ms después.
  - Comprobar la visibilidad de los 1.452 tiles de una pantalla: 0,28 ms con el array, 0,02 ms con el `Set`.
- REND-4 está hecho:
  - `Tile.version` aumenta con cada setter de `Tile`.
  - `DetectorDeCambios` compara esa versión, la referencia de `tilesVisibles`, la posición del jugador y la luz. Si nada cambió, `dibujarTiles` no recorre la pantalla.
  - Generar chunks nuevos también aumenta la versión, así que después de entrar en una zona nueva puede haber un redibujado extra.
- Arreglos encontrados en la revisión:
  - `Ascender` y `Descender` no recalculaban el FOV: la pantalla quedaba negra hasta moverse.
  - El FOV inicial se calculaba antes de ubicar al jugador. Ahora lo calcula `crearMundoInicial`.
  - El game loop usaba el jugador del primer render. Ahora lo lee del store en cada frame.

### Fuera de alcance

Cambiar el algoritmo de FOV, fuentes de luz.

---

## 8. Consola de mensajes

### Problema

Archivo: `src/store/store.ts`.

`agregarMensajeALaConsola` muta el estado (`state.mensajesConsola = [...]`) y no devuelve nada desde `set`. Funciona solo por un detalle de implementación de Zustand: si cambia ese detalle, o al actualizar Zustand, los mensajes dejan de aparecer.

### Requisitos

- **CONS-1**: `agregarMensajeALaConsola` devuelve el nuevo estado desde `set` sin mutar el anterior.
- **CONS-2**: El mensaje nuevo queda primero en `mensajesConsola`.

### Criterios de aceptación

- Después de agregar un mensaje, el array `mensajesConsola` del estado anterior no cambió y el nuevo array tiene el mensaje en la posición 0.
- Al matar a un goblin aparece el mensaje en la consola *(manual)*.

### Diseño propuesto

`set((state) => ({ mensajesConsola: [nuevoMensaje, ...state.mensajesConsola] }))`.

### Notas de implementación

- Tests en `tests/store/store.test.ts`. Antes del cambio fallaba el de CONS-1: Zustand 3 hace `Object.assign({}, state, undefined)`, así que el estado anterior quedaba con el array nuevo. CONS-2 ya se cumplía.
- El criterio manual tiene además una versión automática en `tests/entidades/acciones/Acciones.test.ts`: al matar a un goblin, el mensaje de muerte queda primero en la consola.
- Los mensajes no se borran al empezar una partida nueva. Queda pendiente, junto con el límite de mensajes.

### Fuera de alcance

Límite de mensajes guardados, actualizar Zustand.

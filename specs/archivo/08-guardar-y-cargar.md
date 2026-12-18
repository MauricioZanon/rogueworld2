# Especificación: guardar y cargar partida

Punto 8 de la hoja de ruta (`../hoja-de-ruta.md`). La partida se guarda al salir y cada tanto mientras se juega, y se continúa desde el menú. El mundo no se guarda entero: la semilla lo regenera, y solo se guardan las diferencias de los chunks modificados.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | El estado de la partida | Hecho | — |
| 2 | Dónde se guarda | Hecho | — |
| 3 | Modos, menú y autoguardado | Hecho | 1, 2 |

### Decisiones de diseño (diciembre 2026)

- **Permadeath con modo explorador**: al empezar una partida se elige el modo. En el **normal**, morir borra la partida guardada. En el **explorador**, morir no la borra, y se puede volver a cargar el último guardado. El modo se guarda con la partida y no se cambia después.
- **Una sola partida guardada**: "Continuar" la carga, y empezar una nueva la reemplaza (con una confirmación si ya había una).
- **Cuándo se guarda**: al empezar la partida, al volver al menú, al cerrar la ventana y con el autoguardado: cuando el jugador cambia de nivel y cada `AUTOGUARDADO_CADA_MS` (2 minutos) de tiempo real. Solo se autoguarda en el turno del jugador, sin camino ni actividad en curso, y sin ninguna ventana abierta. No hay un botón "Guardar": en el modo normal permitiría volver atrás.
- **Del mundo, solo las diferencias**: un chunk se regenera igual desde la semilla (el terreno solo depende de la semilla y de las coordenadas), así que de cada chunk modificado se guardan solo los tiles que difieren de lo que genera la semilla: el terreno, la feature y los items. Lo que arman las fábricas del mundo inicial (la cueva, el dungeon, el cementerio) son diferencias como cualquier otra: al cargar no se vuelve a llamar a `crearMundoInicial`.
- **Los chunks no se descargan de memoria todavía.** El formato de un chunk guardado (sus diferencias) es el que va a usar la descarga: un chunk lejano sin diferencias se descarta y se regenera; uno con diferencias se guarda y se recarga. Se hace cuando el mundo crezca (biomas, punto 29).
- **Cargar sigue exactamente donde se guardó**: con la misma semilla, el mismo estado del `RNG`, la misma cola (y los mismos dormidos, en el mismo orden) y el mismo reloj, jugar después de cargar da el mismo resultado que jugar sin haber guardado. Es lo que verifica el test principal.
- **El guardado pasa por el proceso principal de Electron**: el renderer no tiene Node. Un `preload` expone una API mínima (leer, escribir, borrar) y el proceso principal escribe un archivo JSON en la carpeta de datos del usuario. Las opciones (teclas, tamaño del texto) siguen en `localStorage`, separadas de la partida.
- **Versión del formato**: el guardado lleva `version`. Lo guardado con otra versión o con un formato inválido no se carga: el menú dice por qué y empezar una partida nueva lo reemplaza. Migrar guardados viejos queda para cuando haga falta (hoy no hay jugadores con partidas que conservar).

### Por qué este orden

1. **El estado**: capturar y restaurar la partida en memoria, sin archivos. Es lo que tiene que ser exacto.
2. **Dónde se guarda**: Electron, independiente del juego.
3. **Modos, menú y autoguardado**: lo que ve el jugador, con lo anterior.

---

## 1. El estado de la partida

### Problema

Archivos: `src/entidades/serializacion.ts`, `src/mapa/Mapa.ts`, `src/mapa/Chunk.ts`, `src/mapa/Tile.ts`, `src/mapa/builder/ChunkFactory.ts`, `src/utils/RNG/RNG.ts`, `src/utils/tiempo/Tiempo.ts`, `src/utils/event-manager/eventManager.ts`, `src/entidades/contadorDeInstancias.ts`.

`serializar` guarda un actor, pero no hay forma de guardar el resto: los chunks modificados, los items del piso, el reloj, la cola de turnos ni el estado del `RNG` (el generador es una clausura sin acceso a su estado).

### Requisitos

- **EST-1**: `capturarPartida()` devuelve la partida como datos planos (JSON): `version`, `modo`, la semilla y el estado del `RNG`, el tiempo transcurrido del reloj, el turno actual del `EventManager`, el siguiente id de instancia, los actores (`EventManager.obtenerActores()`, con `serializar`, en ese orden: los activos en el orden de la cola y después los dormidos, por chunk) y los chunks modificados.
- **EST-2**: Un chunk guardado tiene su posición y la lista de sus tiles que difieren de lo que genera la semilla: su posición en el chunk y, solo lo que difiere, el `terreno` (id), la `feature` (id, o `null` si la generada se quitó) y los `items` (como en el inventario: definición, id de instancia y cantidad si es más de 1). Un chunk sin diferencias no se guarda. Los actores no van en los chunks: van en los actores, con su posición.
- **EST-3**: Solo se comparan los chunks que cambiaron desde que se generaron: los setters de `terreno` y `feature` y los cambios de items marcan su chunk como modificado (mover actores no). Generar un chunk no lo marca. La comparación usa lo que genera la semilla para cada tile (`contenidoNatural`), sin crear tiles ni consumir números aleatorios.
- **EST-4**: `restaurarPartida(datos)` reemplaza la partida en curso por la guardada: reinicia el `EventManager`, el `Mapa`, el reloj y el contador; fija la semilla; aplica las diferencias de cada chunk sobre el chunk generado; reconstruye los actores (`deserializar`) y los pone en sus tiles; arma la cola (`EventManager.restaurar`) y fija el reloj, el contador y el estado del `RNG`. Devuelve el jugador.
- **EST-5**: `EventManager.restaurar(actores, turnoActual)` arma la cola sin ponerse al día ni cambiar ningún `proximoTurno`: los que están cerca del jugador van a la cola en el orden recibido y los demás, a los dormidos de su chunk, también en orden. Así la cola y los dormidos quedan como estaban al guardar.
- **EST-6**: Cargar y seguir jugando da el mismo resultado que seguir jugando sin haber guardado: los mismos actores (con su estado), los mismos chunks, el mismo reloj y la misma secuencia del `RNG`.
- **EST-7**: Antes de cambiar nada, `restaurarPartida` valida el formato (zod, con `version`). Si los datos no sirven (otra versión, un campo inválido, una definición que ya no existe, un terreno que no es terreno), lanza un error que dice qué falla (con el id del actor o la posición del tile) y la partida en curso queda reiniciada (vacía), no a medio cargar.
- **EST-8**: Lo que se recalcula no se guarda: el FOV del jugador (`restaurarPartida` lo calcula), la vigilancia del camino y de la actividad (se vuelve a tomar en el próximo turno), los dormidos (se deducen de la posición).

### Criterios de aceptación

- Con una semilla, el mundo inicial y el jugador en la cueva, se juegan 30 turnos, se guarda (`JSON.stringify`) y se juegan 30 más. Después se reinicia todo (otra semilla), se carga lo guardado y se juegan los mismos 30 turnos: los actores serializados, los chunks capturados, la hora y el próximo número del `RNG` son iguales en los dos casos.
- Un tile excavado, una puerta abierta, una feature puesta y una pila de items en el piso se conservan al guardar y cargar; un tile sin cambios no aparece en el guardado.
- Un chunk generado sin cambios (por el FOV) no se guarda; uno al que solo entró y salió un actor, tampoco. Uno con un tile que se cambió y se volvió a dejar como estaba no tiene tiles guardados y tampoco se guarda.
- Generar un chunk no lo marca como modificado; cambiarle el terreno, la feature o los items a un tile, sí.
- `EventManager.restaurar` con un goblin cercano y otro lejano: el cercano queda en la cola y el lejano dormido, los dos con su `proximoTurno`; al acercarse el jugador, el dormido se pone al día con el tiempo que pasó desde su turno.
- `RNG`: después de restaurar el estado guardado, la secuencia sigue igual que si no se hubiera guardado.
- El reloj, el turno actual y el contador de instancias quedan como al guardar (un item creado después de cargar no repite un id).
- Un guardado con otra versión, con un actor de una definición inexistente o con un tile cuyo terreno no es un terreno lanza un error que lo nombra, y deja la partida vacía.

### Diseño propuesto

- `ChunkFactory.contenidoNatural(posicion)`: el terreno (y la feature, hoy ninguna) que genera la semilla para un tile; `crearChunk` lo usa.
- `Chunk.modificado` (solo lectura) y `marcarModificado()`; el `Chunk` se presenta a sus tiles al crearse (`tile.chunk`), y los setters de `terreno`, `feature`, `agregarItem` y `quitarItem` lo marcan.
- `src/mapa/serializacionMapa.ts`: `serializarChunks()` y `restaurarChunks(datos)`. `Mapa.obtenerChunksGenerados` ya existe.
- `RNG.obtenerEstado()` / `RNG.restaurarEstado({ semilla, estado })`: el generador pasa a guardar su estado en un objeto.
- `Tiempo.obtenerTranscurrido()` / `Tiempo.fijarTranscurrido(ms)`, desde la fecha inicial.
- `ContadorDeInstancias.obtenerSiguiente()` / `fijarSiguiente(n)`.
- `src/utils/partida/guardado.ts`: `VERSION_DEL_GUARDADO`, el tipo `PartidaGuardada` y su esquema, `capturarPartida()` y `restaurarPartida(datos)`.

---

## 2. Dónde se guarda

### Problema

Archivos: `electron/main.ts`, `webpack/electron.webpack.js`.

El renderer corre sin Node (`nodeIntegration: false`, `contextIsolation: true`): no puede escribir archivos.

### Requisitos

- **ALM-1**: El proceso principal guarda la partida en `partida.json`, en la carpeta de datos del usuario (`app.getPath('userData')`). Escribe primero un archivo temporal y después lo renombra: si la app se cierra a mitad de la escritura, queda el guardado anterior entero.
- **ALM-2**: Un `preload` (`electron/preload.ts`, con `contextBridge`) expone `window.rogueworld.partida` con `leer()` (el texto, o `null` si no hay), `escribir(texto)`, `borrar()` y `escribirAlCerrar(texto)`, sincrónica, para guardar mientras se cierra la ventana. Y `window.rogueworld.salir()`.
- **ALM-3**: El juego usa la partida guardada a través de un `AlmacenDePartida` (`utils/partida/almacen.ts`): el de Electron si existe `window.rogueworld`, y si no (el juego abierto en un navegador, los tests), uno en `localStorage`. Los tests pueden usar uno en memoria (`usarAlmacen`).

### Criterios de aceptación

- `archivoDePartida` (las funciones del proceso principal, sobre una carpeta temporal): leer sin partida devuelve `null`; escribir y leer devuelve lo escrito; escribir otra vez reemplaza; borrar deja `null`; borrar sin partida no falla; no queda el archivo temporal.
- El almacén en `localStorage` hace lo mismo.
- `npm run empaquetar` compila el `preload` junto con el proceso principal.

### Diseño propuesto

- `electron/archivoDePartida.ts`: `leerPartida(carpeta)`, `escribirPartida(carpeta, texto)`, `borrarPartida(carpeta)`, con `fs` sincrónico (es poco y en el proceso principal).
- `electron/main.ts`: `ipcMain.handle` para leer, escribir y borrar, `ipcMain.on` sincrónico para escribir al cerrar, y `preload` en el `BrowserWindow`.
- `webpack/electron.webpack.js`: dos entradas (`main` y `preload`).

---

## 3. Modos, menú y autoguardado

### Problema

Archivos: `src/vistas/menuprincipal/MainScreen.tsx`, `src/utils/partida/nuevaPartida.ts`, `src/vistas/gamescreen/GameScreenVC.tsx`, `src/vistas/gamescreen/components/CapaDeVentanas.tsx`, `src/vistas/gamescreen/components/SideBarVC.tsx`.

El menú tiene un botón "Load game" que no hace nada, y volver al menú pierde la partida ("Todavía no se puede guardar: se pierde").

### Requisitos

- **PART-1**: El menú principal es una `ListaDeOpciones` (clic, letra, flechas y Enter): "Continuar" (la primera, si hay una partida guardada), "Nueva partida" y "Salir". Si la partida guardada no se puede cargar, "Continuar" está deshabilitada con el motivo.
- **PART-2**: "Nueva partida" pregunta el modo, con su explicación: normal ("si mueres, la partida se borra") o explorador ("si mueres, puedes volver al último guardado"). Si ya hay una partida guardada, antes confirma que se va a reemplazar. Escape vuelve al menú.
- **PART-3**: Empezar una partida la guarda en el acto (reemplaza la anterior). "Continuar" la carga y abre la pantalla de juego; si falla, el menú dice por qué y "Continuar" queda deshabilitada.
- **PART-4**: Escape en el juego (sin ningún modo ni actividad) pregunta "¿Guardar la partida y volver al menú?"; sí guarda y vuelve. Cerrar la ventana también guarda (`escribirAlCerrar`).
- **PART-5**: Autoguardado: en el turno del jugador (sin camino ni actividad en curso, sin ninguna ventana abierta), se guarda si el jugador cambió de nivel desde el último guardado o si pasaron `AUTOGUARDADO_CADA_MS` de tiempo real. No se guarda mientras otra escritura está en curso.
- **PART-6**: Al morir el jugador, en el modo normal se borra la partida guardada, y en ningún modo se vuelve a guardar (ni al volver al menú ni al cerrar). En el explorador, el sidebar ofrece "Cargar el último guardado" junto a "Volver al menú".
- **PART-7**: El sidebar muestra el modo explorador (en el normal, nada), y el modo queda en el store (`modoDePartida`).

### Criterios de aceptación

- Sin partida guardada, el menú tiene "Nueva partida" y "Salir"; con una, "Continuar" es la primera; con una inválida, "Continuar" está deshabilitada con el motivo.
- "Nueva partida" sin partida guardada pregunta el modo; con una, primero confirma el reemplazo (No vuelve al menú). Elegir el explorador empieza una partida en ese modo y la guarda.
- "Continuar" carga la partida guardada: el jugador está donde estaba.
- Escape → Sí guarda y vuelve al menú; No sigue jugando.
- El autoguardado guarda al cambiar de nivel y después de `AUTOGUARDADO_CADA_MS`, y no con una ventana abierta, con un camino en curso ni con la partida terminada.
- Morir en el modo normal borra la partida guardada; en el explorador la conserva, y "Cargar el último guardado" vuelve al estado guardado.
- Cerrar la ventana (`beforeunload`) guarda la partida en curso, y no guarda una partida terminada.

### Diseño propuesto

- `src/utils/partida/Partida.ts`: el modo (`ModoDePartida`), `guardar()`, `cargarGuardada()`, `hayGuardada()` (lee y valida), `borrarGuardada()`, `autoguardarSiHaceFalta(ahora)`, `alTerminar()` (borra en el modo normal; la llama el game loop una vez cuando la partida termina) y `guardarAlCerrar()` (registra el `beforeunload` mientras la pantalla de juego está montada).
- `comenzarNuevaPartida(modo)` y `cargarPartida(datos)` comparten el reinicio de la vista (`reiniciarVista`: consola, mirada, ventana, tooltip).
- El menú pasa a ser un componente de función con un paso (`menu`, `confirmarReemplazo`, `elegirModo`).

### Mediciones

Diciembre 2026, en jest, con el mundo inicial recién creado:

| Medición | Valor |
|---|---|
| Tamaño del guardado | ≈ 170 KB |
| Chunks guardados / generados | 26 / 34 (2418 tiles con diferencias: la cueva, el dungeon, el cementerio y la cripta) |
| Actores | 37, ≈ 69 KB (la memoria del FOV del jugador, ≈ 60 KB) |
| Guardar (capturar y `JSON.stringify`) | ≈ 80 ms |
| Cargar (`JSON.parse` y restaurar) | ≈ 165 ms |

La memoria del FOV del jugador ocupa ≈ 50 bytes por tile recordado, así que crece con lo explorado (10.000 tiles, ≈ 500 KB). Si el guardado empieza a pesar o a tardar, es lo primero que conviene achicar (por chunk, un texto con un símbolo por tile).

En la app empaquetada (probado a mano): el preload expone la API, empezar una partida escribe `partida.json` en la carpeta de datos del usuario, Escape → Sí y cerrar la ventana guardan la posición del jugador, y "Continuar" la recupera.

### Fuera de alcance

Descargar chunks de memoria (ver Decisiones); varias partidas guardadas; migrar guardados de otra versión; guardar la consola; impedir que se copie el archivo para volver atrás en el modo normal; achicar el formato de la memoria del FOV (hoy una posición por tile recordado: si pesa, se guarda por chunk).

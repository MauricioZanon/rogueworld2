# Revisión: posibles bugs y mejoras

Revisión completa del código (diciembre 2026), hecha después de las especificaciones 1 a 8 de `mejoras-tecnicas.md`.

- **Confirmado**: reproducido con un test descartable (no quedó en el repo) o con un cálculo concreto.
- **Probable**: se deduce del código, pero no se reprodujo.

Las rutas apuntan a `src/` salvo que se indique otra cosa.

**Cerrada** (diciembre 2026): todos los bugs están arreglados. De las mejoras, las que eran un sistema nuevo y no un arreglo (descargar chunks, `BitmapText`, `resizeTo`, teclas alternativas, combate con stats, costo de las acciones por `DEX`) pasaron a la hoja de ruta (`specs/hoja-de-ruta.md`), y cada una lo indica con el punto correspondiente.

## Resumen

| # | Problema | Tipo | Gravedad | Estado |
|---|---|---|---|---|
| B1 | Dos actores en el mismo tile: actores "fantasma" | Bug | Alta | **Arreglado** |
| B2 | Un fantasma que se mueve saca al jugador del mapa | Bug | Alta | **Arreglado** |
| B3 | Si el jugador muere, el juego sigue sin él a 500 acciones por frame | Bug | Alta | **Arreglado** |
| B4 | La consola muestra mensajes repetidos o viejos | Bug | Media | **Arreglado** |
| B5 | El jugador puede aparecer dentro de una pared | Bug | Media | **Arreglado** |
| B6 | `modificarTx` / `modificarTy` fallan con desbordes negativos de más de un chunk | Bug | Media | **Arreglado** |
| B7 | La vida del sidebar no se actualiza si el jugador no se mueve | Bug | Media | **Arreglado** |
| B8 | La consola muestra muertes que el jugador no ve | Bug | Baja | **Arreglado** |
| B9 | Una partida nueva no reinicia el reloj ni la consola | Bug | Baja | **Arreglado** |
| B10 | `Espacio` construye una pared bajo el jugador (código de debug) | Bug | Baja | **Arreglado** |
| B11 | Volver a la pantalla de juego deja el canvas sin montar | Bug latente | Baja | **Arreglado** |
| B12 | `enterState` / `exitState` lanzan error | Bug latente | Baja | **Arreglado** |
| B13 | Detalles de generación (`CuevaFactory`, `DungeonFactory`) | Bug menor | Baja | **Arreglado** |

Las mejoras están después de los bugs, agrupadas por tema.

---

## Bugs

### B1. Dos actores en el mismo tile: actores "fantasma"

**Dónde**:
- `mapa/Tile.ts`, setter de `actor`;
- `mapa/cueva/CuevaFactory.ts`, `crearActores`;
- `entidades/acciones/Ascender.ts` y `Descender.ts`.

**Qué pasa**:
- El setter de `actor` reemplaza sin avisar al actor que ya estaba en el tile. El actor reemplazado sigue en la cola del `EventManager` y sigue actuando, pero no está en el mapa: es un fantasma.
- `crearActores` elige 20 tiles al azar con reposición, así que puede elegir dos veces el mismo tile.
- **Confirmado**: en 10 de 30 semillas, `crearMundoInicial` deja goblins en la cola que no están en ningún tile.
- Las escaleras tienen el mismo problema. `Ascender` y `Descender` no revisan si el tile de destino está ocupado; si hay un goblin parado en la escalera, el jugador lo pisa.
- Las escaleras tampoco revisan si el destino es transitable.

**Arreglo sugerido**:
- Que el setter de `actor` lance un error si el tile ya tiene otro actor. Así cualquier caso nuevo se detecta enseguida en los tests.
- `crearActores`: elegir sin reposición (mezclar `tilesArray` y tomar los primeros 20) o saltear los tiles ocupados.
- Escaleras: si el destino está ocupado, no moverse (devolver `false`) o atacar.

**Arreglado**:
- El setter de `actor` lanza un error si el tile tiene otro actor. `Tile.estaLibre()` dice si un actor puede entrar.
- `crearActores` elige sin reposición entre tiles libres, y crea cada goblin recién cuando ya tiene tile.
- `Ascender` y `Descender` delegan en `Acciones.avanzar`: si el otro extremo está ocupado o es intransitable, no se mueven ni consumen el turno.
- Tests en `tests/mapa/Tile.test.ts`, `tests/entidades/acciones/Acciones.test.ts` y `tests/mapa/GeneracionMundo.test.ts` (30 semillas, todas con 20 goblins en tiles distintos).
- Al aplicar el cambio apareció el mismo error en un helper de `tests/utils/FOV/FOV.test.ts`, que ponía un observador encima del jugador.

### B2. Un fantasma que se mueve saca al jugador del mapa

**Dónde**: `entidades/acciones/Avanzar.ts`, `Bump.ts`.

**Qué pasa**:
- Las acciones toman el tile de origen con `Mapa.obtenerTile(actor.posicion)`. Para un fantasma (B1), ese tile es el del actor que lo pisó.
- Cuando el fantasma avanza, hace `tileOrigen.actor = null` y borra del mapa al actor real.
- **Confirmado**: el jugador desciende sobre un goblin, el goblin avanza, y el tile del jugador queda vacío. El jugador pasa a ser invisible e intocable.
- Se arregla al arreglar B1. Como defensa extra, `Avanzar` puede comprobar `tileOrigen.actor === actor` antes de vaciarlo.

**Arreglado**: además de B1, `Avanzar` solo vacía el tile de origen si el actor está en él, y no entra a tiles ocupados. Test en `Acciones.test.ts` con un fantasma simulado.

### B3. Si el jugador muere, el juego sigue sin él

**Dónde**: `utils/event-manager/eventManager.ts` (`avanzar`), `entidades/acciones/Morir.ts`.

**Qué pasa**:
- `Morir` saca al jugador de la cola. Desde ahí `avanzar` nunca encuentra al jugador y ejecuta `MAX_ACCIONES_POR_AVANZAR` (500) acciones de IA por frame. **Confirmado**: 500 acciones del goblin en un solo frame.
- Los goblins se mueven a toda velocidad y el reloj vuela.
- El teclado se ignora (`esTurnoDelJugador` es `false`), y no hay pantalla ni mensaje de muerte.

**Arreglo sugerido**:
- Un estado de fin de partida: `Morir` sobre una entidad con `JUGADOR` lo marca.
- `avanzar` no hace nada si la partida terminó.
- La vista muestra un mensaje y vuelve al menú.

**Arreglado**:
- `Morir` sobre una entidad con `JUGADOR` llama a `EventManager.terminarPartida()`. Desde ahí `avanzar` y `accionDelJugador` no hacen nada (ni mueven el reloj) hasta `reiniciar`.
- `sincronizarSidebar` copia el estado al store (`partidaTerminada`) y el sidebar muestra "Has muerto".
- `Morir` solo vacía el tile si el muerto está en él (misma defensa que en B2).
- Tests en `tests/utils/event-manager/EventManager.test.ts` y `tests/vistas/sincronizarSidebar.test.ts`.
- **Hecho, con B11**: volver al menú después de morir. El sidebar muestra "Volver al menú (Esc)" debajo de "Has muerto", y Escape hace lo mismo. Test en `tests/vistas/SideBarVC.test.tsx`.

### B4. La consola muestra mensajes repetidos o viejos

**Dónde**: `vistas/gamescreen/components/ConsolaVC.tsx`, `MensajeConsolaVC.tsx`.

**Qué pasa**:
- `ConsolaVC` usa `key={index}` y los mensajes nuevos se agregan al principio. React reutiliza el componente de la posición 0 para el mensaje nuevo.
- `MensajeConsolaVC` guarda el contenido del primer render en `componenteMensaje` y no lo vuelve a generar.
- **Confirmado**: al agregar "A" y después "B", la consola muestra `A, A` en lugar de `B, A`. Desde el segundo goblin muerto, la consola miente.

**Arreglo sugerido**:
- Darle un `id` único a cada `MensajeConsola` y usarlo como `key`.
- Sacar el caché de `MensajeConsolaVC`: puede ser un componente de función que mapea `getMensaje()` en cada render.
- Agregar un test con `@testing-library/react`, que ya está instalada.

**Arreglado**:
- Cada `MensajeConsola` tiene un `id` único, y `ConsolaVC` lo usa como `key`.
- `MensajeConsolaVC` pasó a ser un componente de función, sin caché.
- Test de componente en `tests/vistas/ConsolaVC.test.tsx`.

### B5. El jugador puede aparecer dentro de una pared

**Dónde**: `mapa/builder/WorldBuilder.ts`, `crearMundoInicial`.

**Qué pasa**:
- Al jugador se lo ubica siempre en el tile `(12, 12)` de la superficie, sin mirar el terreno.
- **Confirmado**: en 28 de 200 semillas (14 %) ese tile es una pared de piedra. El jugador puede salir porque `Avanzar` solo revisa el destino, pero empieza dentro de una pared.

**Arreglo sugerido**: buscar el tile transitable y libre más cercano a `(12, 12)`, con una búsqueda en anillos o BFS.

**Arreglado**:
- `Mapa.buscarTileLibreCercano(posicion, radioMaximo)` busca en anillos cada vez más grandes.
- `crearMundoInicial` ubica al jugador en el tile libre más cercano a `(12, 12)`.
- Tests en `tests/mapa/GeneracionMundo.test.ts`: 50 semillas, de las que 2 fallaban antes del arreglo, y casos de la búsqueda.

### B6. `modificarTx` / `modificarTy` fallan con desbordes negativos de más de un chunk

**Dónde**: `mapa/Posicion.ts`, `corregirX` / `corregirY`.

**Qué pasa**:
- `Math.abs((TAMAÑO_CHUNK + tx) % TAMAÑO_CHUNK)` solo es correcto si `tx >= -25`.
- **Confirmado**: `modificarTx({tx: 0, cx: 0, …}, -26)` da `cx: -2, tx: 1`, cuando debería dar `cx: -2, tx: 24`.
- Hoy no se nota porque los desplazamientos son chicos (el más grande es el de `calcularPos00`, unos 22 tiles). Fallaría con pantallas más grandes o tiles más chicos.

**Arreglo sugerido**: `posicion.tx = ((tx % N) + N) % N` y `posicion.cx += Math.floor(tx / N)`. También se puede convertir a global, sumar y volver a local. Agregar casos con `-26` y `-60` a `tests/mapa/Posicion.test.ts`.

**Arreglado**:
- `corregirX`, `corregirY` y `obtenerLocal` usan la misma función (`separarEnChunkYTile`), correcta para cualquier desborde.
- De paso, `obtenerLocal` ya no devuelve `-0` (mejora 7 de "Código y arquitectura").
- Tests en `tests/mapa/Posicion.test.ts`, comparados contra la conversión a coordenadas globales.

### B7. La vida del sidebar no se actualiza si el jugador no se mueve

**Dónde**: `vistas/gamescreen/components/SideBarVC.tsx`.

**Qué pasa**:
- La vida se lee directamente de la entidad (`player.statsComp.salud.actual`). React no se entera de que cambió.
- Si un goblin ataca al jugador mientras está quieto, la vida en pantalla no baja hasta que cambie otra cosa del store.
- Es el mismo problema que tenían la hora y la posición.

**Arreglo sugerido**: agregar la vida al store y copiarla en `vistas/gamescreen/utils/sincronizarSidebar.ts`.

**Arreglado**:
- El store tiene `saludJugador`, que `sincronizarSidebar` copia en cada frame solo si cambió.
- `SideBarVC` ya no lee nada de las entidades.
- Tests en `tests/vistas/sincronizarSidebar.test.ts`.

### B8. La consola muestra muertes que el jugador no ve

**Dónde**: `entidades/acciones/Atacar.ts`, `Bump.ts`.

**Qué pasa**:
- `Bump` ataca a cualquier actor del tile de destino, así que los goblins se atacan entre ellos al caminar al azar.
- `Atacar` publica "goblin ha matado al goblin!" en la consola aunque pase en la cueva y el jugador esté en la superficie.
- **Confirmado jugando**: aparece el mensaje de muerte de goblins que el jugador no ve.

**Arreglo sugerido**:
- Publicar solo si el jugador ve el tile (`player.visionComp.tilesVisibles.has(tile)`) o si participa en el combate.
- Para el combate entre goblins: facciones, o que `RandomWalkAI` no camine hacia tiles con actores.

**Arreglado**:
- `Atacar` publica el mensaje de muerte solo si el jugador participa o ve el tile del objetivo.
- Después, con el bus de eventos (mejora 2 de "Código y arquitectura"), ese criterio pasó a `vistas/gamescreen/utils/mensajesDeCombate.ts`, y sus tests a `tests/vistas/mensajesDeCombate.test.ts`.
- Tests en `Acciones.test.ts`: el jugador mata, una muerte a la vista y una muerte en otro nivel.
- **Hecho, con las facciones** (`sistemas-del-mundo.md`, spec 3): los goblins son aliados entre ellos y `bump` no ataca a un aliado. Test en `tests/entidades/Facciones.test.ts`.

### B9. Una partida nueva no reinicia el reloj ni la consola

**Dónde**: `vistas/menuprincipal/MainScreen.tsx` (`comenzarNuevoJuego`), `utils/tiempo/Tiempo.ts`, `store/store.ts`.

**Qué pasa**:
- `comenzarNuevoJuego` reinicia el `EventManager` y el `Mapa`, pero no `Tiempo` ni `mensajesConsola`. La segunda partida empieza a la hora en que terminó la primera y con los mensajes viejos.
- La hora inicial usa la fecha real (`dayjs()`), así que la fecha del juego depende de cuándo se abre.

**Arreglo sugerido**:
- Agregar `Tiempo.reiniciar()`, con una fecha fija y la luz recalculada, y una acción del store para vaciar la consola.
- Llamar a las dos desde `comenzarNuevoJuego`.

**Arreglado**:
- `Tiempo.reiniciar()` vuelve a una fecha fija (`2000-01-01 06:00`), que también es la fecha inicial. El juego ya no depende del día real.
- La acción `vaciarConsola` del store vacía la consola.
- La lógica de nueva partida pasó de `MainScreen` a `utils/partida/nuevaPartida.ts` (`comenzarNuevaPartida`), que se puede testear: reinicia `EventManager`, `Mapa`, `Tiempo` y la consola, y arma el mundo.
- Tests en `tests/utils/nuevaPartida.test.ts`.
- Al fijar la fecha apareció un test de la hora del sidebar que dependía de los milisegundos del reloj real (un turno de 0,9 s no siempre cambia el segundo que se muestra). Ahora espera tres turnos.

### B10. `Espacio` construye una pared bajo el jugador

**Dónde**: `vistas/gamescreen/controllers/PlayerViewController.ts`, `case 'Space'` y `crearParedDePrueba`.

**Qué pasa**: es código de debug que quedó activo. Apretar `Espacio` jugando pone una pared de ladrillo bajo el jugador y llena la consola de "Mensaje".

**Arreglo sugerido**: borrarlo, o activarlo solo con `process.env.NODE_ENV === 'development'` y una tecla menos accidental.

**Arreglado**: se borró la tecla y `crearParedDePrueba`. Test en `tests/vistas/PlayerViewController.test.ts`.

### B11. Volver a la pantalla de juego deja el canvas sin montar

**Dónde**: `vistas/gamescreen/GameScreenVC.tsx`.

**Qué pasa**:
- `app` (PIXI) es una variable del módulo que se crea una sola vez, y su canvas se agrega al `<slot>` del primer render.
- Si la pantalla se desmonta y se vuelve a montar (nueva partida desde el menú), el `<slot>` nuevo queda vacío, porque `if (!app)` impide volver a crear la app.
- Mientras tanto, el ticker sigue corriendo el game loop aunque la pantalla no esté montada.
- Hoy no se puede volver al menú (`Escape` está comentado), así que no se nota. Va a aparecer cuando se implemente.
- En el mismo archivo, el "parche para hot reload" llama a `crearMundoInicial()` durante el render y **antes** de crear al jugador. El jugador queda sin ubicar ni FOV, y sin reiniciar el `Mapa` ni el `EventManager`.

**Arreglo sugerido**:
- Crear la app en un `useEffect(..., [])` y destruirla (`app.destroy(true)`) en el cleanup.
- Usar una `ref` en lugar de `document.getElementById`.
- Mover la creación del mundo fuera del render.

**Arreglado**:
- La app de PIXI se crea en un `useEffect(..., [])` y el cleanup la destruye (`app.destroy(true, { children: true })`), así que el canvas se va con la pantalla y el game loop no sigue corriendo en el menú. El planificador de dibujado es nuevo en cada montaje: la primera vez dibuja todo.
- El canvas va en un `div` con una `ref` (con `display: contents`, como el `<slot>` que había), no por `getElementById`.
- El parche para hot reload pasó al mismo efecto: si no hay jugador, llama a `comenzarNuevaPartida()`, que reinicia todo y ubica al jugador.
- `tamañoTiles` pasó a ser una constante (el `setTamañoTiles` no se usaba).
- No hay test del canvas: PIXI no corre en jsdom. Verificarlo jugando: morir, volver al menú y empezar otra partida.

### B12. `enterState` / `exitState` lanzan error

**Dónde**: `entidades/AI-states/PlayerAI.ts`, `RandomWalkAI.ts`.

**Qué pasa**: los dos métodos hacen `throw new Error('Method not implemented.')`. Hoy nadie los llama, porque `estadoActual` nunca cambia. El día que se implemente el cambio de estado (idle → combat), el juego se va a romper.

**Arreglo sugerido**: implementarlos vacíos, o hacerlos opcionales en `AIState`.

**Arreglado**: se sacaron de `AIState` y de los estados. Nadie los llamaba, y el cambio de estado ya tiene su lugar: `cambiarEstado` (`AI-states/percepcion.ts`). Si un estado necesita preparar algo al entrar, lo hace en su primer `actuar` (como `BuscandoAI`).

### B13. Detalles de generación

- `mapa/cueva/CuevaFactory.ts`, en `excavarCueva`:
  - `crearNuevosExcavadores` se llama dos veces seguidas y el segundo resultado se descarta;
  - al reemplazar `excavadores` se pierden los excavadores de habitaciones anteriores. No está claro si es intencional.
- `excavarEntrada` modifica `preferencias.posicionInicial` (`cz++`). Funciona porque la cueva se excava en ese nivel, pero es un efecto secundario sobre un parámetro.
- `mapa/dungeon/DungeonFactory.ts` (no se usa hoy):
  - `encontrarPosibleEntrada` puede quedar en un bucle infinito si ninguna pared es una entrada válida;
  - `obtenerAreaCuadrada(posicion, ancho, alto)` recibe los argumentos en el orden inverso a su firma (`alto, ancho`);
  - tiene un FIXME conocido sobre la escalera dentro de una pared.
- **Arreglado lo del dungeon**, al activarlo en el mundo inicial (4 chunks al sur del jugador):
  - La escalera de subida quedaba en la pared de la habitación de entrada, o fuera de ella, en 16 de 30 semillas. Ahora queda siempre en el interior. Tests en `tests/mapa/DungeonFactory.test.ts`.
  - Se corrigió el orden de `ancho` y `alto` en todo `DungeonFactory`: `ancho` es la extensión en x.
  - Los dos bucles tienen un tope (`MAX_INTENTOS_HABITACION`, `MAX_INTENTOS_ENTRADA`): si no hay lugar, el dungeon queda con menos habitaciones en vez de colgar el juego.
  - Las entradas de la cueva y del dungeon van en el tile libre más cercano a la posición pedida. Antes, la escalera podía caer sobre una roca de la superficie y quedar inaccesible.
- **Arreglado lo de `CuevaFactory`**:
  - Se borró la segunda llamada a `crearNuevosExcavadores`. El constructor no consume números aleatorios, así que la cueva sale igual (los snapshots del FOV no cambiaron).
  - Reemplazar los excavadores de habitaciones es intencional: no terminan nunca, así que lo que limita cada zona de habitaciones es que la reemplace la siguiente. Lo dice el comentario de `excavarCueva`.
  - `excavarEntrada` ya no modifica la posición que recibe: devuelve la de la escalera de subida, y la cueva se excava desde ahí. Tests en `tests/mapa/CuevaFactory.test.ts`.

---

## Mejoras

### Rendimiento

Mediciones en jest antes y después (diciembre 2026):

| Medición | Antes | Después |
|---|---|---|
| Turno del jugador con 20 goblins (`esperar` + `avanzar`) | 0,49 ms | 0,06–0,13 ms |
| Generar un chunk | 10,7 ms | 7,5 ms |
| Generar un chunk, flyweight (medido en otra sesión; el "antes" es el "después" de la fila anterior) | 6,3 ms | 4,6 ms |
| Jugador quieto 100 turnos, goblins en otro nivel | 100 redibujos de 1.530 celdas | ninguno |

1. **Los NPC calculan su FOV en cada paso** (`Bump.ts`). Cada goblin que se mueve calcula un FOV de rango 9, que nadie usa. Con 20 goblins son 20 cálculos por turno del jugador, y además generan chunks alrededor. Conviene calcular el FOV solo para el jugador hasta que la IA lo necesite; hay un TODO en `FOV.ts`.
   - **Hecho**:
     - `actualizarVision` (en `FOV.ts`) recalcula el FOV solo si el actor es el jugador; la usan `Bump`, `Ascender` y `Descender`.
     - Test en `Acciones.test.ts`.
     - Cuando la IA necesite ver, decidir ahí qué NPC calculan su FOV.
2. **El redibujado casi nunca se saltea.** `Tile.version` es global, así que cualquier goblin que se mueva en la cueva (aunque no se vea) fuerza un redibujado completo. Opciones: una versión por chunk, y comparar solo los chunks visibles; o que los setters de `Tile` marquen el tile como "sucio" y redibujar solo esos.
   - **Hecho**, con tiles sucios:
     - Los setters de `Tile` registran el tile modificado, y `Tile.tomarCambios()` los consume. Tiene un tope de 2.000: por encima indica "cambió todo", para no crecer sin límite.
     - `PlanificadorDeDibujado` (sin PIXI) devuelve todas las celdas si cambió el FOV, la posición o la luz; si no, solo las de los tiles modificados que están en pantalla.
     - Descarta los tiles generados al pedir la grilla, que ya se dibujan en ese frame.
     - Reemplaza a `Tile.version`.
     - Tests en `tests/vistas/PlanificadorDeDibujado.test.ts` y `tests/mapa/Tile.test.ts`.
3. **Cada tile clona una entidad completa.** `ChunkFactory` llama a `crearEntidad` (clon profundo y `chroma.scale`) por cada tile: 625 por chunk. Los terrenos podrían compartir el prototipo, como un flyweight, y guardar en el `Tile` solo la variación de color. Generar sería mucho más rápido y usaría menos memoria.
   - **Hecho**:
     - Se cachea una escala de `chroma` por par de colores (ahora en `utils/colores/colores.ts`), que era casi la mitad del costo.
     - El flyweight, con la especificación 6 de `formato-de-datos.md`: los tiles guardan la definición compartida y congelada del terreno (`EntidadFactory.obtenerDefinicion`), sin clonarla, y la variación del color de fondo vive en el `Tile` (`variacionFondo`), calculada con la semilla y la posición (`RNG.getAleatorioDePosicion`). Generar un chunk no clona entidades ni consume números aleatorios.
     - Por eso, con la misma semilla las cuevas salen distintas que antes: se regeneraron los snapshots del FOV de la cueva; el de la superficie no cambió.
     - Lo que queda del costo es el ruido simplex y la mezcla de colores de cada tile.
4. **Los chunks no se descargan nunca.** El `Map` de `Mapa` crece con todo lo explorado, y A* y el FOV también generan chunks. A largo plazo hay que descargar o serializar los chunks lejanos.
   - **Pasa a la hoja de ruta** (puntos 7, simulación por cercanía, y 8, guardar solo los chunks modificados). No es solo rendimiento: descargar un chunk pierde lo que pasó en él (excavaciones, goblins) si no se guarda. Necesita su propio diseño (serialización, qué pasa con las entidades de la cola de turnos), y el flyweight del punto 3 reduce mucho la memoria antes de llegar a eso.
5. **El dibujado con PIXI es caro**:
   - hay un `PIXI.Text` por tile (más de 1.400), y cada cambio de texto vuelve a rasterizar su textura;
   - cada fondo se redibuja con `clear()` + `drawRect`.
   - `BitmapText`, o sprites de una fuente en textura con `tint`, son mucho más rápidos.
   - **Pasa a la hoja de ruta** (punto 2, con el tamaño de los tiles):
     - Con los redibujos parciales, esto solo pesa cuando cambia toda la pantalla (cuando el jugador se mueve).
     - PIXI ya evita volver a rasterizar un `Text` si el texto y el estilo no cambian.
     - Pasar a `BitmapText` cambia cómo se ve (no tiene la sombra que hoy marca a los actores), y hay que validarlo jugando: no se puede testear en jsdom.
6. **El canvas tiene tamaño fijo** (800×600 por defecto). Además, `cantidadTilesX = app.view.width / tamañoTiles` da números con decimales (44,4). Conviene ajustar el canvas al contenedor (`resizeTo`) y redondear la cantidad de tiles.
   - **Hecho en parte**:
     - La cantidad de tiles se redondea hacia arriba. Las celdas dibujadas son las mismas: los bucles ya llegaban al entero siguiente.
     - **Pasa a la hoja de ruta** (punto 2, con el tamaño de los tiles): `resizeTo`. Cambia cuántos tiles entran y cómo se ve (hoy el canvas de 800×600 se estira por CSS), así que es un cambio de presentación para decidir aparte.

### Jugabilidad

1. **Interrumpir el camino del clic** cuando aparece un enemigo en el FOV o cuando el jugador recibe daño. Hoy sigue caminando.
   - **Hecho**:
     - Al empezar cada turno siguiendo un camino, `PlayerAI` compara los enemigos a la vista y la vida con los del turno anterior (`movimientoComp.vigilancia`). Si apareció un enemigo o bajó la vida, descarta el camino sin moverse ni consumir el turno.
     - Un enemigo que ya estaba a la vista al hacer clic no interrumpe: si no, no se podría caminar con un goblin a la vista. Uno que sale de la vista y vuelve a entrar, sí.
     - La vigilancia vale solo para el camino en el que se tomó: un clic nuevo empieza de cero.
     - Mientras no haya facciones, cualquier otro actor cuenta como enemigo.
     - Tests en `tests/entidades/AI-states/PlayerAI.test.ts`.
     - **Hecho**: un mensaje en la consola que dice por qué se detuvo. `PlayerAI` emite `caminoInterrumpido` (con el enemigo nuevo más cercano, o sin enemigo si fue por daño; no por un obstáculo), y `vistas/gamescreen/utils/mensajesDeCamino.ts` publica "Te detienes: ves un goblin." o "Te detienes: te hirieron.". Tests en `PlayerAI.test.ts` y `tests/vistas/mensajesDeCamino.test.ts`.
2. **El clic calcula caminos por tiles no vistos.** `resolverClick` acepta cualquier tile, aunque esté negro, y A* revela el terreno. Conviene limitarlo a tiles visibles o explorados, que todavía no existen.
   - **Hecho** (con el punto 3):
     - `resolverClick` ignora los tiles que el jugador nunca vio.
     - A* recibe un filtro opcional (`puedePasar`) y el clic lo usa para pasar solo por tiles de la memoria del jugador.
     - La transitabilidad se sigue leyendo del terreno actual: si un tile recordado como piso ahora es pared, A* lo esquiva. Si el camino choca con algo que no estaba, `PlayerAI` lo descarta.
     - Tests en `tests/utils/path-finding/AStar.test.ts` y `tests/vistas/PlayerViewController.test.ts`.
3. **Memoria de tiles explorados**: mostrar en gris los tiles vistos antes. Es la base para el punto anterior.
   - **Hecho**:
     - `calcularFOV` guarda en `visionComp.memoria` (`Map<Tile, string>`) el símbolo de cada tile visible: el de la feature o el terreno, nunca el de los actores.
     - Si un tile cambia mientras no se ve, se sigue recordando como era hasta volver a verlo.
     - `vistas/gamescreen/utils/queSeVe.ts` decide si una celda se dibuja visible, recordada o vacía. `GameScreenVC` dibuja las recordadas en gris, sobre fondo negro (así reciben clics) y con la luz del momento, para que de noche no brillen más que lo visible.
     - Tests en `tests/utils/FOV/MemoriaDeTiles.test.ts` y `tests/vistas/queSeVe.test.ts`.
     - La memoria crece con lo explorado, igual que los chunks (ver Rendimiento 4).
4. **Teclas**:
   - `keypress` está deprecado, y con NumLock apagado el numpad no dispara eventos. Conviene usar `keydown` y aceptar `Home`, `PageUp`, etc. como alternativa, o las flechas y `vi-keys`.
   - `<` (`IntlBackslash`) no existe en los teclados US: agregar `,` / `.` o `Shift+,` / `Shift+.` para las escaleras.
   - **Hecho en parte**: el input usa `keydown`. **Pasa a la hoja de ruta** (punto 2): flechas, vi-keys y `,` / `.` para las escaleras, con teclas reasignables.
5. **Combate**:
   - el daño es igual a `STR`, sin chance de fallar;
   - no hay mensaje cuando el golpe no mata;
   - el jugador mata a un goblin de un golpe (STR 10 contra 10 de vida);
   - `regeneracion` está en los datos pero no se usa.
   - **Hecho**: la regeneración. `regeneracion` son puntos de salud por minuto de juego (`entidades/regeneracion.ts`), y el `EventManager` la aplica al reprogramar con el costo de la acción, así que depende del reloj y no de los turnos. La salud puede tener decimales, y el sidebar la redondea hacia arriba. Tests en `tests/entidades/regeneracion.test.ts` y `sincronizarSidebar.test.ts`.
   - **Pasa a la hoja de ruta** (punto 9, combate con stats): chance de fallar, daño variable, mensajes de golpes que no matan y balance.
6. **El costo de las acciones** es siempre 900–1100 ms. Podría depender de la acción y de `DEX`.
   - Ya depende del terreno (`multiplicadorDeCosto`, con el agua). **Pasa a la hoja de ruta** (punto 3, la velocidad como stat derivado).
7. **IA**: no existen `meleeCombat` ni `searching`, así que los goblins nunca persiguen al jugador. Solo pelean si chocan caminando al azar.
   - **Hecho (`meleeCombat`)**: `MeleeCombatAI` persigue y ataca al jugador cuando lo ve (visión simétrica con el FOV del jugador, `puedeVer`), y `RandomWalkAI` pasa a combate al verlo. Si lo pierde de vista va a la última posición donde lo vio y después pasa a `searching`, que sigue sin existir (usa `randomWalk`). Tests en `tests/entidades/AI-states/MeleeCombatAI.test.ts`.
   - **Hecho (`searching`)**: `BuscandoAI`. Al perder al enemigo, `MeleeCombatAI` deja en `aiComp.busqueda` el lugar donde lo perdió y `TURNOS_DE_BUSQUEDA` (20). Durante esos turnos camina al azar sin alejarse más de `RADIO_DE_BUSQUEDA` (4) de ahí, y después vuelve a `idle`. Si ve a un enemigo, pasa a `combat` en el mismo turno. La búsqueda se serializa. Tests en `tests/entidades/AI-states/BuscandoAI.test.ts`.
8. **La consola no tiene límite de mensajes**: ya figura como fuera de alcance en la spec 8.
   - **Hecho**: el store guarda los últimos `MAX_MENSAJES_CONSOLA` (100) y descarta los más viejos. Test en `tests/store/store.test.ts`.

### Código y arquitectura

1. **Las escaleras no comprueban el destino** (ver B1): ni actor ni terreno transitable. Tampoco hay un test de "bajar con un goblin en la escalera".
   - **Hecho con B1**: `Ascender` y `Descender` delegan en `Acciones.avanzar`. Hay tests de "descender con un goblin en el otro extremo" y "ascender a un tile intransitable" en `Acciones.test.ts`.
2. **Sacar el store de la lógica de juego.** `Atacar` escribe directamente en el store de React. Un pequeño bus de eventos (`mensaje`, `muerte`, `daño`) que la vista escuche desacoplaría la lógica de la UI, como ya se hizo con la posición y la hora.
   - **Hecho**:
     - `utils/eventos/Eventos.ts` es un bus de eventos tipado: `suscribir` devuelve la función para desuscribirse, y tiene `emitir` y `reiniciar`.
     - `Atacar` emite `daño` (`atacante`, `objetivo`, `tile`, `cantidad`) en cada golpe y `muerte` si mata. Ya no importa el store ni `MensajeConsola`.
     - `vistas/gamescreen/utils/mensajesDeCombate.ts` (`escucharCombate`) publica en la consola las muertes de las que el jugador se entera (el criterio de B8). `GameScreenVC` se suscribe en un `useEffect` y se desuscribe al desmontarse.
     - `crearMundoInicial(jugador?)` recibe al jugador en lugar de leerlo del store. Ningún archivo de `entidades/` ni `mapa/` importa el store.
     - No hay un evento `mensaje`: los mensajes son cosa de la vista, que decide qué mostrar de cada evento.
     - Tests en `tests/utils/eventos/Eventos.test.ts`, `tests/vistas/mensajesDeCombate.test.ts` (los de B8 pasaron ahí) y `Acciones.test.ts` (los eventos que emite `Atacar`).
3. **Código muerto**:
   - `entidades/Flags.ts` está vacío;
   - `esSubTipoDe` (`Tipos.ts`) no se usa y devuelve `true` para un tipo desconocido;
   - `Mapa.obtenerChunksGenerados` solo se usa en tests;
   - `vistaActual` del store no se usa y su valor inicial (`'main screen'`) no es un `NombreVista` válido (el cast lo oculta);
   - `FOV.ts` tiene `if (x <= rango)` dentro de un `while (x <= rango)`, una condición siempre verdadera.
   - **Hecho**:
     - Se borraron `Flags.ts`, `esSubTipoDe` (con `jerarquiaDeTipos`) y `vistaActual`.
     - Se sacó el `if` del FOV; los snapshots del FOV siguen iguales.
     - `Mapa.obtenerChunksGenerados` queda: los tests de generación lo usan para comparar mundos. Lo dice su comentario.
4. **El creador de entidades** está casi todo comentado. Conviene terminarlo o sacarlo del menú, y sacar `GraficosForm`, `FlagsForm` y `StatsForm` si no se van a usar.
   - **Hecho**:
     - Se sacó: `vistas/creadorentidades/` (la vista, sus formularios y su store), la ruta, el botón del menú y `EntidadRepository.persistirEntidades`.
     - Las entidades se editan en `entidades.json`, que se valida al cargar.
     - `react-bootstrap` solo lo usaba el creador; quedó en `package.json`, sin usar.
5. **`EntidadFactory.crearEntidad` con un nombre inexistente** falla con un error confuso de `fast-clone`. Conviene lanzar `Entidad desconocida: ${nombre}`. TypeScript lo evita en el código, pero no con nombres que vienen del JSON (`pisoEquivalente` se valida, pero no otros usos futuros).
   - **Hecho**, con un test en `EntidadFactory.test.ts`.
6. **`RNG.getRandomEntre(min, max)` excluye `max`.** No está documentado, y quien lo usa con `(tamañoMinimo, tamañoMaximo)` probablemente espera incluirlo.
   - **Hecho**:
     - Ahora incluye `max`, y está documentado (también que `getRandomHasta` excluye su máximo).
     - Las direcciones este y sur de `DungeonFactory` usaban `getRandomEntre(1, ancho - 3)`, y las oeste y norte `getRandomHasta(ancho - 3) + 1`: ahora dan el mismo rango.
     - Los costos de turno pasan de 900–1099 a 900–1100. Consume los mismos números aleatorios, y ningún test determinista cambió.
7. *(Hecho junto con B6.)* **`obtenerLocal` puede devolver `-0`** (por ejemplo, para `x = -25`). Es inofensivo con `===`, pero aparece en snapshots y `JSON.stringify` lo escribe como `0`, lo que puede confundir al depurar.
8. **Electron**:
   - se instala `REDUX_DEVTOOLS`, pero el proyecto usa Zustand;
   - corre con `nodeIntegration: true` y `contextIsolation: false` (necesario hoy para `fs`). A futuro, mover la lectura de `entidades.json` a un `preload`, o importar el JSON con webpack, permitiría aislar el renderer.
   - la ruta a `entidades.json` es relativa al cwd, así que el juego empaquetado no la va a encontrar. Importar el JSON (`import datos from '../assets/entidades.json'`) lo resuelve y saca `fs` del renderer.
   - **Hecho**:
     - `EntidadRepository` importa el JSON (va en el bundle) y lo copia en cada lectura.
     - El renderer corre con `nodeIntegration: false` y `contextIsolation: true`.
     - Su target de webpack pasó de `electron-renderer` a `web`: si algo vuelve a necesitar Node, falla al compilar y no al abrir la ventana.
     - Se sacó `REDUX_DEVTOOLS`.
     - Test en `tests/entidades/EntidadRepository.test.ts`: carga las entidades con `fs` mockeado para que falle.

### Herramientas y tests

1. **Tests de componentes**: `@testing-library/react` está instalada pero no se usa. B4 y B7 se hubieran detectado con un test de `ConsolaVC` y `SideBarVC`.
   - **Hecho**: `tests/vistas/ConsolaVC.test.tsx` y `tests/vistas/SideBarVC.test.tsx` (la vida y el botón para volver al menú).
2. **Avisos de ESLint pendientes**: `setTamañoTiles` sin usar, un punto y coma en `AIState` y `semi-spacing` en `ChunkFactory`. Conviene limpiarlos y hacer que el lint falle con avisos en CI (`--max-warnings 0`).
   - **Hecho**: `src/` no tiene avisos. El `no-shadow` de ESLint daba falsos positivos con los `enum` de TypeScript: se reemplazó por `@typescript-eslint/no-shadow`. `AIState` separa el `export default` de la interfaz, porque la regla `semi` pedía un punto y coma después de `export default interface` (y `--fix` los agregaba en bucle).
3. **Falta CI**: no hay un workflow que corra `npm test`, `npm run typecheck` y el lint en cada push.
   - **Hecho**: `.github/workflows/ci.yml` corre `typecheck`, `test` y ESLint sobre `src/` con `--max-warnings 0` en cada push y pull request.
4. **Dependencias**: GitHub informa 274 vulnerabilidades en la rama por defecto (12 críticas). Conviene revisar `npm audit` en la rama de trabajo; muchas suelen ser de dependencias de desarrollo.
   - **Hecho en parte**: `npm audit fix` (sin `--force`). Las dependencias de producción no tienen vulnerabilidades. Quedan 56 en dependencias de desarrollo (ninguna crítica), y arreglarlas requiere actualizaciones incompatibles (`electron-builder` y su cadena). **Pasa a la hoja de ruta** (punto 1).

---

## Orden sugerido

1. **B1 + B2** (actores fantasma): son los que más rompen el juego y se arreglan juntos.
2. **B3** (muerte del jugador).
3. **B4** (consola) y **B7** (vida en el sidebar): son chicos, visibles y tienen tests fáciles.
4. **B5, B6, B9, B10**: chicos e independientes.
5. **Rendimiento 1 y 2**: FOV de los NPC y redibujado.
6. El resto, según las prioridades del juego.

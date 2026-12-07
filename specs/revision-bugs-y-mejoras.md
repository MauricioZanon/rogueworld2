# Revisión: posibles bugs y mejoras

Revisión completa del código (diciembre 2026), hecha después de las especificaciones 1 a 8 de `mejoras-tecnicas.md`.

- **Confirmado**: reproducido con un test descartable (no quedó en el repo) o con un cálculo concreto.
- **Probable**: se deduce del código, pero no se reprodujo.

Las rutas apuntan a `src/` salvo que se indique otra cosa.

## Resumen

| # | Problema | Tipo | Gravedad | Estado |
|---|---|---|---|---|
| B1 | Dos actores en el mismo tile: actores "fantasma" | Bug | Alta | Confirmado |
| B2 | Un fantasma que se mueve saca al jugador del mapa | Bug | Alta | Confirmado |
| B3 | Si el jugador muere, el juego sigue sin él a 500 acciones por frame | Bug | Alta | Confirmado |
| B4 | La consola muestra mensajes repetidos o viejos | Bug | Media | Confirmado |
| B5 | El jugador puede aparecer dentro de una pared | Bug | Media | Confirmado |
| B6 | `modificarTx` / `modificarTy` fallan con desbordes negativos de más de un chunk | Bug | Media | Confirmado |
| B7 | La vida del sidebar no se actualiza si el jugador no se mueve | Bug | Media | Confirmado |
| B8 | La consola muestra muertes que el jugador no ve | Bug | Baja | Confirmado (en juego) |
| B9 | Una partida nueva no reinicia el reloj ni la consola | Bug | Baja | Confirmado (código) |
| B10 | `Espacio` construye una pared bajo el jugador (código de debug) | Bug | Baja | Confirmado (código) |
| B11 | Volver a la pantalla de juego deja el canvas sin montar | Bug latente | Baja | Probable |
| B12 | `enterState` / `exitState` lanzan error | Bug latente | Baja | Confirmado (código) |
| B13 | Detalles de generación (`CuevaFactory`, `DungeonFactory`) | Bug menor | Baja | Confirmado (código) |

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

### B2. Un fantasma que se mueve saca al jugador del mapa

**Dónde**: `entidades/acciones/Avanzar.ts`, `Bump.ts`.

**Qué pasa**:
- Las acciones toman el tile de origen con `Mapa.obtenerTile(actor.posicion)`. Para un fantasma (B1), ese tile es el del actor que lo pisó.
- Cuando el fantasma avanza, hace `tileOrigen.actor = null` y borra del mapa al actor real.
- **Confirmado**: el jugador desciende sobre un goblin, el goblin avanza, y el tile del jugador queda vacío. El jugador pasa a ser invisible e intocable.
- Se arregla al arreglar B1. Como defensa extra, `Avanzar` puede comprobar `tileOrigen.actor === actor` antes de vaciarlo.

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

### B5. El jugador puede aparecer dentro de una pared

**Dónde**: `mapa/builder/WorldBuilder.ts`, `crearMundoInicial`.

**Qué pasa**:
- Al jugador se lo ubica siempre en el tile `(12, 12)` de la superficie, sin mirar el terreno.
- **Confirmado**: en 28 de 200 semillas (14 %) ese tile es una pared de piedra. El jugador puede salir porque `Avanzar` solo revisa el destino, pero empieza dentro de una pared.

**Arreglo sugerido**: buscar el tile transitable y libre más cercano a `(12, 12)`, con una búsqueda en anillos o BFS.

### B6. `modificarTx` / `modificarTy` fallan con desbordes negativos de más de un chunk

**Dónde**: `mapa/Posicion.ts`, `corregirX` / `corregirY`.

**Qué pasa**:
- `Math.abs((TAMAÑO_CHUNK + tx) % TAMAÑO_CHUNK)` solo es correcto si `tx >= -25`.
- **Confirmado**: `modificarTx({tx: 0, cx: 0, …}, -26)` da `cx: -2, tx: 1`, cuando debería dar `cx: -2, tx: 24`.
- Hoy no se nota porque los desplazamientos son chicos (el más grande es el de `calcularPos00`, unos 22 tiles). Fallaría con pantallas más grandes o tiles más chicos.

**Arreglo sugerido**: `posicion.tx = ((tx % N) + N) % N` y `posicion.cx += Math.floor(tx / N)`. También se puede convertir a global, sumar y volver a local. Agregar casos con `-26` y `-60` a `tests/mapa/Posicion.test.ts`.

### B7. La vida del sidebar no se actualiza si el jugador no se mueve

**Dónde**: `vistas/gamescreen/components/SideBarVC.tsx`.

**Qué pasa**:
- La vida se lee directamente de la entidad (`player.statsComp.salud.actual`). React no se entera de que cambió.
- Si un goblin ataca al jugador mientras está quieto, la vida en pantalla no baja hasta que cambie otra cosa del store.
- Es el mismo problema que tenían la hora y la posición.

**Arreglo sugerido**: agregar la vida al store y copiarla en `vistas/gamescreen/utils/sincronizarSidebar.ts`.

### B8. La consola muestra muertes que el jugador no ve

**Dónde**: `entidades/acciones/Atacar.ts`, `Bump.ts`.

**Qué pasa**:
- `Bump` ataca a cualquier actor del tile de destino, así que los goblins se atacan entre ellos al caminar al azar.
- `Atacar` publica "goblin ha matado al goblin!" en la consola aunque pase en la cueva y el jugador esté en la superficie.
- **Confirmado jugando**: aparece el mensaje de muerte de goblins que el jugador no ve.

**Arreglo sugerido**:
- Publicar solo si el jugador ve el tile (`player.visionComp.tilesVisibles.has(tile)`) o si participa en el combate.
- Para el combate entre goblins: facciones, o que `RandomWalkAI` no camine hacia tiles con actores.

### B9. Una partida nueva no reinicia el reloj ni la consola

**Dónde**: `vistas/menuprincipal/MainScreen.tsx` (`comenzarNuevoJuego`), `utils/tiempo/Tiempo.ts`, `store/store.ts`.

**Qué pasa**:
- `comenzarNuevoJuego` reinicia el `EventManager` y el `Mapa`, pero no `Tiempo` ni `mensajesConsola`. La segunda partida empieza a la hora en que terminó la primera y con los mensajes viejos.
- La hora inicial usa la fecha real (`dayjs()`), así que la fecha del juego depende de cuándo se abre.

**Arreglo sugerido**:
- Agregar `Tiempo.reiniciar()`, con una fecha fija y la luz recalculada, y una acción del store para vaciar la consola.
- Llamar a las dos desde `comenzarNuevoJuego`.

### B10. `Espacio` construye una pared bajo el jugador

**Dónde**: `vistas/gamescreen/controllers/PlayerViewController.ts`, `case 'Space'` y `crearParedDePrueba`.

**Qué pasa**: es código de debug que quedó activo. Apretar `Espacio` jugando pone una pared de ladrillo bajo el jugador y llena la consola de "Mensaje".

**Arreglo sugerido**: borrarlo, o activarlo solo con `process.env.NODE_ENV === 'development'` y una tecla menos accidental.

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

### B12. `enterState` / `exitState` lanzan error

**Dónde**: `entidades/AI-states/PlayerAI.ts`, `RandomWalkAI.ts`.

**Qué pasa**: los dos métodos hacen `throw new Error('Method not implemented.')`. Hoy nadie los llama, porque `estadoActual` nunca cambia. El día que se implemente el cambio de estado (idle → combat), el juego se va a romper.

**Arreglo sugerido**: implementarlos vacíos, o hacerlos opcionales en `AIState`.

### B13. Detalles de generación

- `mapa/cueva/CuevaFactory.ts`, en `excavarCueva`:
  - `crearNuevosExcavadores` se llama dos veces seguidas y el segundo resultado se descarta;
  - al reemplazar `excavadores` se pierden los excavadores de habitaciones anteriores. No está claro si es intencional.
- `excavarEntrada` modifica `preferencias.posicionInicial` (`cz++`). Funciona porque la cueva se excava en ese nivel, pero es un efecto secundario sobre un parámetro.
- `mapa/dungeon/DungeonFactory.ts` (no se usa hoy):
  - `encontrarPosibleEntrada` puede quedar en un bucle infinito si ninguna pared es una entrada válida;
  - `obtenerAreaCuadrada(posicion, ancho, alto)` recibe los argumentos en el orden inverso a su firma (`alto, ancho`);
  - tiene un FIXME conocido sobre la escalera dentro de una pared.

---

## Mejoras

### Rendimiento

1. **Los NPC calculan su FOV en cada paso** (`Bump.ts`). Cada goblin que se mueve calcula un FOV de rango 9, que nadie usa. Con 20 goblins son 20 cálculos por turno del jugador, y además generan chunks alrededor. Conviene calcular el FOV solo para el jugador hasta que la IA lo necesite; hay un TODO en `FOV.ts`.
2. **El redibujado casi nunca se saltea.** `Tile.version` es global, así que cualquier goblin que se mueva en la cueva (aunque no se vea) fuerza un redibujado completo. Opciones: una versión por chunk, y comparar solo los chunks visibles; o que los setters de `Tile` marquen el tile como "sucio" y redibujar solo esos.
3. **Cada tile clona una entidad completa.** `ChunkFactory` llama a `crearEntidad` (clon profundo y `chroma.scale`) por cada tile: 625 por chunk. Los terrenos podrían compartir el prototipo, como un flyweight, y guardar en el `Tile` solo la variación de color. Generar sería mucho más rápido y usaría menos memoria.
4. **Los chunks no se descargan nunca.** El `Map` de `Mapa` crece con todo lo explorado, y A* y el FOV también generan chunks. A largo plazo hay que descargar o serializar los chunks lejanos.
5. **El dibujado con PIXI es caro**:
   - hay un `PIXI.Text` por tile (más de 1.400), y cada cambio de texto vuelve a rasterizar su textura;
   - cada fondo se redibuja con `clear()` + `drawRect`.
   - `BitmapText`, o sprites de una fuente en textura con `tint`, son mucho más rápidos.
6. **El canvas tiene tamaño fijo** (800×600 por defecto). Además, `cantidadTilesX = app.view.width / tamañoTiles` da números con decimales (44,4). Conviene ajustar el canvas al contenedor (`resizeTo`) y redondear la cantidad de tiles.

### Jugabilidad

1. **Interrumpir el camino del clic** cuando aparece un enemigo en el FOV o cuando el jugador recibe daño. Hoy sigue caminando.
2. **El clic calcula caminos por tiles no vistos.** `resolverClick` acepta cualquier tile, aunque esté negro, y A* revela el terreno. Conviene limitarlo a tiles visibles o explorados, que todavía no existen.
3. **Memoria de tiles explorados**: mostrar en gris los tiles vistos antes. Es la base para el punto anterior.
4. **Teclas**:
   - `keypress` está deprecado, y con NumLock apagado el numpad no dispara eventos. Conviene usar `keydown` y aceptar `Home`, `PageUp`, etc. como alternativa, o las flechas y `vi-keys`.
   - `<` (`IntlBackslash`) no existe en los teclados US: agregar `,` / `.` o `Shift+,` / `Shift+.` para las escaleras.
5. **Combate**:
   - el daño es igual a `STR`, sin chance de fallar;
   - no hay mensaje cuando el golpe no mata;
   - el jugador mata a un goblin de un golpe (STR 10 contra 10 de vida);
   - `regeneracion` está en los datos pero no se usa.
6. **El costo de las acciones** es siempre 900–1100 ms. Podría depender de la acción y de `DEX`.
7. **IA**: no existen `meleeCombat` ni `searching`, así que los goblins nunca persiguen al jugador. Solo pelean si chocan caminando al azar.
8. **La consola no tiene límite de mensajes**: ya figura como fuera de alcance en la spec 8.

### Código y arquitectura

1. **Las escaleras no comprueban el destino** (ver B1): ni actor ni terreno transitable. Tampoco hay un test de "bajar con un goblin en la escalera".
2. **Sacar el store de la lógica de juego.** `Atacar` escribe directamente en el store de React. Un pequeño bus de eventos (`mensaje`, `muerte`, `daño`) que la vista escuche desacoplaría la lógica de la UI, como ya se hizo con la posición y la hora.
3. **Código muerto**:
   - `entidades/Flags.ts` está vacío;
   - `esSubTipoDe` (`Tipos.ts`) no se usa y devuelve `true` para un tipo desconocido;
   - `Mapa.obtenerChunksGenerados` solo se usa en tests;
   - `vistaActual` del store no se usa y su valor inicial (`'main screen'`) no es un `NombreVista` válido (el cast lo oculta);
   - `FOV.ts` tiene `if (x <= rango)` dentro de un `while (x <= rango)`, una condición siempre verdadera.
4. **El creador de entidades** está casi todo comentado. Conviene terminarlo o sacarlo del menú, y sacar `GraficosForm`, `FlagsForm` y `StatsForm` si no se van a usar.
5. **`EntidadFactory.crearEntidad` con un nombre inexistente** falla con un error confuso de `fast-clone`. Conviene lanzar `Entidad desconocida: ${nombre}`. TypeScript lo evita en el código, pero no con nombres que vienen del JSON (`pisoEquivalente` se valida, pero no otros usos futuros).
6. **`RNG.getRandomEntre(min, max)` excluye `max`.** No está documentado, y quien lo usa con `(tamañoMinimo, tamañoMaximo)` probablemente espera incluirlo.
7. **`obtenerLocal` puede devolver `-0`** (por ejemplo, para `x = -25`). Es inofensivo con `===`, pero aparece en snapshots y `JSON.stringify` lo escribe como `0`, lo que puede confundir al depurar.
8. **Electron**:
   - se instala `REDUX_DEVTOOLS`, pero el proyecto usa Zustand;
   - corre con `nodeIntegration: true` y `contextIsolation: false` (necesario hoy para `fs`). A futuro, mover la lectura de `entidades.json` a un `preload`, o importar el JSON con webpack, permitiría aislar el renderer.
   - la ruta a `entidades.json` es relativa al cwd, así que el juego empaquetado no la va a encontrar. Importar el JSON (`import datos from '../assets/entidades.json'`) lo resuelve y saca `fs` del renderer.

### Herramientas y tests

1. **Tests de componentes**: `@testing-library/react` está instalada pero no se usa. B4 y B7 se hubieran detectado con un test de `ConsolaVC` y `SideBarVC`.
2. **Avisos de ESLint pendientes**: `setTamañoTiles` sin usar, un punto y coma en `AIState` y `semi-spacing` en `ChunkFactory`. Conviene limpiarlos y hacer que el lint falle con avisos en CI (`--max-warnings 0`).
3. **Falta CI**: no hay un workflow que corra `npm test`, `npm run typecheck` y el lint en cada push.
4. **Dependencias**: GitHub informa 274 vulnerabilidades en la rama por defecto (12 críticas). Conviene revisar `npm audit` en la rama de trabajo; muchas suelen ser de dependencias de desarrollo.

---

## Orden sugerido

1. **B1 + B2** (actores fantasma): son los que más rompen el juego y se arreglan juntos.
2. **B3** (muerte del jugador).
3. **B4** (consola) y **B7** (vida en el sidebar): son chicos, visibles y tienen tests fáciles.
4. **B5, B6, B9, B10**: chicos e independientes.
5. **Rendimiento 1 y 2**: FOV de los NPC y redibujado.
6. El resto, según las prioridades del juego.

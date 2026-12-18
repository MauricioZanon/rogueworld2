# Especificación: mapa del mundo

Punto 33 de la hoja de ruta (`hoja-de-ruta.md`). El mundo es infinito y ya tiene biomas, locaciones y aldeas que cuentan rumores, pero el jugador solo ve la pantalla en que está: no tiene cómo recordar dónde quedó la aldea ni volver a la cueva sin caminar a mano. Con esto, una ventana muestra lo explorado a escala (un carácter por chunk, con el color de su bioma), las locaciones que conoce (las visitadas y las de los rumores) y sus notas, y un clic en un lugar conocido lo lleva hasta ahí: el camino del clic, pero largo, como una actividad que se interrumpe y se retoma.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: cómo se ve cada bioma y cada locación | Hecho | — |
| 2 | Lo que el jugador conoce: chunks, locaciones y rumores | Hecho | 1 |
| 3 | Notas | Hecho | 2 |
| 4 | Viajar | Hecho | 2 |
| 5 | Interfaz | Hecho | 2, 3, 4 |

### Decisiones de diseño (diciembre 2026)

- **Lo explorado se deduce de la memoria del FOV**: un chunk está explorado si el jugador recuerda al menos un tile suyo (`visionComp.memoria`, que ya se guarda). No hay estado nuevo para eso, y lo que muestra el mapa es siempre coherente con lo que el jugador vio.
- **Una locación se conoce de dos formas**: **visitada**, si el jugador recuerda algún tile de la superficie a `RADIO_PARA_DESCUBRIR` (6) tiles o menos de su centro (se deduce de la memoria, como lo explorado), o **de oídas**, si un aldeano se la contó (`Any news?`). Las de oídas sí son estado del jugador (`rumores`, las regiones), porque no se deducen de nada. El mapa muestra las dos, en su lugar: un rumor dice dónde queda.
- **Las notas son del jugador**: a lo sumo una por chunk, con un texto corto (`MAXIMO_DE_LETRAS_DE_NOTA`, 60). Son estado del jugador y se guardan.
- **Un carácter por chunk, con el color de su bioma**: cada bioma tiene su símbolo y su color para el mapa (`mapa` en `biomas.json`), y cada locación, los suyos (`mapa` en `locaciones.json`: una letra, que no depende del color). Bajo tierra no hay biomas: un chunk explorado se ve como `SIMBOLO_DEL_SUBSUELO`. Sobre el bioma van, en orden de prioridad, el jugador (`@`), la locación (su letra, o `?` si es de oídas) y la nota (`!`).
- **El mapa muestra el nivel del jugador**; las locaciones, en cualquier nivel (están en la columna de su centro, como `locacionEn`).
- **Viajar es una actividad**, `viajar`: el destino es un tile que el jugador recuerda en el chunk elegido (el transitable más cercano al centro de la locación, si el chunk tiene la de una conocida, o al centro del chunk), el camino es el del clic (A\* solo por tiles recordados, abriendo las puertas que el jugador abre, sin pasar por el fuego que ve) pero con muchos más nodos (`MAX_NODOS_DE_VIAJE`), y se sigue con los pasos por frame de las actividades. Así se ve el progreso en el panel de la actividad, se interrumpe como cualquier actividad (un enemigo a la vista, el daño, una necesidad que empeora), se detiene con Escape o con una tecla y se retoma con `r`. El camino no se guarda: se recalcula al retomar o al cargar.
- **Sin estado global nuevo**: todo es del jugador (sus rumores, sus notas, su actividad), así que entra en `serializar`. Los campos nuevos son opcionales: `VERSION_DEL_GUARDADO` no cambia.

### Por qué este orden

1. **Los datos**: sin el símbolo y el color de cada bioma y cada locación no hay qué dibujar.
2. **Lo que conoce**: qué chunks, qué locaciones y qué rumores; la base del mapa y del viaje.
3. **Las notas**: estado del jugador, con su guardado.
4. **El viaje**: la actividad, con su camino.
5. **La interfaz**: la ventana del mapa, el comando y el rumor en la conversación.

---

## 1. Datos: cómo se ve cada bioma y cada locación

Archivos: `src/datos/esquemas/biomas.ts`, `src/datos/esquemas/locaciones.ts`, `src/datos/biomas.json`, `src/datos/locaciones.json`, `src/datos/esquemas/*.schema.json`.

### Requisitos

- **MAPD-1**: Un bioma tiene `mapa` (obligatorio): `{ simbolo, color }`, un solo carácter y un color hexadecimal.
- **MAPD-2**: Un tipo de locación tiene `mapa` (obligatorio): `{ simbolo, color }`, una sola letra (mayúscula o minúscula) y un color hexadecimal.
- **MAPD-3**: Contenido:

  | bioma | símbolo | | locación | símbolo |
  |---|---|---|---|---|
  | montaña | `^` | | granja | `F` |
  | colinas | `n` | | ermita | `H` |
  | lago | `~` | | cueva de los goblins | `C` |
  | costa | `,` | | dungeon | `D` |
  | tundra | `*` | | cementerio | `G` |
  | pantano | `%` | | mina | `M` |
  | bosque profundo | `♣` | | campamento | `B` |
  | bosque | `♠` | | torre | `T` |
  | pradera | `"` | | ruinas | `R` |
  | | | | aldea | `V` |

### Criterios de aceptación

- Los datos cargan; cada bioma y cada locación tienen su `mapa`.
- No cargan, y el error nombra el archivo, el id y el campo: un bioma sin `mapa`, un símbolo de dos caracteres, una locación con un símbolo que no es una letra, un color que no es hexadecimal.

---

## 2. Lo que el jugador conoce: chunks, locaciones y rumores

Archivos: `src/entidades/mapaDelMundo/conocimiento.ts` (nuevo), `src/entidades/rumores.ts`, `src/entidades/Actor.ts`, `src/entidades/Entidad.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **MAPC-1**: `chunksExplorados(actor, cz)`: los chunks de ese nivel de los que el actor recuerda algún tile, con cuántos (`Map` por la clave `cx,cy`). Sin memoria, ninguno. `estaExplorado(actor, chunk)`.
- **MAPC-2**: `fueVisitada(actor, locacion)`: si el actor recuerda algún tile de la superficie a `RADIO_PARA_DESCUBRIR` (6) tiles o menos del centro (Chebyshev). No genera chunks: los tiles de un chunk que no existe no se recuerdan.
- **MAPC-3**: El actor tiene `rumores` (las regiones de las locaciones de las que oyó hablar, en orden, sin repetir; estado, se serializa como `rumores`; sin el campo, ninguno). `escucharRumor(oyente, npc)`: el texto de `rumorPara(npc)` y, si habla de una locación, la agrega a los rumores del oyente; devuelve `{ texto, locacion, nueva }` (`nueva`: no la conocía, ni de oídas ni visitada).
- **MAPC-4**: `locacionesConocidas(actor, cz?)`: las locaciones visitadas y las de oídas, cada una con su `estado` (`visitada` gana a `rumor`), sin repetir. Las visitadas se buscan en las regiones de los chunks explorados de la superficie.

### Criterios de aceptación

- Sin memoria, ningún chunk explorado; con un tile recordado en el chunk 3,−1 del nivel 0, ese chunk y ningún otro; los del nivel 1 no cuentan para el 0.
- Una locación no es visitada hasta que el jugador recuerda un tile a 6 de su centro; uno a 7, no.
- Oír un rumor en la aldea agrega la locación del rumor a los rumores del jugador (una vez); `locacionesConocidas` la da `rumor` y, después de visitarla, `visitada`.
- Guardar y cargar conserva los rumores.

---

## 3. Notas

Archivos: `src/entidades/mapaDelMundo/notas.ts` (nuevo), `src/entidades/Actor.ts`, `src/entidades/Entidad.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **MAPN-1**: El actor tiene `notas` (`{ cx, cy, cz, texto }`, a lo sumo una por chunk; estado, se serializa como `notas`; sin el campo, ninguna). `notaEn(actor, chunk)`, `escribirNota(actor, chunk, texto)` (recorta los espacios de los extremos y lo que pase de `MAXIMO_DE_LETRAS_DE_NOTA`; un texto vacío la borra; reemplaza la que hubiera), `borrarNota(actor, chunk)`. No consumen el turno.

### Criterios de aceptación

- Escribir una nota en un chunk y leerla; escribir otra en el mismo la reemplaza; un texto vacío o borrarla la quita; un texto largo queda recortado.
- Guardar y cargar conserva las notas.

---

## 4. Viajar

Archivos: `src/entidades/mapaDelMundo/viaje.ts` (nuevo), `src/entidades/actividades/viajar.ts` (nuevo), `src/entidades/actividades/Actividades.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/utils/path-finding/AStar.ts`, `src/mapa/Mapa.ts`, `src/entidades/serializacion.ts`, `src/vistas/gamescreen/utils/describirActividad.ts`.

### Requisitos

- **MAPV-1**: `destinoEnElChunk(actor, chunk)`: el tile que el actor recuerda en ese chunk, transitable y más cercano al centro de la locación conocida cuyo centro está en el chunk o, si no hay una, al centro del chunk; `null` si no recuerda ninguno.
- **MAPV-2**: `caminoConocido(actor, tile, maxNodos?)` (el del clic, `accionesPosibles.ts`, ahora exportado) acepta el límite de nodos. `aStar` acepta `soloChunksGenerados` (no revisa los tiles de chunks que no existen: no los genera); el camino del clic y el del viaje lo usan. `Mapa.existeChunk(posicion)`.
- **MAPV-3**: `motivoParaViajar(actor, chunk)`: `You haven't been there.` (no explorado), `You are already there.` (es el chunk del actor), `You haven't seen anywhere to stand there.` (sin destino), `You don't know a way there.` (sin camino con `MAX_NODOS_DE_VIAJE`, 40 000) o nada. `viajarA(actor, chunk)` empieza la actividad `viajar` con ese destino (`origen`) y, si el chunk tiene una locación conocida, su id (`recurso`); devuelve si la empezó.
- **MAPV-4**: La actividad `viajar` (`Travel`, `Traveling`; con locación, `travel to the goblin cave`, `Traveling to the goblin cave`): no se empieza con un enemigo a la vista ni con los motivos de MAPV-3 para el destino. En cada paso sigue su camino (que guarda sin serializar, `camino`, y recalcula si falta o si el próximo paso no es adyacente): una puerta que abre, le abre la cerradura o destraba la abre (consume el turno); un actor en el camino (que no es el destino) lo rodea si puede (recalcula sin los tiles con actores que ve) y si no se pausa con `the way is blocked`; un fuego en el próximo paso (que no es el destino) la pausa (`there's fire in the way`); sin camino, se pausa con `you don't know a way there`. Termina al llegar al destino o al lado, si el destino está ocupado o dejó de ser transitable.
- **MAPV-5**: Su progreso es de tipo `camino`: los pasos que faltan (los del camino, o la distancia si no lo tiene) sobre los del camino al empezar (`total`, en la actividad); el panel lo muestra como `35 steps left`.
- **MAPV-6**: Se interrumpe y se retoma como toda actividad (ACT de `archivo/06-acciones-de-varios-turnos.md`): al retomar recalcula el camino. Guardar y cargar conserva la actividad con su destino y su total, sin el camino.

### Criterios de aceptación

- Con un pasillo recordado de varios chunks, viajar al chunk del otro extremo lleva al jugador hasta ahí; la consola dice que terminó.
- Los motivos: un chunk no explorado, el del jugador, uno con solo paredes recordadas, uno sin camino conocido (una pared en el medio del pasillo); con un enemigo a la vista no empieza.
- Cruza una puerta cerrada que el jugador abre; rodea a un neutral parado en el pasillo si hay lugar, y si no, se pausa.
- Un enemigo que aparece a la vista la pausa; `retomar` sigue hasta el destino.
- El progreso crece mientras viaja; el panel muestra los pasos que faltan.
- Guardar a mitad del viaje y cargar: la actividad sigue (pausada o en curso, como estaba) y llega al mismo destino.
- El camino del clic no genera chunks nuevos.

---

## 5. Interfaz

Archivos: `src/vistas/gamescreen/controllers/teclas.ts`, `src/vistas/gamescreen/controllers/comandos.ts`, `src/vistas/gamescreen/controllers/barraDeAcciones.ts`, `src/vistas/gamescreen/controllers/controlMapa.ts` (nuevo), `src/vistas/gamescreen/components/VentanaMapa.tsx` (nuevo), `src/vistas/gamescreen/components/CapaDeVentanas.tsx`, `src/vistas/gamescreen/controllers/conversacion.ts`, `src/store/store.ts`, `src/vistas/componentes/componentes.css`.

### Requisitos

- **MAPI-1**: El comando `mapa` (`M`, `Map`, grupo `Interface`, en la barra) abre la ventana `mapa` (`World map`), también con la partida terminada (solo mira: viajar dice por qué no).
- **MAPI-2**: La ventana dibuja una grilla de `ANCHO_DEL_MAPA` × `ALTO_DEL_MAPA` (39 × 23) chunks del nivel del jugador (`celdasDelMapa`): los no explorados en blanco; los explorados con el símbolo y el color de su bioma (bajo tierra, `SIMBOLO_DEL_SUBSUELO`); encima, en orden de prioridad, el jugador (`@`), las locaciones conocidas (su letra, o `?` de oídas, con su color) y las notas (`!`). Debajo, la leyenda con los símbolos que se ven (`@ you`, `C goblin cave`, `? heard of`, `! note`).
- **MAPI-3**: Un **cursor** (empieza en el jugador) se mueve con las teclas de movimiento (y la vista se corre si sale de ella) o con el mouse (pasar por una celda); un clic derecho lo pone sin viajar. Al lado, la descripción del chunk del cursor (`describirChunk`): el bioma (o `Unexplored`, o `Underground`), la locación (`Goblin cave`, con su descripción, o `Goblin cave (heard of)`), la nota, dónde queda (`You are here.`, `About 80 tiles to the northeast.`) y, si no se puede viajar, el motivo.
- **MAPI-4**: Botones (con su tecla): `Travel here` (Enter, o un clic en la celda), deshabilitado con el motivo; `Add a note` / `Edit the note` (`N`); `Delete the note` (`Delete`); `Center on you` (`@`) y cuatro para correr la vista (`◀ ▲ ▼ ▶`, `VISTA_POR_BOTON` chunks). Viajar cierra la ventana y empieza la actividad (por `accionDelJugador`).
- **MAPI-5**: Escribir una nota: lo que se escribe con el teclado va al texto (hasta `MAXIMO_DE_LETRAS_DE_NOTA`), Backspace borra, Enter o `Save` la guardan y Escape o `Cancel` cancelan sin cerrar la ventana.
- **MAPI-6**: En la conversación, `Any news?` usa `escucharRumor`: si el rumor es de una locación nueva, la consola dice `You mark the goblin cave on your map.`
- **MAPI-7**: La ayuda muestra el comando (sale del registro).

### Criterios de aceptación

- El botón `Map` de la barra y la tecla `M` abren la ventana; Escape la cierra; con ella abierta, el juego está en pausa.
- La grilla tiene al jugador en el centro (`@`), los chunks explorados con el símbolo de su bioma y los no explorados en blanco; una locación visitada con su letra y una de oídas con `?`; la leyenda los nombra.
- Mover el cursor con las flechas cambia la descripción; pasar el mouse por una celda también; el cursor que sale de la vista la corre.
- Enter (o el clic) en un chunk explorado lejano cierra la ventana y empieza a viajar; en uno no explorado, el botón está deshabilitado con `You haven't been there.` y la ventana sigue abierta.
- Escribir una nota con `N`, letras y Enter la guarda y la grilla muestra `!`; Escape mientras se escribe cancela sin cerrar la ventana; `Delete` la borra.
- Preguntar `Any news?` en la aldea agrega el rumor y lo avisa una vez.

### Fuera de alcance

Ver otros niveles que el del jugador; zoom y mapas de una región a escala de tiles; anotar automáticamente lo que dicen los aldeanos más allá de la locación; marcar el camino en el mapa del mundo; viajar a otro nivel (bajar y subir escaleras solo); que el viaje acampe o duerma solo; mapas como items (comprar un mapa de la región); compartir notas entre partidas; el viaje rápido que salta el tiempo sin simular el camino.

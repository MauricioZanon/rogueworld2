# Especificación: interfaz accesible (base)

El punto 2 de la hoja de ruta (`specs/hoja-de-ruta.md`): lo que hace falta para cumplir el principio transversal de controles accesibles con las acciones que ya existen. Al terminar, todo lo que hoy se hace con el teclado se puede hacer con el mouse, ninguna tecla hay que memorizarla y el juego explica por qué una acción no se puede hacer. Cada especificación se implementa por separado, en el orden de la tabla. Mismo formato y flujo que `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests de jest antes de implementar (salvo los marcados *(manual)*), diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Acciones posibles | Hecho | — |
| 2 | Comandos y teclado | Hecho | 1 |
| 3 | Ventanas, listas y confirmación | Hecho | 2 |
| 4 | El mouse en el mapa | Hecho | 1, 3 |
| 5 | Distribución de la pantalla y barra de acciones | Hecho | 2, 4 |
| 6 | Ayuda y teclas reasignables | Hecho | 3, 5 |
| 7 | Tamaño del texto y del mapa | Hecho (TAM-5 pasó a la hoja de ruta) | 5, 6 |

### Decisiones de diseño (diciembre 2026)

La hoja de ruta dejaba pendiente la distribución de la pantalla. Se decidió:

```
+------------------------------+----------+
|                              | Vida 9/10|
|                              | 12:00    |
|            MAPA              | Aquí hay:|
|                              |----------|
|                              | consola  |
|                              | ...      |
+------------------------------+          |
|[5 Esperar][g Recoger][i Inv] |          |
|[x Mirar][< Subir][> Bajar][?]|          |
+------------------------------+----------+
```

- **Mapa a la izquierda; sidebar a la derecha** con el estado del jugador y la consola, como hoy.
- **Barra de acciones debajo del mapa**, con un botón por acción común y su tecla visible.
- **Las ventanas** (inventario, ayuda, opciones y, después, equipo, crafteo, contenedores) **se abren sobre el mapa, centradas**, y el juego se pausa mientras hay una abierta. El menú contextual del clic derecho, en cambio, aparece junto al cursor.

### Por qué este orden

1. **Acciones posibles**: es la lógica que usan todas las demás (el clic, el menú, los botones, la ayuda). Sin interfaz, así que se testea entera.
2. **Comandos y teclado**: un único registro de lo que el jugador puede pedir (moverse, recoger, mirar...) con sus teclas. Los botones, los menús y la ayuda muestran las teclas desde ahí, así que va antes que ellos.
3. **Ventanas, listas y confirmación**: los componentes que reusan el menú contextual, la ayuda, las opciones y todos los puntos siguientes de la hoja de ruta. El inventario es el primero en usarlos.
4. **El mouse en el mapa**: clic izquierdo con la acción por defecto, clic derecho con el menú, y la descripción al pasar el mouse.
5. **Distribución y barra de acciones**: cambia la pantalla, y con ella el tamaño del canvas (`resizeTo`).
6. **Ayuda y teclas reasignables**: necesitan las ventanas y el registro de comandos, y son la última pieza para no tener que memorizar nada.
7. **Tamaños**: ajustar las celdas del mapa al espacio es rearmar la grilla, lo mismo que hace falta al redimensionar la ventana (5). Las opciones se guardan junto a las teclas (6).

---

## 1. Acciones posibles

### Problema

- El clic izquierdo siempre camina: no ataca, no abre puertas, no recoge, aunque el destino esté al lado.
- La lógica de qué se puede hacer está repartida: `bump` decide entre atacar, abrir y avanzar; `puertasParaCerrar` y `recogerItem` revisan sus propias condiciones; las escaleras fallan en silencio (`<` sin escalera no hace nada).
- Un menú contextual, los botones y la ayuda necesitan saber qué acciones hay en un tile, cuál es la obvia y por qué las demás no se pueden hacer. Si cada uno lo calcula por su cuenta, se contradicen.

### Requisitos

- **ACC-1**: `accionesPosibles(actor, tile)` (en `entidades/acciones/accionesPosibles.ts`, sin dependencias de la vista ni del store) devuelve la lista de acciones que el actor puede intentar sobre el tile, en orden de prioridad. Cada acción tiene un `id` (`caminar`, `atacar`, `abrir`, `cerrar`, `recoger`, `subir`, `bajar`, `esperar`, `mirar`), un texto para mostrar (`Abrir la puerta`, `Recoger daga oxidada`) y, si no se puede hacer ahora, el `motivo` en castellano, en una frase que diga qué falta ("Está demasiado lejos.").
- **ACC-2**: Solo usa lo que el actor sabe del tile (`queSeVe`): de un tile que no ve, solo ofrece caminar (si lo recuerda) y mirar. Un actor, un item o una puerta que el actor no ve no aparecen, para que el menú no revele nada.
- **ACC-3**: En el tile del actor: `recoger` (si hay items; el de arriba), `subir` / `bajar` (si hay una escalera), `esperar` y `mirar`.
- **ACC-4**: En un tile adyacente: `atacar` (si hay un actor), `abrir` (una puerta cerrada), `cerrar` (una puerta abierta), `caminar` (si el tile es transitable o es una puerta que el actor puede abrir) y `mirar`.
- **ACC-5**: En un tile más lejano: `caminar` (si hay un camino por tiles que el actor recuerda, como el clic de hoy) y `mirar`. Las acciones que el tile admite pero que piden estar al lado (atacar a un actor, abrir o cerrar una puerta) o encima (recoger) aparecen bloqueadas con el motivo.
- **ACC-6**: Motivos de bloqueo, como mínimo:
  - atacar a un neutral o a un aliado: "No es tu enemigo." / "Es tu aliado.";
  - abrir o cerrar sin `ABRE_PUERTAS`: "No puedes abrir puertas.";
  - cerrar una puerta con un actor o con items: "Hay alguien en la puerta." / "Hay cosas en la puerta.";
  - recoger algo que no se puede cargar: "No puedes cargar <item>: <cargado>/<máximo> kg.";
  - subir o bajar con el otro extremo ocupado o bloqueado: "El otro lado está bloqueado.";
  - caminar a un tile intransitable: "No puedes pasar."; sin camino conocido: "No conoces un camino hasta ahí."; a un tile que nunca vio: "No sabes qué hay ahí.";
  - lo que pide estar al lado o encima, desde lejos: "Está demasiado lejos." / "Tienes que estar encima.".
- **ACC-7**: `accionPorDefecto(acciones)` devuelve la primera acción disponible que no sea `mirar` (mirar nunca es la acción por defecto), o `null`. Prioridades: en el propio tile, recoger, subir, bajar, esperar; en uno adyacente, atacar, abrir, caminar; en uno lejano, caminar.
- **ACC-8**: Las acciones del jugador que hoy tienen tecla (recoger con `g`, cerrar con `c`, subir y bajar con `<`) usan `accionesPosibles`: si la acción está bloqueada o no existe en ese tile, la consola muestra el motivo y no se consume el turno. Moverse contra una pared sigue sin mensaje (pasa a cada rato y llenaría la consola), pero contra un neutral o un aliado sí lo muestra.
- **ACC-9**: `ejecutarAccion(actor, tile, id)` hace la acción con las acciones de `Acciones` y devuelve si consumió el turno; para `caminar`, asigna el camino (el jugador lo sigue en sus próximos turnos, como con el clic de hoy) y devuelve si lo asignó. Para una acción bloqueada o inexistente no hace nada y devuelve `false`. `mirar` no la ejecuta la lógica: es un modo de la vista. `buscarAccion(actor, tile, id)` devuelve la acción de ese tipo o, si el tile no la tiene, una bloqueada con un motivo que dice que no hay ("Aquí no hay una escalera que suba."), para las teclas.

### Criterios de aceptación

- El jugador junto a un goblin: en el tile del goblin, la acción por defecto es `atacar`; `ejecutarAccion` le quita salud y consume el turno.
- El mismo tile, con un actor neutral: `atacar` aparece bloqueada con "No es tu enemigo." y no hay acción por defecto de ataque.
- Un goblin a 4 tiles, visible: `atacar` bloqueada con "Está demasiado lejos."; la acción por defecto es `caminar`.
- Un goblin en un tile que el jugador no ve: ninguna acción menciona al goblin.
- Una puerta cerrada adyacente: por defecto `abrir`. Con un actor sin `ABRE_PUERTAS`: `abrir` bloqueada con "No puedes abrir puertas.".
- Una puerta abierta adyacente con un item: `cerrar` bloqueada con "Hay cosas en la puerta.".
- El tile del jugador con dos items: por defecto `recoger`, con el nombre del de arriba. Si pesa demasiado: bloqueada con el peso cargado y el máximo.
- El tile del jugador con una escalera de bajada: `bajar` disponible y por defecto; sin escalera, ni `subir` ni `bajar` aparecen.
- El tile del jugador vacío: por defecto `esperar`.
- Una pared adyacente: `caminar` bloqueada con "No puedes pasar."; sin acción por defecto.
- Un tile que el jugador recuerda pero al que no hay camino: `caminar` bloqueada con "No conoces un camino hasta ahí.".
- `mirar` aparece siempre y nunca es la acción por defecto.
- Tecla `<` sin escalera: un mensaje en la consola, el turno no se consume. Tecla `g` sin items: como hoy ("No hay nada para recoger aquí.").
- `bump` contra un neutral: la consola dice "No es tu enemigo." y el turno no se consume.

### Diseño propuesto

- Un tipo `AccionPosible = { id: IdAccion; texto: string; motivo?: string }`; `disponible` es `!motivo`.
- Calcular la distancia con `distanciaEntre` (Chebyshev; `Infinity` en otro nivel). Para `caminar` lejos, usar el mismo A* que `resolverClick` (`puedePasar` con la memoria, `abrePuertas` según el flag); `resolverClick` pasa a llamar a `ejecutarAccion(jugador, tile, 'caminar')`.
- Reusar `puedeAbrir` y la condición de `puertasParaCerrar` (extraer `estaDespejada` a `puertas.ts` con un motivo).
- Los mensajes de la consola los publica el controlador (la vista): la lógica devuelve el motivo y no toca el store.

### Fuera de alcance

Acciones nuevas (las suman los puntos siguientes de la hoja de ruta, cada uno registrando las suyas). Acciones sobre items del inventario (se ven en la ventana del inventario, especificación 3). Actores que no sean el jugador: la IA sigue con sus reglas.

---

## 2. Comandos y teclado

### Problema

- Moverse solo funciona con el numpad, y muchas notebooks no tienen. Las escaleras usan la tecla `IntlBackslash`, que en un teclado de EE. UU. no es `<`.
- Las teclas están escritas en un `switch` en `PlayerViewController` y repetidas a mano en los textos del sidebar ("numpad: mover · l / Esc: salir"). Para mostrar las teclas en botones y menús, y para reasignarlas, tienen que estar en un solo lugar.

### Requisitos

- **TECLA-1**: Un registro de **comandos** (`vistas/gamescreen/controllers/comandos.ts`): cada uno con un id (`mover_norte`, `esperar`, `recoger`, `inventario`, `soltar`, `mirar`, `cerrar`, `subir`, `bajar`, `ayuda`), un nombre para mostrar, un grupo (Moverse, Acciones, Interfaz) y la función que lo ejecuta. El teclado, los botones, los menús y la ayuda usan el mismo registro. `menu` (Escape) y `opciones` (`o`) se agregan con las especificaciones 3 y 6, cuando hacen algo; hasta la 6, `ayuda` escribe las teclas en la consola, armadas desde el registro.
- **TECLA-2**: Un **mapa de teclas** separado del registro: comando → lista de teclas. Una tecla se identifica por `evento.key` (lo que dice la tecla en el layout del usuario: `g`, `<`, `?`, `ArrowUp`), salvo las del numpad, que usan `evento.code` (`Numpad8`), porque con Bloq Num apagado `key` no distingue los números.
- **TECLA-3**: Teclas por defecto: moverse con el numpad, con las flechas (las cuatro direcciones) y con vi-keys (`h j k l y u b n`); esperar con `Numpad5` y `s`; subir con `<` y `,`; bajar con `>` y `.`; mirar con `x` (la `l` pasa a ser moverse al este); recoger `g`; inventario `i`; soltar `d`; cerrar `c`; ayuda `?`; opciones `o`; menú `Escape`.
- **TECLA-4**: Los modos (mirar, una dirección pendiente) aceptan todas las teclas de movimiento, no solo el numpad.
- **TECLA-5**: `teclaVisible(idComando)` devuelve cómo se muestra la primera tecla del comando (`Num 8`, `↑`, `g`, `Esc`), para botones y menús. Los textos de ayuda del sidebar se arman con ella.

### Criterios de aceptación

- `ArrowUp`, `k` y `Numpad8` mueven al jugador al norte.
- Un `keydown` con `key: '<'` (cualquier `code`) sube por la escalera; con `key: ','`, también.
- En el modo mirar, `j` mueve el cursor al sur; `x` y Escape salen.
- Con una dirección pendiente (cerrar con dos puertas), la flecha izquierda cierra la del oeste.
- Ctrl+`k` no mueve al jugador.
- Todos los comandos del registro tienen al menos una tecla por defecto, y ninguna tecla está asignada a dos comandos.
- `teclaVisible('mover_norte')` es `Num 8`.

### Diseño propuesto

- `teclaDeEvento(evento)`: `code` si empieza con `Numpad` y es un dígito, si no `key`.
- `PlayerViewController.resolverKeyDown` busca el comando de la tecla en el mapa y lo ejecuta; los modos piden "la dirección de esta tecla" al mapa (`direccionDeTecla`).
- El mapa de teclas por defecto es una constante; la especificación 6 le agrega las teclas del usuario encima.
- Los ids de los comandos y sus teclas están en `teclas.ts`, y lo que hace cada comando en `comandos.ts`, con las acciones del jugador en `accionesDelJugador.ts`: así `controlInventario.ts` puede leer las teclas sin un ciclo de imports con el registro.
- Escape no es de ningún comando (`TECLA_SALIR`): sale de cualquier modo.

### Fuera de alcance

Reasignar teclas (especificación 6). Combinaciones con ctrl o alt. Gamepad.

---

## 3. Ventanas, listas y confirmación

### Problema

- El inventario se muestra dentro del sidebar y solo se maneja con letras: no se puede elegir un item con el mouse ni con las flechas.
- Cada punto siguiente de la hoja de ruta (equipo, crafteo, contenedores, comercio) necesita una ventana con una lista para elegir. Si cada uno arma la suya, se comportan distinto.
- Varias cosas escuchan el teclado a la vez (el controlador, el Escape de la partida terminada): al sumar ventanas, una tecla que cierra una ventana podría además llegar al juego.
- Salir al menú en medio de una partida no se puede (Escape no hace nada) y, cuando se pueda, tiene que pedir confirmación: todavía no hay guardado.

### Requisitos

- **VENT-1**: Un componente **`ListaDeOpciones`**: cada opción con texto, una letra opcional, la tecla del comando (si tiene) y, si está deshabilitada, el motivo, que se ve al lado (o al pasar el mouse) en gris. Se elige con clic, con la letra o con las flechas y Enter. Una opción deshabilitada no se puede elegir; elegirla muestra su motivo. La opción resaltada sigue al mouse y a las flechas.
- **VENT-2**: Un componente **`Ventana`**: centrada sobre el mapa, con título, un botón para cerrar que muestra su tecla (`× Esc`) y el contenido. Escape siempre la cierra. Mientras hay una ventana abierta, el juego está en pausa: el `EventManager` no avanza (el jugador no sigue un camino) y el mapa no recibe clics.
- **VENT-3**: Un **`DialogoDeConfirmacion`**: una pregunta y dos botones, "Sí (Enter)" y "No (Esc)". Escape o un clic fuera cuentan como "No".
- **VENT-4**: El teclado tiene un dueño por vez: la ventana (o el diálogo) de más arriba recibe todas las teclas, y el juego ninguna. Al cerrarse, el dueño vuelve a ser el anterior. Una tecla que cierra una ventana no llega al juego.
- **VENT-5**: El inventario pasa a ser una `Ventana` con una `ListaDeOpciones` de los items y el peso. Elegir un item muestra sus acciones (por ahora, "Soltar (d)") en otra lista; en el modo soltar (`d`), elegirlo lo suelta. Cerrar (Escape, el botón o `i`) vuelve al juego.
- **VENT-6**: Escape sin ninguna ventana abierta pregunta "¿Abandonar la partida? Todavía no se puede guardar: se pierde." Sí vuelve al menú principal. Con la partida terminada, Escape vuelve al menú sin preguntar, como hoy.

### Criterios de aceptación

- `ListaDeOpciones` con tres opciones: la flecha abajo y Enter eligen la segunda; la letra `c` elige la tercera; un clic elige la primera.
- Una opción deshabilitada: el clic no la elige y se ve su motivo.
- Con una ventana abierta, Escape la cierra y el `keydown` no llega a `PlayerViewController` (el jugador no se mueve con el numpad mientras está abierta).
- Con el inventario abierto, `EventManager.avanzar` no hace actuar a nadie aunque el jugador tenga un camino.
- Inventario con dos items: un clic en el segundo y después en "Soltar" lo deja en el tile del jugador y consume el turno.
- Escape en el juego: aparece la confirmación; "No" vuelve al juego sin cambios; "Sí" navega a `/`.
- Con la partida terminada, Escape navega a `/` sin preguntar.

### Diseño propuesto

- Componentes en `vistas/componentes/` (`ListaDeOpciones.tsx`, `Ventana.tsx`, `DialogoDeConfirmacion.tsx`), testeados con Testing Library (como `SideBarVC.test.tsx`).
- `vistas/componentes/teclado.ts`: una pila de manejadores (`capturarTeclado(manejador)` devuelve la función para soltarlo) y un único `keydown` en `window` que llama al de arriba. `PlayerViewController` es el de abajo. Una ventana captura al montarse y suelta al desmontarse.
- La ventana abierta está en el store (`ventana: { tipo: 'inventario' | 'confirmacion' | ...; ... } | null`); `GameScreenVC` la dibuja sobre el mapa y el game loop no llama a `EventManager.avanzar` mientras hay una. Reemplaza a `inventario` y unifica los modos.
- *Implementado así*: la pausa está en `vistas/gamescreen/utils/avanzarElJuego.ts` (el paso del game loop), no en el `EventManager`, que no conoce el store: el criterio de la pausa se testea con ella. La pregunta de abandonar es `ventana: { tipo: 'abandonar' }`. Dentro de una `Ventana`, las listas reciben las teclas por un contexto (`useTeclado`): la última montada primero, y las que nadie usa van a la ventana (`alPresionarTecla`; en el inventario, `i` cierra y `d` pasa a soltar). Las letras de los items saltean las teclas de la ventana. Mirar y la dirección pendiente siguen siendo modos de `PlayerViewController`, no ventanas: no pausan el juego.

### Fuera de alcance

Acciones de items que no existen todavía (usar, equipar, examinar: punto 11 de la hoja de ruta). Ventanas que se arrastran o se redimensionan. Arrastrar items con el mouse.

---

## 4. El mouse en el mapa

### Problema

- El clic izquierdo solo camina: para atacar o abrir una puerta hay que usar el teclado.
- No hay clic derecho, y no hay forma de saber qué se puede hacer en un tile sin conocer las teclas.
- Para saber qué hay en un tile hay que entrar en el modo mirar con el teclado.

### Requisitos

- **MOUSE-1**: El clic izquierdo en un tile hace su acción por defecto (`accionPorDefecto(accionesPosibles(jugador, tile))`). Si no hay ninguna, la consola muestra el motivo de la primera acción bloqueada (salvo para un tile que nunca vio: ahí no hace nada). En el modo mirar, mueve el cursor, como hoy.
- **MOUSE-2**: El clic derecho en un tile abre un **menú contextual** junto al cursor: un título con lo que el jugador sabe del tile (la primera línea de `describirTile`) y una `ListaDeOpciones` con todas las acciones posibles, cada una con su tecla, y las bloqueadas deshabilitadas con su motivo. Elegir una la ejecuta. Escape o un clic fuera lo cierran. El navegador no muestra su propio menú.
- **MOUSE-3**: Al pasar el mouse por un tile que el jugador conoce, un **tooltip** junto al cursor muestra lo que sabe de él (`describirTile`), y la celda tiene un recuadro tenue. Se actualiza si el tile cambia sin mover el mouse (como la descripción del modo mirar) y desaparece al salir del mapa, al abrir una ventana o sobre un tile desconocido.
- **MOUSE-4**: Las acciones del mouse pasan por `EventManager.accionDelJugador`, como las del teclado: fuera del turno del jugador o con la partida terminada, no hacen nada (el menú contextual igual se puede abrir, y muestra las acciones deshabilitadas con "La partida terminó." si murió).
- **MOUSE-5**: La celda bajo el mouse se calcula a partir de las coordenadas del puntero sobre el canvas, no con un evento por celda: también funciona en tiles negros (que hoy no reciben clics) y al cambiar el tamaño de la grilla.

### Criterios de aceptación

- Clic izquierdo en un goblin adyacente: le quita salud (el jugador no camina).
- Clic izquierdo en una puerta cerrada adyacente: la abre.
- Clic izquierdo en el tile del jugador con un item: lo recoge.
- Clic izquierdo en una pared adyacente: la consola dice "No puedes pasar." y el turno no se consume.
- Clic izquierdo en un tile lejano conocido: asigna el camino, como hoy (los tests actuales de `resolverClick` siguen pasando).
- Clic derecho en un neutral adyacente: el menú muestra "Atacar" deshabilitado con "No es tu enemigo." y "Mirar" habilitado.
- Elegir "Mirar" en el menú entra en el modo mirar con el cursor en ese tile.
- `celdaEn(x, y, tamaño)` devuelve la columna y la fila correctas en los bordes de las celdas.
- El tooltip de un tile con un goblin herido dice "Goblin (herido)"; sobre un tile desconocido no hay tooltip.
- *(manual)* El clic derecho no abre el menú de Electron ni del navegador.

### Diseño propuesto

- `vistas/gamescreen/utils/celdas.ts` con `celdaEn` (puro, testeable). `GameScreenVC` escucha `pointermove`, `pointerdown` y `contextmenu` en el canvas y traduce la celda a un tile con la grilla `tiles`.
- El menú contextual es una `Ventana` sin fondo, posicionada (no centrada), con `ListaDeOpciones`: reusa la captura del teclado y la pausa.
- El tooltip está en el store (`tooltip: { posicion, x, y, descripcion } | null`) y `sincronizarSidebar` lo actualiza como a `mirada`. Es HTML encima del canvas, sin recibir eventos.
- *Implementado así*: `celdas.ts` tiene además `posicionEnCanvas` (el canvas se estira por CSS: la celda se calcula en sus píxeles). Los clics ya no los atiende PIXI (no hay un evento por celda): `GameScreenVC` escucha `pointermove`, `pointerleave`, `pointerdown` (botón izquierdo) y `contextmenu` en el canvas. El clic izquierdo es `hacerAccionPorDefecto` (`accionesDelJugador.ts`), que pasa por `intentar`; caminar no consume el turno (asigna el camino). El menú es `ventana: { tipo: 'menuContextual', posicion, punto }` (`controllers/menuContextual.ts` y `components/MenuContextual.tsx`); `Ventana` acepta `junto` para abrirse junto al cursor, con un fondo transparente que igual tapa los clics, y un clic derecho en el fondo también la cierra (sin el menú del navegador). Atacar, abrir y caminar no muestran tecla en el menú: con el teclado se hacen moviéndose hacia el tile. El tooltip es `tooltip: { punto, descripcion } | null`, y no lo actualiza `sincronizarSidebar` sino `sincronizarTooltip` (`utils/tooltip.ts`), que el game loop llama con el tile que está ahora bajo el puntero (solo `GameScreenVC` conoce la grilla): si el jugador se mueve sin mover el mouse, describe el tile nuevo. `punto` (`PuntoEnElMapa`: el puntero y el tamaño del mapa) sirve para abrir el menú y el tooltip hacia el lado con más lugar (`componentes/juntoAlCursor.ts`).

### Fuera de alcance

Arrastrar para seleccionar un área. Doble clic. Confirmar acciones peligrosas (no hay ninguna todavía: el agua profunda es intransitable).

---

## 5. Distribución de la pantalla y barra de acciones

### Problema

- El canvas es de 800×600 y se estira por CSS al 75% del ancho: los tiles se deforman según la ventana, y la cantidad de tiles no depende del espacio disponible.
- No hay botones: las acciones comunes solo existen como teclas.

### Requisitos

- **PANT-1**: La pantalla de juego se distribuye como en las decisiones de diseño: mapa a la izquierda, sidebar a la derecha y la barra de acciones debajo del mapa. Con CSS grid, sin `float`.
- **PANT-2**: El canvas ocupa el espacio del mapa sin deformarse (`resizeTo` del contenedor). Al redimensionar la ventana, se recalcula la cantidad de celdas, se rearma la grilla y se redibuja todo, sin reiniciar la partida.
- **PANT-3**: La barra de acciones tiene un botón por comando común: Esperar, Recoger, Inventario, Mirar, Cerrar, Subir, Bajar, Ayuda, Opciones. Cada botón muestra su nombre y su tecla (`teclaVisible`), y hace lo mismo que la tecla (el mismo comando).
- **PANT-4**: Un botón cuya acción no se puede hacer ahora está deshabilitado y, al pasar el mouse, dice por qué (de `accionesPosibles` en el tile del jugador: "Aquí no hay nada para recoger."). Con la partida terminada, todos menos Ayuda y Opciones están deshabilitados.
- **PANT-5**: Ni el mapa ni el sidebar dependen del color para dar información nueva de esta especificación: los botones deshabilitados también lo dicen en el texto del tooltip.

### Criterios de aceptación

- `BarraDeAcciones` muestra "Recoger" con `g` y, al cambiar la tecla en el mapa de teclas, muestra la nueva.
- Sin items en el tile del jugador, "Recoger" está deshabilitado y su `title` dice el motivo; con un item, un clic lo recoge.
- Un clic en "Subir" sobre una escalera de subida sube al jugador.
- Con la partida terminada, "Esperar" está deshabilitado.
- Con el contenedor del mapa de 900×540 px y tiles de 18 px, la grilla tiene 50×30 celdas; al cambiarlo a 540×540, 30×30. *(Reemplazado por TAM-2: la cantidad de celdas es fija y lo que cambia es su tamaño.)*
- *(manual)* Redimensionar la ventana de Electron no deforma los tiles y no reinicia la partida.

### Diseño propuesto

- `vistas/gamescreen/components/BarraDeAcciones.tsx`, que lee del store lo que está habilitado. `sincronizarSidebar` copia al store las acciones posibles en el tile del jugador (`accionesAqui`), solo si cambiaron.
- `GameScreenVC`: separar "armar la grilla" (`calcularCantidadDeTiles`, `inicializarFondos`, `inicializarSimbolos`) en una función que se pueda volver a llamar; escuchar el `resize` del renderer de PIXI. La cantidad de celdas sale de una función pura (`cantidadDeCeldas(ancho, alto, tamaño)`).
- *Implementado así*: la pantalla es una grilla CSS (`.pantalla-de-juego`), y la consola ocupa el resto del sidebar. El canvas está en un contenedor absoluto dentro de `.zona-del-mapa` (así el tamaño lo decide la grilla y no el canvas) y no se estira. El `resize` del renderer solo marca que cambió el tamaño: el game loop, una vez por frame, rearma la grilla (`armarGrilla`) si cambió la cantidad de celdas (`cantidadDeCeldas`, en `utils/celdas.ts`), con un `PlanificadorDeDibujado` nuevo, que redibuja todo. En el store no están las acciones posibles sino `motivosDeLaBarra` (comando → motivo; los que no están se pueden usar), que calcula `controllers/barraDeAcciones.ts`: esperar, recoger, subir y bajar con `buscarAccion` en el tile del jugador, y cerrar con `puertasParaCerrar` (`accionesDelJugador.ts`, la misma búsqueda que la tecla). El botón Opciones se agregó con la especificación 6. Con una ventana abierta, los botones están deshabilitados ("Hay una ventana abierta.": la barra no queda bajo el fondo de la ventana, y el juego está en pausa). Un clic en un botón (`PlayerViewController.resolverBoton`) sale del modo en que se está y hace el comando, salvo Mirar en el modo mirar, que solo sale, como su tecla. Los botones no toman el foco al hacer clic (si no, Enter o Espacio los volverían a pulsar). Para el criterio de cambiar la tecla, `teclas.ts` tiene un mapa de teclas en uso (`usarTeclas`), que la especificación 6 completa con las del usuario (y con el que la barra se re-renderiza).

### Fuera de alcance

Iconos en los botones (texto por ahora). Barras configurables por el usuario. Pantalla completa.

---

## 6. Ayuda y teclas reasignables

### Problema

- No hay ningún lugar que diga qué teclas existen ni qué hace el mouse.
- Las teclas no se pueden cambiar: un jugador con otro layout o con preferencias distintas no tiene alternativa.

### Requisitos

- **AYUDA-1**: `?` (o el botón Ayuda) abre una `Ventana` con la ayuda de la pantalla de juego: los comandos por grupo con sus teclas actuales (del mapa de teclas) y lo que hace el mouse (clic izquierdo, clic derecho, pasar el mouse). Se arma desde el registro de comandos: un comando nuevo aparece solo.
- **AYUDA-2**: `o` (o el botón Opciones) abre la ventana de opciones, con una sección Teclas: cada comando con sus teclas. Se puede agregar una tecla (el juego pide "Pulsa una tecla", Escape cancela) y quitar una. Si la tecla ya es de otro comando, se pide confirmación para moverla. "Restaurar las teclas por defecto" también pide confirmación.
- **AYUDA-3**: Un comando puede quedarse sin teclas (todos se pueden hacer con los botones o los menús), salvo `menu` (Escape) y `ayuda` (`?`), que no se pueden reasignar ni quitar: así siempre hay una salida y una ayuda conocidas.
- **AYUDA-4**: Las teclas del usuario se guardan en `localStorage` (separadas de la partida, como pide la hoja de ruta) y se cargan al iniciar. Datos inválidos o de una versión vieja (un comando que ya no existe, una tecla repetida) se ignoran con un aviso en la consola del desarrollador, y se usan los valores por defecto para lo que falte.

### Criterios de aceptación

- La ayuda lista "Recoger: g"; después de reasignar recoger a `p`, lista "Recoger: p" y `p` recoge.
- Asignar `g` a esperar: pide confirmación; con "Sí", `g` espera y recoger queda sin `g`.
- "Restaurar" vuelve al mapa por defecto.
- Las teclas guardadas sobreviven a recargar el módulo de opciones (simular con `localStorage` en jsdom).
- Un `localStorage` con JSON roto o con un comando desconocido: se usan los valores por defecto y no lanza error.
- Escape y `?` no aparecen como reasignables.

### Diseño propuesto

- `utils/opciones/Opciones.ts`: lee y escribe `localStorage` (`rogueworld2.opciones`), validado con un esquema zod (`z` de `datos/esquemas/zod.ts`). Guarda solo las diferencias con el mapa por defecto.
- La ventana de opciones tiene secciones; la especificación 7 agrega la de pantalla.
- *Implementado así*: lo guardado es `{ version: 1, teclas: { <comando>: [teclas] } }`, con solo los comandos cuyas teclas difieren de las de por defecto (`diferenciasConElDefecto`); `Opciones.cargar()` (llamado en `App.tsx`) arma el mapa con `mapaDesdeGuardado`, que valida cada comando por separado: ignora con un `console.warn` los comandos desconocidos, los fijos, las teclas fijas y una tecla repetida (queda en el primer comando), y a los comandos sin teclas guardadas les quita las que el usuario les dio a otros. Otra versión, JSON roto o `localStorage` no disponible: los valores por defecto. No hay comando `menu`: Escape sigue siendo `TECLA_SALIR` (TECLA-1), y es fija como la ayuda (`COMANDOS_FIJOS`, `esTeclaFija` en `teclas.ts`). Reasignar está en `controllers/reasignarTeclas.ts` (`evaluarTecla`, `asignarTecla`, que suma la tecla al final, así la principal no cambia, `quitarTecla`, `restaurarTeclas`), y cada cambio se usa enseguida y se guarda (`Opciones.guardarTeclas`). `usarTeclas` avisa a los suscriptores (`suscribirseATeclas`): la barra se re-renderiza con `useMapaDeTeclas`. La ayuda (`components/VentanaAyuda.tsx`) sale de `seccionesDeLaAyuda` (`controllers/ayuda.ts`): los grupos del registro, "Ventanas y modos" (Escape, las listas) y el mouse, y tiene la opción "Cambiar las teclas" (`o`), que abre las opciones; `?` la cierra. Las opciones (`components/VentanaOpciones.tsx`, `ventana: { tipo: 'opciones' }`) son una `ListaDeOpciones` de los comandos por grupo (las opciones aceptan `grupo`, que muestra un encabezado) con sus teclas, Ayuda y Salir deshabilitadas con el motivo, y "Restaurar las teclas por defecto"; elegir un comando muestra sus teclas ("Agregar una tecla", "Quitar g", "Volver (Esc)"). Para que Escape cancele un paso sin cerrar la ventana, `Ventana` les pasa las teclas a su contenido antes de usar Escape, y `DialogoDeConfirmacion` se queda con todas las teclas (salvo Tab), así que dentro de una ventana tapa la lista de debajo. Ayuda y Opciones están en la barra y se pueden usar con la partida terminada.

### Fuera de alcance

Ayuda de otras pantallas (el menú principal tiene dos botones). Ayuda contextual por tile (la da el menú contextual). La enciclopedia y los consejos de primera vez (punto 25 de la hoja de ruta).

---

## 7. Tamaño del texto y del mapa

### Problema

- Los tiles miden 18 px fijos y el texto de la interfaz, el del navegador: en un monitor grande se ven chicos, y no se pueden agrandar.
- Cuántos tiles se ven depende de la resolución: con una pantalla más grande se ve más mapa (y se ve antes lo que se acerca), y con una chica, menos. El juego no debería dar ventaja ni desventaja por el monitor.
- Cada tile es un `PIXI.Text`, que se rasteriza por separado. Pesa cuando se redibuja toda la pantalla (al moverse), y con tiles más chicos había más celdas.

*Decisión (diciembre 2026)*: el tamaño de los tiles no es una opción. El mapa muestra **siempre la misma cantidad de celdas**, y lo que cambia con la resolución es cuántos píxeles mide cada una.

### Requisitos

- **TAM-1**: En las opciones, una sección Pantalla con el tamaño del texto de la interfaz (de 75% a 150%, de a 25, por defecto 100%). Los cambios se ven enseguida, sin reiniciar la partida.
- **TAM-2**: El mapa tiene siempre `CELDAS_DEL_MAPA` (51×35: impares, así el jugador queda en la celda del centro) celdas, sea cual sea el tamaño de la ventana. Cada celda es cuadrada y mide el mayor número par de píxeles con que la grilla entra en el espacio del mapa (2 como mínimo); la grilla queda centrada y lo que sobra es un margen negro. Al redimensionar, si cambia el tamaño de la celda, se rearma la grilla como en PANT-2 (el jugador sigue en el centro); si solo cambia el margen, se mueve.
- **TAM-3**: El tamaño del texto escala el sidebar, la consola, la barra, las ventanas y el tooltip (todo en `rem`), no el mapa. Como la barra crece con el texto, el espacio del mapa se achica y sus celdas también, pero no su cantidad.
- **TAM-4**: El tamaño del texto se guarda con las teclas (AYUDA-4), con la misma validación: un valor inválido se ignora con un aviso y se usa 100%.
- ~~**TAM-5**~~ *(pasó a la hoja de ruta, "Después: ideas sin orden")*: Se evalúa `BitmapText` (o sprites de una fuente en textura con `tint`) contra `PIXI.Text`: tiempo de un redibujo completo con celdas de 12 y de 28 px. Se cambia solo si la diferencia se nota jugando y si los actores siguen distinguiéndose sin la sombra (por ejemplo, con un fondo o un borde). La decisión y las medidas se anotan en esta especificación. Como la cantidad de celdas ya no depende de la resolución, la cantidad de textos que se redibujan es siempre la misma (1785).

### Criterios de aceptación

- Con el espacio del mapa de 960×600, las celdas miden 16 px (17 entra, pero no es par) y la grilla de 51×35 queda con un margen de 72 px a los lados y 20 arriba y abajo.
- Con el espacio de 1530×1050 miden 30 px, sin margen; con 1531×1051, también (el píxel que sobra queda a la derecha y abajo).
- Con un espacio más chico que la grilla, las celdas miden 2 px.
- La celda bajo el puntero descuenta el margen: en el espacio de 960×600, el punto (72, 20) es la celda 0,0 y el (71, 20) no es ninguna.
- El tamaño del texto al 125% pone `font-size: 125%` en la raíz del documento, y se guarda.
- Un tamaño del texto inválido guardado en `localStorage` (fuera de rango, que no sea de a 25 o que no sea un número) se ignora con un aviso y se usa 100%; las teclas guardadas se siguen usando.
- En la ventana de opciones, la sección Pantalla muestra el tamaño del texto; "Agrandar el texto" (o `+`) y "Achicar el texto" (o `-`) lo cambian, y en el extremo el botón está deshabilitado con el motivo.
- *(manual)* Redimensionar la ventana de Electron, o cambiar el tamaño del texto con la partida en curso, mantiene la cantidad de celdas y redibuja el mapa con el jugador en el centro.

### Diseño propuesto

- `utils/celdas.ts`: `CELDAS_DEL_MAPA` y `ajustarGrilla(ancho, alto)`, pura, que devuelve el tamaño de la celda y los márgenes. `GameScreenVC` usa el tamaño que devuelve en vez de la constante `tamañoTiles`, corre el stage por los márgenes y se los descuenta a la posición del puntero.
- El texto: el `font-size` de `html` (lo pone `Opciones`), y las hojas de estilo en `rem`.
- *Implementado así*: `cantidadDeCeldas` (PANT-2) se reemplazó por `ajustarGrilla` y `celdaEnLaGrilla` (que descuenta el margen; `null` en el margen). `GameScreenVC` arma siempre `CELDAS_DEL_MAPA` celdas del tamaño de `ajustarGrilla` y corre el stage por el margen; al redimensionar (`ajustarAlTamaño`) rearma la grilla solo si cambió el tamaño de la celda, y si no, solo la recentra. `Opciones` guarda `{ version: 1, teclas, pantalla: { tamañoTexto } }`, con `pantalla` solo si difiere de lo de por defecto (compatible con lo guardado antes: sigue siendo la versión 1), y valida `pantalla` aparte de las teclas: un tamaño inválido no descarta las teclas. `Opciones.tamañoDelTexto()`, `Opciones.cambiarTamañoDelTexto(porcentaje)` (lanza con uno que no está en `TAMAÑOS_DEL_TEXTO`) y `Opciones.cargar()` ponen el `font-size` de `document.documentElement`. La sección Pantalla de `VentanaOpciones` son dos botones que no toman el foco, deshabilitados en el extremo con el motivo en el `title` (no una lista: dos listas en la ventana se disputarían las flechas); sus teclas, `+` y `-`, fijas, solo valen con la lista de comandos a la vista (pidiendo una tecla, `+` se asigna al comando). La consola pasó de `14px` a `0.875rem`. TAM-5 no se hizo: medirlo pide la app corriendo y hoy el redibujo no se nota lento jugando, así que pasó a la hoja de ruta como mejora de rendimiento para más adelante.

### Fuera de alcance

Elegir el tamaño de los tiles o la cantidad de celdas. Fuentes elegibles, temas de color, un modo de alto contraste o para daltonismo (cuando haya información que dependa del color, cada spec agrega su texto o símbolo).

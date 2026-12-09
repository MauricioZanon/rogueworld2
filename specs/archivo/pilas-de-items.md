# Especificación: pilas de items

Punto 5 de la hoja de ruta (`../hoja-de-ruta.md`). Items apilables (flechas, monedas, piedras, bayas) con una `cantidad` en el estado de la instancia, y recoger y soltar parte de una pila con un selector de cantidad que se usa con el mouse o con el teclado.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos y estado de las pilas | Hecho | — |
| 2 | Recoger y soltar cantidades | Hecho | 1 |
| 3 | Interfaz de las pilas | Hecho | 2 |

### Decisiones de diseño (diciembre 2026)

- **La cantidad es estado de la instancia**: una pila es un solo `Item` con `cantidad`, no varios items iguales. Un item no apilable tiene siempre cantidad 1. El `peso` de un item es el de toda la pila.
- **Las pilas iguales se juntan solas**: un item apilable que entra a un inventario o a un tile donde ya hay una pila de la misma definición se suma a ella. La pila que ya estaba conserva su id de instancia; la que llega deja de existir. En un tile, la pila que creció pasa arriba: lo último que se dejó es lo que se ve.
- **Separar crea una instancia**: recoger o soltar parte de una pila deja el resto donde estaba (con su id) y mueve un item nuevo, con un id de instancia nuevo, salvo que se junte con otra pila en el destino.
- **Recoger rápido recoge todo lo que entra**: la tecla, el clic y el botón recogen la pila de arriba entera, o la parte que el actor puede cargar, sin preguntar. Elegir la cantidad es una opción aparte del menú contextual. Soltar una pila, en cambio, siempre pregunta cuántas (la respuesta por defecto es todas, así que Enter alcanza).
- **Sin tope por pila**: una pila puede tener cualquier cantidad. Lo que limita es el peso.

### Por qué este orden

1. **Los datos y el estado** primero: qué es apilable y cómo se juntan y se separan las pilas.
2. **Las acciones** sobre eso: recoger y soltar con cantidad, y lo que dice `accionesPosibles`.
3. **La interfaz** al final: el selector de cantidad y la cantidad en todo lo que nombra un item.

---

## 1. Datos y estado de las pilas

### Problema

Archivos: `src/datos/esquemas/definiciones.ts`, `src/datos/esquemas/componentes.ts`, `src/entidades/Item.ts`, `src/mapa/Tile.ts`, `src/entidades/inventario.ts`, `src/entidades/serializacion.ts`.

Cada item es una instancia suelta: veinte flechas serían veinte items en el inventario, cada uno con su letra. El crafteo y la recolección trabajan con cantidades.

### Requisitos

- **PILD-1**: Un item puede tener `apilable: true` en los datos (sin el campo, no es apilable).
- **PILD-2**: `nombreComp` puede tener `plural` (el nombre de más de una unidad: `arrows`); sin él, se usa `nombre`.
- **PILD-3**: Cada elemento de `inventarioComp.inicial` es un id o `{ id, cantidad }`, con `cantidad` entera mayor que 0. Una cantidad mayor que 1 de un item que no es apilable es un error que nombra el archivo, el actor y el campo.
- **PILD-4**: Contenido: `flecha`, `moneda`, `piedra` y `baya`, apilables. Los goblins llevan 3 monedas; el dungeon puede tener pilas de flechas o de monedas; en el claro del inicio hay un montón de piedras.
- **PILE-1**: `Item.cantidad`, entera y mayor que 0, es estado de la instancia. `crearItem(id, cantidad = 1)` lanza un error con una cantidad que no es entera o es menor que 1, o mayor que 1 en un item que no es apilable.
- **PILE-2**: `item.peso` es el de la pila (`pesoUnitario` × `cantidad`); `item.pesoUnitario`, el de la definición. `item.apilable` lee la definición.
- **PILE-3**: `item.nombreConCantidad(cantidad = item.cantidad)`: el `nombre` para 1 y `<cantidad> <plural>` para más (`5 arrows`).
- **PILE-4**: `item.apilaCon(otro)`: si son dos instancias distintas, apilables y de la misma definición. `item.juntar(otro)` le suma la cantidad de `otro` (que no se vuelve a usar).
- **PILE-5**: `item.separar(cantidad)`: con la cantidad completa devuelve el mismo item; con menos, se la resta y devuelve un item nuevo, con un id de instancia nuevo, con esa cantidad. Lanza un error con una cantidad que no es entera o está fuera de 1..`cantidad`.
- **PILE-6**: `tile.agregarItem(item)` junta el item con una pila igual del tile, si hay, y la pone arriba; si no, lo pone arriba. Devuelve la pila en que quedó. `tile.quitarItem(item, cantidad = item.cantidad)` saca la pila o, con menos, la separa; devuelve lo que sacó, o `null` si el item no estaba o la cantidad no es válida. Las dos registran el tile como modificado.
- **PILE-7**: `agregarAlInventario(actor, item)` y `quitarDelInventario(actor, item, cantidad)` (`entidades/inventario.ts`) hacen lo mismo con el inventario: la pila que ya estaba conserva su lugar en la lista. `crearEntidad` arma el inventario inicial con ellas, así que dos entradas del mismo item apilable quedan en una pila.
- **PILE-8**: Al morir, el inventario cae al tile con `agregarItem`: las pilas iguales se juntan.
- **PILE-9**: `serializar` guarda la `cantidad` de cada item del inventario si es mayor que 1, y `deserializar` la restaura. Un item que ya no es apilable con cantidad mayor que 1 es un error que nombra el item.

### Criterios de aceptación

- `items.json` tiene `flecha`, `moneda`, `piedra` y `baya`, apilables y con plural; la daga no es apilable.
- Un item con `apilable: "si"`, o un actor con `inicial` `[{ id: 'daga_oxidada', cantidad: 2 }]` o con cantidad 0, no se carga, y el error nombra el archivo, el id y el campo.
- Un goblin empieza con la daga y una pila de 3 monedas.
- `crearItem('flecha', 20)`: cantidad 20, peso 20 × el unitario; `crearItem('daga_oxidada', 2)`, `crearItem('flecha', 0)` y `crearItem('flecha', 1.5)` lanzan un error.
- `nombreConCantidad`: `arrow` con 1, `20 arrows` con 20, `3 arrows` si se le pasa 3.
- Agregar 5 flechas a un tile con 10 flechas debajo de una daga: el tile tiene la daga y, arriba, la pila de 15 (la que estaba, con su id).
- Agregar dos dagas a un tile: dos items (no se apilan).
- Quitar 4 de una pila de 10 del tile: devuelve un item nuevo de 4, con otro id, y en el tile quedan 6; quitar 11 o 0 devuelve `null` y no cambia nada; quitar la pila entera la saca.
- `agregarAlInventario` con monedas y una pila de monedas en el segundo lugar: la pila crece y sigue segunda.
- Muere un goblin con 3 monedas sobre un tile con 2 monedas: el tile tiene una pila de 5.
- `serializar` y `deserializar` conservan la cantidad; con un item no apilable con cantidad 2, el error nombra el item.

### Diseño propuesto

- `esquemaItem`: `apilable: z.boolean().optional()`. `esquemaNombre`: `plural` opcional, no vacío. `esquemaInventario.inicial`: `z.array(z.union([esquemaId, z.strictObject({ id, cantidad })]))`. La validación de que la cantidad sea de un apilable va con la de las referencias, en la segunda pasada de `cargarDefiniciones`.
- `Item`: `_cantidad` privado con getter; `juntar` y `separar` son los únicos que la cambian. `separar` usa `ContadorDeInstancias`.
- `Tile` sigue sin importar `Item` en tiempo de ejecución: usa los métodos de las instancias que recibe.

---

## 2. Recoger y soltar cantidades

### Problema

Archivos: `src/entidades/acciones/Recoger.ts`, `src/entidades/acciones/Soltar.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/utils/eventos/Eventos.ts`.

Con pilas, recoger y soltar tienen que poder mover una parte. Y con el peso, puede que entren algunas flechas pero no todas.

### Requisitos

- **PILA-1**: `Acciones.recoger(actor, item, cantidad = item.cantidad)` pasa esa cantidad del tile del actor a su inventario, con `quitarItem` y `agregarAlInventario`. Devuelve `false` (no consume el turno) si el item no está en el tile, si la cantidad no es entera o está fuera de 1..`cantidad`, si el actor no tiene inventario o si no puede cargar esa cantidad.
- **PILA-2**: `Acciones.soltar(actor, item, cantidad = item.cantidad)` pasa esa cantidad del inventario al tile, con `quitarDelInventario` y `agregarItem`. Devuelve `false` si no lo lleva o la cantidad no es válida.
- **PILA-3**: `cantidadQuePuedeCargar(actor, item)`: cuántas unidades de la pila le entran al actor por peso (de 0 a `cantidad`; todas si el item no pesa; 0 sin inventario). `puedeCargar(actor, item, cantidad = item.cantidad)`.
- **PILA-4**: Los eventos `recoger` y `soltar` tienen `cantidad` (cuántas unidades se movieron) e `item`, la pila en que quedaron (en el inventario o en el tile).
- **PILA-5**: En `accionesPosibles`, recoger el item de arriba:
  - si le entra toda la pila: `Recoger 5 arrows`;
  - si le entra una parte: `Recoger 3 arrows (no puedes cargar más)`, y la acción recoge esa parte;
  - si no le entra ninguna: el motivo de siempre (`No puedes cargar arrow: 29.9/30 kg.`).
  `ejecutarAccion(actor, tile, 'recoger')` recoge lo que le entra.

### Criterios de aceptación

- El jugador recoge 4 de 10 flechas: lleva 4 (un item nuevo), quedan 6 en el tile y consume el turno.
- Recoge flechas llevando ya una pila de flechas: la pila del inventario crece y no aparece otra.
- Recoger 0, 11 o 2.5 de 10: `false`, nada cambia.
- Recoger una pila que no entra entera: `false`; `cantidadQuePuedeCargar` dice cuántas entran y recoger esas sí se puede.
- Suelta 3 de 5 monedas sobre un tile con 2 monedas: lleva 2, el tile tiene una pila de 5 arriba, consume el turno.
- Soltar más de las que lleva: `false`.
- Los eventos dicen la cantidad movida y la pila en que quedaron.
- `accionesPosibles` sobre una pila que entra entera dice `Recoger 10 arrows`; sobre una que entra en parte, `Recoger 3 arrows (no puedes cargar más)`, y ejecutarla recoge 3; sobre una que no entra, está bloqueada con el motivo.

### Diseño propuesto

- `Recoger` y `Soltar` validan la cantidad con una función compartida (`esCantidadValida(item, cantidad)` en `inventario.ts`).
- Las pilas no cambian el símbolo del tile, pero `quitarItem` igual registra el tile como modificado (el guardado del punto 8 va a guardar los chunks modificados).

### Fuera de alcance

Que la IA recoja items, elegir qué item del tile recoger cuando hay varios (hoy, el de arriba; llega con los contenedores, punto 24) y un tope de cantidad por pila.

---

## 3. Interfaz de las pilas

### Problema

Archivos: `src/vistas/componentes/`, `src/vistas/gamescreen/components/VentanaInventario.tsx`, `src/vistas/gamescreen/controllers/controlInventario.ts`, `src/vistas/gamescreen/controllers/menuContextual.ts`, `src/vistas/gamescreen/utils/`.

Hay que poder elegir cuántas unidades mover, con el mouse y con el teclado, y ver cuántas hay en todo lo que nombra un item.

### Requisitos

- **PILI-1**: Todo lo que nombra un item muestra su cantidad con `nombreConCantidad`: el inventario, `Aquí hay` en el sidebar, la descripción del tile (mirar, tooltip, título del menú contextual) y los mensajes de la consola (`Recoges: 5 arrows.`, con la cantidad movida).
- **PILI-2**: `SelectorDeCantidad` (`vistas/componentes/`), reusable: un número entre 1 y un `maximo`, que empieza en `inicial` (por defecto el máximo), con botones `−`, `+` y `Todo`, el máximo a la vista (`de 30`), un `detalle` opcional de la cantidad elegida (el peso) y los botones `Aceptar (Enter)` y `Cancelar (Esc)`. Con el teclado: `↑` / `→` suman uno, `↓` / `←` restan uno, `Inicio` va a 1, `Fin` al máximo, los dígitos escriben el número (el primero reemplaza el que había), `Retroceso` borra un dígito, Enter acepta y Escape cancela. Nunca se pasa del máximo ni baja de 1; vacío, no se puede aceptar. Mientras está abierto se queda con todas las teclas (salvo Tab), también dentro de una ventana.
- **PILI-3**: En el inventario, soltar una pila de más de una unidad (con la acción Soltar o en el modo soltar) muestra el selector, con todas elegidas; un item de una unidad se suelta directo. Aceptar suelta esa cantidad (y cierra el inventario si consumió el turno); Escape vuelve a la lista sin cerrar el inventario.
- **PILI-4**: En el menú contextual del tile del jugador, si se puede recoger una pila de la que entra más de una unidad, después de Recoger aparece `Recoger una parte…`, que abre una ventana con el selector (el máximo es lo que le entra, el detalle el peso). Aceptar la recoge (pasa por el turno del jugador); Escape la cierra.

### Criterios de aceptación

- El inventario con 20 flechas muestra `20 arrows`; `Aquí hay` y la descripción del tile, `10 arrows`.
- Recoger 5 flechas escribe `Recoges: 5 arrows.`; soltar una de ellas, `Sueltas: arrow.`
- El selector: empieza en el máximo; `−` y `↓` restan, sin bajar de 1; `+` y `↑` suman, sin pasar del máximo; escribir `1` y `2` deja 12; escribir `99` con máximo 30 deja 30; `Retroceso` hasta vaciarlo deshabilita Aceptar; `Inicio` deja 1 y `Todo`/`Fin` el máximo; Enter y el botón Aceptar llaman a `alConfirmar` con la cantidad; Escape y Cancelar, a `alCancelar`.
- En el inventario, elegir Soltar sobre 20 flechas muestra el selector; aceptar con 5 suelta 5 y cierra el inventario; Escape vuelve a la lista con el inventario abierto. Soltar la daga no muestra el selector.
- En el modo soltar, elegir la pila muestra el selector.
- El menú contextual sobre el tile del jugador con 10 flechas tiene `Recoger 10 arrows` y `Recoger una parte…`; con una daga, no tiene `Recoger una parte…`. Elegirla abre la ventana del selector; aceptar con 4 recoge 4.

### Diseño propuesto

- `ItemMostrado` lleva `cantidad` y `pesoUnitario`, y su `nombre` ya viene con la cantidad.
- `soltarItem(indice, cantidad?)` en `controlInventario.ts`; `VentanaInventario` guarda qué item está soltando y dibuja el selector en lugar de las acciones.
- Ventana nueva en el store: `{ tipo: 'recogerParte', posicion }`. Como el juego está en pausa, el máximo y el peso se calculan al dibujarla. `menuContextual.ts` agrega la opción (`recogerParte`, que no es una acción de la lógica: abre la ventana).

### Fuera de alcance

Dividir o juntar pilas dentro del inventario a mano y arrastrar con el mouse.

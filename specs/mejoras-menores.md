# Mejoras menores

Lista de mejoras y errores encontrados probando el juego a mano. No es una especificación: es donde se anotan para no perderlos. Si un punto resulta grande, se le escribe su propia especificación en `specs/`.

Cada punto tiene un identificador `MEN-n`, que no se reutiliza. Un punto nuevo suma su fila en la tabla y su sección. Tipo: mejora o error. Estado: pendiente, en curso o hecho.

| Id | Punto | Tipo | Estado |
| --- | --- | --- | --- |
| MEN-1 | Shift+Tab vuelve a la pestaña anterior | Mejora | Hecho |
| MEN-2 | Inventario dividido por categorías | Mejora | Hecho |
| MEN-3 | Pantalla de personaje con pestañas | Mejora | Hecho |
| MEN-4 | Las skills se descubren | Mejora | Hecho |
| MEN-5 | Minar desde el menú de acciones pide la dirección | Error | Hecho |
| MEN-6 | Craftear con los items a 6 tiles, incluidos los contenedores abiertos | Mejora | Hecho |
| MEN-7 | Lo que necesita la receta, en el panel de la derecha | Mejora | Hecho |

## MEN-1: Shift+Tab vuelve a la pestaña anterior

En los menús en los que Tab cambia de pestaña, Shift+Tab debería retroceder a la anterior.

**Dónde**: las ventanas que usan `Tab` son `VentanaContenedores`, `VentanaCrafteo`, `VentanaEnciclopedia`, `VentanaOrdenes` y `VentanaCreacion`.

## MEN-2: Inventario dividido por categorías

El inventario debería estar dividido por categorías.

## MEN-3: Pantalla de personaje con pestañas

La pantalla de personaje (`VentanaPersonaje`) debería estar dividida en algunas pestañas, para que no esté toda la información en una lista larga.

## MEN-4: Las skills se descubren

-   Las skills con nivel 0 y 0 % de avance no deberían aparecer en la lista de skills, para que el jugador las vaya descubriendo.
-   Al descubrir cada una, debería aparecer una notificación en la consola.

## MEN-5: Minar desde el menú de acciones pide la dirección

**Qué pasa**: al abrir el menú de acciones (barra espaciadora) rodeado de `stone wall`, aparece una sola opción de minar: `Mine the stone wall (east)`.

**Qué debería pasar**:

1.  En el menú aparece la acción `Mine`, sin dirección.
2.  Al elegirla, el menú se cierra y el jugador indica con el numpad en qué dirección quiere minar.
3.  Si el tile es válido, lo mina. Si no, avisa que ahí no se puede minar.

**Dónde**: `accionesDelLugar`, en `src/vistas/gamescreen/controllers/menuDeAcciones.ts`. Las acciones de `UNA_SOLA_VEZ` con el mismo texto se muestran una sola vez, con la dirección del primer tile que se encuentra; por eso las demás paredes no aparecen.

## MEN-6: Craftear con los items a 6 tiles, incluidos los contenedores abiertos

El menú de crafteo debería considerar los items que están en un radio de 6 tiles, incluso los que están en contenedores abiertos.

Los fuegos y los talleres que pide una receta también cuentan en ese radio.

**Dónde**: `itemsCercanos`, en `src/entidades/crafteo/crafteo.ts`. Hoy cuenta el inventario y el suelo del tile del jugador y de los de al lado.

## MEN-7: Lo que necesita la receta, en el panel de la derecha

En el menú de crafteo, los items necesarios para la receta deberían estar en el panel de la derecha.

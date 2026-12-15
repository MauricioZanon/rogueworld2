# Especificación: mejoras de la interfaz

**Cerrada** (diciembre 2026): todos los puntos están hechos.

Cuatro mejoras chicas de la pantalla de juego (diciembre 2026): la consola separada por turnos y con colores, el tooltip del mouse que no se queda pegado y el menú de acciones con lo que se puede hacer ahí primero.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | El número de turno del jugador | Hecho | — |
| 2 | La consola dividida por turnos | Hecho | 1 |
| 3 | Colores en la consola | Hecho | — |
| 4 | El tooltip solo si se movió el mouse en este turno | Hecho | 1 |
| 5 | El menú de acciones: primero lo de este lugar | Hecho | — |

### Decisiones de diseño

- **Un turno del jugador** empieza cuando le toca (el juego espera su tecla) y dura hasta que le vuelve a tocar: incluye lo que hace él y todo lo que hacen los demás hasta su próximo turno. Una acción que no consume el turno (caminar contra una pared, un motivo) no abre un turno nuevo. El número no se guarda: es solo para la vista, y empieza en 0 con cada partida y al cargar.
- **La consola sigue con lo nuevo arriba**, también dentro de un turno. Cada turno es un bloque, separado del anterior por una línea, y los bloques de los turnos anteriores se ven más apagados.
- **Los colores tienen un significado fijo** (`COLORES_CONSOLA` en `MensajeConsola.ts`): los nombres de los actores según su actitud con el jugador (enemigo, neutral, aliado), el daño que hace el jugador y el que recibe, la curación, los items, lo bueno (una skill que sube, un efecto que termina) y lo malo (un efecto perjudicial). El texto no cambia: los colores se agregan resaltando partes de la frase (`MensajeConsola.resaltado`), así que los tests que miran el texto siguen sirviendo.
- **El tooltip** (y el recuadro de la celda bajo el mouse) se ve solo si el puntero se movió en el turno actual del jugador: al pasar el turno sin tocar el mouse, desaparece, aunque el mapa se mueva debajo. Vuelve en cuanto se mueve el mouse.
- **El menú de acciones** empieza con el grupo `Here`: las acciones posibles ahora en el tile del jugador y en los de al lado que ve, las que dependen del lugar (abrir o cerrar una puerta, beber agua, recoger, subir o bajar, abrir un cofre, hablar, accionar un mecanismo, meditar, recolectar...), con la dirección (`Open the door (north)`). Beber y recolectar el mismo recurso aparecen una sola vez. Después, como antes, los comandos que se pueden usar y los que no, con el motivo; un comando cuya acción ya está en `Here` (recoger, cerrar, subir, bajar, beber, recolectar) no se repite.

## 1. El número de turno del jugador

**NTUR-1**: `EventManager.turnoDelJugador()` devuelve el número del turno del jugador en curso.

Criterios de aceptación:
- Al empezar (cola nueva con el jugador), es 1.
- Después de una acción del jugador que consume el turno y de que actúen los demás, cuando le vuelve a tocar, es 2.
- Lo que pasa durante la acción del jugador y durante las acciones de los demás tiene el mismo número.
- Una acción que no consume el turno no cambia el número.
- `reiniciar` lo vuelve a empezar.

## 2. La consola dividida por turnos

**CONT-1**: cada `MensajeConsola` guarda el turno del jugador en el que se creó (`turno`).

**CONT-2**: la consola agrupa los mensajes seguidos del mismo turno en un bloque (`.turno-consola`); los bloques de los turnos anteriores llevan la clase `turno-anterior`.

Criterios de aceptación:
- Dos mensajes del mismo turno están en el mismo bloque; uno de otro turno, en otro.
- El orden no cambia: lo nuevo primero.
- Solo el bloque del turno más reciente no lleva `turno-anterior`.

## 3. Colores en la consola

**COLC-1**: `MensajeConsola.resaltado(texto, resaltes, estilosBase)` arma un mensaje con el texto partido en partes: cada aparición (palabra entera) de un resalte va con sus estilos; el resto, con los de base. El texto unido es el mismo.

**COLC-2**: los mensajes de combate y de magia resaltan los nombres de los actores (por actitud con el jugador) y el daño (el que hace el jugador, el que recibe; el de otros, sin resaltar). Un crítico va en negrita. La muerte: `You kill the goblin!`, `The goblin kills you!`, `The goblin kills the zombie!`, con los nombres resaltados y la del jugador en rojo y negrita.

**COLC-3**: los mensajes de items resaltan el item; los de la IA, el actor; la curación, en verde; una skill que sube, en el color de lo bueno; un efecto perjudicial que empieza o empeora, en el de lo malo, y uno que termina, en el de lo bueno.

Criterios de aceptación:
- `resaltado('You hit the goblin: 3 damage.', [goblin, 3 damage])` tiene cinco partes y el mismo texto.
- No resalta dentro de otra palabra (`rat` en `pirate`) y, entre dos resaltes que se pisan, el más largo (`goblin archer` antes que `goblin`).
- `You hit the goblin: 3 damage.`: `goblin` en el color de enemigo y `3 damage` en el del daño hecho. `The goblin hits you: 2 damage.`: `2 damage` en el del daño recibido.
- Un aldeano neutral se nombra en el color de neutral.
- `You pick up: bread.`: `bread` en el color de los items.

## 4. El tooltip solo si se movió el mouse en este turno

**TOOL-1**: `registrarMovimientoDelPuntero()` (en `utils/tooltip.ts`) anota el turno del jugador en que se movió el mouse; `GameScreenVC` la llama en `pointermove`. `sincronizarTooltip` no muestra nada si el turno actual es otro.

Criterios de aceptación:
- El mouse se movió en este turno: hay tooltip.
- El jugador hace una acción que consume el turno y le vuelve a tocar, sin mover el mouse: no hay tooltip.
- Se mueve el mouse otra vez: vuelve el tooltip.

## 5. El menú de acciones: primero lo de este lugar

**MENL-1**: `accionesDelLugar(jugador)` (en `controllers/menuDeAcciones.ts`) devuelve las acciones posibles (sin motivo) de `ACCIONES_DEL_LUGAR` en el tile del jugador y en los de al lado que ve, cada una con el tile y el texto con la dirección. `beber` y `recolectar` con el mismo texto, una sola vez (la del tile más cercano).

**MENL-2**: el menú de acciones las muestra primero, en el grupo `Here`; elegir una hace esa acción sobre ese tile (`elegirDelMenu`, como el menú contextual). Los comandos del menú cuya acción ya está en `Here` no se repiten. Se agrega el comando beber (`q`) al menú. Con la partida terminada, `Here` está vacío.

Criterios de aceptación:
- Con una puerta cerrada al norte, la primera opción es `Open the door (north)` y elegirla la abre.
- Con agua en dos tiles de al lado, `Drink the water` aparece una sola vez.
- Con un item a los pies, `Pick up` está en `Here` y el comando recoger no aparece en `You can`.
- Sin nada cerca, no hay grupo `Here`, y beber está en `Not now` con su motivo.

## Fuera de alcance

- Guardar la consola con la partida.
- Elegir los colores en las opciones.
- Teclas para las acciones de `Here`: se eligen con la letra, las flechas o el mouse.

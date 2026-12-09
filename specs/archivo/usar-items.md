# Especificación: usar items (consumibles)

Punto 11 de la hoja de ruta (`../hoja-de-ruta.md`). Items que se comen, se beben o se usan: curan, aplican efectos (punto 4) o los quitan, y se gastan. En el inventario, cada item muestra sus acciones (comer, beber o usar; equipar; soltar) y, al resaltarlo, una descripción en lenguaje simple de lo que es y lo que hace.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos de uso | Hecho | — |
| 2 | La acción de usar | Hecho | 1 |
| 3 | Interfaz y contenido | Hecho | 2 |

### Decisiones de diseño (diciembre 2026)

- **Un componente en los datos de los items**: `usoComp`, con el `verbo` (`comer`, `beber` o `usar`: cómo se nombra la acción) y lo que hace: `curacion` (vida que devuelve en el momento, sin pasar de la máxima), `efectos` (ids de `efectos.json` que aplica) y `quitaEfectos` (ids que quita: el antídoto). Tiene que hacer al menos una de las tres cosas. Los efectos se validan al cargar: un id que no existe es un error con su campo.
- **Usar gasta una unidad**: todo item usable de este punto es consumible. Usar una unidad de una pila la separa y la gasta; el resto queda en el inventario. Los items que se usan sin gastarse (herramientas, cargas) llegan con sus sistemas (17).
- **Lo que no haría nada no se puede usar, y se explica**: una poción de curación con la vida llena o un antídoto sin estar envenenado están deshabilitados con el motivo (`No te haría nada: ya tienes toda la vida.`). Un item que aplica un efecto siempre se puede usar (renueva la duración, como `Efectos.aplicar`).
- **Cuesta un turno normal**: comer, beber y usar cuestan lo mismo que caminar. La duración de comer queda para la decisión pendiente de la escala del tiempo (antes del 15); hasta entonces, el pan no alimenta: cura despacio con un efecto (`saciado`).
- **Dos comandos y la acción del item**: `usar` (tecla `a`, también en la barra de acciones) abre el inventario con los items que se pueden usar; `comer` (tecla `E`) con los que se comen o se beben. En el inventario, elegir un item muestra su acción de uso con su verbo (`Comer`, `Beber`, `Usar`) antes de Equipar y Soltar; si no se puede, deshabilitada con el motivo. Dentro del inventario, las teclas de usar y de comer no cambian de modo (como lo hace soltar): `a` es la letra del primer item, y reservarla correría todas las letras.
- **Examinar es resaltar**: la descripción del item (qué hace, cuánto pesa) se ve debajo de la lista mientras el item está resaltado, con el mouse o con las flechas, en todos los modos del inventario. No hay una acción Examinar aparte: pasar el mouse explica.
- **La consola cuenta lo que pasa**: `Comes: bread.`, `Bebes: healing potion. Recuperas 20 de vida.`; los efectos que empiezan y terminan ya se avisan (`Te afecta: saciado.`, `Ya no te afecta: envenenado.`).
- **No hay estado nuevo**: lo usable es un dato de la definición, y el inventario y los efectos ya se guardan. Guardar y cargar conserva las pociones del inventario y el efecto del pan a medias.

### Por qué este orden

1. **Los datos** primero: qué hace cada item usable, validado al cargar.
2. **La acción**: usar, con sus motivos y su evento.
3. **La interfaz y el contenido**: los comandos, el inventario, la descripción, la consola y los items nuevos.

---

## 1. Datos de uso

### Problema

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/Item.ts`, `src/entidades/Entidad.ts`.

El pan y las bayas no sirven para nada, y no hay forma de curarse salvo esperar.

### Requisitos

- **USOD-1**: `usoComp` en los items: `verbo` (`comer`, `beber` o `usar`), `curacion` (número > 0, opcional), `efectos` (ids de efectos, opcional) y `quitaEfectos` (ids de efectos, opcional). Es estricto (un campo desconocido es un error) y tiene que tener al menos una de `curacion`, `efectos` o `quitaEfectos` con algo.
- **USOD-2**: Los ids de `usoComp.efectos` y `usoComp.quitaEfectos` tienen que ser efectos de `efectos.json`; si no, es un error de carga con el archivo, el id del item y el campo (`items.json: pan: usoComp.efectos.0: no existe el efecto: ...`).
- **USOD-3**: `item.usoComp` se lee de la definición, como `armaComp`.

### Criterios de aceptación

- Un item con `usoComp` que cura, aplica un efecto y quita otro se carga, y su `usoComp` es el de los datos.
- Un `usoComp` sin `curacion`, `efectos` ni `quitaEfectos` (o con las listas vacías), con un `verbo` desconocido, con una `curacion` de 0 o con un campo desconocido es un error de carga con su campo.
- Un `usoComp.efectos` o `quitaEfectos` con un efecto que no existe es un error de carga que lo nombra.

---

## 2. La acción de usar

### Requisitos

- **USOA-1**: `motivoParaNoUsar(actor, item)`: `undefined` si el actor puede usar el item ahora; si no, por qué, en una frase para el jugador: `No se puede usar.` (sin `usoComp`), `No lo llevas.` (no está en `inventarioComp.items`), o `No te haría nada: ...` si no aplica efectos y nada de lo que hace sirve ahora (`ya tienes toda la vida`, `no estás envenenado`, unidas con `y`).
- **USOA-2**: `Acciones.usar(actor, item)`: si hay motivo, devuelve `false` (no consume el turno). Si no, saca una unidad del inventario (`quitarDelInventario`; el resto de la pila queda), cura `curacion` sin pasar de la `saludMaxima`, emite `usar` (`actor`, `item`: la unidad gastada, `verbo`, `curado`: la vida que recuperó de verdad), quita los `quitaEfectos` que tenga (`Efectos.quitar`) y aplica los `efectos` (`Efectos.aplicar`). Devuelve `true`.
- **USOA-3**: El turno cuesta lo normal (`aiComp.multiplicadorDeCosto` no cambia).

### Criterios de aceptación

- Con 30 de 50 de vida, beber la poción de curación deja 50 (no 50 + 20 − 20 de más), gasta la poción y emite `usar` con `curado` 20; con 45, `curado` es 5.
- Con la vida llena, la poción no se puede usar: `motivoParaNoUsar` dice `No te haría nada: ya tienes toda la vida.` y `Acciones.usar` devuelve `false` sin gastarla.
- El antídoto quita el veneno; sin veneno, `No te haría nada: no estás envenenado.`
- Comer el pan aplica `saciado`, también con la vida llena.
- Comer una baya de una pila de 5 deja 4 (la misma pila, con su id).
- Usar un item que no lleva, o la daga, devuelve `false`.
- Guardar y cargar con una poción en el inventario y `saciado` a medias conserva la poción y el tiempo restante del efecto.

---

## 3. Interfaz y contenido

### Requisitos

- **USOI-1**: Comandos `usar` (tecla `a`, `Usar`) y `comer` (tecla `E`, `Comer o beber`), en el grupo Acciones. `usar` está en la barra de acciones; deshabilitado con `No llevas nada que se pueda usar.` si no lleva ningún item con `usoComp`.
- **USOI-2**: `usar` abre el inventario en el modo `usar` (título `¿Qué usas?`), con solo los items que tienen `usoComp`; `comer`, en el modo `comer` (`¿Qué comes o bebes?`), con los que se comen o se beben. Los que no se pueden usar ahora están deshabilitados con el motivo. Elegir uno lo usa y cierra la ventana. Si no hay ninguno, la consola lo dice (`No llevas nada que se pueda usar.`, `No llevas nada para comer ni beber.`) y no se abre.
- **USOI-3**: En el modo `ver`, elegir un item usable muestra primero su acción de uso con su verbo (`Comer`, `Beber`, `Usar`) y la tecla de su comando (`comer` para comer y beber, `usar` para usar), deshabilitada con el motivo si no se puede. Elegirla usa el item y cierra la ventana.
- **USOI-4**: `describirItem(item)` describe el item en lenguaje simple, una frase por línea: lo que hace al usarse (`Cura 20 de vida.`, `Quita: envenenado.`, `Te deja saciado 2 min: Recuperas 1 de vida cada 10 segundos.`), si es un arma (`Arma de una mano: daño 3–7.`, `Arma a dos manos: ...`) o se lleva puesto (`Se lleva en el torso.`, `Armadura +2.`), los modificadores que da (`Esquiva -1.`) y el peso (`Pesa 0.3 kg.`, o en una pila `Pesa 0.02 kg cada uno (0.4 kg en total).`). Es el `detalle` de cada item en la lista del inventario, en todos los modos.
- **USOI-5**: La consola dice lo que usa el jugador: `Comes: bread.`, `Bebes: healing potion. Recuperas 20 de vida.`, `Usas: ...`. La vida recuperada se redondea; si es 0, no se dice.
- **USOI-6**: Contenido: el pan (comer, efecto `saciado`: 1 de vida cada 10 segundos durante 2 minutos), la hierba curativa (comer, apilable, efecto `regeneracion`), la poción de curación (beber, cura 20), el antídoto (beber, quita `veneno`) y la baya (comer, cura 1). Los nuevos aparecen en las habitaciones del dungeon; el jugador sigue empezando con el pan.

### Criterios de aceptación

- `a` abre `¿Qué usas?` con la poción y el pan, pero no la daga; con la vida llena, la poción está deshabilitada con su motivo. Elegir el pan lo come, cierra la ventana y deja `Comes: bread.` en la consola.
- `E` sin nada para comer ni beber no abre la ventana y lo dice en la consola.
- En el inventario, elegir la poción con 30 de vida muestra `Beber` (con la tecla `E`) antes de Soltar; elegirla deja `Bebes: healing potion. Recuperas 20 de vida.`
- Al resaltar la poción en el inventario se ve `Cura 20 de vida.` y su peso; al resaltar la cota de malla, `Se lleva en el torso.`, `Armadura +2.` y `Esquiva -1.`
- El botón Usar de la barra abre el modo usar; sin items usables está deshabilitado con el motivo.
- La ayuda muestra los dos comandos con sus teclas.

### Fuera de alcance

Hambre, sed y nutrición (15): el pan no alimenta todavía. Items que se usan sin gastarse, cargas y herramientas (17); usar un item del piso sin recogerlo; usar un item sobre otro actor o sobre un tile; arrojar (13); la IA que usa consumibles (14); comida en mal estado y la confirmación antes de comerla (15, 19); cuánto tarda comer (la escala del tiempo, antes del 15); la descripción de los items en el tooltip y en el modo mirar.

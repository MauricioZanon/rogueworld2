# Especificación: equipo

Punto 10 de la hoja de ruta (`../hoja-de-ruta.md`). Armas y armaduras que se equipan en ranuras, cambian el ataque y dan modificadores a los stats (punto 3). Una ventana de equipo con las ranuras, que se usa con el mouse o con el teclado y compara cada item con lo que ya se lleva puesto. Los goblins y los esqueletos pelean con su arma.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos y estado del equipo | Hecho | — |
| 2 | Equipar y quitar | Hecho | 1 |
| 3 | El arma en el combate y el contenido | Hecho | 2 |
| 4 | Interfaz del equipo | Hecho | 2, 3 |

### Decisiones de diseño (diciembre 2026)

- **Siete ranuras**: `manoPrincipal`, `manoSecundaria`, `cabeza`, `torso`, `piernas`, `pies` y `espalda`. Todos los que tienen inventario tienen las siete (las razas, en el 26, podrán cambiarlo). Un actor sin `inventarioComp` (el zombi) no se equipa nada.
- **Dos componentes en los datos de los items**: `armaComp` (`daño` `{ min, max }`, `dosManos` opcional y `modificadores` opcionales) va siempre en la mano principal; `armaduraComp` (`ranura`, `armadura` opcional y `modificadores` opcionales) va en cualquier otra ranura, también la mano secundaria (el escudo). Un item tiene uno o ninguno; un item apilable no se equipa (las flechas van a un carcaj, con los ataques a distancia: 13).
- **Todo lo que no es el daño del arma es un modificador** (punto 3): la `armadura` de una armadura es un `+N` a `armadura`, y los `modificadores` (el `-1` a `esquiva` de la cota de malla, el `+2` a `esquiva` del escudo) se agregan tal cual. Su fuente es `equipo:<idInstancia>` y su nombre, el del item, así que el sidebar y las explicaciones ya los muestran. Se agregan al equipar y se quitan al quitar, como los de los efectos, y se guardan en `modificadores`.
- **El daño del arma reemplaza al ataque natural**: con un arma en la mano principal, la tirada de daño es la del arma (más la fuerza, como hasta ahora); sin arma, la del ataque natural (`combateComp.dañoDesarmado`). Las fórmulas del combate no cambian.
- **Lo equipado sigue siendo carga**: sale de la lista de items del inventario (`inventarioComp.items`) y pasa a `inventarioComp.equipo`, pero su peso se sigue contando. Por eso quitar algo nunca falla por peso.
- **Equipar cambia lo que haya**: si la ranura está ocupada, lo que había vuelve al inventario en la misma acción. Un arma a dos manos ocupa las dos manos: equiparla quita lo de la mano secundaria, y equipar algo en la mano secundaria quita el arma a dos manos.
- **Cuesta tiempo según la ranura**: equipar o quitar cuesta un turno multiplicado por el costo de la ranura (`aiComp.multiplicadorDeCosto`): las manos 1, la cabeza y la espalda 2, los pies 3, las piernas 4 y el torso 5. Equipar suma el costo de su ranura y el de las ranuras de lo que quita. Ponerse una cota de malla no es una actividad de varios turnos (el 6): es un turno largo.
- **El estado inicial va en los datos**: `inventarioComp.equipoInicial` (ids de items) se equipa al crear el actor, sin costo ni eventos. El goblin empieza con la daga y el esqueleto con un garrote; los dos vuelven al ataque natural de `humanoide` (puños de 1 a 4), así que su daño con el arma es el mismo que antes: el balance del punto 9 no cambia.
- **Guardar y cargar conserva el equipo**: cada item en su ranura, con su id de instancia, y los modificadores que da (ya van en `modificadores`).

### Por qué este orden

1. **Los datos y el estado** primero: qué se puede equipar, dónde, y cómo se guarda.
2. **Las acciones**: equipar y quitar, con su costo y sus modificadores.
3. **El combate y el contenido**: el arma cambia el daño, y los monstruos llevan la suya.
4. **La interfaz** al final: la ventana de equipo, la comparación y los mensajes.

---

## 1. Datos y estado del equipo

### Problema

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/esquemas/efectos.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/inventario.ts`, `src/entidades/serializacion.ts`, `src/entidades/EntidadFactory.ts`.

Los items solo tienen peso: la daga, la espada y el escudo no sirven para nada.

### Requisitos

- **EQD-1**: `armaComp` en los items: `daño` (`{ min, max }`, enteros, `0 ≤ min ≤ max`), `dosManos` (opcional) y `modificadores` (opcional, con el formato de los de los efectos). `armaduraComp`: `ranura` (una de las seis que no son `manoPrincipal`), `armadura` (entero ≥ 0, opcional) y `modificadores` (opcional). Un item con los dos, o un item apilable con uno de los dos, es un error de carga.
- **EQD-2**: `inventarioComp.equipoInicial` en los actores: ids de items que se equipan al crear el actor. Tienen que ser items equipables (error de carga si no lo son o no existen) y no pueden ocupar la misma ranura (contando las dos manos de un arma a dos manos).
- **EQD-3**: El estado es `inventarioComp.equipo`: el item de cada ranura ocupada (un arma a dos manos está solo en `manoPrincipal`). `ranuraDe(item)` dice la ranura de un item (o `null` si no es equipable) y `ranurasQueOcupa(item)`, todas las que ocupa.
- **EQD-4**: `pesoCargado` suma lo equipado.
- **EQD-5**: `crearEntidad` equipa el `equipoInicial` (con sus modificadores), sin costo ni eventos.
- **EQD-6**: `serializar` guarda el equipo (`equipo`: cada ranura con su item serializado) y `deserializar` lo reconstruye y reserva sus ids. Un item guardado en una ranura que ya no es la suya (los datos cambiaron) es un error que nombra el item.

### Criterios de aceptación

- Un item con `armaComp` y `armaduraComp`, uno apilable con `armaComp`, un `armaComp.daño.min` mayor que el `max` y una `armaduraComp.ranura` `manoPrincipal` son errores de carga con su campo.
- Un `equipoInicial` con un item que no es equipable, o con dos items de la misma ranura (o una lanza y un escudo), es un error de carga.
- Un goblin nuevo tiene la daga en `manoPrincipal`, no en `items`, y su peso cargado la cuenta.
- Guardar y cargar un actor con un arma y una armadura conserva cada item en su ranura (con su id) y sus stats (la armadura) dan lo mismo.

---

## 2. Equipar y quitar

### Requisitos

- **EQA-1**: `Acciones.equipar(actor, item)`: el item tiene que estar en `inventarioComp.items` y ser equipable; si no, devuelve `false` (no consume el turno). Pasa a su ranura; lo que ocupaba sus ranuras vuelve al inventario (al final de la lista) y pierde sus modificadores; el item agrega los suyos. Emite `equipar` (`actor`, `item`, `ranura`, `quitados`).
- **EQA-2**: `Acciones.desequipar(actor, ranura)`: si la ranura tiene un item, lo pasa al final del inventario, le quita sus modificadores y emite `desequipar` (`actor`, `item`, `ranura`); si está vacía, devuelve `false`.
- **EQA-3**: El costo es el de la Decisión: `COSTO_DE_RANURA` por el turno normal.
- **EQA-4**: Al morir, lo equipado queda en el tile, con el resto del inventario.

### Criterios de aceptación

- Equipar la espada corta: queda en `manoPrincipal`, sale de los items, y el turno cuesta 1. Equipar después la daga devuelve la espada al inventario.
- Equipar la cota de malla suma 2 a `armadura` y resta 1 a `esquiva`, con el nombre del item en la explicación; quitarla los deja como estaban. El turno cuesta 5 veces el normal.
- Equipar la lanza con el escudo puesto devuelve el escudo al inventario; equipar el escudo con la lanza puesta devuelve la lanza.
- Equipar un item que no lleva, o el pan, devuelve `false`; quitar de una ranura vacía, también.
- Un goblin que muere deja su daga en el tile.

---

## 3. El arma en el combate y el contenido

### Requisitos

- **EQC-1**: `ataqueDe(actor)` devuelve la tirada de daño (`{ min, max }`) y el arma, si tiene una en la mano principal; si no, el ataque natural. `resolverAtaque`, `rangoDeDaño` y `dañoEsperado` lo usan (así también la peligrosidad).
- **EQC-2**: Contenido: la daga oxidada (2 a 6), el garrote (2 a 5), la espada corta (3 a 7), el hacha (3 a 8, `-1` a `punteria`) y la lanza (4 a 9, a dos manos); el escudo de madera (mano secundaria, `+2` a `esquiva`), la armadura de cuero (torso, armadura 1) y la cota de malla (torso, armadura 2, `-1` a `esquiva`). Los nuevos aparecen en las habitaciones del dungeon.
- **EQC-3**: El goblin empieza con la daga equipada y el esqueleto con un garrote; los dos pelean con el ataque natural de `humanoide` sin ella.

### Criterios de aceptación

- Con dados fijos, un acierto del jugador con la espada corta y tirada 7 hace 7; sin arma, la tirada está entre 1 y 4.
- `rangoDeDaño` del goblin es el mismo que antes del equipo (1 a 4, con `STR` 6), y los tests de balance del punto 9 pasan sin cambios.
- La peligrosidad de un goblin baja si el jugador se equipa la cota de malla y la espada.

---

## 4. Interfaz del equipo

### Requisitos

- **EQI-1**: Un comando `equipo` (tecla `e`, también en la barra de acciones) abre la ventana de equipo: el ataque y la armadura del jugador arriba, y las siete ranuras, con una letra, cada una con su item o vacía. La mano secundaria ocupada por un arma a dos manos lo dice y no se puede elegir.
- **EQI-2**: Elegir una ranura (clic, letra o flechas y Enter) muestra sus opciones: `Quitar <item>`, si tiene algo, y los items del inventario que van ahí (así se cambia un arma por otra en una acción); elegir uno lo equipa. Escape en las opciones vuelve a las ranuras. Una ranura vacía sin nada que poner está deshabilitada con el motivo (`No llevas nada para la cabeza.`). Equipar o quitar cierra la ventana (consume el turno).
- **EQI-3**: En el inventario, un item equipable tiene la acción Equipar (antes de Soltar, con la tecla del equipo). Con el inventario abierto y ningún item elegido, la tecla del equipo abre la ventana de equipo.
- **EQI-4**: Comparación: al resaltar un item para equipar (mouse o flechas), en la ventana de equipo y en la acción Equipar del inventario, se ve qué cambia respecto de lo que se lleva: `Daño 3–7 (ahora 1–4)`, `Armadura 2 (ahora 0)`, `Esquiva 9 (ahora 10)`. Solo los stats que cambian (sin cambios, lo dice). La comparación es un `detalle` de la opción de `ListaDeOpciones`, que se ve debajo de la lista mientras la opción está resaltada.
- **EQI-5**: La consola dice lo que se equipa y se quita el jugador: `Te equipas: short sword.`, `Te equipas: spear (te quitas: wooden shield).`, `Te quitas: leather armor.`
- **EQI-6**: El sidebar muestra el ataque del jugador y su armadura (`Ataque 3–7 (short sword)` o `Ataque 1–4 (sin arma)`, `Armadura 2`), con la explicación de la armadura en el `title`. El ataque es el rango de daño con la fuerza (`rangoDeDaño`).
- **EQI-7**: La descripción de un actor visible que no es el jugador (mirar, tooltip) dice qué lleva equipado: `Lleva: rusty dagger`.

### Criterios de aceptación

- `e` abre la ventana con las siete ranuras; la mano principal de un jugador sin arma dice que está vacía.
- Con la espada en el inventario, elegir la mano principal y después la espada la equipa, cierra la ventana y deja `Te equipas: short sword.` en la consola; elegir la mano principal otra vez (con `e`) y `Quitar short sword` la quita.
- Con la espada puesta, la mano principal ofrece el hacha, con `Daño 3–8 (ahora 3–7)` y `Puntería 9 (ahora 10)`; elegirla la cambia en una acción.
- Al resaltar la cota de malla en la ventana se ve `Armadura 2 (ahora 0)` y `Esquiva 9 (ahora 10)`.
- La acción Equipar del inventario equipa el item; el pan no la tiene.
- El botón Equipo de la barra abre la ventana; con la partida terminada está deshabilitado.
- La descripción de un goblin a la vista incluye `Lleva: rusty dagger`.

### Fuera de alcance

Ataques a distancia, munición y carcaj (13); armas con skills (12); la IA que recoge, cambia o elige equipo (14); calidad, durabilidad y reparación de los items; requisitos de fuerza para usar un arma; pelear con dos armas; ropa y abrigo contra el frío (31); mochilas y contenedores en la espalda (24); equiparse un item del piso sin recogerlo; ranuras distintas por raza (26).

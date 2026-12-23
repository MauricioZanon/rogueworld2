# Especificación: desgaste y reparación

Punto 54 de la hoja de ruta (`hoja-de-ruta.md`). Hoy un arma, una armadura o una herramienta duran para siempre: una vez que el jugador tiene una espada, no necesita volver a la herrería. En una partida larga, como en CDDA, el equipo **se gasta**: las armas al pegar, la armadura al recibir y las herramientas al usarlas. Gastado rinde menos y al final se **rompe**. Se **repara** con la misma skill con que se fabrica, así que el crafteo sigue importando toda la partida. No hay calidad de lo crafteado: un item hecho a mano es igual a uno encontrado.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: durabilidad y reparación | Hecha | — |
| 2 | Desgaste | Hecha | 1 |
| 3 | Gastado y roto | Hecha | 2 |
| 4 | Reparar | Hecha | 1, 3 |
| 5 | Interfaz | Hecha | 2, 3, 4 |

Depende de la armadura por parte (50): una armadura se gasta cuando la golpean en una parte que cubre.

### Decisiones de diseño (diciembre 2026)

- **La durabilidad es un dato y un estado**: `durabilidad` en la definición (el máximo, en usos) y `durabilidad` en la instancia (lo que le queda; sin el campo, entera). Tienen durabilidad las armas (`armaComp`), las armaduras y los escudos (`armaduraComp`) y las herramientas (items con `cualidades`). Las luces, la munición, los consumibles y los libros no.
- **Un item con durabilidad no se apila**: hoy ninguno se apila, y así sigue.
- **Qué gasta**:
  - Un arma, 1 por cada golpe que acierta (también disparando: el arco se gasta, la flecha no).
  - Una armadura, 1 por cada golpe que recibe en una parte que cubre y que le resta algo de daño.
  - Un escudo, 1 por cada esquiva que da.
  - Una herramienta, 1 por cada actividad que termina usándola (talar un árbol, carnear, forzar una cerradura, craftear con ella). Una herramienta que además es arma (el hacha) se gasta de las dos formas.
  - Forzar con la ganzúa sigue pudiendo romperla de una vez (`archivo/20-cerraduras-y-barreras.md`).
- **Valores iniciales** de durabilidad, para ajustar en el 64:
  - Las armas y herramientas de piedra, 60.
  - La daga oxidada, 80.
  - Las de hierro, 300.
  - Las de acero, 500.
  - Las de los metales mágicos, de 1 000 a 2 000.
  - Las armaduras de cuero, 150.
  - La cota de malla, 400.
  - El escudo de madera, 100.

  Con eso, una espada de hierro dura unas semanas de juego de uso normal.
- **Gastado rinde menos** (el estado se deduce de la fracción que queda):
  - **Entero**: más del 50 %.
  - **Gastado** (`worn`), el 50 % o menos:
    - Un arma hace −20 % de daño.
    - Una armadura resta 1 menos (como mínimo 0).
    - Una herramienta trabaja 25 % más lento.
  - **Muy gastado** (`badly worn`), el 25 % o menos: −40 % de daño, la armadura resta la mitad y la herramienta, 50 % más lento.
  - **Roto** (`broken`), en 0:
    - No sirve: un arma rota no se puede usar ni equipar, una armadura rota no protege y una herramienta rota no cuenta para las cualidades.
    - Si estaba puesto, sigue puesto (para no sacar al jugador una armadura en medio de una pelea), pero no hace nada.
    - **No desaparece**: queda en el inventario hasta repararlo.
- **Reparar siempre deja el item entero**. No hay grados de reparación ni reparaciones que fallan.
- **Quién repara**: el que tiene la skill de la receta del item al nivel que pide la receta (`nivel`; sin nivel, cualquiera), **aunque no conozca la receta**. Reparar la espada corta pide herrería 3, como fabricarla; no hace falta haber aprendido a fabricarla.
- **Qué pide reparar**:
  - Las **herramientas** y los **muebles** de la receta (`herramientas`, `cerca`).
  - Una parte de los **componentes**: cada uno, la cantidad de la receta por la fracción que falta por `FRACCION_DE_REPARACION` (0,5), hacia arriba, de la primera alternativa que haya.
  - Un tiempo: el de la receta por la fracción que falta por `FRACCION_DE_TIEMPO_DE_REPARACION` (0,5).
  - Arreglar una espada casi rota pide 2 lingotes, el martillo, el yunque y media hora.
- **Un item sin receta** (lo que solo sale del botín: la daga oxidada, los objetos mágicos) dice en sus datos cómo se repara (`reparacion`: la skill, el nivel, los componentes, las herramientas, los muebles y el tiempo, con el item entero; se escala igual). Al cargar se valida que todo item con durabilidad tenga receta o `reparacion`.
- **El botín viene gastado**: lo que llevan los enemigos y lo que hay en las locaciones tiene entre `DURABILIDAD_MINIMA_DEL_BOTIN` (30 %) y el 90 %, de la secuencia de azar de la locación (`RNG.conSecuencia`, la de la fábrica). Lo que vende un mercader está entero.
- **Los NPC gastan igual**, pero no reparan: un goblin que pelea mucho queda con la daga gastada.
- **Reparar es una actividad** (`reparar`), con el mismo tratamiento que craftear: gasta los componentes **al terminar**, se pausa y se retoma, y si falta algo se pausa sola con el motivo.
- **Nada usa el `RNG`** salvo el botín gastado (con la secuencia de la locación).
- **Guardar y cargar conserva** la durabilidad de cada item. El campo es opcional: no cambia `VERSION_DEL_GUARDADO`.

### Cambios al implementarla

- **DUG-4**: no hay `gastado: true` en los planos. `construirRegion` junta todo lo que crea la locación y lo gasta al final de su secuencia de azar: así las tiradas no cambian lo que se construye. La aldea y la ermita quedan afuera.
- **DUD-1**: `gastar(item, dueño, cantidad = 1)` y un evento más, `itemGastado`, para la consola.
- **RPR-1**: "cada componente" incluye el segundo de la espada: además de los 2 lingotes, pide un cuero o 2 fibras.
- **RPR-3**: la práctica es la mitad de la de la receta para un item roto, y menos si le faltaba menos.
- **DUR-1**: sin durabilidad la ganzúa (se apila) y lo que no resta daño (botas, mochilas, anillos y amuletos).

### Por qué este orden

1. **Los datos**: la durabilidad y la reparación de cada item.
2. **El desgaste**: lo que la baja.
3. **Gastado y roto**: lo que hace que importe.
4. **Reparar**: lo que la devuelve.
5. **La interfaz**.

---

## 1. Datos: durabilidad y reparación

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/items.json`, `src/datos/cargarDefiniciones.ts`, `src/datos/cargarRecetas.ts`, `src/entidades/Item.ts`.

### Requisitos

- **DUR-1**: `durabilidad` (entero ≥ 1, opcional) en los items. Los valores de las decisiones en todas las armas, armaduras, escudos y herramientas.
- **DUR-2**: `reparacion` (opcional): `{ skill?, nivel?, componentes, herramientas?, cerca?, tiempo }`, con el formato de las recetas.
- **DUR-3**: Al cargar las recetas: todo item con `durabilidad` tiene una receta que lo da como resultado o una `reparacion`; si no, error con el id. Un item con durabilidad no puede ser `apilable`.
- **DUR-4**: `item.durabilidad` (estado; sin el campo, la de la definición), con `durabilidadDe(item)` y `fraccionDeDurabilidad(item)`.

### Criterios de aceptación

- Los datos cargan; un item con durabilidad, sin receta y sin `reparacion`, no.
- La espada corta nueva tiene 300 de 300.

---

## 2. Desgaste

Archivos: `src/entidades/desgaste.ts` (nuevo), `src/entidades/acciones/golpear.ts`, `src/entidades/acciones/Disparar.ts`, `src/entidades/combate.ts`, `src/entidades/recoleccion.ts`, `src/entidades/actividades/craftear.ts`, `src/entidades/actividades/forzar.ts`, `src/entidades/actividades/romper.ts`, `src/entidades/actividades/desarmar.ts`.

### Requisitos

- **DUD-1**: `gastar(item, cantidad = 1)`: baja la durabilidad, como mínimo 0; al llegar a 0 emite `itemRoto` (`item`, `dueño`).
- **DUD-2**: Un golpe que acierta gasta el arma de la mano principal (o el arma de disparo); uno recibido en una parte gasta cada pieza puesta que cubre la parte y le restó daño; una esquiva lograda gasta el escudo.
- **DUD-3**: Terminar una actividad que pide una cualidad gasta la herramienta que se usó (`herramientaPara`): recolectar, craftear (cada herramienta de la receta), desarmar, romper y forzar con la pata de cabra.

### Criterios de aceptación

- Diez golpes que aciertan dejan la espada en 290; diez fallos, en 300.
- Un golpe en el torso con la armadura de cuero que resta 1 la gasta; uno en la pierna no.
- Talar un árbol gasta el hacha en 1.

---

## 3. Gastado y roto

Archivos: `src/entidades/desgaste.ts`, `src/entidades/combate.ts`, `src/entidades/cuerpo.ts`, `src/entidades/herramientas.ts`, `src/entidades/recoleccion.ts`, `src/entidades/acciones/Equipar.ts`, `src/entidades/acciones/Atacar.ts`, `src/mapa/locaciones/botin.ts`, `src/mapa/locaciones/plano.ts`.

### Requisitos

- **DUG-1**: `estadoDeDesgaste(item)`: `'entero'`, `'gastado'`, `'muyGastado'`, `'roto'` (`UMBRALES_DE_DESGASTE`: 0,5 y 0,25).
- **DUG-2**: `rangoDeDaño` multiplica por `1 − PERDIDA_DE_DAÑO[estado]` (0, 0,2, 0,4), redondeando; `armaduraEn` resta 1 de cada pieza gastada y la mitad de cada muy gastada; `duracionDeRecoleccion` y el ritmo de crafteo multiplican por 1,25 y 1,5.
- **DUG-3**: Roto: `armaComp` no cuenta (el actor pelea con el ataque natural; atacar con el arma rota dice `Your short sword is broken.`), `armaduraComp` no protege ni da modificadores, las cualidades no cuentan (`nivelDeCualidad`), no se equipa (`It's broken.`). Lo puesto sigue puesto.
- **DUG-4**: Los items de un `Plano` con `gastado: true` (lo de los enemigos y el botín de las fábricas) se crean con una durabilidad entre `DURABILIDAD_MINIMA_DEL_BOTIN` y `DURABILIDAD_MAXIMA_DEL_BOTIN` (0,9) del máximo, de la secuencia de azar de la fábrica.

### Criterios de aceptación

- Con la espada al 50 %, el daño máximo baja un 20 %.
- Con la espada rota, el ataque usa los puños; no se puede equipar otra vez hasta repararla.
- Un hacha rota no sirve para talar (`You need something to chop with, like an axe.`).
- El goblin de la cueva lleva una daga gastada entre el 30 y el 90 %, igual con la misma semilla.

---

## 4. Reparar

Archivos: `src/entidades/reparacion.ts` (nuevo), `src/entidades/actividades/reparar.ts` (nuevo), `src/entidades/actividades/Actividades.ts`, `src/entidades/crafteo/crafteo.ts`, `src/entidades/acciones/Acciones.ts`.

### Requisitos

- **RPR-1**: `requisitosDeReparacion(item)`: de su receta (la primera que lo tiene como resultado) o de su `reparacion`, escalados por la fracción que falta (componentes con `FRACCION_DE_REPARACION`, tiempo con `FRACCION_DE_TIEMPO_DE_REPARACION`, hacia arriba). Las herramientas y los muebles, como están.
- **RPR-2**: `motivoParaNoReparar(actor, item)`:
  - Está entero: `It doesn't need repairs.`.
  - No sabe: `You need smithing 3 to repair the short sword.`.
  - Le faltan componentes, herramientas o un mueble cerca: los mismos motivos del crafteo (`Missing: 2 iron ingots.`).

  La skill se mira con `nivelDeSkill`, sin pedir conocer la receta.
- **RPR-3**: La actividad `reparar` (con `Acciones.empezarReparacion(actor, item)`): dura el tiempo de los requisitos, dividido por `ritmoDeCrafteo`; al terminar gasta los componentes y la herramienta como el crafteo, deja el item en su durabilidad máxima, practica la skill (la mitad de la práctica de la receta) y emite `reparado`. Se pausa y se retoma como craftear.

### Criterios de aceptación

- Con herrería 3, un martillo, un yunque al lado y 2 lingotes, la espada al 10 % queda entera; con herrería 2, no se puede (`You need smithing 3 to repair the short sword.`).
- Sin conocer la receta de la espada, con herrería 3, se puede reparar.
- Una espada rota queda entera y se puede volver a equipar.
- Guardar en medio de la reparación y cargar la retoma.

---

## 5. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirItem.ts`, `src/entidades/Item.ts` (el nombre), `src/vistas/gamescreen/controllers/controlInventario.ts`, `src/vistas/gamescreen/components/VentanaInventario.tsx`, `src/vistas/gamescreen/components/VentanaCrafteo.tsx`, `src/vistas/gamescreen/controllers/controlCrafteo.ts`, `src/vistas/gamescreen/utils/mensajesDeItems.ts`, `src/vistas/gamescreen/components/VentanaEquipo.tsx`.

### Requisitos

- **DUI-1**: El nombre dice el estado si no está entero (`short sword (worn)`, `(badly worn)`, `(broken)`) y la descripción, la durabilidad y lo que cambia (`Durability 120/300: worn, -20% damage.`).
- **DUI-2**: El inventario tiene la acción `Repair` (con el motivo deshabilitado si no se puede), y la pantalla de crafteo una pestaña `Repair` con lo que se lleva puesto o en el inventario que se puede reparar y, al resaltarlo, qué pide con `✓` o `✗`.
- **DUI-3**: La ventana de equipo marca lo gastado y lo roto con texto.
- **DUI-4**: La consola: `Your short sword is wearing out.` (al pasar a gastado, una vez), `Your short sword breaks!`, `You repair the short sword.`.
- **DUI-5**: Consejo de primera vez al primer item gastado: `Tip: Gear wears out with use. Repair it with the same skill used to make it.`

### Criterios de aceptación

- La espada al 40 % se llama `short sword (worn)` y la descripción dice la durabilidad.
- La pestaña `Repair` muestra la espada y lo que falta para repararla.

### Fuera de alcance

Calidad de lo crafteado, mejorar o encantar un item, reparaciones parciales o que fallan, que los NPC reparen o que el herrero repare por dinero, desmontar un item roto en sus materiales, que la ropa se moje y se pudra, y desgaste de los muebles y las construcciones.

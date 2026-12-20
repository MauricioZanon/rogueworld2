# Especificación: partes del cuerpo, fracturas y dolor

Punto 50 de la hoja de ruta (`../hoja-de-ruta.md`). Hoy un golpe es un número que baja una sola vida, y la vida vuelve sola en unas horas. Una pelea perdida a medias no deja más marca que unas vendas. Con esto, como en CDDA:

- Cada golpe **pega en una parte del cuerpo** (la cabeza, el torso, un brazo, una pierna).
- La **armadura protege las partes que cubre**.
- Una parte dañada **tiene consecuencias** que duran días: una pierna malherida hace renguear y un brazo roto no sostiene una lanza.
- Los golpes contundentes **fracturan**.
- El **dolor** baja los atributos y no deja dormir.

Una pelea imprudente deja al personaje inútil por días aunque sobreviva.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: cuerpos, partes y tipos de daño | Hecho | — |
| 2 | Dónde pega un golpe | Hecho | 1 |
| 3 | Armadura por parte | Hecho | 1, 2 |
| 4 | Consecuencias de las partes dañadas | Hecho | 2 |
| 5 | Efectos de una parte y fracturas | Hecho | 2, 4 |
| 6 | Dolor | Hecho | 2 |
| 7 | Curación lenta | Hecho | 4, 5 |
| 8 | Interfaz | Hecho | 1 a 7 |

Hecha en diciembre 2026: cómo quedó está en `docs/partes-del-cuerpo.md`, y lo que cambió de esta especificación al implementarla, en **Al implementarla**, al final.

Depende de las herramientas de balance (48) y de la stamina (49): la arena mide cuánto cambia una pelea.

### Decisiones de diseño (diciembre 2026)

- **Se muere** al perder **toda la vida de la cabeza o del torso**: las partes vitales, en todos los cuerpos con partes.

  El daño queda anotado en la parte golpeada (`actor.partes`: el daño acumulado de cada parte, estado que se guarda). Así el código que mira la vida (huir, curarse, la regeneración) sigue igual y las partes suman consecuencias encima.

  Los golpes bajan la vida global, pero no matan por ella: si no destruyen la cabeza o el torso, queda en 1 como mínimo. Lo que no pega en una parte (el veneno, el sangrado, la infección, el hambre, la sed, el frío, los hechizos) mata al llegar a 0. En un cuerpo sin partes, un golpe mata al llegar a 0.
- **Los cuerpos son datos** (`cuerpos.json`, una lista como `skills.json`), y cada actor dice cuál tiene (`cuerpo`; por defecto, el de su plantilla). Tres cuerpos:
  - **`humanoid`**: la cabeza (`head`), el torso (`torso`), los brazos izquierdo y derecho (`left_arm`, `right_arm`) y las piernas izquierda y derecha (`left_leg`, `right_leg`).
  - **`quadruped`**: la cabeza, el torso, las patas delanteras (`forelegs`) y las traseras (`hind_legs`).
  - **`simple`**: sin partes. Los murciélagos, los peces, las arañas y las ratas; ahí no cambia nada.
- **Cada parte tiene en los datos**:
  - Un **tamaño**: el peso en la tirada de dónde pega.
  - Una **resistencia**: la fracción de `saludMaxima` que aguanta.
  - Si es **vital**: destruida, mata (la cabeza y el torso).
  - Las **consecuencias** por estado.
  - Las ranuras que la cubren.
  - Valores iniciales del humanoide (tamaño, resistencia). El torso aguanta menos que la vida global, para que pegarle siempre al pecho pueda matar antes:

    | Parte | Tamaño | Resistencia |
    |---|---|---|
    | Cabeza (vital) | 8 | 0,35 |
    | Torso (vital) | 36 | 0,8 |
    | Cada brazo | 14 | 0,5 |
    | Cada pierna | 14 | 0,6 |
- **Estados de una parte**, por el daño sobre su resistencia:
  - **Sana**: menos del 25 %.
  - **Herida** (`hurt`): 25 % o más.
  - **Malherida** (`badly hurt`): 50 % o más.
  - **Inutilizada** (`disabled`): 100 % o más.
  - Una parte vital inutilizada mata, con la causa en la muerte (`a crushed skull`, `a caved-in chest`).
  - La cabeza y el torso no llegan a "inutilizada" sin matar, así que sus consecuencias son solo las de herida y malherida.
  - Lo que pasa del 100 % no se anota: la parte queda en su resistencia.
- **Tipos de daño**: un ataque es de `corte`, `perforacion` o `contundente`. Sale del arma (`armaComp.tipoDeDaño`, o por su skill: las hojas cortan, las lanzas y los arcos perforan, las contundentes golpean), del ataque natural (`combateComp.tipoDeDaño`: los puños y el garrote, contundente; los colmillos, perforación) o del item arrojado. Lo usan las fracturas (acá) y las resistencias de las criaturas (61).
- **La armadura pasa a ser por parte**:
  - `armaduraComp.cubre` es la lista de partes que protege una pieza (por defecto, las de su ranura). Una pieza puede cubrir varias: la cota de malla, el torso y los dos brazos.
  - La ranura sigue diciendo qué no se lleva junto, y se agrega `brazos` (brazales y guanteletes).
  - El golpe resta la armadura de la parte, que es la suma de las piezas que la cubren más el stat `armadura` (lo natural, los efectos y los hechizos, que protegen todo el cuerpo).
  - El escudo no cubre partes: da esquiva, como hoy.
  - Un actor `simple` usa toda su armadura en cualquier golpe.
- **Las consecuencias son modificadores**, como las necesidades: cada estado de cada parte aplica los suyos (fuente `cuerpo:<parte>`), y algunos estados impiden cosas (`impide`):
  - **Una pierna**: herida, −10 de velocidad; malherida, −25 y no se corre; inutilizada, −50 y no se corre. Las dos piernas inutilizadas: el actor se arrastra (velocidad mínima).
  - **Un brazo**: herido, −1 `punteria`; malherido, −3; inutilizado, −5 y no usa armas a dos manos, ni escudo si es el izquierdo. El arma de la mano principal pasa a la otra mano sin cambiar las reglas.
  - **La cabeza**: herida, −2 `percepcion`; malherida, −4 y −2 `rangoVision`.
  - **El torso**: herido, −10 % de `staminaMaxima`; malherido, −25 %.
  - **Las patas de un cuadrúpedo**: como las piernas.
- **Fracturas**: un golpe contundente que deja una parte no vital malherida o peor, o un crítico contundente en cualquier parte no vital (un brazo, una pierna o una pata: la cabeza y el torso no se fracturan), la **fractura** (el efecto `fractured` en esa parte). Una parte fracturada:
  - Está inutilizada mientras dure.
  - No se cura sola.
  - Duele (6).
  - Se **entablilla** con una férula (`splint`, que convierte el efecto en `splinted`, 10 días). Al vencer la férula, la parte queda sana de la fractura (el daño se sigue curando como siempre).
  - Una fractura sin entablillar no se suelda.
- **Efectos de una parte**: un `EfectoActivo` puede tener `parte`. El sangrado y la herida se aplican a la parte golpeada (dos heridas en dos partes son dos efectos), y lo que los trata trata una parte: la venda pide elegir cuál (la interfaz lo pregunta si hay más de una; la IA elige la primera). Los efectos sin parte (veneno, enfermedades, necesidades) siguen igual.
- **El dolor** es un número del actor (`actor.dolor`, 0 a 100, estado que se guarda):
  - **Lo que lo sube**:
    - Cada golpe recibido suma `DOLOR_POR_DAÑO` (2) por punto de daño (1,5 veces en la cabeza).
    - Los efectos pueden tener un **piso** de dolor (`dolor` en `efectos.json`: la fractura, 30; la infección, 15): el dolor no baja de la suma de los pisos.
  - **Lo que lo baja**: `DOLOR_QUE_BAJA` (1) por minuto de juego.
  - **Calmantes**: los efectos `calmante` (la corteza de sauce, 20; la tintura de amapola, 50; el alcohol, 15) restan del dolor que se siente, no del número.
  - **Umbrales** del dolor que se siente:
    - **Leve**, 20: −1 a `STR`, `DEX`, `INT`, `CUN` y `percepcion`.
    - **Fuerte**, 40: −2 y no se descansa.
    - **Muy fuerte**, 60: −3, no se duerme ni se lee.
    - **Insoportable**, 80: −5, y cada turno hay una chance de perder el turno (`dados.dolor`).
- **Curación lenta**: el daño de cada parte baja `CURACION_DE_PARTES` (15 %) de su resistencia por día de juego, el doble durmiendo y 1,5 veces vendada o tratada (un efecto `tended` que da la venda y dura 1 día).
  - Una parte fracturada sin entablillar no se cura.
  - La vida global se regenera más lento que hoy: la `regeneracion` del jugador baja a 0,05 por minuto despierto y se triplica durmiendo.
  - Así la vida vuelve en uno o dos días, pero una pierna malherida renguea casi una semana.
  - Los dormidos se ponen al día también en sus partes.
- **La IA usa las mismas reglas**: un lobo con una pata inutilizada es más lento, un goblin con el brazo roto pelea con la daga en la otra mano o a puños, y el chamán venda partes.
- **El azar**: la tirada de dónde pega es un dado más de `Dados` (`parte`, del `RNG`), después de la del daño; la del dolor insoportable, otro (`dolor`). En los tests, `dadosFijos()` fija la parte (por defecto, el torso).
- **Guardar y cargar conserva** el daño de cada parte, el dolor y los efectos con su parte. Los campos son opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **Los datos**: los cuerpos, las partes y el tipo de daño.
2. **Dónde pega**: la base de todo lo demás.
3. **La armadura por parte**: cambia cuánto daño entra.
4. **Las consecuencias**, 5. **los efectos de una parte y las fracturas** y 6. **el dolor**: lo que hace que un golpe importe.
7. **La curación lenta**: lo que hace que importe por días.
8. **La interfaz**.

---

## 1. Datos: cuerpos, partes y tipos de daño

Archivos: `src/datos/cuerpos.json` (nuevo), `src/datos/cargarCuerpos.ts` (nuevo), `src/datos/esquemas/cuerpos.ts` (nuevo), `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/actores.json`, `src/datos/items.json`, `src/entidades/ranuras.ts`.

### Requisitos

- **PCD-1**: `cuerpos.json`: cada cuerpo con `id`, `nombre` y sus `partes`. Cada parte tiene:
  - `id`, `nombre` y `tamaño` (> 0).
  - `resistencia`, en (0, 1].
  - `vital` y `muerte` (la causa de la muerte, en inglés; pedida si es vital).
  - `ranuras`: las ranuras del equipo que la cubren por defecto.
  - `consecuencias`, por estado (`herida`, `malherida`, `inutilizada`): modificadores, multiplicadores de stats e `impide` (`correr`, `dosManos`, `escudo`, `descansar`).

  Se valida al cargar: las ranuras existen, los ids son únicos en el cuerpo y todo cuerpo con partes tiene una cabeza y un torso vitales.
- **PCD-2**: `cuerpo` (opcional) en los actores; las plantillas `humanoid` y `undead` tienen `humanoid`, `animal` tiene `quadruped`, y los murciélagos, los peces, las arañas y las ratas, `simple`. Así son cuadrúpedos el conejo, el ciervo, el jabalí, el lobo, el oso, el caballo y la mula.
- **PCD-3**: La ranura `brazos` en `RANURAS_DE_ARMADURA`.
- **PCD-4**: `armaComp.tipoDeDaño`, `combateComp.tipoDeDaño` y `arrojadizoComp.tipoDeDaño` (`corte`, `perforacion`, `contundente`, opcionales). `tipoDeDañoDe(ataque)`: el del dato o el de la skill del arma (`TIPO_DE_DAÑO_POR_SKILL`), o contundente sin arma.
- **PCD-5**: `armaduraComp.cubre` (ids de partes, opcional); se valida contra el cuerpo `humanoid`. La armadura de cuero cubre el torso y los brazos; la cota de malla, el torso y los brazos; los pantalones, las piernas.

### Criterios de aceptación

- Los datos cargan; una parte con una ranura que no existe no; un `cubre` con una parte que no existe no.
- El goblin tiene cuerpo humanoide; el lobo, cuadrúpedo; el murciélago, simple.
- La espada corta corta, la lanza perfora, el garrote golpea, el puño golpea.

---

## 2. Dónde pega un golpe

Archivos: `src/entidades/cuerpo.ts` (nuevo), `src/entidades/combate.ts`, `src/entidades/acciones/golpear.ts`, `tests/dadosFijos.ts`.

### Requisitos

- **PCG-1**: `partesDe(actor)` (las del cuerpo; vacío si es `simple`), `dañoEnParte(actor, parte)`, `estadoDeParte(actor, parte)` (`'sana'`, `'herida'`, `'malherida'`, `'inutilizada'`).
- **PCG-2**: `resolverAtaque` tira la parte (`dados.parte`, por tamaño) cuando acierta y el defensor tiene partes, y la devuelve en el resultado (`parte`); `golpear` suma el daño a `actor.partes[parte]` (hasta la resistencia) además de la vida, y emite `ataque` con la parte.
- **PCG-3**: Una parte vital inutilizada mata al actor (`Morir`, con la causa de la parte: `muerte` en los datos de la parte, `a crushed skull` en la cabeza y `a caved-in chest` en el torso), aunque le quede vida global; un golpe que no la destruye le deja al menos 1 de vida. El jugador invulnerable del debug queda con la parte en 1 menos que su resistencia, como con la vida (`salvarAlInvulnerable`).
- **PCG-4**: `dadosFijos()` acepta `parte` (por defecto, el torso), así que los tests de combate existentes siguen dando lo mismo.

### Criterios de aceptación

- Con la parte fijada en la pierna izquierda, un golpe de 5 deja 5 de daño ahí y baja 5 la vida.
- En 10 000 golpes, la cabeza recibe cerca del 8 %.
- Un golpe en la cabeza que pasa su resistencia mata aunque quede vida.
- Muchos golpes en una pierna no matan: la vida queda en 1. El sangrado, con la vida en 1, sí.
- Golpes en el torso que suman el 80 % de la vida máxima matan aunque quede el 20 % de la vida global (`a caved-in chest`).
- Un lobo (cuadrúpedo) muere igual por la cabeza o el torso.

---

## 3. Armadura por parte

Archivos: `src/entidades/cuerpo.ts`, `src/entidades/combate.ts`, `src/entidades/equipo.ts`, `src/entidades/stats/derivados.ts`, `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/components/VentanaEquipo.tsx`.

### Requisitos

- **PCA-1**: `armaduraComp.armadura` deja de sumarse al stat `armadura`. `armaduraEn(actor, parte)` = `Stats.valor(actor, 'armadura')` + la suma de `armaduraComp.armadura` de las piezas puestas que cubren la parte; sin partes, de todas las piezas.
- **PCA-2**: `resolverAtaque` resta `armaduraEn(defensor, parte)`. `dañoEsperado` y `peligrosidad` usan el promedio por tamaño de las partes.
- **PCA-3**: La ventana de equipo muestra la armadura de cada parte (`Torso 3, Arms 3, Head 0…`), y la descripción de una pieza dice qué cubre (`Covers: torso, arms.`).

### Criterios de aceptación

- Con la armadura de cuero, un golpe en el torso resta 1 y uno en la pierna, 0.
- Con un gorro y un hechizo de piel de piedra, la cabeza suma los dos.
- El balance de nivel 1 de la arena cambia lo que diga el reporte; los tests del combate con la parte fija en el torso siguen igual.

---

## 4. Consecuencias de las partes dañadas

Archivos: `src/entidades/cuerpo.ts`, `src/entidades/stats/stats.ts`, `src/entidades/acciones/Equipar.ts`, `src/entidades/acciones/Atacar.ts`, `src/entidades/correr.ts`, `src/entidades/actividades/descansar.ts`.

### Requisitos

- **PCC-1**: `Stats` suma los modificadores de las consecuencias de cada parte en su estado (fuente `cuerpo:<parte>`), como las necesidades: se calculan en cada lectura, no se guardan.
- **PCC-2**: `impide(actor, que)`: si alguna parte en su estado lo impide. `correr` (CORR-1: `Your leg is too hurt to run.`), `dosManos` (equipar y atacar con un arma a dos manos: `You can't wield the spear with your arm like this.`), `escudo` (el escudo no da esquiva).
- **PCC-3**: Las dos piernas (o las dos patas) inutilizadas: la velocidad baja al mínimo del stat.
- **PCC-4**: Un NPC que no puede usar su arma a dos manos pelea con el ataque natural (sin desequiparla).

### Criterios de aceptación

- Con la pierna izquierda malherida, el jugador tiene −25 de velocidad y no puede correr; sana, vuelve.
- Con el brazo derecho inutilizado, no puede atacar con la lanza; con el izquierdo inutilizado, el escudo no da esquiva.

---

## 5. Efectos de una parte y fracturas

Archivos: `src/entidades/efectos/Efectos.ts`, `src/datos/esquemas/efectos.ts`, `src/datos/efectos.json`, `src/datos/items.json`, `src/datos/recetas.json`, `src/entidades/acciones/Usar.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/AI-states/consumibles.ts`.

### Requisitos

- **PCE-1**: `EfectoActivo.parte` (opcional). `Efectos.aplicar(actor, id, { parte })`: con parte, es un efecto distinto por parte (renovar uno no renueva el de otra). `alGolpear` aplica `bleeding` y `wounded` en la parte golpeada si el efecto tiene `porParte: true` en sus datos.
- **PCE-2**: `usoComp.quita` de un item sobre efectos por parte quita el de una parte: `Acciones.usar(actor, item, { parte })`. Sin parte y con varias, la primera en el orden del cuerpo.
- **PCE-3**: El efecto `fractured` (`porParte`, permanente, `dolor` 30, impide como `inutilizada` en su parte, `alVencer` no) y `splinted` (10 días, `dolor` 10, mantiene la parte inutilizada; al vencer, nada). `golpear` fractura según las decisiones, sin tirar (es consecuencia del golpe).
- **PCE-4**: Contenido: la férula (`splint`: 2 ramas y fibra, receta de herbolaria sin skill), que convierte `fractured` en `splinted` en una parte (`usoComp.convierte`, nuevo: `{ de, a }`).
- **PCE-5**: Guardar y cargar conserva los efectos con su parte.

### Criterios de aceptación

- Un golpe con filo que hiere en el brazo izquierdo deja `bleeding` en el brazo izquierdo; otro en la pierna deja otro `bleeding`; una venda en la pierna quita solo ese.
- Un garrotazo que deja la pierna malherida la fractura; la pierna queda inutilizada aunque el daño se cure, hasta entablillarla y pasar 10 días.
- Guardar y cargar con una pierna entablillada conserva el efecto, su parte y lo que falta.

---

## 6. Dolor

Archivos: `src/entidades/dolor.ts` (nuevo), `src/entidades/acciones/golpear.ts`, `src/entidades/regeneracion.ts`, `src/datos/esquemas/efectos.ts`, `src/datos/efectos.json`, `src/datos/items.json`, `src/datos/recetas.json`, `src/entidades/actividades/dormir.ts`, `src/entidades/actividades/leer.ts`, `src/utils/event-manager/eventManager.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **DLR-1**: `actor.dolor` (estado; sin el campo, 0). `dolorQueSiente(actor)`: el dolor menos la suma de `calmante` de sus efectos, como mínimo 0. `nivelDeDolor(actor)`: `null`, `'leve'`, `'fuerte'`, `'muyFuerte'`, `'insoportable'` (`UMBRALES_DE_DOLOR`: 20, 40, 60, 80).
- **DLR-2**: `golpear` suma `DOLOR_POR_DAÑO` × daño (× `DOLOR_EN_LA_CABEZA`, 1,5, en la cabeza), hasta 100. El reloj lo baja `DOLOR_QUE_BAJA` por minuto, sin bajar de la suma de los `dolor` de sus efectos.
- **DLR-3**: Cada nivel aplica sus modificadores (fuente `dolor`) a `STR`, `DEX`, `INT`, `CUN` y `percepcion`. `fuerte` impide descansar (`You're in too much pain to rest.`); `muyFuerte` impide dormir y leer; con `insoportable`, cada turno del actor hay una chance `CHANCE_DE_PARALIZARSE` (20 %) de que pierda el turno (`dados.dolor`), y la consola lo dice del jugador (`The pain is too much. You can't move.`).
- **DLR-4**: Contenido:
  - La corteza de sauce (`willow_bark`), que se recolecta de un sauce nuevo (`willow`, un árbol del pantano, el lago y la costa) y se masca: `calmante` 20, durante 2 h.
  - El té de sauce (cocina, junto al fuego, con el frasco de agua): 25, durante 4 h.
  - La tintura de amapola (alquimia, con la amapola, una planta nueva de la pradera): 50, durante 6 h, con `drowsy` (−1 `DEX`).
  - La cerveza y el vino de los mercaderes: 15, con `tipsy` (−1 `DEX`, −1 `percepcion`).
- **DLR-5**: Guardar y cargar conserva el dolor.

### Criterios de aceptación

- Un golpe de 10 deja 20 de dolor (leve: −1 a los atributos); en la cabeza, 30.
- Con una fractura, el dolor no baja de 30 aunque pase el día.
- Con dolor 45 no se descansa; con el té de sauce, sí.
- Con dolor insoportable y el dado fijo, el jugador pierde el turno.

---

## 7. Curación lenta

Archivos: `src/entidades/cuerpo.ts`, `src/entidades/regeneracion.ts`, `src/datos/actores.json`, `src/datos/efectos.json`, `src/entidades/acciones/Usar.ts`, `src/utils/event-manager/eventManager.ts`.

### Requisitos

- **CUR-1**: `curarPartes(actor, milisegundos)`: el daño de cada parte baja `CURACION_DE_PARTES` de su resistencia por día de juego, por `MULTIPLICADOR_DURMIENDO` (2) si duerme y por `MULTIPLICADOR_TRATADA` (1,5) si la parte tiene `tended`. Una parte con `fractured` no baja. Se llama donde se llama `regenerar` (también en la puesta al día de los dormidos).
- **CUR-2**: El efecto `tended` (`porParte`, 1 día) lo dan la venda y la cataplasma de milenrama al usarse en una parte, además de lo que ya quitan.
- **CUR-3**: La `regeneracion` del jugador baja a 0,05 por minuto, y `regenerar` la multiplica por `REGENERACION_DURMIENDO` (3) si duerme. Los monstruos conservan la suya (el ajuste es del 64).

### Criterios de aceptación

- Una pierna malherida (60 % de su resistencia) vuelve a herida en 1 día despierto y a sana en 3; durmiendo las noches, antes.
- Una pierna fracturada no se cura hasta entablillarla.
- La vida del jugador, de 10 a 50, tarda más de un día despierto y menos durmiendo.

---

## 8. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirCuerpo.ts` (nuevo), `src/vistas/gamescreen/utils/sincronizarSidebar.ts`, `src/vistas/gamescreen/components/SideBarVC.tsx`, `src/vistas/gamescreen/components/VentanaPersonaje.tsx`, `src/vistas/gamescreen/utils/mensajesDeCombate.ts`, `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/controllers/controlInventario.ts`, `src/vistas/gamescreen/utils/consejos.ts`, `src/store/store.ts`.

### Requisitos

- **PCI-1**: El sidebar muestra el cuerpo del jugador solo con lo que no está sano, una línea por parte, con texto y color (`L. leg: badly hurt, bleeding`, `R. arm: broken, splinted (6 days)`), y el dolor (`Pain: severe`, con el `title` que dice qué impide y qué lo calma). Todo sano: `Body: unhurt`.
- **PCI-2**: La pantalla del personaje tiene una sección `Body`: cada parte con su estado, su armadura, sus efectos y lo que cambia (`-25 speed, can't run`), y cuánto falta para curarse.
- **PCI-3**: La consola nombra la parte: `The wolf bites your left leg.`, `You hit the goblin in the head.`, `Your right arm is broken!`, `The goblin's leg breaks.`
- **PCI-4**: `describirTile` dice de un actor `limping` (una pierna malherida o peor) y `one arm hanging` (un brazo inutilizado).
- **PCI-5**: Usar un item que trata una parte con varias partes afectadas abre una lista para elegir (con el mouse, la letra o las flechas; Escape cancela).
- **PCI-6**: Consejos de primera vez: la primera fractura (`Tip: A broken limb won't heal on its own. Craft a splint from branches and fiber.`) y el primer dolor fuerte.

### Criterios de aceptación

- Con el brazo izquierdo sangrando, el sidebar muestra `L. arm: hurt, bleeding`; con todo sano, `Body: unhurt`.
- Usar una venda con dos partes sangrando pregunta cuál.
- La consola dice dónde pegó el golpe del lobo.

### Fuera de alcance

Apuntar a una parte; amputaciones y prótesis; órganos, ojos y manos por separado; cuerpos más allá de los tres (alas, colas, cuerpos de serpiente); que el dolor tenga adicción; cirugía; cicatrices permanentes; heridas por parte en la montura; que la armadura se rompa por parte (eso es el desgaste, 54).

---

## Al implementarla

- **Cuándo mata un golpe** (PCG-3): se decidió al implementarla que lo que no pega en una parte siga matando por la vida. `peligrosidad` ya no mira solo la vida, sino cuánto daño falta para destruir la cabeza o el torso (`dañoParaMatar`).
- **El dolor de la fractura** es 30 (PCE-3), no 6 como decían las decisiones.
- **La vida del jugador** (CUR-3): con 0,05 por minuto, de 10 a 50 tarda 13 h 20 min despierto, no más de un día. Quedó el número del requisito; para más de un día haría falta cerca de 0,025. Lo ajusta el 64.
- **`Acciones.usar`** recibe `{ parte }` como cuarto argumento: el tercero ya era el objetivo.
- **Contenido de más**: los brazales de cuero y su receta (para que la ranura `brazos` tenga algo), el gorro y los pantalones de cuero protegen 1 cada uno, el abrigo de piel cubre también los brazos, y la curandera vende férulas y corteza de sauce.
- **El verbo de los ataques naturales** (`combateComp.verbo`), para `The wolf bites your left leg`.
- **Sin decidir en la especificación**: los hechizos no pegan en una parte ni duelen; los no muertos sienten dolor como cualquiera; un golpe que fractura una parte entablillada la vuelve a quebrar; un escudo que no se puede usar sigue estorbando.
- **El balance**: las curvas activas se siguen cumpliendo, pero sin arma ni armadura las peleas son mucho más duras (contra un lobo, el jugador base pasó de ganar el 99 % a ganar el 60 %). Los números están en `docs/herramientas-de-balance.md`.

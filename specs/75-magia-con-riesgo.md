# Especificación: magia con riesgo

Punto 75 de la hoja de ruta (`hoja-de-ruta.md`), de la fase 15, «lo desconocido y el final». Hoy la magia es una herramienta más: si sale mal, lastima un poco, y todo lo que se encuentra se sabe qué es desde el primer momento. Los magos no tienen aliados, y un nigromante no levanta muertos.

Con esto, la magia da más y cobra más:

- **Invocar** un aliado que dura poco y que a veces no obedece.
- **Levantar a los muertos**, que la gente no perdona. El nigromante también sabe.
- Objetos **sin identificar**, y algunos, **malditos**: difíciles de sacarse, pero no siempre malos.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Invocar | Pendiente | — |
| 2 | Levantar a los muertos | Pendiente | 1 |
| 3 | Objetos sin identificar | Pendiente | — |
| 4 | Objetos malditos | Pendiente | 3 |
| 5 | Contenido e interfaz | Pendiente | 1 a 4 |
| 6 | Balance | Pendiente | 1 a 4 |

Depende de los seguidores (66: el vínculo, de qué lado está y la IA), de la magia (34, 35, 38), de las criaturas (61: levantarse de un cadáver) y del botín (57). Si están el robo (72) y las historias (74), la gente que ve levantar un muerto lo cuenta como un delito.

### Decisiones de diseño (diciembre 2026)

- **Un invocado es un seguidor que se va solo**: usa el vínculo del 66 con la clase `invocado`, que tiene su cupo (uno), no cobra, no come y no baja de nivel con el jugador. Recibe las mismas órdenes.
- **Sostener a un invocado ocupa maná**: mientras está, su costo queda **reservado** del máximo. Así se elige entre tener ayuda y poder lanzar, y no hay que apretar una tecla cada tanto.
- **El riesgo es de las decisiones, no del azar solo**: un diablillo dice lo que puede pasar, un anillo desconocido se puede hacer identificar, y un cadáver que no se quiso quemar es una elección.
- **Lo maldito tiene dos caras**: cada objeto maldito da algo que ningún otro da. El castigo es no poder sacárselo, y que lo malo también viene.
- **Lo que ya existe no cambia**: los objetos de una partida guardada están identificados, y los comunes (armas, armaduras, comida) nunca necesitan identificarse. Solo anillos, amuletos y pergaminos, y las armas encantadas.
- **El necromante levanta lo que haya**: también a un seguidor muerto en esa pelea. Quemar los cuerpos, que hoy solo sirve con el trol, pasa a ser una costumbre.
- **El azar**: qué objeto está sin identificar o maldito sale de la secuencia de la locación que lo puso, como el desgaste del botín. Lo que se rebela y lo que falla, del `RNG`.
- **Guardar y cargar conserva** el tiempo que le queda a cada invocado, el maná reservado, lo que está sin identificar y lo que el jugador ya conoce; campos opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **Invocar**: usa el 66 tal cual.
2. **Levantar muertos**: invocar, con un cadáver.
3. **Sin identificar**: independiente de lo anterior.
4. **Maldito**: lo que hace que identificar importe.
5. **El contenido y la interfaz** y 6. **el balance**.

---

## 1. Invocar

Archivos: `src/datos/esquemas/hechizos.ts`, `src/datos/cargarHechizos.ts`, `src/datos/hechizos.json`, `src/datos/actores.json`, `src/entidades/magia/invocar.ts` (nuevo), `src/entidades/magia/mana.ts`, `src/entidades/acciones/Lanzar.ts`, `src/entidades/seguidores.ts`, `src/utils/event-manager/eventManager.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **INV-1**: `hace.invoca`: `{ id, duracion, reserva, rebelion? }` en un hechizo (objetivo `tile`). Pide un tile libre que la criatura pueda pisar. `contragolpe` acepta `invoca` también: lo que aparece si sale mal, hostil.
- **INV-2**: La criatura aparece en el tile con el vínculo (`clase: 'invocado'`, orden `seguir`) y `seVaEn`. Un turno después puede actuar. Al vencer, al morir o al despedirla, se desvanece sin cadáver ni botín (`Eventos.emitir('seDesvanece')`). Con ella vuelve el maná reservado.
- **INV-3**: `reserva` se resta de `manaMaximo` mientras está (fuente `invocado`). Si el jugador queda sin maná por otra cosa, la criatura sigue; invocar otra despide a la primera.
- **INV-4**: Su fuerza sale de la escuela: +10 % de vida y de daño por nivel (`potenciaDe`), aplicado al crearla.
- **INV-5**: **La rebelión** (`rebelion`, %): una tirada cuando su vida baja de la mitad y otra si el jugador le pega o se aleja a más de 10 tiles. Si sale, rompe el vínculo y es hostil hasta que se va (la mitad del tiempo que le quedaba).
- **INV-6**: Los hechizos y las criaturas:

| Hechizo | Escuela y nivel | Invoca | Dura | Riesgo |
|---|---|---|---|---|
| `summon_wisp` | `elements` 1 | `wisp`: luz de radio 5, vuela, distrae a los enemigos y pega poco (fuego) | 5 min | ninguno |
| `summon_stone_hound` | `earth` 4 | `stone_hound`: lento, con mucha armadura, cuida el paso | 3 min | ninguno |
| `summon_imp` | `shadow` 3 | `imp`: rápido, vuela, `fire_dart` propio, pega fuerte | 2 min | `rebelion` 20 |

- **INV-7**: Un invocado no abre puertas, no levanta cosas, no despierta la simulación ni baja escaleras: si el jugador cambia de nivel, se va.

### Criterios de aceptación

- Con 20 de maná máximo y un fuego fatuo que reserva 5, el máximo es 15 hasta que se va.
- El fuego fatuo ilumina una cueva y lo atacan a él antes que al mago si está más cerca.
- Con los dados fijos, un diablillo malherido se rebela y ataca a quien lo llamó.
- Guardar con un invocado a la mitad de su tiempo y cargar lo deja con la mitad.

---

## 2. Levantar a los muertos

Archivos: `src/datos/hechizos.json`, `src/datos/actores.json`, `src/datos/esquemas/hechizos.ts`, `src/entidades/magia/levantar.ts` (nuevo), `src/mapa/caidos.ts`, `src/entidades/acciones/Morir.ts`, `src/entidades/acciones/Incendiar.ts`, `src/entidades/AI-states/MagoAI.ts`, `src/entidades/AI-states/magiaDeLaIA.ts`, `src/entidades/reputacion.ts`.

### Requisitos

- **LEV-1**: `Morir` anota en el cadáver de toda criatura con cuerpo `humanoid` o `quadruped` quién fue (`item.deQuien`: la especie y el nombre), sin que se levante solo (`seLevantaEn` sigue siendo del trol). Los humanoides vivos sin `cadaver` en sus datos (un bandido, un goblin, un aldeano) pasan a dejar uno genérico, `corpse`, que no se carnea. Los no muertos y los constructos no dejan nada, como hoy.
- **LEV-2**: `hace.levanta`: `{ duracion, reserva, contra? }`, con objetivo `tile` y un cadáver entero de menos de un día, sin carnear, quemar ni congelar. El muerto se levanta con los atributos de su especie, la mitad de la vida, el arma que quedó en el suelo de su tile, `NO_MUERTO`, sin sus rasgos ni hechizos, y con la clase `invocado` de quien lo llamó. Su nombre: `risen goblin`.
- **LEV-3**: `raise_dead`: `shadow` 4, 12 de maná, 6 reservados, 5 min. No levanta a los jefes, a los animales mansos ni a lo que ya era un no muerto. Al irse, el cadáver no sirve más.
- **LEV-4**: **Si sale mal**, el muerto se levanta igual, hostil a todos.
- **LEV-5**: **La gente**: si un vecino de una aldea ve al jugador levantar un muerto, o lo ve con uno atrás, la reputación con los aldeanos baja 10, una vez por día. Con el 72 es, además, un delito nuevo de su tabla (`necromancy`, deuda de 40). A los no muertos no les importa: siguen siendo hostiles.
- **LEV-6**: **El nigromante** conoce `raise_dead` y lo usa antes que los demás hechizos si hay un cadáver a 6 tiles y no tiene uno levantado, dos veces por pelea. También el de un seguidor del jugador (`Oda rises, and doesn't know you.`), que al caer queda en paz.
- **LEV-7**: **Quemar** (`Burn the corpse`) y carnear valen para cualquier cadáver que se podría levantar. Enterrar, no hace falta.

### Criterios de aceptación

- Un nigromante con dos bandidos muertos al lado levanta uno por vez y, quemados los cuerpos antes, ninguno.
- Un bandido levantado con su garrote en el tile pelea con el garrote; si el jugador ya se lo llevó, con las manos.
- Entrar a la aldea con un levantado atrás cuesta reputación una vez ese día, y sin testigos, nada.
- El botín que tenía el muerto queda en el suelo, no vuelve a aparecer.

---

## 3. Objetos sin identificar

Archivos: `src/entidades/Item.ts`, `src/entidades/identificar.ts` (nuevo), `src/entidades/acciones/Identificar.ts` (nuevo), `src/mapa/locaciones/botin.ts`, `src/datos/botin.json`, `src/datos/items.json`, `src/datos/hechizos.json`, `src/entidades/comercio.ts`, `src/entidades/serializacion.ts`, `src/utils/partida/guardado.ts`.

### Requisitos

- **IDE-1**: Una definición acepta `desconocido: { nombre, simbolo? }` (`strange ring`, `sealed scroll`, `humming blade`). Los anillos, los amuletos, las armas con `ENCANTADO` y los pergaminos desde `dificultad` 25 lo tienen.
- **IDE-2**: `item.sinIdentificar`: lo pone el botín de una locación al crear uno de esos objetos (`CHANCE_SIN_IDENTIFICAR`, 60 %). Lo que se compra, se fabrica o se recibe viene identificado, y también lo que ya se conoce: `actor.identificados`, los ids de los pergaminos aprendidos por uso. Un anillo se identifica de a uno: dos anillos iguales pueden no ser igual de seguros (4).
- **IDE-3**: Sin identificar se lo puede usar igual. Se muestra con su nombre desconocido, sin efectos ni precio, y no se apila con uno identificado.
- **IDE-4**: **Cómo se identifica**:
  - leer un pergamino desconocido lo lanza (si pide un objetivo, lo elige el azar entre los que ve) y lo identifica para siempre;
  - tener puesto un anillo, un amuleto o un arma `HORAS_PARA_CONOCERLO` (12);
  - el hechizo `identify` (`mind` 1) y su `scroll_of_identify`;
  - pagarle al bibliotecario, al alquimista o al hechicero: 15 monedas × nivel del objeto.
- **IDE-5**: Un mercader compra lo desconocido a 10 monedas, sea lo que sea.

### Criterios de aceptación

- Un anillo encontrado en una cripta dice `strange ring`; a las 12 horas de llevarlo, `ring of protection`.
- Después de leer un pergamino sellado, los demás iguales ya tienen nombre, también los que aparecen más tarde.
- Una partida de antes no tiene nada sin identificar.

---

## 4. Objetos malditos

Archivos: `src/datos/items.json`, `src/datos/botin.json`, `src/datos/esquemas/componentes.ts`, `src/entidades/equipo.ts`, `src/entidades/acciones/Desequipar.ts`, `src/datos/hechizos.json`, `src/datos/actores.json`.

### Requisitos

- **MAL-1**: `maldito: true` en `armaComp` o `armaduraComp`: una vez puesto, no se puede quitar, cambiar ni soltar (`motivoParaNoQuitar`: `It won't come off.`). Al morir, cae como todo.
- **MAL-2**: Son objetos propios, no una versión mala de otro. Sin identificar, se ven igual que los buenos.

| Objeto | Da | Cobra |
|---|---|---|
| `cursed_ring` | +4 `STR` | el hambre corre el doble |
| `amulet_of_whispers` | +4 `percepcion`, ve en la oscuridad a 6 | duerme mal: el cansancio baja la mitad |
| `bloodthirsty_axe` | +30 % de daño y cura 1 por golpe | pierde 1 de vida por hora sin pelear, hasta la mitad |
| `lead_crown` | +10 de maná máximo, +8 a `lanzarHechizos` | −20 de `velocidad` |
| `pale_ring` | los no muertos lo notan la mitad | los vecinos no le hablan de noche; −1 `CON` |

- **MAL-3**: En la tabla `magic`, uno de cada cinco objetos desde el nivel 3. Nunca es lo único que hay en un cofre ni la recompensa de un encargo.
- **MAL-4**: **Sacárselo**: el hechizo `lift_curse` (`life` 3; su pergamino), la curandera o el alquimista (25 monedas × nivel), o el santuario de la vida (`Ask for release`, 1 h, una vez por semana). El objeto queda, y se puede volver a poner a propósito.
- **MAL-5**: Identificar un objeto dice si es maldito antes de ponérselo.

### Criterios de aceptación

- Ponerse un `cursed_ring` sin identificar avisa en el acto y no se quita; con `lift_curse`, sí, y sigue siendo el mismo anillo.
- Con una mano ocupada por el hacha maldita no se equipa un arco: lo dice.
- Un arma a dos manos maldita y un brazo inutilizado no dejan al jugador sin atacar: pega con las manos.

---

## 5. Contenido e interfaz

Archivos: `src/datos/items.json`, `src/datos/actores.json`, `src/datos/botin.json`, `src/vistas/gamescreen/utils/describirHechizo.ts`, `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/utils/mensajesDeMagia.ts`, `src/vistas/gamescreen/controllers/lanzar.ts`, `src/vistas/gamescreen/controllers/controlOrdenes.ts`, `src/vistas/gamescreen/utils/consejos.ts`.

### Requisitos

- **MRI-1**: Dónde se aprende: `summon_wisp` y `identify`, en el tomo de los elementos y el libro de la mente; `summon_stone_hound`, del hechicero; `summon_imp` y `raise_dead`, solo en el grimorio negro y lo que lleva un nigromante. Todos menos `raise_dead` tienen pergamino.
- **MRI-2**: La descripción de un hechizo dice qué invoca, cuánto dura, cuánto maná reserva y su riesgo en palabras (`It may turn on you.`). El sidebar muestra `Mana 9 / 15 (5 held by the wisp)` y al invocado en `Companions`, con el tiempo que le queda.
- **MRI-3**: Ponerse algo sin identificar pide confirmar la primera vez en la partida: `You don't know what this does. It might not come off.`
- **MRI-4**: Apuntar con `raise_dead` marca los cadáveres que sirven, y mirar un cadáver dice de quién fue y si todavía se podría levantar (solo a quien conoce el hechizo).
- **MRI-5**: Consejos: `sin_identificar`, al levantar el primero, y `nigromante`, la primera vez que uno levanta a un muerto a la vista.
- **MRI-6**: El menú de debug identifica todo lo que se lleva e invoca cualquier criatura como propia.

### Criterios de aceptación

- La enciclopedia no revela qué es un objeto que el jugador nunca identificó.
- Todos los objetos malditos tienen una descripción que no miente, sin identificar y ya identificados.

---

## 6. Balance

Archivos: `tests/balance/curvasDeSeguidores.test.ts`, `tests/balance/BotAI.ts`, `tests/balance/botin.test.ts`, `docs/balance.md`.

### Requisitos

- **MRB-1**: Un invocado de su nivel de skill sube las victorias contra dos típicos entre 10 y 20 puntos, menos que un mercenario (66), y con mercenario e invocado juntos, no más de 35.
- **MRB-2**: Una pelea con un nigromante y cadáveres alrededor es entre 10 y 20 puntos más difícil que hoy. Con los cuerpos quemados, igual que hoy.
- **MRB-3**: En 100 locaciones de nivel 3 a 6, sale maldito menos de un objeto cada seis.
- **MRB-4**: Con cada objeto maldito, un perfil de su nivel no queda ni 15 puntos mejor ni 15 peor en un duelo que sin él.

### Criterios de aceptación

- Las curvas de siempre, con el botín identificado, no cambian.
- `npm run test:balance` incluye las cuatro reglas.

### Fuera de alcance

Círculos y rituales con ingredientes, pactos con demonios con nombre, ejércitos de muertos, resucitar a alguien vivo, un sistema de cordura, identificar pociones y armas comunes, maldiciones sobre el jugador que no vengan de un objeto, y que un aldeano invoque.

# Especificación: tratar con los enemigos

Punto 73 de la hoja de ruta (`hoja-de-ruta.md`), de la fase 14, «gente y consecuencias». Hoy los goblins y los bandidos empiezan en −50 y no hay forma de que suban: la reputación va en los dos sentidos, pero con ellos solo se puede pelear. Un campamento es siempre lo mismo, se lo encuentre como se lo encuentre.

Con esto, los que tienen cabeza para negociar, negocian:

- **Parlamentar** antes de que empiece la pelea: pagar un **peaje** o dar un **soborno**.
- Con el tiempo, **comerciar** con ellos y hacerles **encargos**.
- Un **mercado goblin**, un **salvoconducto** y un trasfondo nuevo, el `outcast`.
- Y una cuenta: quedar bien con unos enoja a otros.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Parlamentar y la tregua | Pendiente | — |
| 2 | La reputación con ellos y los rivales | Pendiente | 1 |
| 3 | Comercio, trueque y salvoconductos | Pendiente | 2 |
| 4 | Encargos de una facción enemiga | Pendiente | 2 |
| 5 | El mercado goblin y el desterrado | Pendiente | 3, 4 |
| 6 | Interfaz | Pendiente | 1 a 5 |

Depende de las facciones y la reputación (`archivo/reputacion-bidireccional.md`), del comercio (32), de los encargos (59) y de las locaciones por nivel (62). Usa el reducidor y lo robado del 72. Las historias por cadena (74) se apoyan en él.

### Decisiones de diseño (diciembre 2026)

- **Solo tratan los goblins y los bandidos.** Los no muertos, los depredadores, los trogloditas y los gólems son `implacable`: no hay nada que decirles.
- **No es un botón para saltarse las peleas.** Hablar cuesta plata, tiene riesgo y solo sirve antes del primer golpe. Quien pega primero no parlamenta.
- **Lo que decide todo es la reputación que ya existe**, con sus umbrales de siempre: −30 y 30. Este punto solo agrega formas de moverla. No hay una escala nueva.
- **Una tregua es de un grupo y dura poco.** Lo que dura es la reputación.
- **Los rivales**: lo que se gana con una facción se pierde, en parte, con las que la odian. Los aldeanos perdonan que se compre en un mercado goblin; no, que se trabaje contra ellos.
- **La cuenta no cierra para estar bien con todos**: se puede ser neutral con las tres facciones, y aliado de una o dos. Es a propósito.
- **Nada viene a buscar al jugador**: los enemigos no mandan emisarios, no cobran deudas ni atacan aldeas. Todo pasa donde ellos están.
- **El azar**: la respuesta a un parlamento usa el `RNG` (es el turno del jugador). Lo que tiene cada mercado y los encargos salen de la posición y la semana (`CANAL_DE_TRATOS`, 24), como los de las aldeas.
- **El balance no es parte de esta especificación**: los números son un punto de partida. No se miden ni se ajustan acá, y no se agregan tests ni perfiles en `tests/balance/`: el balance se hace más adelante, todo junto. Si algo de este punto rompe una curva que ya existe, se avisa y se sigue.
- **Guardar y cargar conserva** las treguas, los salvoconductos, los peajes pagados y los encargos con su facción; campos opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **Parlamentar**: la puerta.
2. **La reputación y los rivales**: lo que queda después.
3. **El comercio y los salvoconductos**: para lo que sirve ser neutral.
4. **Los encargos**: cómo se llega más arriba.
5. **El mercado y el desterrado**: contenido, con las reglas listas.
6. **La interfaz**.

---

## 1. Parlamentar y la tregua

Archivos: `src/datos/facciones.json`, `src/datos/esquemas/facciones.ts`, `src/entidades/tratos/tregua.ts` (nuevo), `src/entidades/tratos/parlamento.ts` (nuevo), `src/entidades/acciones/Parlamentar.ts` (nuevo), `src/entidades/acciones/Acciones.ts`, `src/entidades/Facciones.ts`, `src/entidades/serializacion.ts`, `src/datos/items.json`.

### Requisitos

- **PAR-1**: Una facción acepta `trata`: `{ peaje, soborno, rivales, saludos }` (validado al cargar; no puede ser `implacable`). La tienen `goblins` y `bandits`.
- **PAR-2**: `Acciones.parlamentar(actor, otro)`: un turno. `motivoParaNoParlamentar`: su facción no trata, está a más de 8 tiles o no se ven, ya hubo un golpe entre ese grupo y el jugador (`agresores`, o alguien del grupo herido por él), ya lo intentó con ellos hoy, es un jefe con nombre que todavía no lo recibe (PAR-6).
- **PAR-3**: `chanceDeParlamentar`: 35 + 5 × (`CUN` − 10) + (reputación + 50) / 2, +25 con un `white_flag` en la mano (una tela y una rama), −15 si el jugador tiene un arma en la mano y no bandera. Entre 5 y 95 %. Los bandidos escuchan más que los goblins (+10).
- **PAR-4**: Si sale bien, el **grupo** (los de su facción a 12 tiles o menos, con la misma `locacion` si tienen) entra en **tregua**: `actor.treguas` `{ quienes, hasta }`, 5 minutos. En tregua no son enemigos (`sonEnemigos`) y se quedan donde están, mirando. Se abre la ventana del trato. Si sale mal, atacan, y ese turno se perdió.
- **PAR-5**: **Lo que ofrecen**, según la reputación:

| Reputación | Ofrecen |
|---|---|
| −50 a −30 | `Pay the toll`: 12 × nivel monedas por persona, y seguir de largo; `Leave`: se van sin pagar, y a los 5 minutos son enemigos otra vez |
| −29 a 29 | nada: ya son neutrales, y se habla con ellos |

  Pagado el peaje, la tregua dura `HORAS_DEL_PEAJE` (12) y vale en todo el lugar. No deja abrir sus cofres: hacerlo a la vista rompe la tregua.
- **PAR-6**: Un jefe con nombre recibe a quien llega en tregua o es neutral. Ofrece lo suyo (punto 4) y no cobra peaje: `You're either brave or stupid.`
- **PAR-7**: Un golpe del jugador o de un seguidor (66) a cualquiera del grupo rompe la tregua para todos y baja 20 de reputación, además de lo de siempre. Traicionar una tregua se sabe: con esa facción, −15 a la chance de parlamentar por 30 días.

### Criterios de aceptación

- Con los dados a favor, parlamentar con un campamento de 5 bandidos los deja quietos; pagar 36 monedas en el nivel 3 da medio día para pasar.
- Con un seguidor, son 72.
- Después de dispararle a uno, no se puede parlamentar con ese grupo.
- Con los esqueletos no aparece la opción.
- Guardar y cargar en medio de una tregua la conserva, y vence cuando corresponde.

---

## 2. La reputación con ellos y los rivales

Archivos: `src/entidades/reputacion.ts`, `src/entidades/tratos/rivales.ts` (nuevo), `src/entidades/tratos/tratos.ts` (nuevo), `src/entidades/acciones/Parlamentar.ts`, `src/entidades/acciones/motivoParaNoAtacar.ts`.

### Requisitos

- **RIV-1**: `cambiarReputacion` acepta el `motivo` (`encargo`, `peaje`, `soborno`, `comercio`, `ataque`, `traicion`). Solo los tres primeros arrastran a los rivales.
- **RIV-2**: Lo que sube: pagar el peaje, +2 (una vez por lugar y semana); un soborno, hasta +5 por semana; un encargo, lo suyo (punto 4).
- **RIV-3**: **El soborno**: en el trato, dar cosas o monedas por el valor de 20 × nivel sube 1 punto por cada tanto, 5 como mucho por semana y facción. A los goblins les gusta lo que brilla y se come: las gemas, la plata y la carne valen el doble; los libros, un cuarto.
- **RIV-4**: **Los rivales** (`trata.rivales`): lo que se gana con los goblins se pierde a la mitad con los bandidos, y al revés; con los aldeanos se pierde un cuarto, y solo por los encargos. Redondeado hacia abajo, y nunca por debajo de −29 por esta vía: enojarse no es declarar la guerra.
- **RIV-5**: Matar a un goblin que era enemigo no cambia nada, como hoy. Con −29 o más ya no lo son, así que atacarlos es una ofensa (−50).
- **RIV-6**: **Traicionar a un aliado**: hoy a un aliado no se lo puede atacar. Se agrega la opción `Betray`, con confirmación, que baja 80 y lo hace enemigo. Es la salida de una alianza que ya no conviene.

### Criterios de aceptación

- De −50 a −29 con los goblins se llega con sobornos y peajes en unas tres semanas, o con dos encargos.
- Subir 10 con los goblins por un encargo baja 5 con los bandidos y 2 con los aldeanos; por un peaje, 1 con los bandidos y nada con los aldeanos.
- Con 30 en una aldea, trabajar para los goblins nunca deja a los aldeanos hostiles por sí solo.

---

## 3. Comercio, trueque y salvoconductos

Archivos: `src/datos/actores.json`, `src/datos/items.json`, `src/datos/esquemas/componentes.ts`, `src/entidades/comercio.ts`, `src/entidades/tratos/salvoconducto.ts` (nuevo), `src/entidades/Facciones.ts`, `src/mapa/campamento/CampamentoFactory.ts`, `src/entidades/AI-states/percepcion.ts`.

### Requisitos

- **TRQ-1**: Con −29 o más, un goblin o un bandido es neutral: habla (`saludos` en sus datos) y el que tiene `comercio`, vende. En un campamento de bandidos, uno del grupo tiene `comercio` (vende lo del barril, ganzúas y armas gastadas; compra lo robado, 72, a 0,15).
- **TRQ-2**: `comercio.gustos`: `[{ que, factor }]`, con ids o categorías: multiplica lo que ese mercader paga. Los goblins pagan poco en monedas (tienen pocas): la ventana de comercio acepta **trueque**, una operación con cosas de los dos lados, donde lo que da el jugador tiene que valer lo mismo o más. Vale para todos los mercaderes.
- **TRQ-3**: `goblin_safe_conduct` y `bandit_safe_conduct`: un item con `salvoconducto: { faccion, dias }`. Mientras se lleva encima y no venció, con esa facción se cuenta como −29 si era menos. Vence a los 7 días de recibirlo y se rompe si el jugador ataca a uno de ellos.
- **TRQ-4**: Se consigue de un jefe con nombre, por un encargo; comprándolo en el mercado goblin (150 monedas), o en lo de un bandido que muere (raro, y ya empezado).
- **TRQ-5**: Un salvoconducto no sirve para cruzarse con un grupo que ya está peleando con el jugador.

### Criterios de aceptación

- Con el salvoconducto goblin en la mochila se entra caminando a una cueva de goblins, y al soltarlo atacan.
- Cambiar una gema de 80 monedas por un frasco de veneno de 30 se puede; al revés, no.
- Al séptimo día la consola avisa que vence, y al octavo no sirve.

---

## 4. Encargos de una facción enemiga

Archivos: `src/datos/encargos.json`, `src/datos/esquemas/encargos.ts`, `src/entidades/encargos/generacion.ts`, `src/entidades/encargos/encargos.ts`, `src/entidades/encargos/fallar.ts`, `src/entidades/encargos/lugares.ts`, `src/entidades/encargos/textos.ts`.

### Requisitos

- **EFE-1**: Un encargo tiene la facción de quien lo da (`faccion`, por defecto la de las aldeas) y un modelo dice para cuáles vale (`facciones`). Un activo guarda la suya: la reputación, el premio y la pérdida por fallar son con ella.
- **EFE-2**: Los da el jefe con nombre de una locación o, si no tiene, el primero del grupo que habla. Dos por semana y lugar, con el mismo `MAXIMO_DE_ENCARGOS` (3) para todos juntos.
- **EFE-3**: Los modelos nuevos:

| Encargo | De quién | Qué es | Reputación |
|---|---|---|---|
| `tribute` | goblins, bandidos | traer carne, cuero o lingotes | +10 |
| `rival_camp` | goblins, bandidos | despejar un lugar de la otra facción o de no muertos | +20 |
| `smuggle` | bandidos | llevar un paquete a un pueblo; si un guardia lo ve, es un delito (72) | +15 |
| `shiny_things` | goblins | traer una gema o 3 cosas de plata | +15 |

- **EFE-4**: Ninguno pide matar aldeanos ni atacar una aldea. Los que se pueden hacer sin pelear pagan en cosas, no en plata.
- **EFE-5**: Llegar a 30 con una facción es ser su aliado: el jefe da una vez su botín de recompensa (`reward`, del nivel del lugar), y despejar ese lugar pasa a pedir una traición (RIV-6). Los encargos de las aldeas que lo tienen de objetivo no se ofrecen más.

### Criterios de aceptación

- Un encargo de los bandidos aparece en la ventana `Jobs` con quién lo pide y dónde se cobra, y fallarlo baja con ellos y no con los aldeanos.
- Con 30 con los goblins, la aldea no ofrece despejar la fortaleza, y sí el campamento de bandidos.

---

## 5. El mercado goblin y el desterrado

Archivos: `src/datos/locaciones.json`, `src/mapa/mercadoGoblin/MercadoGoblinFactory.ts` (nuevo), `src/mapa/locaciones/fabricas.ts`, `src/mapa/locaciones/nombresDeFabricas.ts`, `src/datos/actores.json`, `src/datos/trasfondos.json`, `src/datos/esquemas/trasfondos.ts`, `src/datos/botin.json`.

### Requisitos

- **MEG-1**: `goblin_market`: una locación nueva (nivel 3, desde 12 chunks; colinas, bosque profundo y pantano; una cada 5 × 5 regiones, con `cadaRegiones`): una caverna con antorchas, puestos y una fogata. Tres `goblin_trader`, un `goblin_shaman` que enseña, cuatro guardias (`hobgoblin`).
- **MEG-2**: Con −30 o menos es un lugar hostil como otro: el guardia de la entrada acepta parlamentar con +30 (viven de esto) y el peaje es la entrada. Adentro, quien pega primero tiene a todos en contra.
- **MEG-3**: Lo que venden no está en otro lado: gemas y venenos (71), hongos, `scroll_of_shadow_veil`, piezas del botín de su nivel a buen precio y gastadas, y cosas robadas de las aldeas, que siguen siendo robadas (72). Reponen cada semana. El chamán enseña `kindle` y `enfeeble`, y las recetas de los venenos (71).
- **MEG-4**: Su rumor lo sabe solo quien habla con goblins, con bandidos, con el reducidor o, uno de cada cuatro, un aldeano: `They say the goblins hold a market underground, and that even they need a customer.`
- **MEG-5**: El trasfondo `outcast`: `reputacion` en los datos del trasfondo (`goblins` −25, `bandits` −25, `villagers` −20), garrote, un salvoconducto goblin y `stealth` 1. Empieza neutral con todos y querido por nadie: en la aldea compra y toma encargos, pero cualquier falta lo deja afuera.
- **MEG-6**: Despejar el mercado se puede: es un botín bueno, una pelea de un nivel más, y −60 con los goblins para siempre en esa partida (no se recupera por encima de −30).

### Criterios de aceptación

- `goblin_market` cumple los tests de los planos y se llega a todo lo que vende.
- Un `outcast` recién creado camina entre goblins sin que lo ataquen y habla con el mercader de la aldea.
- Los personajes armados y los demás trasfondos no cambian.

---

## 6. Interfaz

Archivos: `src/vistas/gamescreen/components/VentanaTrato.tsx` (nuevo), `src/vistas/gamescreen/components/VentanaComercio.tsx`, `src/vistas/gamescreen/controllers/controlComercio.ts`, `src/vistas/gamescreen/controllers/conversacion.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/mensajesDeAldea.ts`, `src/vistas/gamescreen/utils/consejos.ts`.

### Requisitos

- **TCI-1**: `Parley with the bandit (about 1 in 3)` en el menú contextual y en interactuar, sobre un enemigo a la vista. No es la acción por defecto. Con el motivo si no se puede.
- **TCI-2**: La ventana del trato: quiénes son y qué ofrecen, cada opción con su precio, y `Attack`. Se maneja con el teclado como la conversación. Un reloj dice cuánto queda de tregua.
- **TCI-3**: En el mapa, los que están en tregua se dibujan con el color de los neutrales, y el sidebar dice `Truce: 4 min` o `Safe conduct: goblins, 5 days`.
- **TCI-4**: Cada cambio de reputación que arrastra a otros lo dice en una línea: `The goblins think better of you. The bandits hear about it.` La pantalla del personaje explica los rivales en el `title`.
- **TCI-5**: Antes de aceptar un encargo se ve con quién sube y con quién baja. Consejo `parlamentar`, al ver el primer grupo de bandidos o goblins de tres o más sin haber sido descubierto.
- **TCI-6**: El trueque en la ventana de comercio: marcar cosas de las dos columnas y `Trade`, con la diferencia a la vista.

### Criterios de aceptación

- Se puede parlamentar, pagar y salir solo con el teclado.
- El menú de debug fija la reputación con cualquier facción que trata.

### Fuera de alcance

Tratar con los no muertos, los trogloditas o los hechiceros más de lo que ya se puede, reclutar goblins o bandidos como seguidores, territorios que cambian de dueño, guerras entre facciones que avanzan solas, matrimonios y títulos, bandas que persiguen o cobran, y atacar aldeas por encargo.

# Especificación: aldeas, NPC y comercio

Punto 32 de la hoja de ruta (`hoja-de-ruta.md`). Hasta ahora todos los actores del mundo eran enemigos o animales: no había con quién hablar ni a quién venderle lo que se junta. Con esto aparecen las **aldeas**, una locación con **aldeanos** (la facción `aldeanos`, que existía sin actores) que viven una **rutina** (trabajan de día, duermen de noche), con un **mercader** que compra y vende con **monedas**, **maestros** que enseñan recetas y skills a cambio de un pago, un **diálogo** mínimo y **reputación**: atacar a un aldeano vuelve hostil a toda la aldea, y el juego lo pregunta antes del primer golpe.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: precios, aldeanos, mercaderes y maestros | Hecho | — |
| 2 | Reputación: atacar a un neutral | Hecho | 1 |
| 3 | La rutina de los aldeanos | Hecho | 1 |
| 4 | Comercio | Hecho | 1 |
| 5 | Maestros | Hecho | 1 |
| 6 | La aldea | Hecho | 3 |
| 7 | Interfaz | Hecho | 2, 4, 5, 6 |

### Decisiones de diseño (diciembre 2026)

- **Las monedas son el dinero**: el item `moneda` (que ya existía, apilable) se usa para pagar. Cada item tiene un **valor** en monedas por unidad (`valor` en `items.json`); sin `valor`, no se comercia (el mercader no lo quiere). Lo podrido no vale nada.
- **Un mercader vende más caro de lo que compra**: el actor tiene `comercio` (`venta`: por cuánto multiplica el valor al vender, ≥ 1; `compra`: qué fracción paga al comprar, de 0 a 1). Vende lo que lleva en el inventario (no lo puesto ni las monedas) y paga con las monedas que lleva: si se queda sin monedas, no compra más. No repone su mercadería (más adelante). Lo que le vende el jugador queda en su inventario y lo vuelve a vender.
- **Comerciar es pasar items, como con los contenedores**: la pantalla tiene dos columnas (el jugador y el mercader) con el precio de cada item, y cada compra o venta es un turno (`Acciones.comprar` / `Acciones.vender`), con la vigilancia de siempre: un enemigo a la vista o el daño cierran la pantalla. El mercader tiene que estar al lado, despierto y no ser hostil.
- **Los maestros enseñan recetas y skills por monedas**: el actor tiene `maestro` (`recetas`: ids que enseña; `skills`: `{ id, hasta }`, hasta qué nivel enseña cada una). Una receta se aprende en el acto (un turno: el maestro la explica; no pide saber leer). Una **lección** sube una skill un nivel: se paga al empezar y es una actividad (`leccion`, de 30 minutos por el nivel al que lleva, menos con más `aprendizaje`) que se puede pausar y retomar sin volver a pagar; el maestro no tiene que quedarse al lado (el jugador practica lo que le mostró). Los precios salen de reglas, no de los datos: una receta cuesta `10 + 10 × nivel` (el de su skill) y una lección, `15 × el nivel al que lleva`.
- **Hablar es la acción por defecto sobre un NPC que habla** (`saludos` en los datos): el clic sobre un aldeano de al lado, o moverse contra él, abre la conversación (un saludo y las opciones: comerciar, aprender, preguntar por la zona, despedirse). Preguntar por la zona cuenta dónde está la locación más cercana (otra que la de la aldea): `There's a goblin cave to the north, not far from here.` (los rumores, sin anotarlos en el mapa: 33).
- **Se puede atacar a un neutral, pero no por accidente**: hasta ahora no se podía atacar a un neutral que no fuera un animal. Desde ahora el jugador puede (con el menú, la tecla de disparar o arrojando algo), pero esa acción nunca es la de por defecto y la interfaz pide confirmación (`Attack the villager? The villagers will turn hostile.`). Moverse contra un neutral sigue sin atacarlo.
- **La reputación es del atacante con la facción**: `actor.reputacion` (por id de facción, empieza en 0; es estado y se guarda). Atacar a alguien que no es su enemigo (salvo un animal, que solo se provoca: `ANIMAL`) baja la reputación con su facción `PERDIDA_POR_ATAQUE` (50); con `UMBRAL_HOSTIL` (−30) o menos, la facción entera es hostil con él (`Facciones.entre`), sin testigos: toda la aldea se entera. No se recupera todavía (las misiones lo harán).
- **Los aldeanos viven una rutina** (el estado `rutina`, su `idle`): cada uno tiene un **hogar** (su cama) y un **trabajo** (el lugar donde pasa el día), que pone la fábrica y que son estado de su IA (se guardan). De día (de las 7 a las 21) va a su trabajo y anda por ahí cerca; de noche va a su cama y duerme. Dormido no busca enemigos: lo despierta un golpe, un grito de un aliado o un ruido. Si ve a un enemigo entra en combate: los guardias pelean (`meleeCombat`) y los demás huyen (`huir`).
- **Los NPC tienen raza y nombre**: la fábrica elige la raza de cada aldeano (casi siempre humano) y un nombre de los de su raza; lo que da la raza (stats, relaciones) cuenta como en el jugador. La consola los sigue llamando por su oficio (`the merchant`); el nombre aparece al mirarlos y en la conversación (`Aldric, the merchant`).
- **La aldea es una locación más** (`aldea`), y hay una fija al este del inicio (la región 1,0, 4 chunks al este, como las otras tres del inicio), para que el jugador tenga dónde vender y aprender desde el principio. Las demás aparecen a 6 chunks o más, en praderas, bosques, colinas y costas. Su nivel escala la mercadería y las monedas del mercader.
- **Guardar y cargar conserva** la reputación, el hogar y el trabajo de cada aldeano, el inventario y las monedas del mercader (como cualquier actor), la lección en curso o pausada y la aldea construida (como cualquier locación). Cambia `VERSION_DEL_GUARDADO` (4): la región 1,0 tiene otra locación.

### Por qué este orden

1. **Los datos**: el valor de los items y los actores nuevos, con lo que comercian y lo que enseñan.
2. **La reputación**: poder atacar a un neutral y que su facción se vuelva hostil.
3. **La rutina**: que los aldeanos vayan a trabajar y a dormir.
4. **El comercio**: comprar y vender con monedas.
5. **Los maestros**: aprender recetas y skills pagando.
6. **La aldea**: la locación, con sus casas y su gente.
7. **La interfaz**: hablar, comerciar, aprender, la confirmación y los mensajes.

---

## 1. Datos: precios, aldeanos, mercaderes y maestros

Archivos: `src/datos/esquemas/definiciones.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/cargarDefiniciones.ts`, `src/datos/items.json`, `src/datos/actores.json`, `src/entidades/Entidad.ts`, `src/entidades/Actor.ts`, `src/entidades/Item.ts`, `src/types/types.ts`.

### Requisitos

- **ALDD-1**: Un item puede tener `valor` (entero ≥ 0, en monedas por unidad). La moneda vale 1.
- **ALDD-2**: Un actor puede tener `comercio` (`{ venta, compra }`: `venta` ≥ 1, `compra` entre 0 y 1, `compra` ≤ `venta`), `maestro` (`{ recetas?, skills? }`, al menos uno, sin repetir: `recetas` son ids de recetas; `skills`, `{ id, hasta }` con `hasta` entero entre 1 y `NIVEL_MAXIMO_DE_SKILL`) y `saludos` (al menos una frase). Al cargar se valida que las recetas y las skills existan (`actores.json: herrero: maestro.recetas.0: no existe la receta: ...`) y que un actor con `comercio` o `maestro` tenga `inventarioComp` (paga y cobra con monedas).
- **ALDD-3**: Contenido. Valores para todos los items que se comercian (las monedas, la comida, las armas, las armaduras, las herramientas, los materiales, las luces, los libros; no los cadáveres ni las llaves). La plantilla abstracta `aldeano_base` (de `humanoide`: facción `aldeanos`, IA `rutina` / `huir` / `searching`, avisa a los suyos y huye con poca vida) y los actores `aldeano` (`villager`), `mercader` (`merchant`: `comercio` 1,5 / 0,4, con mercadería y monedas), `herrero` (`blacksmith`: enseña las recetas de herrería y la skill `herreria` hasta 3), `curandero` (`healer`: vende pociones, vendas y hierbas, enseña la cataplasma de milenrama y `herbolaria` hasta 3) y `guardia` (`guard`: armado, `combat` `meleeCombat`, no huye). Todos con `saludos`.

### Criterios de aceptación

- Los datos cargan.
- No cargan, y el error nombra el archivo, el id y el campo: un `valor` negativo o con decimales, un `comercio` con `venta` menor que 1 o `compra` mayor que 1, un `maestro` vacío o con una receta o una skill que no existen, un `hasta` de 0, `saludos` vacío, un mercader sin inventario.
- La moneda vale 1; los items de `botin` y lo que vende el mercader tienen valor.

---

## 2. Reputación: atacar a un neutral

Archivos: `src/entidades/reputacion.ts` (nuevo), `src/entidades/Facciones.ts`, `src/entidades/acciones/motivoParaNoAtacar.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/entidades/Actor.ts`, `src/entidades/serializacion.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **REP-1**: `actor.reputacion` (`Record<faccion, number>`, sin ceros; estado, se serializa si no está vacía). `reputacionCon(actor, faccion)` (0 si no tiene), `cambiarReputacion(actor, faccion, cantidad)` (emite `reputacion` con `actor`, `faccion`, `antes`, `despues` y `hostil` si cruzó `UMBRAL_HOSTIL` hacia abajo).
- **REP-2**: `Facciones.entre(a, b)` es `hostil` si la reputación de uno con la facción del otro es `UMBRAL_HOSTIL` o menos (antes que la raza y las facciones; la misma facción sigue siendo aliada).
- **REP-3**: `motivoParaNoAtacar` deja atacar a un neutral (sigue sin dejar atacarse a sí mismo ni a un aliado). `ofensaDeAtacar(actor, otro)`: si atacarlo bajaría la reputación (no son enemigos, el otro tiene facción y no es `ANIMAL`), la facción ofendida; si no, `undefined`. `atacaAlMoverse` no cambia: moverse contra un neutral que no es un animal no lo ataca.
- **REP-4**: `golpear` (atacar, disparar o arrojar, acierte o no): si es una ofensa, el atacante pierde `PERDIDA_POR_ATAQUE` de reputación con esa facción (antes de provocar).
- **REP-5**: En `accionesPosibles`, una acción que ofende (atacar, disparar o arrojar a un neutral) lleva `aviso` (`The villagers will turn hostile.`); `accionPorDefecto` nunca elige una acción con aviso.

### Criterios de aceptación

- El jugador puede atacar a un aldeano (no a un aliado ni a sí mismo); al hacerlo, su reputación con `aldeanos` baja a −50, todos los aldeanos pasan a ser sus enemigos y se emite `reputacion` con `hostil`; atacar a uno que ya es enemigo no la baja más.
- Atacar a un animal no cambia la reputación (lo provoca, como antes).
- El clic sobre un aldeano de al lado no lo ataca; el menú ofrece `Attack the villager` con el aviso.
- Guardar y cargar conserva la reputación.

---

## 3. La rutina de los aldeanos

Archivos: `src/entidades/AI-states/RutinaAI.ts` (nuevo), `src/entidades/AI-states/AIStateFactory.ts`, `src/entidades/AI-states/estados.ts`, `src/entidades/componentes/AIComp.ts`, `src/entidades/serializacion.ts`, `src/entidades/AI-states/percepcion.ts`.

### Requisitos

- **RUT-1**: `aiComp.hogar` y `aiComp.trabajo` (posiciones, opcionales; estado, se serializan). `esDeDia(hora)`: de `HORA_DE_LEVANTARSE` (7) a `HORA_DE_ACOSTARSE` (21).
- **RUT-2**: El estado `rutina`: si no duerme y ve a un enemigo, entra en combate (`entrarEnCombate`). De día, si está a más de `RADIO_DE_TRABAJO` (3) de su trabajo, da un paso hacia él (`siguientePaso`); si no, da un paso al azar sin alejarse más de ese radio uno de cada tres turnos, o espera. De noche, va hasta su hogar y, en él, espera (duerme). Sin hogar ni trabajo, deambula como de día alrededor de donde está.
- **RUT-3**: `duermeElNPC(actor)`: en `rutina`, de noche, en su hogar y sin agresores. Dormido no ve enemigos (`rutina` no los busca); lo despiertan los golpes (lo provocan), `avisar` y `hacerRuido` (que lo pasan a `combat`).
- **RUT-4**: No consume más del `RNG` que el paso al azar.

### Criterios de aceptación

- De día, un aldeano lejos de su trabajo llega a él (a 3 tiles o menos) y se queda cerca; de noche, llega a su cama y se queda; con una puerta cerrada en el camino, la abre.
- Dormido, no reacciona a un enemigo a la vista; un golpe lo despierta y huye (o pelea, el guardia).
- Un guardia que ve a un goblin lo ataca; un aldeano que ve a un goblin huye.
- Guardar y cargar conserva el hogar y el trabajo.

---

## 4. Comercio

Archivos: `src/entidades/comercio.ts` (nuevo), `src/entidades/acciones/Comerciar.ts` (nuevo), `src/entidades/acciones/Acciones.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **COMR-1**: `valorDe(item)`: el `valor` de su definición (0 si no tiene o si está podrido). `monedasDe(actor)`: las del inventario. `precioDeVenta(mercader, item, cantidad)` (lo que paga el jugador) = `⌈valor × venta⌉ × cantidad`; `precioDeCompra(mercader, item, cantidad)` (lo que paga el mercader) = `⌊valor × compra⌋ × cantidad`, al menos 1 por unidad si `valor > 0`.
- **COMR-2**: `motivoParaNoComerciar(actor, otro)`: no comercia (`They don't trade.`), no está al lado (`You have to be next to the merchant.`), duerme (`The merchant is asleep.`), es hostil (`The merchant won't trade with you.`).
- **COMR-3**: `motivoParaNoComprar(actor, mercader, item, cantidad)`: lo anterior, que no sea suyo, que no valga nada, que no le alcancen las monedas (`You need 12 coins; you have 5.`) y que no lo pueda cargar. `motivoParaNoVender`: lo anterior, que sea una moneda, que no valga nada (`The merchant isn't interested in that.`), que el mercader no tenga monedas suficientes (`The merchant can't pay that much.`). Las mercancías del mercader son su inventario sin las monedas.
- **COMR-4**: `Acciones.comprar(actor, mercader, item, cantidad)` y `Acciones.vender(...)`: sin motivo, pasan el item (o la parte) y las monedas de un inventario al otro (las pilas se juntan) y emiten `comercio` (`actor`, `mercader`, `item`: la pila que pasó, `cantidad`, `precio`, `tipo`: `compra` | `venta`). Consumen el turno; con motivo, devuelven `false` sin hacer nada.

### Criterios de aceptación

- Precios: una espada que vale 40, con `venta` 1,5 y `compra` 0,4, se compra a 60 y se vende a 16; una pila de 10 flechas de valor 1, a 20 y a 10 (el precio se redondea por unidad: al menos 1).
- Comprar pasa el item y las monedas; vender, al revés; las pilas se juntan; se emite `comercio`.
- No se puede: sin monedas, lejos, con el mercader dormido u hostil, vender monedas o algo podrido, comprar más de lo que se carga, venderle más de lo que puede pagar.
- Guardar y cargar conserva lo comprado y las monedas de los dos.

---

## 5. Maestros

Archivos: `src/entidades/maestros.ts` (nuevo), `src/entidades/actividades/leccion.ts` (nuevo), `src/entidades/actividades/Actividades.ts`, `src/entidades/acciones/Acciones.ts`, `src/entidades/crafteo/conocimiento.ts`, `src/entidades/skills/Skills.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **MAE-1**: `leccionesDe(maestro, alumno)`: lo que enseña, con su precio y su motivo si no se puede: cada receta de `maestro.recetas` (`precioDeReceta` = 10 + 10 × su `nivel`; motivo si ya la conoce) y cada skill de `maestro.skills` con el nivel al que la lleva (el del alumno + 1; `precioDeLeccion(nivel)` = 15 × nivel; motivo si el alumno ya llegó a `hasta`: `The blacksmith can't teach you more smithing.`), y lo general: no está al lado, duerme, es hostil, no alcanzan las monedas.
- **MAE-2**: `Acciones.aprenderReceta(alumno, maestro, receta)`: paga y aprende (`aprenderRecetas` con `maestro`: el evento lo lleva). Consume el turno.
- **MAE-3**: `Acciones.tomarLeccion(alumno, maestro, skill)`: paga y empieza la actividad `leccion` (`recurso`: la skill, `nivel`: al que la lleva; `Practicing smithing`), que dura `duracionDeLeccion(alumno, nivel)` = `TIEMPO_DE_LECCION` (30 min) × nivel × 100 / `aprendizaje`. Al terminar, la experiencia de la skill pasa a la de ese nivel si era menor (`Skills.subirHasta`, que emite `skillSubio` y avisa lo que enseña la práctica). No consume el turno (empieza la actividad); con un enemigo a la vista no empieza ni paga.

### Criterios de aceptación

- El herrero ofrece sus recetas con precio y la skill `herreria` al nivel siguiente; lo conocido y lo que pasa de `hasta` aparece con motivo.
- Aprender una receta paga y la enseña (después se craftea); aprender una conocida o sin monedas no hace nada.
- Una lección paga, dura lo que dice (menos con más `INT`) y al terminar sube la skill un nivel; pausada y retomada no vuelve a pagar.
- Guardar y cargar conserva la lección en curso.

---

## 6. La aldea

Archivos: `src/mapa/aldea/AldeaFactory.ts` (nuevo), `src/mapa/locaciones/fabricas.ts`, `src/mapa/locaciones/nombresDeFabricas.ts`, `src/mapa/locaciones/locaciones.ts`, `src/mapa/locaciones/plano.ts`, `src/datos/locaciones.json`, `src/utils/partida/guardado.ts`.

### Requisitos

- **ALD-1**: El tipo `aldea` (`village`, fábrica `aldea`, peso 2, radio 16, distancia 6 o más, en pradera, bosque, colinas y costa) y la fija al este del inicio (región 1,0, centro en el chunk 4,0, tile 12,12).
- **ALD-2**: La fábrica: una plaza de tierra con un pozo y un brasero en el centro; alrededor, casas de madera con puerta: la tienda (el mercader), la herrería (el herrero, con un horno y un yunque), la casa del curandero, el cuartel (dos guardias) y dos casas (los aldeanos). Cada aldeano tiene una cama (su hogar) y un trabajo (su casa o, los guardias y los aldeanos, un lugar de la plaza). Cada uno con raza (`humano` el 70 %, y los otros tres el 10 % cada uno) y un nombre de su raza.
- **ALD-3**: Con el nivel: el mercader lleva `1 + nivel` items más del botín (sin las monedas) y `40 × nivel` monedas; el herrero y el curandero, que también compran, `20 × nivel`.
- **ALD-4**: `Plano.actor` acepta las opciones de `crearEntidad` (raza, nombre). `VERSION_DEL_GUARDADO` pasa a 4.

### Criterios de aceptación

- La región 1,0 tiene la aldea; una partida nueva la construye, con sus siete aldeanos dormidos (lejos de la zona activa) y ningún aldeano en la cola al empezar.
- Con varias semillas: la superficie no pasa de 15 tiles del centro; cada aldeano está en un tile transitable, con una cama en su hogar y su trabajo a menos de 16 tiles del centro; de su trabajo a su hogar hay camino (abriendo puertas).
- El mercader tiene mercadería con valor y monedas; el herrero, horno y yunque cerca de su trabajo.

---

## 7. Interfaz

Archivos: `src/entidades/acciones/accionesPosibles.ts`, `src/entidades/rumores.ts` (nuevo), `src/store/store.ts`, `src/vistas/gamescreen/controllers/conversacion.ts` (nuevo), `src/vistas/gamescreen/controllers/controlComercio.ts` (nuevo), `src/vistas/gamescreen/controllers/accionesDelJugador.ts`, `src/vistas/gamescreen/components/VentanaConversacion.tsx` (nuevo), `src/vistas/gamescreen/components/VentanaComercio.tsx` (nuevo), `src/vistas/gamescreen/components/VentanaLecciones.tsx` (nuevo), `src/vistas/gamescreen/components/CapaDeVentanas.tsx`, `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/utils/describirPersonaje.ts`, `src/vistas/gamescreen/utils/mensajesDeAldea.ts` (nuevo).

### Requisitos

- **ALDI-1**: La acción `hablar` (`Talk to the merchant`) sobre un actor de al lado con `saludos` que no es enemigo, antes que atacar: es la acción por defecto (el clic). Moverse contra él también abre la conversación. Como abrir un cofre, la ejecuta la vista (no es un turno).
- **ALDI-2**: La ventana `conversacion`: el título (`Aldric, the merchant`), un saludo (de `saludos`, por el id de la instancia y la hora: sin el `RNG`) y las opciones `Trade` (con `comercio`), `Learn` (con `maestro`), `Any news?` (el rumor: `rumorPara(actor)`, la locación más cercana que no es en la que está, con su dirección y `not far` a menos de 150 tiles, `a fair walk` a menos de 400, si no `far`) y `Goodbye`, con el motivo si no se puede.
- **ALDI-3**: La ventana `comercio`: dos columnas (`You`, con las monedas, y el mercader, con las suyas), cada item con su precio (`60 c`) y deshabilitado con el motivo; Enter o un clic compran o venden (de una pila, el selector de cantidad dice el precio); cada operación es un turno con la vigilancia de los contenedores.
- **ALDI-4**: La ventana `lecciones` (una `ListaDeOpciones`): las recetas y las skills que enseña, con el precio y la duración de la lección, deshabilitadas con el motivo, y las monedas del jugador.
- **ALDI-5**: Atacar, disparar o arrojar con aviso (REP-5) pide confirmación (`Attack the villager? The villagers will turn hostile.`) antes de hacerlo.
- **ALDI-6**: `describirTile` nombra al NPC con su nombre (`Aldric, the merchant`) y dice `asleep` si duerme; `describirItem` dice el valor (`Value: 40 coins.`); la pantalla del personaje muestra la reputación con las facciones con las que no es 0 (grupo `Reputation`: `Villagers: -50 (hostile)`); la consola avisa las compras y ventas (`You buy a short sword for 60 coins.`), lo aprendido de un maestro (`The blacksmith teaches you to make nails.`) y la reputación (`The villagers are now hostile to you.`).

### Criterios de aceptación

- El clic sobre el mercader de al lado abre la conversación con `Trade`; sobre el herrero, con `Learn`; elegir `Trade` abre el comercio.
- Comprar desde la pantalla pasa el item y las monedas y deja la pantalla abierta; un enemigo a la vista la cierra.
- `Any news?` nombra una locación con su dirección.
- Atacar a un aldeano desde el menú pide confirmación; con `No`, no pasa nada.
- La descripción del mercader dice su nombre; de noche, en su cama, `asleep`.

### Fuera de alcance

Reponer la mercadería del mercader y que los precios cambien con la reputación o la skill de regatear; recuperar la reputación (misiones), testigos y crímenes que no son ataques (robar de un cofre ajeno); que los aldeanos coman, se defiendan con lo que tienen o huyan a sus casas; diálogos con árbol, misiones y nombres de aldeas; aldeas que crecen, se reparten en varias regiones o son atacadas (facciones dinámicas); maestros de hechizos (35); anotar los rumores en el mapa (33); seguidores y mercenarios.

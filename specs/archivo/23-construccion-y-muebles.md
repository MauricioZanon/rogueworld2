# Especificación: construcción y muebles

Punto 23 de la hoja de ruta (`hoja-de-ruta.md`). Hasta ahora el crafteo (`archivo/21-recetas-y-crafteo.md`) daba items y, como mucho, una fogata en un tile de al lado elegido con la dirección. Con esto, el jugador **construye**: muros de madera, una empalizada y puertas (que transforman el terreno) y muebles (una cama, un banco de trabajo, un horno y un yunque: features), con el mismo esquema de recetas. Elige qué construir en la pantalla de crafteo (o con el comando `Build`) y **dónde, con el mouse o el teclado, viendo sobre el mapa cómo queda**. Los muebles sirven: el banco de trabajo, el horno y el yunque habilitan recetas (`cerca`) y dormir en una cama descansa más rápido. Lo construido se puede **desarmar**, y con el horno y el yunque llega la **herrería**: fundir el mineral de hierro y forjar herramientas y armas.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: construcciones, desarmar, camas y herrería | Hecho | — |
| 2 | Construir | Hecho | 1 |
| 3 | Desarmar | Hecho | 1 |
| 4 | Camas | Hecho | 1 |
| 5 | Contenido | Hecho | 1 |
| 6 | Interfaz | Hecho | 2, 3 |

### Decisiones de diseño (diciembre 2026)

- **Construir es craftear**: una receta cuyo resultado es un **terreno** (un muro, una puerta) o una **feature** (un mueble, la fogata) se construye. Es la misma actividad `craftear`, con los mismos componentes, herramientas, skills y tiempos, y el resultado va en el tile elegido (`origen`). Así una construcción a medio hacer se pausa, se retoma y se guarda como cualquier crafteo, y los componentes se gastan al terminar.
- **Dónde**: en un tile de al lado (no en el propio: el actor estaría adentro del muro) con piso (`PISO`), sin agua, sin feature, sin actor y sin items. Un muro se construye sobre un piso, no sobre otro muro ni sobre una puerta abierta. Construir lejos (caminar hasta ahí) queda afuera: basta con acercarse.
- **Vista previa**: elegir una construcción entra en el **modo construir**, como el de apuntar: los lugares posibles se marcan sobre el mapa y el cursor muestra el símbolo de lo que se construye, translúcido, en el tile elegido (en rojo, con el motivo, si ahí no se puede). Se elige con el mouse (el cursor sigue al puntero, un clic confirma, el derecho cancela) o con el teclado (una tecla de movimiento lleva el cursor a ese lado del jugador y repetirla confirma; Tab pasa al lugar siguiente; Enter confirma; Escape cancela). Reemplaza a la dirección que pedía la fogata: también la fogata se elige así, aunque haya un solo lugar.
- **Desarmar**: un terreno o una feature con `desarmar` (con qué herramienta, cuánto tarda, qué devuelve y en qué queda) se desarma con la actividad `desarmar`, en el propio tile o en uno al lado, como la recolección: devuelve parte de los materiales (no todos: los clavos y la fibra se pierden). Desarmar es explícito en los datos, no se deduce de la receta: una receta tiene alternativas y no se sabe cuál se usó. Lo que estaba en el mundo antes (las puertas del dungeon) también se puede desarmar si su definición lo dice; las puertas con llave o trabadas, no (serían un atajo para la barrera).
- **Muebles que habilitan recetas**: el banco de trabajo, el horno y el yunque son features que las recetas piden `cerca`, como la fogata para asar. No hace falta nada nuevo.
- **Camas**: una feature con `cama` (`descanso`: cuánto más rápido baja el cansancio durmiendo encima) cambia el ritmo de dormir: la cama de paja, 1,5 (y sin la penalidad de dormir a la intemperie). Hay que estar encima: las features no bloquean el paso.
- **Herrería**: la skill `herreria` (`smithing`, de crafteo). El horno funde el mineral de hierro en lingotes; el yunque (hecho con lingotes, junto al horno) forja clavos, un martillo, un hacha, un pico y una espada corta. Las recetas de herrería se conocen al empezar (las básicas) o con la práctica (las demás).
- **Martillar**: la cualidad nueva `MARTILLAR` (`hammer`): el martillo de piedra (1, de carpintería) y el de hierro (2). La piden los muros, las puertas, los muebles de madera y la forja.
- **Los muebles no bloquean el paso ni la vista**, como todas las features (`estaLibre`, A* y el FOV solo miran el terreno). Un mueble que bloquee queda para más adelante.
- **La IA no construye ni desarma**, pero los muros construidos son terrenos como los demás: los zombis rompen los de madera (`romper`) y los incendios los queman (`inflamable`).
- **Guardar y cargar conserva** lo construido y lo desarmado (diferencias del chunk, como todo tile modificado), la construcción y el desarmado en curso o pausados con su progreso, y la experiencia de `herreria`.

### Por qué este orden

1. **Los datos**: el resultado que puede ser un terreno, `desarmar`, `cama`, la cualidad y la skill nuevas, validados al cargar.
2. **Construir**: dónde se puede y qué pasa al terminar.
3. **Desarmar**: la actividad.
4. **Camas**: dormir encima.
5. **El contenido**: los terrenos, los muebles, los items y las recetas de construcción y de herrería.
6. **La interfaz**: el comando, el modo construir con la vista previa, desarmar en el menú contextual y la consola.

---

## 1. Datos: construcciones, desarmar, camas y herrería

Archivos: `src/datos/esquemas/recetas.ts`, `src/datos/cargarRecetas.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/cualidades.ts`.

### Requisitos

- **COND-1**: El `resultado` de una receta puede ser un terreno (de a uno, como una feature). Categorías nuevas: `construccion` (`Building`), `muebles` (`Furniture`) y `materiales` (`Materials`).
- **COND-2**: Un terreno o una feature puede tener `desarmar`: `herramienta` (opcional, `{ cualidad, nivel }`), `tiempo` (segundos, > 0), `da` (`[{ id, cantidad }]`, como `recoleccion.da`) y `queda` (opcional: un terreno sin `queda` queda en su `pisoEquivalente`; una feature sin `queda` desaparece). Al cargar se valida como `recoleccion`: `da` son items (apilables si puede salir más de 1), `queda` es del mismo tipo y un terreno sin `queda` necesita `pisoEquivalente`.
- **COND-3**: Una feature puede tener `cama`: `{ descanso }` (número > 0: el factor del ritmo al que baja el cansancio durmiendo encima).
- **COND-4**: La cualidad `MARTILLAR` (verbo `hammer`).

### Criterios de aceptación

- Los datos cargan. Una receta que da 2 muros de madera, un `desarmar` que da un terreno, que queda en un item o, en un terreno sin `pisoEquivalente`, sin `queda`, y una `cama` con `descanso` 0 no cargan, y el error nombra el archivo, el id y el campo.

---

## 2. Construir

Archivos: `src/entidades/crafteo/crafteo.ts`, `src/entidades/actividades/craftear.ts`.

### Requisitos

- **CONS-1**: `seConstruye(receta)`: el resultado es un terreno o una feature. El verbo por defecto de una receta que se construye es `build`.
- **CONS-2**: `motivoParaConstruirEn(actor, tile)`: por qué no se puede construir en ese tile, en este orden: el propio tile (`You can't build where you stand.`), uno que no está al lado (`It's too far away.`), sin piso o con agua (`You can't build on the stone wall.`), con una feature (`There's already a campfire there.`), con un actor (`The goblin is in the way.`) o con items (`Move the items out of the way first.`). `lugaresParaConstruir(actor)`: los tiles de al lado donde se puede, en el orden de las direcciones.
- **CONS-3**: `motivoParaNoCraftear(actor, receta, origen?)` de una receta que se construye: si no hay ningún lugar, `There's no room next to you to build it.`; con un `origen`, el de CONS-2 para ese tile.
- **CONS-4**: Al terminar (`completarCrafteo`), un terreno reemplaza al del `origen` y una feature se pone ahí; en los dos casos se recalcula el FOV del jugador si lo ve (un muro tapa la vista). Emite `craftear` con el `tile`.

### Criterios de aceptación

- Con 3 troncos, 4 de fibra y un martillo de piedra, el muro de madera se puede construir; elegido un tile de al lado con piso, al terminar ese tile es un muro de madera, el jugador ya no tiene los troncos ni la fibra, y el tile deja de verse lo que estaba detrás.
- No se puede construir sobre el propio tile, sobre una pared, sobre el agua, sobre un tile con una feature, con un actor o con items, ni lejos: cada caso con su motivo.
- La fogata ya no va sola en el único lugar libre: hay que elegirlo.
- Guardar y cargar con un muro a medio construir y retomarlo da lo mismo que no haber guardado.

---

## 3. Desarmar

Archivos: `src/entidades/construccion/desarmar.ts`, `src/entidades/actividades/desarmar.ts` (nuevos), `src/entidades/actividades/Actividades.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **DES-1**: `desarmableDe(tile)`: la parte del tile que se desarma (`feature` o `terreno`, en ese orden) con su definición, o `null`. `motivoParaNoDesarmar(actor, tile)`: lejos (`It's too far away.`; sirve el propio tile o uno al lado), nada que desarmar (`There's nothing to take apart there.`), otro actor encima (`The goblin is in the way.`) o sin la herramienta (`motivoSinHerramienta`: `You need something to hammer with, like a stone hammer.`).
- **DES-2**: `duracionDeDesarmar(actor, desarmar)`: `tiempo × nivel pedido / nivel de la herramienta`, en ms.
- **DES-3**: La actividad `desarmar` (`{ origen, parte, recurso }`, como `recolectar`): dura lo de DES-2, se pausa si falta la herramienta o si lo que se desarmaba ya no está (`The bed is gone.`) y se llama `take apart the bed` / `Taking apart the bed`. Al terminar transforma el tile (COND-2), recalcula el FOV del jugador si lo ve, da lo de `da` (al inventario lo que entra, el resto al suelo del actor, como `entregar`) y emite `desarmar` (`actor`, `tile`, `definicion`, `obtenidos`, `enElSuelo`). No practica ninguna skill. Es `silenciosaAlTerminar`.
- **DES-4**: `accionesPosibles` ofrece `desarmar` (`Take apart the bed`) en el propio tile y en uno al lado que se vea, con el motivo si no se puede. No consume el turno (empieza la actividad) y nunca es la acción por defecto.

### Criterios de aceptación

- Un muro de madera, con un martillo, se desarma en su tiempo: queda piso de tierra y el jugador recibe troncos. Sin martillo, el motivo lo dice. Una puerta con llave no se puede desarmar.
- Una cama al lado se desarma; si mientras tanto alguien la desarmó, la actividad se pausa con `The bed is gone.`.
- Guardar y cargar con un desarmado pausado a la mitad y retomarlo da lo mismo que no haber guardado.

---

## 4. Camas

Archivos: `src/entidades/necesidades/Necesidades.ts`, `src/entidades/actividades/dormir.ts`.

### Requisitos

- **CAMA-1**: `Necesidades.eficaciaDelDescanso(actor)`: el `cama.descanso` de la feature de su tile, si tiene una; si no, `EFICACIA_AL_AIRE_LIBRE` en la superficie o 1 bajo tierra. Es el factor de todo lo que baja durmiendo (el cansancio) en `Necesidades.avanzar` y en el progreso de dormir.

### Criterios de aceptación

- Durmiendo una hora sobre la cama de paja baja 1,5 veces lo que baja bajo tierra sin cama, también en la superficie.

---

## 5. Contenido

Archivos: `src/datos/terrenos.json`, `src/datos/features.json`, `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/skills.json`, `src/datos/actores.json`, `src/mapa/builder/WorldBuilder.ts`.

### Requisitos

- **CONC-1**: Skill `herreria` (`smithing`), de crafteo, `+10` a `ritmoDeCrafteo` por nivel.
- **CONC-2**: Items: el martillo de piedra (`MARTILLAR` 1), el martillo (`MARTILLAR` 2, de hierro), el lingote de hierro y los clavos (apilables).
- **CONC-3**: Terrenos: la empalizada (`palisade`: intransitable y opaca, inflamable, se rompe). El muro de madera (`pared_madera`) y las puertas de madera ya existen.
- **CONC-4**: Features: la cama de paja (`straw bed`, `cama.descanso` 1,5), el banco de trabajo (`workbench`), el horno (`furnace`, da luz) y el yunque (`anvil`).
- **CONC-5**: Se desarman: el muro de madera y la empalizada (quedan en piso de tierra), la puerta de madera cerrada y abierta, la cama, el banco de trabajo, el horno, el yunque y la fogata.
- **CONC-6**: Recetas de construcción (`carpinteria`): el martillo de piedra, la empalizada (troncos, con algo para cavar), el muro de madera y la puerta (troncos y fibra, con martillo), la cama (troncos y fibra o cuero), el banco de trabajo y el horno (piedras). Se conocen al empezar.
- **CONC-7**: Recetas de herrería (`herreria`): el lingote de hierro (junto al horno), el yunque (lingotes, junto al horno), los clavos, el martillo, el hacha, el pico y la espada corta (junto al yunque, con martillo). Se conocen al empezar el lingote, el yunque y los clavos; el martillo con `herreria` 1, el hacha y el pico con 2 y la espada corta con 3. La asada también se hace junto al horno. El escudo de madera, junto al banco de trabajo (con clavos; `carpinteria` 1, con la práctica).
- **CONC-8**: La empalizada está en el muestrario del claro inicial.

### Criterios de aceptación

- Con lo que da el claro inicial se puede hacer un martillo de piedra y, con él, un muro de madera.
- Toda receta nueva se puede aprender, y cada categoría nueva tiene recetas.
- Del mineral de hierro se llega al hacha: lingotes en el horno, el yunque, el martillo y el hacha.

---

## 6. Interfaz

Archivos: `src/vistas/gamescreen/controllers/construir.ts` (nuevo), `controllers/accionesDelJugador.ts`, `controllers/PlayerViewController.ts`, `controllers/teclas.ts`, `controllers/comandos.ts`, `controllers/barraDeAcciones.ts`, `controllers/menuContextual.ts`, `controllers/controlCrafteo.ts`, `components/VentanaCrafteo.tsx`, `components/SideBarVC.tsx`, `GameScreenVC.tsx`, `utils/mensajesDeConstruccion.ts` (nuevo), `utils/sincronizarSidebar.ts`, `store/store.ts`.

### Requisitos

- **CONI-1**: Comando `construir` (`Build`, tecla `B`, en la barra): abre la pantalla de crafteo en la pestaña `Building`. La pantalla acepta la pestaña inicial.
- **CONI-2**: Elegir una receta que se construye (en la pantalla) entra en el **modo construir** (`construccion` en el store: la receta, la posición del cursor, los lugares, el título `Building: wooden wall`, el símbolo y el color del resultado, la descripción del tile y el motivo si ahí no se puede). Si no se puede por algo que no depende del lugar (falta algo, un enemigo a la vista, no hay lugar), la consola lo dice y no entra. El cursor empieza en el primer lugar.
- **CONI-3**: En el modo construir: una tecla de movimiento lleva el cursor al tile de ese lado del jugador y, si ya estaba ahí, confirma; Tab pasa al lugar siguiente; Enter o la tecla del comando confirman; Escape cancela. Con el mouse, el cursor sigue al puntero, el clic izquierdo confirma y el derecho cancela. Confirmar con un motivo lo dice en la consola y sigue en el modo; sin motivo, sale y empieza la actividad. Un botón de la barra sale del modo.
- **CONI-4**: El mapa marca los lugares con un recuadro tenue, el cursor (en rojo si hay motivo) y, en su celda, el símbolo del resultado con su color, translúcido. El sidebar muestra el título, la descripción del tile, el motivo y las teclas.
- **CONI-5**: Comando `desarmar` (`Take apart`, tecla `D`): desarma lo único que se puede desarmar cerca (el propio tile o uno al lado); con varios, pide la dirección (la tecla de esperar elige el propio); sin ninguno, la consola dice por qué. El menú contextual ofrece `Take apart the bed` con la tecla.
- **CONI-6**: La consola avisa lo construido (`You build a wooden wall.`, como todo crafteo) y lo desarmado: `You take apart the straw bed: 2 logs.` y, si algo no entró, que quedó en el suelo. El panel de la actividad dice `Building a wooden wall` o `Taking apart the straw bed`.
- **CONI-7**: El detalle de una receta que se construye dice dónde va (`Built on a free tile next to you.`), si bloquea el paso o la vista, si da luz, si es una cama (`Sleeping on it rests you 50% faster.`), qué recetas la piden cerca y si se puede desarmar.

### Criterios de aceptación

- `B` abre la pantalla de crafteo en `Building`; la ayuda lo muestra en `Actions`.
- Elegir el muro de madera con dos lugares libres entra en el modo construir con el cursor en el primero; Tab lo pasa al segundo; Enter empieza a construir ahí; al terminar, la consola dice `You build a wooden wall.`.
- En el modo construir, una tecla de movimiento hacia una pared pone el cursor ahí con el motivo; repetirla lo dice en la consola y no sale del modo. Escape sale sin hacer nada.
- Con el mouse: pasar por un tile mueve el cursor; el clic confirma; el clic derecho cancela.
- Sin los materiales, elegirlo dice qué falta y no entra en el modo.
- `D` junto a una cama empieza a desarmarla; al terminar, la consola dice qué devolvió.

### Fuera de alcance

Construir lejos (caminar hasta el lugar), construir varios tiles de una vez (arrastrar), obras a medio construir que quedan en el mapa, techos e interiores (el clima, 31), pisos construidos, muebles que bloquean el paso, mover muebles, contenedores (24), que el banco de trabajo acelere el crafteo, la calidad de lo construido, mejorar o reparar lo construido, que la IA construya o desarme, desarmar items, y la herrería avanzada (aleaciones, armaduras de metal).

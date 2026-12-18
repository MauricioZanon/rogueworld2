# Especificación: ayuda en el juego

Punto 25 de la hoja de ruta (`hoja-de-ruta.md`). Hoy la única ayuda es la ventana `?`, que lista las teclas: el juego no explica nada de lo que pasa. Un jugador nuevo no sabe qué hacer cuando le da hambre, se hace de noche o lo hieren, y no tiene dónde consultar qué es una criatura o un item que ya vio. Con esta spec, el juego enseña lo que el jugador necesita en el momento en que lo necesita:

- **Consejos de primera vez**: la primera vez que pasa algo (el primer hambre, el primer item, la primera noche, la primera herida), un mensaje corto que dice qué hacer y con qué tecla. Se pueden desactivar.
- **Enciclopedia**: lo que el personaje ya vio (criaturas, items, efectos, terrenos y muebles), con su descripción y lo que se sabe de cada cosa. Se abre también al examinar algo.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: descripciones | Hecho | — |
| 2 | Lo que conoce el personaje | Hecho | 1 |
| 3 | La enciclopedia y examinar | Hecho | 2 |
| 4 | Consejos de primera vez | Hecho | — |
| 5 | Contenido: las descripciones | Hecho | 1 |

### Decisiones de diseño (diciembre 2026)

- **Los consejos son del jugador, no del personaje**: "primera vez" es la primera vez que el usuario ve eso, en cualquier partida. Los consejos ya vistos se guardan en las opciones (`localStorage`), no en la partida, así que una segunda partida no los repite. Una opción los apaga (`Show tips`) y otra vuelve a mostrar todos (`Show all tips again`).
- **Un consejo es un mensaje de la consola, no una ventana**: no interrumpe ni pausa el juego. Empieza con `Tip:` (no solo el color lo distingue) y va en un color propio (`consejo`). Sale **uno por turno del jugador**: si se disparan varios en el mismo turno, los demás esperan su turno en una fila. La ayuda (`?`) tiene una sección `Tips` con los ya vistos, para releerlos.
- **Los consejos nombran las teclas en uso**: los textos llevan el id del comando (`{comer}`) y se arman con `teclaVisible` al mostrarse, como la ayuda. Así una tecla reasignada aparece bien, y no hay teclas escritas a mano.
- **La enciclopedia es del personaje**: guarda lo que vio este personaje, se guarda con la partida y empieza vacía en cada partida nueva. Por ahora tiene cuatro categorías: criaturas (actores), items, efectos y lugares (terrenos y features). Lo que no vio no aparece: no hay entradas con `???` que adelanten contenido.
- **Se registra por definición**: ver un goblin anota `goblin`, no la instancia. Una entrada se arma con la **definición**, nunca con una instancia. Eso evita crear entidades de muestra, que cambiarían el contador de instancias y el guardado. Lo que depende del estado (la pila, la carga, la frescura) no va en la enciclopedia: lo muestra el inventario.
- **Qué cuenta como visto**: lo que hay en los tiles visibles del jugador (el actor, los items visibles, la feature, el terreno), lo que lleva y tiene puesto, sus efectos, y lo que se le muestra en una ventana de contenedores o de comercio. Lo recordado y lo descubierto sin ver no cuentan.
- **Una descripción opcional en las definiciones**: hoy solo tienen descripción los efectos, las skills, los hechizos y otros datos que no son definiciones. Los actores, items, terrenos y features suman `descripcion` (opcional en el esquema). La entrada usa esa descripción, si existe, y después lo que se deduce de los datos: si es hostil, si se pisa, qué se recolecta, qué hace un item (`describirItem`). Con lo deducido, un item sin descripción ya tiene una entrada útil. Por eso el contenido (sección 5) escribe la de todos los actores, terrenos y features, y solo la de algunos items.
- **Sin primeros pasos**: la lista de objetivos guía que proponía la hoja de ruta se sacó de esta spec (diciembre 2026). Los consejos ya cubren lo que hay que hacer la primera vez que hace falta.
- **Ninguna parte usa el `RNG`** ni cambia el mundo: los consejos y la enciclopedia no alteran una partida, y cargar y seguir jugando sigue dando lo mismo.

### Por qué este orden

1. **Los datos**: el campo `descripcion`, que usan la enciclopedia y el contenido.
2. **Lo que conoce el personaje**: el estado que llena el FOV y que se guarda.
3. **La enciclopedia**: la ventana y los accesos desde mirar, el menú contextual, el inventario y el sidebar.
4. **Los consejos**: no dependen de lo anterior, y se pueden hacer en paralelo.
5. **El contenido**: las descripciones de los datos, cuando la enciclopedia ya las muestra.

---

## 1. Datos: descripciones

Archivos: `src/datos/esquemas/definiciones.ts`, `src/datos/esquemas/*.schema.json` (con `npm run esquemas`).

### Requisitos

- **AYD-1**: Las cuatro definiciones (`esquemaTerreno`, `esquemaFeature`, `esquemaActor`, `esquemaItem`) aceptan `descripcion` opcional (en `camposComunes`): un texto no vacío, en inglés, de una o dos frases, sobre qué es y no sobre sus números (los números los deduce la entrada). Se hereda con `copiaDe` como cualquier campo.
- **AYD-2**: Una definición abstracta puede tener `descripcion`, y la heredan sus hijas que no definen la propia.

### Criterios de aceptación

- Un actor con `"descripcion": "A small, cunning humanoid."` carga; uno con `"descripcion": ""`, no, con un error que nombra el archivo, el id y el campo.
- Un item que hereda de otro con descripción y no define la suya tiene la del padre.
- Los JSON Schema quedaron actualizados (el test de `esquemasJson`).

---

## 2. Lo que conoce el personaje

Archivos: `src/entidades/enciclopedia/conocimiento.ts` (nuevo, sin imports de valores: lo usa el FOV, como `descubiertos.ts`), `src/utils/FOV/FOV.ts`, `src/entidades/efectos/Efectos.ts`, `src/entidades/Actor.ts`, `src/entidades/serializacion.ts`, `src/vistas/gamescreen/components/` (la ventana de contenedores y la de comercio).

### Requisitos

- **ENCC-1**: `actor.enciclopedia` (estado de la instancia): un `Set` de ids por categoría (`criaturas`, `items`, `efectos`, `lugares`). `CATEGORIAS_DE_LA_ENCICLOPEDIA` las enumera en ese orden. `conoce(actor, categoria, id)` y `anotar(actor, categoria, id)`: anotar algo ya conocido no hace nada.
- **ENCC-2**: `anotarLoVisible(actor)`: anota a los actores de los tiles visibles (salvo a sí mismo), los items visibles (`itemsVisibles`), las features y los terrenos, y además los items del inventario y del equipo del actor y sus efectos activos. `calcularFOV` la llama para el actor con `JUGADOR`, junto con `descubrirAlrededor`. No genera chunks ni lee tiles que no estén en el FOV.
- **ENCC-3**: `Efectos.aplicar` sobre un actor con `JUGADOR` anota el efecto, para que cuente aunque dure menos que un turno.
- **ENCC-4**: Al abrir la ventana de contenedores o la de comercio, la vista anota los items que muestra (`anotar`, como `escribirNota` del mapa: el jugador ve eso, no lo cambia la lógica).
- **ENCC-5**: Se serializa como `enciclopedia` (opcional, solo las categorías con algo: `{ criaturas?: string[], ... }`, en orden de anotación). Al cargar se ignora, con un `console.warn`, un id que ya no existe (los datos pueden cambiar entre versiones). No cambia `VERSION_DEL_GUARDADO`.
- **ENCC-6**: Un actor que no es el jugador no anota nada (no tiene `enciclopedia`).

### Criterios de aceptación

- Un goblin a la vista del jugador queda en `criaturas`; el que está detrás de una pared, no.
- Un tile recordado que ya no se ve no anota lo que haya llegado después.
- Lo que el jugador tiene al empezar (el equipo del trasfondo) está en `items` desde el primer turno.
- Un efecto que dura menos de un turno (aplicado y quitado en la misma acción) queda anotado.
- Un NPC que ve al jugador no anota nada.
- Guardar y cargar conserva la enciclopedia, en el mismo orden; un id que no existe se ignora con un aviso y la carga sigue.
- Una partida guardada sin `enciclopedia` carga con la enciclopedia vacía.
- `anotarLoVisible` no consume el `RNG`.

---

## 3. La enciclopedia y examinar

Archivos: `src/vistas/gamescreen/utils/entradaDeLaEnciclopedia.ts` (nuevo), `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/controllers/controlEnciclopedia.ts` (nuevo), `src/vistas/gamescreen/components/VentanaEnciclopedia.tsx` (nuevo), `src/vistas/gamescreen/controllers/teclas.ts`, `src/vistas/gamescreen/controllers/comandos.ts`, `src/vistas/gamescreen/controllers/menuDeAcciones.ts`, `src/vistas/gamescreen/controllers/menuContextual.ts`, `src/vistas/gamescreen/controllers/PlayerViewController.ts`, `src/vistas/gamescreen/controllers/controlInventario.ts`, `src/vistas/gamescreen/components/SideBarVC.tsx`, `src/vistas/componentes/componentes.css`, `src/store/store.ts`.

### Requisitos

- **ENCV-1**: `entradaDeLaEnciclopedia(categoria, id, lector)`: `{ nombre, simbolo, color, lineas }`. Las líneas son la `descripcion` de los datos (si tiene) y después lo deducido:
  - **Criatura**: su actitud con el lector (`Hostile` / `Not hostile`, con `sonEnemigos` sobre la facción) y, si la tiene, su `distanciaDeHuida` (`Shy: runs away when you get close.`).
  - **Item**: lo de `describirItem` que no depende del estado. Para eso, `describirItem` se parte: `describirDefinicionDeItem(definicion, lector)` (lo que hace, si es arma o armadura, los modificadores, la skill, el peso de una unidad, qué enseña si se lee) y lo propio de la instancia (cantidad, carga de una luz, frescura), que sigue en `describirItem`.
  - **Efecto**: su `descripcion` y sus modificadores, con lo que ya usa el sidebar (`describirEfecto`), y si es perjudicial (`Harmful.`).
  - **Lugar** (terreno o feature): si se pisa (`You can't walk through it.`, `Slow to cross.` con `costoMovimiento`), el `motivo` de su `paso`, qué se recolecta y con qué cualidad (`Gather with a cutting tool: logs.`), si arde, si es un contenedor y qué enseña un santuario (`textoDelHechizoQueEnsena`).
- **ENCV-2**: La ventana `enciclopedia` (`Encyclopedia`, `clase="ventana-enciclopedia"`, de tamaño fijo): una pestaña por categoría con lo que conoce (`Creatures (4)`), que se cambia con Tab o con un clic, como el crafteo. Muestra una `ListaFiltrable` de las entradas ordenadas por nombre (sin mayúsculas ni tildes) y, al lado (`detalleAlLado`), la entrada resaltada con su símbolo en su color. Una categoría vacía dice `You haven't seen any yet.`. Abierta con un objetivo (`{ categoria, id }`), empieza en esa pestaña con esa entrada resaltada.
- **ENCV-3**: El comando `enciclopedia` (`K`, `Encyclopedia`, en el grupo de `personaje` y `mapa`), en el menú de acciones, también con la partida terminada. Aparece solo en la ayuda.
- **ENCV-4**: **Examinar**: en el modo mirar, la tecla del comando `enciclopedia` abre la entrada de lo que está bajo el cursor (el actor; si no hay, el item de arriba; si no, la feature; si no, el terreno). En un tile que no ve, dice en la consola `You can't see it from here.`. El sidebar del modo mirar lo indica (`K: look it up`).
- **ENCV-5**: El menú contextual de un tile visible ofrece una opción `Look up …` por cada cosa que hay (`Look up the goblin`, `Look up the berry bush`, `Look up grass`), al final y sin tecla propia. El inventario, entre las acciones de un item, ofrece `Look up`. En el sidebar, un clic en un efecto abre su entrada.
- **ENCV-6**: Todo acceso a una entrada que el personaje todavía no conoce la anota antes de abrirla: lo que se examina se está viendo. Así nunca se abre una entrada vacía.

### Criterios de aceptación

- La entrada de `goblin` empieza con su descripción y dice `Hostile`; la de un aldeano, `Not hostile`.
- La entrada de una espada corta dice su daño y su peso, y no dice cantidad; la de una antorcha no dice cuánta carga le queda.
- La entrada del agua profunda dice `You can't swim.` para un personaje que no nada; la de un arbusto de bayas, qué se recolecta.
- Con dos criaturas y tres items conocidos, la ventana muestra `Creatures (2)` y `Items (3)`; escribir `gob` deja solo al goblin.
- En el modo mirar sobre un goblin, `K` abre la enciclopedia en `Creatures`, con el goblin resaltado.
- El menú contextual sobre un tile con un goblin parado en pasto ofrece `Look up the goblin` y `Look up grass`.
- Con la tecla de la enciclopedia reasignada, la ayuda y el sidebar del modo mirar muestran la nueva.
- Abrir la enciclopedia no consume el turno ni avanza el reloj.

---

## 4. Consejos de primera vez

Archivos: `src/vistas/gamescreen/utils/consejos.ts` (nuevo), `src/vistas/gamescreen/utils/MensajeConsola.ts`, `src/vistas/gamescreen/GameScreenVC.tsx`, `src/vistas/gamescreen/utils/sincronizarSidebar.ts`, `src/utils/opciones/Opciones.ts`, `src/vistas/gamescreen/components/VentanaOpciones.tsx`, `src/vistas/gamescreen/controllers/ayuda.ts`, `src/vistas/gamescreen/components/VentanaAyuda.tsx`.

### Requisitos

- **CONS-1**: `CONSEJOS`: el registro de consejos (`id`, `texto`, `disparador`). El texto lleva comandos entre llaves (`{comer}`), que `textoDelConsejo(consejo)` reemplaza por `teclaVisible` (varias teclas: la primera). Hay dos tipos de disparador: un **evento** del bus con una condición sobre sus datos, o una **condición** sobre el jugador, que se revisa al empezar cada turno del jugador (cuando cambia `EventManager.turnoDelJugador()`).
- **CONS-2**: Los consejos y sus disparadores (los textos son provisorios y se ajustan al implementar):

  | id | Se dispara | Texto |
  |---|---|---|
  | `bienvenida` | al empezar una partida nueva (no al cargar) | `Tip: press {acciones} to see what you can do here, or {ayuda} for every key. Right-click anything for its options.` |
  | `primer_item` | `recoger` del jugador | `Tip: your things are in the inventory ({inventario}). Select one to see what it does.` |
  | `enemigo` | condición: un enemigo a la vista | `Tip: hostile creatures will attack you. Hover over one to see how dangerous it looks; move into it to fight.` |
  | `aldeano` | condición: un NPC que no es enemigo y tiene conversación, a la vista | `Tip: move into a villager or right-click them to talk, trade or learn.` |
  | `hambre` | `necesidad` del jugador, `hunger`, `empeoro` | `Tip: you're getting hungry. Eat with {comer}; berries grow on bushes ({recolectar}), and meat can be roasted at a campfire.` |
  | `sed` | ídem, `thirst` | `Tip: you're thirsty. Drink from water next to you with {beber}.` |
  | `cansancio` | ídem, `fatigue` | `Tip: you're tired. Sleep with {dormir}, in a bed if you can, away from enemies.` |
  | `frio` | ídem, `cold` | `Tip: you're cold. Wear warm clothes, stand near a fire or get indoors.` |
  | `calor` | ídem, `heat` | `Tip: you're too hot. Take off heavy clothes, find shade or drink more.` |
  | `noche` | condición: en la superficie, `momentoDelDia` pasa a la noche | `Tip: night is falling and you'll see less. Craft a torch ({craftear}) and light it ({luz}).` |
  | `herida` | `efectoAplicado` al jugador, `bleeding` o `wounded` | `Tip: you're wounded. A bandage stops the bleeding ({usar}); rest ({descansar}) to heal.` |
  | `vida_baja` | condición: la vida del jugador, a menos de un tercio de la máxima | `Tip: your health is low. Get away and rest ({descansar}); enemies may follow you.` |
  | `recolectar` | `recolectar` del jugador | `Tip: you can make tools, fire and much more from what you gather ({craftear}).` |
  | `skill` | `skillSubio` del jugador | `Tip: skills improve as you use them. See yours with {personaje}.` |
  | `pergamino` | `recoger` del jugador, un item con `pergaminoComp` | `Tip: read a scroll to cast its spell, or study it to learn the spell for good ({usar}).` |

- **CONS-3**: `Consejos.disparar(id)`: si los consejos están prendidos y el consejo no se vio, lo pone en la fila y lo marca visto en las opciones. Al empezar cada turno del jugador, publica el primero de la fila en la consola (`MensajeConsola`, color `consejo`, nuevo en `COLORES_CONSOLA`). Un consejo que se dispara con la partida terminada no se publica ni se marca visto.
- **CONS-4**: `Opciones`: `consejos` (booleano, prendido por defecto) y `consejosVistos` (ids, solo los que existen; un id desconocido se ignora con un aviso, como una tecla). `cambiarConsejos(activos)` y `olvidarConsejos()` (vacía `consejosVistos`). La ventana de opciones tiene una sección `Tips` con `Show tips` (prendido/apagado) y `Show all tips again`.
- **CONS-5**: La ayuda (`seccionesDeLaAyuda`) agrega, al final, una sección `Tips` con el texto de los consejos vistos, en el orden de `CONSEJOS`; sin ninguno visto, no aparece.
- **CONS-6**: `GameScreenVC` suscribe los disparadores mientras está montada (como `mensajesDeCombate`) y los suelta al desmontarse. Los disparadores no cambian nada de la partida.

### Criterios de aceptación

- Recoger el primer item publica `Tip: your things are in the inventory (i). …`; recoger otro, en esta o en otra partida, no publica nada.
- Con la tecla del inventario reasignada a `I`, el consejo dice `(I)`.
- Si en un mismo turno se disparan `hambre` y `herida`, se publica uno en ese turno y el otro en el siguiente.
- Con `Show tips` apagado, nada se publica ni se marca visto; al prenderlo, los que no se vieron vuelven a poder salir.
- `Show all tips again` hace que el próximo `recoger` vuelva a publicar `primer_item`.
- Un NPC con hambre no dispara `hambre`.
- La ayuda muestra la sección `Tips` con los consejos vistos, con las teclas en uso.
- Cada `{comando}` de los textos es un id de `IDS_COMANDOS` (un test recorre `CONSEJOS`).
- Lo guardado inválido en `consejosVistos` se ignora con un aviso y no descarta el resto de las opciones.

---

## 5. Contenido: las descripciones

Archivos: `src/datos/actores.json`, `src/datos/terrenos.json`, `src/datos/features.json`, `src/datos/items.json`, `tests/datos/descripciones.test.ts` (nuevo).

### Requisitos

- **AYDC-1**: Todos los actores que no son abstractos ni el jugador (hoy 25), todos los terrenos (41) y todas las features (36) que no son abstractos tienen `descripcion`. Donde sirve, una plantilla abstracta da la común (`wall`, `floor`, `door`, `shrine`) y la hija solo la cambia si tiene algo propio.
- **AYDC-2**: Los items cuya entrada deducida no dice qué son tienen `descripcion`: los materiales (`branch`, `stone`, `log`, `plant_fiber`, lingotes, cueros), las llaves, los libros y los items de las locaciones. Las armas, armaduras, comidas y pociones pueden no tenerla: su entrada ya dice lo que hacen.
- **AYDC-3**: Las descripciones son cortas (una o dos frases, como mucho 160 caracteres), en inglés y en segunda persona cuando le hablan al jugador, como los demás textos. No repiten números que la entrada ya deduce.

### Criterios de aceptación

- Un test recorre los actores, terrenos y features no abstractos y falla si alguno no tiene `descripcion`, nombrando cuáles.
- Ninguna descripción pasa de 160 caracteres.
- Los datos cargan.

### Fuera de alcance

- Un tutorial guiado, con un mapa propio o pasos forzados.
- Consejos para sistemas que no son de supervivencia básica: monturas, sigilo, construcción, barreras mágicas. Se suman al registro cuando haga falta, con la misma forma.
- En la enciclopedia, además, quedan fuera:
  - Biomas, locaciones, hechizos, recetas y facciones: ya los muestran el mapa, la barra de hechizos y el crafteo.
  - Un registro de lo que mató el jugador, de lo que dejó cada criatura al morir o de dónde la vio.
  - Las entradas de lo que el personaje oyó y no vio (rumores).
- Que la enciclopedia se comparta entre partidas (un bestiario del jugador, no del personaje).
- Un panel de consejos aparte de la consola, o consejos que pausan el juego.
- Una lista de primeros pasos u objetivos guía para la primera partida.
- Leer en voz alta o cualquier ayuda de accesibilidad más allá de lo que ya pide el principio transversal.

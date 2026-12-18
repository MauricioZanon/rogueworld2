# Ayuda en el juego

**Ayuda en el juego** (spec `specs/archivo/ayuda-en-el-juego.md`): la enciclopedia de lo que el personaje vio, examinar algo desde el mapa, y los consejos de primera vez. La ventana de ayuda (`?`, las teclas) y el menú de acciones son de antes: ver `src/vistas/CLAUDE.md`.

**Datos** (punto 1): toda definición acepta `descripcion` (opcional, en `camposComunes` de `src/datos/esquemas/definiciones.ts`; no vacía, en inglés, una o dos oraciones de 160 letras como mucho). Se hereda con `copiaDe` como el resto (las plantillas de pisos, paredes, puertas y santuarios tienen una común). Tienen descripción todas las criaturas no abstractas salvo el jugador, todos los terrenos y features, y los items cuyo uso no se deduce de sus datos (los recursos y los que no hacen nada solos); `tests/datos/descripciones.test.ts` lo verifica. Los efectos ya tenían la suya en `efectos.json`.

**Lo que conoce el personaje** (punto 2, `src/entidades/enciclopedia/conocimiento.ts`, sin imports de valores porque lo usan el FOV y los efectos): `actor.enciclopedia` (en `Entidad` y en `Actor`), un `Set` de ids por categoría (`CATEGORIAS_DE_LA_ENCICLOPEDIA`: `criaturas`, `items`, `efectos`, `lugares` —terrenos y features—). Solo el jugador la tiene: `anotar(actor, categoria, id)` no hace nada sin el flag `JUGADOR` y la crea al anotar lo primero. `conoce(actor, categoria, id)`. Se anota:

- Lo que ve: `calcularFOV` llama a `anotarLoVisible(jugador)` después de `descubrirAlrededor`: de cada tile visible, el actor (no el propio), los items visibles, la feature y el terreno; además lo que lleva (inventario y equipo), lo que monta y sus efectos.
- Los efectos que recibe: `Efectos.aplicarSinAvisar` anota el id (también los que salen de otro al vencer, `alVencer`).
- Lo que se muestra en una ventana: los items del lugar elegido en la de contenedores (`controlContenedores.mostrar`) y la mercancía del comercio (`controlComercio.mostrar`), con `anotarItems`.
- Lo que se busca: `abrirEnciclopedia(objetivo)` anota el objetivo antes de abrir (así examinar algo visible siempre tiene su entrada).

Se guarda en `entidades/serializacion.ts` (`enciclopedia`, opcional: solo las categorías con algo, en el orden en que se anotaron); al cargar, un id que ya no existe (`Definiciones` o, para los efectos, `RegistroDeEfectos.existe`) se ignora con un `console.warn`. No cambió `VERSION_DEL_GUARDADO`.

**La entrada** (punto 3, `vistas/gamescreen/utils/entradaDeLaEnciclopedia.ts`): `entradaDeLaEnciclopedia(categoria, id, lector)` da `{ nombre, simbolo, color, lineas }`: primero la `descripcion` de los datos y después lo que se deduce de ellos, con la misma lógica que el juego (nunca un texto escrito a mano que pueda contradecir a las reglas):

- Criaturas: `Hostile.` / `Not hostile.` (`sonEnemigosPorFaccion` con el lector), si es tímida, si se puede hablar, comerciar, aprender con ella o montarla.
- Items: `describirDefinicionDeItem` (`describirItem.ts`, lo mismo que el inventario pero sin instancia: el peso por unidad, sin combustible, frescura ni valor).
- Efectos: su descripción, los modificadores, cómo se trata (`comoSeTrata`), en qué se convierte al vencer y si es dañino; el símbolo `*`, en el color bueno o malo de la consola.
- Lugares: si no se puede pasar (el `motivo` del paso o `You can't walk through it.`), si es lento, los peligros cuyo `aviso` no evita el lector (`salvo`), si se bebe, qué se recolecta y con qué herramienta (`cualidades.ts`: cada cualidad tiene su `herramienta`, `a chopping tool`), si se desarma, si quema, si arde, la luz, el calor, si es cama o contenedor (capacidad), si está cerrada con llave y, en un santuario, qué hechizo enseña.

**La ventana** (`components/VentanaEnciclopedia.tsx`, `controllers/controlEnciclopedia.ts`): comando `enciclopedia` (`K`, `Encyclopedia`, grupo `Interface`, en el menú de acciones y siempre disponible, también con la partida terminada). Pestañas por categoría con cuántas entradas tiene cada una (`Creatures (3)`; Tab pasa a la siguiente), una `ListaFiltrable` con el símbolo y el nombre, ordenada por nombre (`normalizar`), y el detalle al lado; sin entradas, `You haven't seen any yet.`. Tamaño fijo (`.ventana-enciclopedia`). `abrirEnciclopedia({ categoria, id })` la abre en esa entrada, resaltada (`inicial` de `ListaFiltrable`).

**Examinar**:

- En el modo mirar, la tecla de la enciclopedia (`examinar(posicion)`) abre la entrada de lo primero del tile (`cosasDelTile`: el actor, los items visibles de arriba abajo, la feature y el terreno); si el tile no se ve, `You can't see it from here.`. La ayuda del modo mirar en el sidebar lo dice.
- El menú contextual agrega, para un tile visible, una opción `Look up the goblin` por cada cosa (`opcionesParaBuscar`, ids `buscar:categoria:id`), habilitadas aunque la partida haya terminado.
- El inventario tiene la acción `Look up` (con la tecla de la enciclopedia) sobre el item elegido (`ItemMostrado.idDefinicion`).
- Un clic en un efecto del sidebar abre su entrada.

**Consejos de primera vez** (punto 4, `vistas/gamescreen/utils/consejos.ts`, ids en `idsDeConsejos.ts` para que `Opciones` no importe los consejos): `CONSEJOS`, en el orden de `IDS_CONSEJOS`, cada uno con su `texto` (`Tip: …`, las teclas como `{comando}`, que `textoDelConsejo` reemplaza por `teclaVisible` del mapa en uso, o `no key`) y su disparador: un evento del bus (`recoger`, `necesidad` que empeora —`alEmpeorar('hunger')`—, `efectoAplicado`, `recolectar`, `skillSubio`; siempre del jugador), una condición que se evalúa al empezar cada turno del jugador (enemigo o aldeano a la vista, vida por debajo de un tercio, la noche que cae en la superficie) o la partida nueva (`bienvenida`). Uno disparado va a una fila (sin repetir, y solo si los consejos están activos y no se vio); al empezar el turno del jugador (`Consejos.revisar`, desde `sincronizarSidebar` cuando cambia `EventManager.turnoDelJugador()`) se publica uno solo (`MensajeConsola.consejo`, color `COLORES_CONSOLA.consejo`) y se marca visto. Con la partida terminada, la fila se vacía. No consumen el RNG. `GameScreenVC` se suscribe con `escucharConsejos()`; `comenzarNuevaPartida` llama a `Consejos.empezarPartidaNueva()` y `cargarPartida` a `Consejos.reiniciar()`.

Lo visto no es de la partida sino del jugador: va en las opciones (`utils/opciones/Opciones.ts`, `consejos: { activos, vistos }` en `localStorage`; `consejos()`, `cambiarConsejos`, `vioElConsejo`, `marcarConsejoVisto`, `consejosVistos`, `olvidarConsejos`); al cargar, un id que no existe se ignora con un aviso sin descartar el resto. La ventana de opciones tiene la sección `Tips`: `Show tips: on/off` (botón o `t`) y `Show all tips again` (botón o `r`). La ayuda (`?`) agrega al final la sección `Tips` con los consejos vistos, con las teclas en uso.

**Tests**: `tests/datos/descripcionDeDefiniciones.test.ts`, `tests/datos/descripciones.test.ts`, `tests/entidades/enciclopedia.test.ts`, `tests/vistas/enciclopediaEnLaInterfaz.test.tsx` y `tests/vistas/consejos.test.tsx`.

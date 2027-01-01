# Encargos

Spec `specs/archivo/59-encargos.md`. Las aldeas piden cosas y pagan por ellas: es lo que hay para hacer además de sobrevivir, y la única forma de recuperar la reputación. Todo vive en `entidades/encargos/`; tomar y cobrar son acciones (`acciones/Encargos.ts`).

**Datos** (`encargos.json`, `esquemas/encargos.ts`, `cargarEncargos.ts`, `RegistroDeEncargos`): un modelo por encargo, con `id`, `tipo`, `nombre` (con huecos: `Bring {count} {item}`; cada tipo tiene los suyos, `HUECOS_DEL_NOMBRE`), `descripcion`, `plazo` en días y `recompensa` (`monedas`, el factor; `reputacion`; `botin`, una tabla, opcional). Los tipos:

- `traer`: una cantidad de un item de su lista, que crece con el nivel. Se cumple con los items encima.
- `cazar`: el grupo de depredadores de un chunk (por su `origen`: ver Renovación del mundo). Se cumple cuando están todos muertos.
- `despejar`: una locación con enemigos. Se cumple cuando no queda vivo ninguno de los que puso su fábrica (`actor.locacion`: ver Locaciones).
- `llevar`: un paquete (el item `parcel`) a la aldea más cercana. Se cumple entregándolo ahí.

**Generación** (`generacion.ts`): `encargosDeLaAldea(region, semana, actor?)` da los `ENCARGOS_POR_SEMANA` (3) de esa aldea en esa semana. Son de la aldea, no del aldeano. Salen de `getAleatorioDePosicion` con `CANAL_DE_ENCARGOS`: no consumen el `RNG`, y al cargar son los mismos. Los objetivos están a `DISTANCIA_DE_ENCARGO` (3 regiones) o menos (`llevar`, a la `distancia` de sus datos), y un tipo sin objetivo posible no se ofrece. No se guardan: solo los que tomó el jugador.

**Estado** (del actor, en `serializacion.ts`): `actor.encargos` (los activos, `EncargoActivo`: el encargo, `vence` y `progreso`, los que mató) y `actor.encargosTomados` (los de esta semana de cada aldea, para que no se ofrezcan otra vez).

**Tomar y cobrar** (`encargos.ts`): `encargosQueOfrece` y `encargosQuePaga(actor, npc)`, `motivoParaAceptar` (a lo sumo `MAXIMO_DE_ENCARGOS`, 3) y `motivoParaCobrar`. `Acciones.aceptarEncargo` da el paquete si es un `llevar` (y anota la aldea de destino en el mapa, si no la conocía). `Acciones.cobrarEncargo` se lleva lo que se pidió y da `MONEDAS_POR_NIVEL` (23) × nivel × factor, la reputación y, si tiene, el item de la tabla `reward`; lo que no se puede cargar queda en el suelo. Paga cualquier aldeano de la aldea que lo encargó o, en un `llevar`, de la de destino (`dondeSeCobra`).

**Progreso** (`progreso.ts`): `progresoDe(actor, encargo)` lo calcula al pedirlo. `Morir` llama a `anotarMuerte`, así que cuentan también los que mató otro. De una locación que todavía no se construyó no se sabe cuántos enemigos tiene: no hay `total` y no está hecho. `avisarEncargosHechos` emite `encargoHecho` una sola vez, al terminar el turno del jugador, para que el aviso quede después del de la muerte.

**Fallar** (`fallar.ts`): `vencerEncargos` corre en cada hora de juego; también se falla abandonando (`abandonarEncargo`). Resta `PERDIDA_POR_FALLAR` (5) de reputación. Un encargo hecho pero sin cobrar también vence. El paquete se lo queda el jugador: mientras el encargo está activo no se puede vender (`motivoParaNoVender`), y después sí.

**Reputación y precios**: con `REPUTACION_PARA_EL_DESCUENTO` (50) o más con los aldeanos, comprar cuesta un `DESCUENTO_POR_REPUTACION` (10 %) menos y vender da un 10 % más. El descuento es sobre el total de la operación, no por unidad, para que valga también con lo barato: el total de varias unidades no es el de una por la cantidad (`precioDeLaOperacion` en `controlComercio.ts`).

**Eventos**: `encargoAceptado`, `encargoHecho`, `encargoCobrado` y `encargoFallado`; `utils/mensajesDeAldea.ts` los cuenta en la consola. Los textos de cada encargo (`nombreDelEncargo`, `loQueSeCuenta`) están en `textos.ts`.

**Interfaz** (`controllers/controlEncargos.ts`):

- En la conversación, `Any work?` (`w`) abre la ventana `trabajo` (`VentanaTrabajo.tsx`), y hay una opción por cada encargo que paga esa aldea (`Hand over 10 hides`, `Report: the wolves are dead`), deshabilitada con el motivo si todavía no está.
- El comando `encargos` (`J`, `Jobs`) abre la ventana `encargos` (`VentanaEncargos.tsx`): el progreso, los días que quedan y dónde se cobra, y al elegir uno, `Show on map` (la ventana `mapa` con `centro`) y `Abandon`, que pregunta antes.
- El mapa del mundo marca los objetivos (`lugares.ts`: `chunkDelObjetivo`) con un `*` naranja, `Job target` en la leyenda. La tundra también es un `*`, casi blanco: la leyenda los separa por el chunk, no por el símbolo.

**En los pueblos** (`specs/archivo/62-locaciones-por-nivel.md`): `esAldea` acepta también un `town`, que ofrece y paga encargos de `NIVELES_DE_MAS_EN_UN_PUEBLO` (1) nivel más.

Cobrar un encargo practica `speechcraft` (ver Seguidores).

**Lo que se puede pedir**: items apilables o perecederos. Los perecederos no apilables (la trucha de `bring_supplies`) se entregan de a uno.

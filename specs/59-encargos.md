# Especificación: encargos

Punto 59 de la hoja de ruta (`hoja-de-ruta.md`). Una partida sin fin necesita motivos que no sean solo sobrevivir: algo que pedir, a dónde ir y qué ganar. Hoy una aldea comercia y enseña, y `Any news?` da un rumor. Pero no hay nada que hacer **para** la aldea, y la reputación perdida no se recupera nunca.

Con esto, los aldeanos ofrecen **encargos**:

- Traer cosas.
- Cazar una amenaza cercana.
- Despejar una locación.
- Llevar algo a otra aldea.

Cada uno tiene plazo y recompensa (monedas, items y reputación). Los encargos salen del nivel del mundo y de lo que hay cerca, así que acompañan al jugador toda la partida.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos y generación | Pendiente | — |
| 2 | Aceptar y llevar los encargos | Pendiente | 1 |
| 3 | Cumplir y fallar | Pendiente | 2 |
| 4 | Recuperar la reputación | Pendiente | 3 |
| 5 | Interfaz | Pendiente | 1 a 4 |

Depende de los niveles del mundo (57: el nivel, los encuentros y las tablas de botín), de la renovación (53: el `origen` de la fauna) y de las partidas largas (52: las consultas a chunks descargados).

### Decisiones de diseño (diciembre 2026)

- **Los encargos son de la aldea**, no de un aldeano: cualquier aldeano que habla con el jugador ofrece los de su aldea (`Any work?` en la conversación). Cada aldea tiene `ENCARGOS_POR_SEMANA` (3) por semana de juego, generados al pedirlos.
  - Se generan con `getAleatorioDePosicion` sobre el centro de la aldea, la semana y `CANAL_DE_ENCARGOS`, así que son los mismos al cargar y no consumen el `RNG`.
  - Lo único que se guarda es cuáles tomó el jugador y su progreso.
- **Los tipos son datos** (`encargos.json`, una lista):
  - **Traer** (`traer`): una cantidad de items de una lista (cueros, troncos, carne, hierbas, lingotes), que crece con el nivel. Se entregan en la aldea.
  - **Cazar** (`cazar`): un grupo de depredadores de la fauna de un chunk a `DISTANCIA_DE_ENCARGO` (3 regiones) o menos de la aldea (los lobos que bajan al pueblo). Se cumple cuando los del grupo (por su `origen`, 53) están muertos.
  - **Despejar** (`despejar`): la locación hostil más cercana no despejada (un campamento, una cueva, una mina embrujada) a esa distancia. Se cumple cuando no queda vivo ninguno de los enemigos que la fábrica puso ahí (`actor.locacion`, la región, estado que se guarda, que las fábricas ponen desde ahora; los aparecidos, 58, no cuentan).
  - **Llevar** (`llevar`): un paquete (`parcel`, un item que no se vende) a la aldea más cercana que no sea esta. Si el jugador no la conoce, aceptar el encargo la anota en el mapa (`You mark the village of … on your map.`, como un rumor).
  - Un tipo sin objetivo posible (no hay fauna ni locación cerca) no se genera.
- **El plazo** se cuenta en días desde que se acepta: `traer` 7, `cazar` 5, `despejar` 10, `llevar` 7. Vencido, el encargo **falla**: la reputación baja `PERDIDA_POR_FALLAR` (5) y el paquete, si se lleva, pasa a valer como cualquier cosa robada (el jugador se lo queda).
- **La recompensa** (dato del tipo, escalado con el nivel del objetivo): monedas (`MONEDAS_POR_NIVEL` × nivel × el factor del tipo), reputación con la facción de la aldea (`villagers`: 10 a 25) y, en `despejar`, un item de la tabla de botín `recompensa` (57) del nivel. Se cobra al volver a hablar con cualquier aldeano de la aldea (`llevar`: al entregarlo en el destino).
- **A lo sumo `MAXIMO_DE_ENCARGOS` (3) activos** a la vez.
- **La reputación se recupera** con los encargos, que el punto 32 dejó afuera:
  - Con la reputación de la aldea hostil (−30 o menos), los aldeanos no hablan y no hay encargos.
  - Entre −29 y 0, sí: un encargo cumplido es la forma de volver a estar bien con ellos.
  - La reputación sube hasta `REPUTACION_MAXIMA`.
  - Con 50 o más, los mercaderes cobran 10 % menos (`DESCUENTO_POR_REPUTACION`) y pagan 10 % más (los precios por reputación que el 32 dejó afuera, solo en este escalón).
- **Nada usa el `RNG`**: la generación y las cantidades usan `getAleatorioDePosicion`; el item de recompensa, la secuencia de la aldea con la semana.
- **Guardar y cargar conserva** los encargos activos (tipo, aldea, objetivo, plazo, progreso), los tomados de cada semana por aldea y la `locacion` de los actores de las locaciones. Los campos son opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **Los datos y la generación**: qué encargos hay.
2. **Aceptarlos**: el estado del jugador.
3. **Cumplirlos y fallarlos**: lo que se mira en cada tipo.
4. **La reputación**: lo que los encargos destraban.
5. **La interfaz**.

---

## 1. Datos y generación

Archivos: `src/datos/encargos.json` (nuevo), `src/datos/esquemas/encargos.ts` (nuevo), `src/datos/cargarEncargos.ts` (nuevo), `src/datos/index.ts`, `src/entidades/encargos/generacion.ts` (nuevo), `src/mapa/locaciones/locaciones.ts`, `src/mapa/locaciones/plano.ts`.

### Requisitos

- **ENG-1**: `encargos.json`: tipos con `id`, `tipo` (`traer`, `cazar`, `despejar`, `llevar`), `nombre` (con huecos: `Bring {cantidad} {item}`), `descripcion`, `plazo` (días), `recompensa` (`{ monedas, reputacion, botin? }`) y, según el tipo, `items` (ids con cantidad por nivel), `faccionObjetivo` o `distancia`. Se valida al cargar.
- **ENG-2**: `encargosDeLaAldea(region, semana)`: hasta `ENCARGOS_POR_SEMANA`, con el tipo, el objetivo (el item y la cantidad; la región y el chunk del grupo de fauna; la región de la locación; la aldea de destino) y el nivel (`nivelDelMundo` del objetivo). Usa las consultas sin cargar chunks (`terrenoSinCargar`, `locacionDeLaRegion`, `grupoDelChunk`). Un encargo ya tomado esa semana no se ofrece de nuevo.
- **ENG-3**: Las fábricas ponen `actor.locacion` (la región) en los enemigos que crean.

### Criterios de aceptación

- La aldea del este, en la semana 0, ofrece los mismos 3 encargos con la misma semilla, también después de guardar y cargar.
- Sin locaciones hostiles a 3 regiones, no se ofrece `despejar`.

---

## 2. Aceptar y llevar los encargos

Archivos: `src/entidades/encargos/encargos.ts` (nuevo), `src/entidades/acciones/Acciones.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **ENR-1**: `actor.encargos` (los activos: `{ id, aldea, semana, tipo, objetivo, nivel, vence, progreso }`; estado, se guarda) y `actor.encargosTomados` (por aldea, las semanas y los ids).
- **ENR-2**: `motivoParaAceptar(actor, encargo)`: ya tiene `MAXIMO_DE_ENCARGOS` (`You can't take on more work.`), la aldea es hostil. `Acciones.aceptarEncargo(actor, aldeano, encargo)`: lo agrega con `vence` = ahora + plazo; en `llevar`, le da el paquete (si no entra, `You can't carry the parcel.`) y anota la aldea de destino en el mapa. Un turno.
- **ENR-3**: `abandonarEncargo(actor, id)`: como fallar (3), en el acto.

### Criterios de aceptación

- Aceptar un encargo lo agrega con su plazo; con 3 activos no se puede aceptar otro.
- Aceptar `llevar` da el paquete y anota la aldea de destino.
- Guardar y cargar conserva los encargos activos y su progreso.

---

## 3. Cumplir y fallar

Archivos: `src/entidades/encargos/encargos.ts`, `src/entidades/acciones/Morir.ts`, `src/utils/event-manager/eventManager.ts`, `src/vistas/gamescreen/controllers/conversacion.ts`.

### Requisitos

- **ENX-1**: `progresoDe(actor, encargo)`:
  - **Traer**: los items que lleva.
  - **Cazar**: los vivos del grupo, contados por su `origen`.
  - **Despejar**: los vivos con esa `locacion`.
  - **Llevar**: si tiene el paquete.

  El progreso de `cazar` y `despejar` se actualiza con el evento `muerte` (y, para los dormidos que no se cuentan, al pedirlo).
- **ENX-2**: `motivoParaCobrar(actor, aldeano, encargo)`: no está hecho (`You still need 4 more hides.`), no es la aldea. `Acciones.cobrarEncargo`: en `traer` quita los items; paga las monedas, sube la reputación, da el item de recompensa y lo quita de los activos. `llevar` se cobra con un aldeano de la aldea de destino (quita el paquete). Un turno.
- **ENX-3**: Al pasar el `vence` (revisado cuando el reloj cruza una hora), falla: baja `PERDIDA_POR_FALLAR` de reputación, se quita y la consola lo avisa.

### Criterios de aceptación

- Con 10 cueros en el inventario, cobrar `traer` los quita, paga y sube la reputación.
- Matar a los lobos del grupo marca `cazar` como hecho; cobrarlo paga.
- Matar a todos los bandidos del campamento marca `despejar`; un aparecido cerca no lo impide.
- Pasado el plazo, el encargo falla y la reputación baja 5.

---

## 4. Recuperar la reputación

Archivos: `src/entidades/reputacion.ts`, `src/entidades/comercio.ts`.

### Requisitos

- **ENP-1**: `cambiarReputacion` acepta subir (hoy solo baja). Los encargos son la única fuente que sube.
- **ENP-2**: `precioDeVenta` y `precioDeCompra` aplican `DESCUENTO_POR_REPUTACION` con 50 o más de reputación con la facción del mercader.

### Criterios de aceptación

- Con −20 con los aldeanos, cumplir un encargo de 25 deja +5.
- Con 50, el pan cuesta un 10 % menos.

---

## 5. Interfaz

Archivos: `src/vistas/gamescreen/controllers/conversacion.ts`, `src/vistas/gamescreen/components/VentanaConversacion.tsx`, `src/vistas/gamescreen/components/VentanaEncargos.tsx` (nuevo), `src/vistas/gamescreen/components/VentanaMapa.tsx`, `src/vistas/gamescreen/controllers/controlMapa.ts`, `src/vistas/gamescreen/utils/mensajesDeAldea.ts`, `src/vistas/gamescreen/components/VentanaPersonaje.tsx`, `src/vistas/gamescreen/controllers/comandos.ts`.

### Requisitos

- **ENI-1**: La conversación tiene `Any work?`: una lista con cada encargo (`Bring 10 hides — 40 c, 7 days`), la descripción al resaltarlo y `Accept` (con el motivo si no se puede); y, si hay uno para cobrar ahí, `Hand over 10 hides` o `Report: the wolves are dead`.
- **ENI-2**: La ventana `Jobs` (`J`, en la barra de acciones) lista los activos con el progreso (`Hides: 6/10`), el plazo (`3 days left`), dónde se cobra y, al resaltarlo, el botón `Show on map` (abre el mapa del mundo centrado en el objetivo) y `Abandon` (con confirmación).
- **ENI-3**: El mapa del mundo marca los objetivos de los encargos con `*` (en la leyenda: `Job target`).
- **ENI-4**: La consola: `You take the job: bring 10 hides.`, `Job done: the wolves are dead. Return to the village.`, `You're paid 40 coins.`, `The villagers think better of you.`, `You failed the job: deliver the parcel.`.

### Criterios de aceptación

- `Any work?` muestra los 3 encargos de la semana con su recompensa y su plazo.
- La ventana `Jobs` muestra el progreso de un `traer`.
- El objetivo de un `despejar` aparece en el mapa con `*`.

### Fuera de alcance

Misiones con historia o cadenas de encargos, diálogos con árbol, encargos de los NPC de otras facciones (bandidos que piden algo), escoltar a alguien, recompensas de skills o recetas, recuperar la reputación con otras facciones (no hay a quién pedirle trabajo) o pagando, y que fallar un encargo enoje a otra aldea.

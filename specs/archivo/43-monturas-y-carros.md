# Especificación: monturas y carros

Punto 43 de la hoja de ruta (`hoja-de-ruta.md`). Hoy el jugador va siempre a pie y lleva solo lo que entra en su inventario. Con esto puede **montar** un caballo o una mula: moverse cuesta menos tiempo (también al viajar por el mapa del mundo) y la montura lleva parte de la carga. Y puede **arrastrar un carro**: un contenedor grande que lo sigue, pero que no entra en terrenos difíciles ni pasa por las puertas. Las dos cosas se pueden combinar: la montura tira del carro mejor que el jugador a pie.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: monturas, el carro y los pasos estrechos | Hecho | — |
| 2 | Montar y desmontar | Hecho | 1 |
| 3 | Comprar una montura | Hecho | 1, 2 |
| 4 | El carro | Hecho | 1 |
| 5 | Interfaz | Hecho | 2, 3, 4 |

### Decisiones de diseño (diciembre 2026)

- **La montura es un actor**: el caballo y la mula son animales (plantilla `animal`, facción `animals`) con un campo `montura` en los datos (`velocidad`, `carga`, `valor`). La que es del jugador lo sabe por `dueño` (el `idInstancia` del jugador, estado que se guarda). Sin montar, se queda quieta donde la dejaron (IA `quieto`) y huye si la atacan. Los animales no comen: la montura tampoco (fuera de alcance).
- **Montado, la montura sale del mapa**: montar mueve al jugador al tile de la montura y la saca del mapa y de la cola de turnos; el jugador la lleva en `actor.montando` (y se guarda adentro de él). Desmontar la pone en un tile libre de al lado que ella pueda pisar. Así no hay dos actores en un tile, la montura no actúa mientras se la monta y la simulación por cercanía no la duerme lejos del jugador. Mientras se la monta no se la puede atacar: los golpes son para el jinete.
- **Montar es más rápido**: cada paso cuesta el costo de siempre (el terreno, el tiempo, el carro) por la `velocidad` de la montura: el caballo, 0,5; la mula, 0,75. Como el viaje del mapa del mundo pasa por `Avanzar`, viajar montado lleva menos tiempo de juego (menos hambre, sed y cansancio por el mismo camino). Lo demás (atacar, recoger) cuesta lo mismo.
- **La montura lleva carga**: mientras se la monta, el `pesoMaximo` del jugador sube su `carga` (el caballo, 20 kg; la mula, 50) con un modificador de fuente `montura`. Desmontar lo quita; como con la mochila, no se puede desmontar si el jugador quedaría cargando de más.
- **Montado no se va a cualquier lado**: la montura tiene que poder pisar el terreno (el caballo no cruza el agua profunda), no pasa por los **pasos estrechos** (un flag nuevo, `ESTRECHO`, en las puertas, abiertas o rotas, y en el rastrillo levantado: `You can't ride through the doorway.`) ni usa las escaleras (`You can't take the stairs while riding.`). Así, el subsuelo y las casas se recorren a pie: la montura se deja afuera. Montado no se duerme ni se anda sigiloso (`You can't sneak while riding.`; montar deja de andar sigiloso), y los pasos hacen un ruido leve más fuerte (`RUIDO_DE_CASCOS`, 4 tiles).
- **Comprar una montura**: un NPC con `comercio.monturas` (ids de actores con `montura`) las vende: en la conversación, una opción por cada una (`Buy a horse (225 c)`), al precio del `valor` por su `venta`. La montura aparece en un tile libre al lado del jugador, ya suya. No se vende: se la puede dejar. El mercader de la aldea vende las dos.
- **El carro es un mueble contenedor**: la feature `wooden_cart` (un contenedor de 200 kg con `carro`), que se construye como un cofre (receta de muebles). Como cualquier contenedor, lo de adentro son los items de su tile, así que no agrega estado al mundo: se guarda con el chunk.
- **Arrastrar el carro**: el jugador lo **engancha** estando al lado (un turno; `Hitch the wooden cart`) y desde ahí el carro lo sigue: en cada paso, pasa al tile de donde salió el jugador, con todo lo de adentro; lo que había en el suelo de ese tile queda donde estaba el carro (el carro pasa por encima). El jugador sabe dónde está su carro (`actor.arrastrando`, una posición, estado que se guarda). **Soltarlo** (`Unhitch the wooden cart`) también es un turno. Si algo separa al jugador del carro (una escalera no, porque no se puede; un hechizo, el debug), el carro queda suelto donde estaba.
- **El carro no entra en cualquier lado**: como el carro pisa los mismos tiles que pisó el jugador, lo que se limita es adónde va el jugador mientras lo arrastra: no a un terreno difícil (con `costoMovimiento` mayor que 1: el agua, el barro) ni a un paso estrecho (`The cart won't fit through the doorway.`), ni a un tile con otra feature (`The cart can't go over the straw bed.`), ni por las escaleras. Engancharlo pide que el tile del jugador cumpla lo mismo (`The cart can't follow you from here.`).
- **Arrastrar cuesta**: a pie, cada paso cuesta `COSTO_DEL_CARRO` (2) veces más; montado, `COSTO_DEL_CARRO_MONTADO` (1,25). El carro también hace ruido leve (`RUIDO_DE_CASCOS`): con él no se anda sigiloso.
- **Los caminos lo respetan**: el camino del clic y el del viaje del mapa del mundo no pasan por donde el jugador no puede ir montado o con el carro (`motivoParaNoLlevar`), y moverse contra uno de esos tiles dice por qué.
- **Nada usa el `RNG`**.
- **Guardar y cargar conserva** la montura que lleva el jugador (adentro de él, con su estado), el `dueño` de cada montura y el carro enganchado. Los campos son opcionales, así que no cambia `VERSION_DEL_GUARDADO`.

### Cambios al implementarla

- **Los nombres del estado**: `montura` y `carro` ya son campos de la definición (el caballo, la feature), así que el estado del jugador se llama `montando` (el actor que monta) y `arrastrando` (la posición del carro).
- **El carro se aprende con la práctica**: la receta tiene `conPractica` 1 de carpintería (como las flechas), para no agrandar la lista de las recetas iniciales.
- **La montura del debug es del jugador**: `crearActor` le pone `dueño`, para probarla sin comprarla (`docs/menu-de-debug.md`).
- **Las cuatro acciones cuentan para el comando interactuar** (`I`), además del menú contextual.
- **Comprar emite `monturaComprada`**, no `comercio`: ese evento lleva un item.

### Por qué este orden

1. **Los datos**: el caballo, la mula, el carro y los pasos estrechos, que usan todos los demás puntos.
2. **Montar**: lo principal, y lo que el carro reusa para el costo y los motivos.
3. **Comprar**: cómo se consigue una montura en una partida normal.
4. **El carro**: independiente de montar, salvo por el costo montado.
5. **La interfaz**: las acciones en el menú contextual, el sidebar y la consola.

---

## 1. Datos: monturas, el carro y los pasos estrechos

Archivos: `src/types/types.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/datos/terrenos.json`, `src/datos/actores.json`, `src/datos/features.json`, `src/datos/recetas.json`.

### Requisitos

- **MOND-1**: El flag `ESTRECHO` (los pasos estrechos: no se pasan montado ni con un carro), en la puerta (y lo que la copia), la puerta abierta, la puerta rota y el rastrillo levantado.
- **MOND-2**: Los actores aceptan `montura` (`{ velocidad, carga, valor }`: `velocidad` en (0, 1], multiplica el costo de moverse; `carga` en kg, ≥ 0; `valor` en monedas, ≥ 1). Los actores con `montura` son el caballo (`horse`: 0,5, 20 kg, 150) y la mula (`mule`: 0,75, 50 kg, 80), animales con la IA `quieto` / `huir`.
- **MOND-3**: `comercio.monturas` (ids, opcional): cada uno, un actor con `montura` (validado al cargar). El mercader vende el caballo y la mula.
- **MOND-4**: Las features aceptan `carro: true` (pide `contenedor`, validado). La feature `wooden_cart` (`wooden cart`, contenedor de 200 kg, se desarma) y su receta de muebles (6 troncos, 20 clavos, martillo, carpintería).

### Criterios de aceptación

- Los datos cargan; un `carro` sin `contenedor` no; un `comercio.monturas` que nombra a un actor sin `montura` no.
- La puerta, la abierta, la rota y el rastrillo levantado tienen `ESTRECHO`; el piso no.
- El caballo y la mula tienen `montura` y son animales.

---

## 2. Montar y desmontar

Archivos: `src/entidades/monturas.ts` (nuevo), `src/entidades/acciones/Montar.ts` (nuevo), `src/entidades/acciones/Acciones.ts`, `src/entidades/acciones/Avanzar.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/entidades/acciones/motivoParaNoAtacar.ts`, `src/entidades/sigilo.ts`, `src/entidades/actividades/dormir.ts`, `src/entidades/mapaDelMundo/caminoDelViaje.ts`, `src/entidades/Entidad.ts`, `src/entidades/Actor.ts`, `src/entidades/serializacion.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **MONM-1**: `actor.dueño` (el `idInstancia` del dueño; estado, se serializa). `esSuya(montura, actor)`. `actor.montando` (el actor que monta; estado, se serializa adentro).
- **MONM-2**: `motivoParaMontar(actor, otro)`: no es una montura (`You can't ride that.`), no es suya (`The horse isn't yours.`), lejos (`It's too far away.`), ya monta (`You are already riding.`), arrastra un carro (`Unhitch the cart first.`). `Acciones.montar(actor, tile)`: saca a la montura del mapa y de la cola (`EventManager.quitar`), mueve al actor a ese tile, guarda la montura en `actor.montando`, agrega el modificador de carga, deja de andar sigiloso y emite `montura` (`actor`, `montura`, `monta: true`). Un turno.
- **MONM-3**: `motivoParaDesmontar(actor)`: no monta, no hay lugar al lado que la montura pueda pisar (`There's no room to dismount.`), quedaría cargando de más (`Your horse carries part of your load: 62/40 kg.`). `Acciones.desmontar(actor)`: la pone en el tile libre de al lado más cercano (en el orden de `Direcciones.TODAS`) que pueda pisar y que no sea peligroso para ella, la agrega a la cola, quita el modificador y emite `montura` con `monta: false`. Un turno.
- **MONM-4**: `Avanzar` de un actor montado multiplica el costo por la `velocidad` de la montura; sus pasos hacen un ruido leve de `RUIDO_DE_CASCOS` (4).
- **MONM-5**: `motivoParaNoLlevar(actor, tile)`: montado, el terreno que la montura no pisa (`Your horse won't go there.`) o un paso estrecho (`You can't ride through the doorway.`). `Avanzar` no entra (no consume el turno). `caminoConocido` y el camino del viaje no pasan por esos tiles.
- **MONM-6**: Montado no se usan las escaleras (`You can't take the stairs while riding.`, también en `Ascender` y `Descender`), no se duerme (`Dismount first.`) ni se anda sigiloso (`You can't sneak while riding.`).
- **MONM-7**: No se ataca a la montura propia (`That's your horse.`). Moverse contra ella la monta.
- **MONM-8**: Guardar y cargar conserva la montura del jugador (con su `idInstancia` y su vida), el modificador de carga y el `dueño` de una montura en el mapa.

### Criterios de aceptación

- Montar un caballo propio de al lado deja al jugador en su tile, el caballo fuera del mapa y de la cola, y el `pesoMaximo` 20 más alto. Uno ajeno, no.
- Montado en el caballo, un paso por pasto cuesta 0,5; por agua poco profunda, 1. En la mula, 0,75.
- Montado, no entra a una puerta abierta, ni el camino del clic pasa por ella; no baja una escalera; no puede andar sigiloso.
- Desmontar pone al caballo en un tile de al lado, en la cola, y quita la carga; sin lugar al lado, no se puede; cargando 30 kg de más que sin el caballo, tampoco.
- Viajar montado al mismo lugar lleva la mitad del tiempo de juego que a pie.
- Guardar y cargar montado conserva el caballo y la carga; desmontar después lo pone en el mapa.

---

## 3. Comprar una montura

Archivos: `src/entidades/monturas.ts`, `src/entidades/acciones/Montar.ts`, `src/entidades/acciones/Acciones.ts`, `src/vistas/gamescreen/controllers/conversacion.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **MONC-1**: `precioDeMontura(mercader, id)` = `valor` × `venta`, hacia arriba. `motivoParaComprarMontura(actor, mercader, id)`: el de `motivoParaNoComerciar`, no la vende, no alcanzan las monedas (`You need 225 coins; you have 40.`), no hay lugar al lado del jugador (`There's no room for it here.`).
- **MONC-2**: `Acciones.comprarMontura(actor, mercader, id)`: paga, crea la montura (`EntidadFactory.crearEntidad`), con `dueño` el actor, en el primer tile libre de al lado que pueda pisar, y emite `comercio` con `montura`. Un turno.

### Criterios de aceptación

- Con monedas, comprarle un caballo al mercader lo pone al lado del jugador, suyo y en la cola, y le pasa las monedas al mercader.
- Sin monedas suficientes, no; con el jugador rodeado, tampoco.

---

## 4. El carro

Archivos: `src/entidades/monturas.ts`, `src/entidades/acciones/Montar.ts`, `src/entidades/acciones/Avanzar.ts`, `src/entidades/acciones/Ascender.ts`, `src/entidades/acciones/Descender.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **CAR-1**: `actor.arrastrando` (la posición del carro que arrastra; estado, se serializa). `carroQueArrastra(actor)`: el tile, si sigue ahí, al lado y en el mismo nivel; si no, lo suelta y devuelve `null`.
- **CAR-2**: `admiteCarro(tile, carro?)`: el terreno no es `INTRANSITABLE`, ni `ESTRECHO`, ni cuesta más de 1, y el tile no tiene una feature (salvo el mismo carro). `motivoParaEngancharCarro(actor, tile)`: no es un carro, lejos (al lado), ya arrastra uno, el tile del actor no lo admite. `Acciones.engancharCarro(actor, tile)` y `Acciones.soltarCarro(actor)`: un turno cada una; emiten `carro`.
- **CAR-3**: `motivoParaNoLlevar` agrega, con un carro: el tile no lo admite (`The cart won't fit through the doorway.`, `The cart can't go over the shallow water.`, `The cart can't go over the straw bed.`). Las escaleras: `You can't take the cart on the stairs.`.
- **CAR-4**: `Avanzar` de un actor con carro, después de moverse, pasa el carro al tile de donde salió: la feature y los items del tile del carro van al de origen, y los que había en el suelo del origen, al tile donde estaba el carro. Multiplica el costo por `COSTO_DEL_CARRO` (2) o, montado, `COSTO_DEL_CARRO_MONTADO` (1,25), y hace un ruido leve de `RUIDO_DE_CASCOS`. Con un carro no se anda sigiloso (`You can't sneak with a cart.`).
- **CAR-5**: Guardar y cargar conserva el carro enganchado (su posición; la feature y lo de adentro se guardan con el chunk).

### Criterios de aceptación

- Enganchado, cada paso del jugador deja el carro en el tile de donde salió, con lo de adentro; lo que había en el suelo queda atrás.
- El jugador con el carro no entra a una puerta abierta ni al agua poco profunda, y el camino del clic los rodea.
- Un paso con el carro cuesta 2; montado en el caballo, 0,625.
- Si el carro ya no está al lado (lo movió el debug), el jugador queda sin carro y camina como siempre.
- Guardar y cargar conserva el carro enganchado.

---

## 5. Interfaz

Archivos: `src/entidades/acciones/accionesPosibles.ts`, `src/vistas/gamescreen/controllers/accionesDelJugador.ts`, `src/vistas/gamescreen/controllers/conversacion.ts`, `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/sincronizarSidebar.ts`, `src/vistas/gamescreen/components/SideBarVC.tsx`, `src/store/store.ts`, `src/vistas/gamescreen/utils/mensajesDeMonturas.ts` (nuevo).

### Requisitos

- **MONI-1**: En `accionesPosibles`: `montar` (`Ride the horse`, sobre la montura de al lado, antes de atacar: es el clic), `desmontar` (`Dismount`, en el propio tile, montado), `engancharCarro` (`Hitch the wooden cart`, sobre el carro de al lado; nunca por defecto: el clic lo abre) y `soltarCarro` (`Unhitch the wooden cart`, en el propio tile y sobre el carro). Caminar a un tile que no admite al jugador montado o con el carro dice por qué.
- **MONI-2**: Moverse contra un tile adonde no puede llevar la montura o el carro dice el motivo en la consola.
- **MONI-3**: La conversación con quien vende monturas tiene una opción por cada una: `Buy a horse (225 c)`, con el motivo si no se puede; comprar es un turno con la ventana abierta.
- **MONI-4**: El sidebar muestra `Riding: horse` y `Cart: 35/200 kg` cuando corresponde.
- **MONI-5**: `describirTile` dice de una montura propia `yours`; la consola avisa `You mount the horse.`, `You dismount.`, `You buy a horse for 225 coins.`, `You hitch the wooden cart.` y `You unhitch the wooden cart.`.

### Criterios de aceptación

- El clic sobre el caballo propio de al lado lo monta; el menú contextual del propio tile ofrece `Dismount`.
- La conversación con el mercader ofrece `Buy a horse (225 c)` y `Buy a mule (120 c)`.
- El sidebar muestra lo que monta y el carro.

### Fuera de alcance

Que la montura coma, se canse o se asuste; atacar o derribar a la montura mientras se la monta, y pelear montado de otra forma; domar animales salvajes o encontrar monturas en el mundo; que la montura siga al jugador o venga cuando la llama (seguidores); vender la montura; que los NPC monten o arrastren carros; carros con ruedas que se rompen, varios carros en fila o carros tirados sin jinete; que la montura cruce el agua profunda nadando con el jinete.

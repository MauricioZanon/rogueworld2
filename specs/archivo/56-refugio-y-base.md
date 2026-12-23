# Especificación: refugio y base

Punto 56 de la hoja de ruta (`../hoja-de-ruta.md`). En CDDA el jugador termina armando un lugar donde vivir: un techo que lo protege de la lluvia, paredes que no se queman, una chimenea, puertas que se traban por dentro y trampas alrededor. Hoy se pueden levantar muros de madera, puertas, camas y muebles, pero:

- No hay **techos**: dormir dentro de una casa construida es dormir a la intemperie.
- Los muros de madera **se queman** y los zombis **los rompen**, así que cerrar la puerta no alcanza: entran por la pared.
- Una puerta construida **no se traba**.
- No hay **trampas**.

Con esto la base protege del clima y de lo que aparece en la superficie (la amenaza, 58), y da comida sin estar (el lazo). No hay ataques a la base: lo que la amenaza son las apariciones y la fauna.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Techos | Hecha | — |
| 2 | Muros de piedra y chimenea | Hecha | — |
| 3 | Trabar las puertas | Hecha | — |
| 4 | Trampas | Hecha | — |
| 5 | Interfaz | Hecha | 1 a 4 |

El lazo depende de la cría de la fauna (53): lo que atrapa sale de los animales de la zona.

### Decisiones de diseño (diciembre 2026)

- **El techo es del terreno**: un piso **techado** es otro terreno, con el flag `TECHADO`, como las puertas abiertas y cerradas son terrenos distintos. No agrega estado a los tiles: se guarda como cualquier tile modificado.
  - Son techados de por sí los pisos de las casas de la aldea (`wooden_floor`), de la bóveda y de los edificios de las locaciones (`brick_floor`, y los que nombre cada fábrica).
  - El subsuelo cuenta como techado siempre, sin flag.
- **Techar** es construir: una receta (`roof`, `Building`) cuyo resultado transforma el piso del tile en su variante techada (`alTechar` en los datos del terreno: la tierra → `roofed_dirt_floor`, el pasto → `roofed_dirt_floor`, el piso de madera construido → `wooden_floor`). Pide un **apoyo**: un muro, o un tile techado, a 3 tiles o menos en línea recta en alguna de las cuatro direcciones (`There's nothing to hold up a roof here.`). Se desarma (vuelve al piso sin techar). El piso de madera (`plank_floor`) se construye sin techo.
- **Bajo techo**:
  - El tiempo que hace no llega: no llueve ni nieva, no moja y no apaga el fuego. Las fogatas, la chimenea y las luces funcionan aunque afuera llueva.
  - La niebla y la ventisca no acortan la vista adentro.
  - La sensación térmica no tiene lo que enfría el tiempo (la lluvia, el viento de la tormenta) y suma `ABRIGO_BAJO_TECHO` (3 °C).
  - Se duerme sin la penalidad de la intemperie: hoy es `EFICACIA_AL_AIRE_LIBRE` en toda la superficie, y pasa a ser solo sin techo.
- **Habitaciones cerradas**: un tile techado cuya **habitación** (los tiles techados y transitables conectados a él, sin pasar por una puerta abierta ni por un tile sin techo, hasta `TAMAÑO_MAXIMO_DE_HABITACION`, 64 tiles) está cerrada conserva el calor. El calor de las features con `calor` adentro llega a toda la habitación, no solo a su radio. Así una cabaña con chimenea es un refugio de invierno de verdad. Se calcula al leerla (con un caché que se borra cuando cambia un terreno del chunk), sin estado.
- **Muros de piedra**: el muro de mampostería (`masonry_wall`, receta de construcción: 12 piedras y `MARTILLAR`, 2 h, sin skill) no es `inflamable` y no se puede **romper** (no tiene `romper`): solo se desarma con `CAVAR` 2. El muro de madera sigue siendo barato y rápido, y se quema.
- **Los zombis no rompen paredes de madera**: los no muertos (`ROMPE_PUERTAS`) rompen solo puertas, también las trabadas. El muro de madera y la empalizada aguantan sus golpes, así que el punto débil de una base es la puerta. El jugador los sigue rompiendo con la actividad `romper`, como hoy.
- **La chimenea** (`fireplace`, feature de construcción: 20 piedras, junto a un muro): da calor (como el brasero) y luz, cocina como una fogata (`cerca`) y **no propaga el fuego** (la fogata tampoco lo propaga hoy; la chimenea se distingue porque no se apaga con la lluvia, aunque esté sin techo).
- **Trabar las puertas**:
  - La tranca (`door_bar`, un item de carpintería: 2 troncos) traba una puerta cerrada desde el lado del jugador: la puerta pasa a la `barred_door_<lado>` que ya existe, del lado del jugador.
  - **Destrabarla** desde ese lado devuelve la tranca al tile del jugador.
  - Trabar es un turno, en el menú contextual (`Bar the door`) y en el comando interactuar.
  - No se traba una puerta con llave ni una rota.
- **Las trampas** son features que se construyen en el tile de al lado, como un mueble:
  - **El lazo** (`snare`: fibra y una rama, sin skill) se pone en el pasto o el bosque. Cada `HORAS_DEL_LAZO` (12) horas, si la zona del tile (su chunk) tiene conejos vivos de la fauna (53):
    - Hay una chance `CHANCE_DEL_LAZO` (0,3) de atrapar uno, de `getAleatorioDePosicion` con la fecha.
    - Si atrapa, el conejo vivo se quita del mundo y queda su cadáver en el tile.
    - El lazo pasa a `sprung_snare`, que se rearma con un turno (`Reset the snare`).

    Como la cría pide 2 conejos, poner muchos lazos vacía la zona. Se calcula por fecha al cargar el chunk, como los rebrotes.
  - **El pozo con estacas** (`spiked_pit`: se cava, `CAVAR` 1, y pide 4 ramas; 1 h) es un peligro (`peligro`, de `archivo/36-transitabilidad-por-actor.md`) para quien lo pisa:
    - Daña `DAÑO_DEL_POZO` (2 a 8) en una pierna (50) y aplica `bleeding`.
    - El que cae pierde `TURNOS_EN_EL_POZO` (3) turnos saliendo.
    - Los NPC con `INT` 5 o más que lo ven lo evitan como a un peligro dañino. Los animales y los no muertos no lo ven: caen.
    - El jugador lo pisa con confirmación.
- **Nada usa el `RNG`** salvo el daño del pozo (del `RNG`, como un golpe); el lazo usa `getAleatorioDePosicion`.
- **Guardar y cargar conserva** los techos, los muros, las trancas y las trampas (son terrenos y features), y cuándo se revisó cada lazo (`cambioEn` del tile, como los rebrotes). Los campos son opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **Los techos**: lo que convierte cuatro muros en un refugio.
2. **La piedra y la chimenea**: lo que lo hace durar y calentar.
3. **Trabar las puertas** y 4. **las trampas**: lo que lo hace seguro.
5. **La interfaz**.

---

## 1. Techos

Archivos: `src/datos/terrenos.json`, `src/datos/recetas.json`, `src/datos/esquemas/definiciones.ts`, `src/entidades/construccion/` (las reglas de dónde se construye), `src/mapa/habitaciones.ts` (nuevo), `src/mapa/meteorologia/meteorologia.ts`, `src/entidades/temperatura/temperatura.ts`, `src/entidades/necesidades/Necesidades.ts`, `src/entidades/fuego/`, `src/mapa/aldea/AldeaFactory.ts`.

### Requisitos

- **TCH-1**: El flag `TECHADO`; `wooden_floor` y `brick_floor` lo tienen (ya está: lo agregó el 51, para los nocturnos). Terrenos nuevos: `roofed_dirt_floor` (techado) y `plank_floor` (sin techo, receta de construcción: 2 troncos). `alTechar` (un terreno, opcional) en los pisos: la tierra y el pasto → `roofed_dirt_floor`, `plank_floor` → `wooden_floor`.
- **TCH-2**: `estaTechado(tile)`: el flag, o el subsuelo (`cz > 0`). `tieneApoyo(tile)`: un muro o un tile techado a 3 tiles o menos en línea recta en alguna dirección cardinal.
- **TCH-3**: La receta `roof` (`Building`, 2 troncos y 4 ramas, `MARTILLAR`, 30 min) transforma el piso según `alTechar`; el motivo si no hay apoyo o el piso no se techa (`You can't roof the stone floor.`). Se desarma y devuelve la mitad.
- **TCH-4**: `tiempoEn(posicion)` devuelve `null` (sin tiempo) en un tile techado; lo usan el mojarse, el fuego (no se apaga ni deja de prender), la vista (niebla y ventisca) y la temperatura.
- **TCH-5**: `sensacionTermica` en un tile techado no resta lo que enfría el tiempo y suma `ABRIGO_BAJO_TECHO`. `eficaciaDelSueño`: `EFICACIA_AL_AIRE_LIBRE` solo sin techo.
- **TCH-6**: `habitacionDe(tile)`: los tiles conectados techados y transitables (las puertas cerradas cuentan como pared, las abiertas como abertura), hasta `TAMAÑO_MAXIMO_DE_HABITACION`; `cerrada` si no se sale a un tile sin techo ni por una puerta abierta. `calorCercano` suma el calor de todas las features de la habitación cerrada, sin el límite del radio.

### Criterios de aceptación

- Techar un tile de tierra con un muro a 2 tiles lo deja `roofed_dirt_floor`; a 5 tiles, no se puede.
- Con lluvia, el jugador bajo techo no se moja y su fogata no se apaga.
- Dormir bajo techo en la superficie repone el cansancio al ritmo normal.
- En una cabaña cerrada de 3 × 3 con la chimenea, la sensación térmica en la esquina más lejana suma el calor de la chimenea; con la puerta abierta, no.
- Guardar y cargar conserva los techos.

---

## 2. Muros de piedra y chimenea

Archivos: `src/datos/terrenos.json`, `src/datos/features.json`, `src/datos/recetas.json`, `src/datos/esquemas/componentes.ts`, `src/entidades/acciones/puertas.ts`, `src/entidades/acciones/GolpearPuerta.ts`.

### Requisitos

- **MUR-1**: `masonry_wall` (opaco, intransitable, no `inflamable`, sin `romper`, `desarmar` con `CAVAR` 2 que devuelve 6 piedras) y su receta.
- **MUR-2**: `fireplace` (feature: `calor` como el brasero, `luzComp`, sirve de `cerca` para las recetas de fogata, no se apaga con la lluvia) y su receta (20 piedras, `MARTILLAR`, 2 h; se construye al lado de un muro: `A fireplace needs a wall behind it.`).
- **MUR-3**: `romper.aguantaGolpes` (booleano, opcional) en los datos del terreno: solo lo rompe la actividad del jugador. Lo tienen `wooden_wall` y `palisade`; las puertas, no. Con el campo, `comoAtravesar` no devuelve `romper` (el A* de los NPC no pasa por ahí) y `Acciones.golpearPuerta` devuelve `false`.

### Criterios de aceptación

- El fuego no quema el muro de mampostería, y ni el jugador ni un zombi lo rompen.
- Un zombi no golpea un muro de madera ni una empalizada: con el jugador adentro de una cabaña de madera cerrada, va a la puerta y la rompe, aunque la pared le quede más cerca; si no hay puerta, no entra.
- El jugador sigue pudiendo romper un muro de madera.
- Se asa carne junto a la chimenea.

---

## 3. Trabar las puertas

Archivos: `src/entidades/acciones/Trabar.ts` (nuevo), `src/entidades/acciones/Destrabar.ts`, `src/entidades/acciones/Acciones.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/terrenos.json`.

### Requisitos

- **TRB-1**: La tranca (`door_bar`, item, receta de carpintería sin nivel: 2 troncos).
- **TRB-2**: `motivoParaTrabar(actor, tile)`: no es una puerta cerrada común (`You can only bar a closed door.`), no lleva una tranca (`You need a door bar.`), no está al lado. `Acciones.trabar(actor, tile)`: gasta la tranca y transforma la puerta en `barred_door_<lado>` con el lado del actor (la dirección del actor respecto de la puerta, cardinal; en diagonal, el eje con más distancia). Un turno.
- **TRB-3**: Destrabar una puerta trabada por el jugador desde su lado deja la tranca en el tile del jugador (`tranca.devuelve` en los datos de las puertas trabadas, que ahora es `door_bar`).

### Criterios de aceptación

- Con una tranca, trabar la puerta desde el oeste la deja trabada del lado oeste: desde el este no se abre; desde el oeste se destraba y devuelve la tranca.
- No se traba una puerta abierta ni una con llave.

---

## 4. Trampas

Archivos: `src/datos/features.json`, `src/datos/recetas.json`, `src/datos/esquemas/definiciones.ts`, `src/mapa/trampas.ts` (nuevo), `src/mapa/rebrotes.ts`, `src/mapa/fauna/Fauna.ts`, `src/entidades/peligros.ts`, `src/entidades/acciones/Avanzar.ts`.

### Requisitos

- **TRP-1**: El lazo (`snare`, feature de construcción en un tile de pasto o bosque al lado) y el lazo disparado (`sprung_snare`, con la acción `Reset the snare`, un turno, que vuelve a `snare`). `lazo` en los datos de la feature: `{ presa: 'rabbit', horas, chance }`.
- **TRP-2**: `revisarLazo(tile)`: por cada `horas` desde `cambioEn`, si la zona del chunk tiene vivos de `presa` con su `origen` (activos o dormidos), una tirada de `getAleatorioDePosicion` (con `CANAL_DEL_LAZO` y la hora); si acierta, quita uno de esos animales (`EventManager.quitar`), deja su cadáver en el tile y el lazo pasa a disparado. Se llama al cargar el chunk y, en los cargados, cada hora (como los rebrotes).
- **TRP-3**: El pozo con estacas (`spiked_pit`): feature con `peligro` (`DAÑO_DEL_POZO`, en una pierna, `bleeding`) y `atrapa` (`TURNOS_EN_EL_POZO`). La receta lo pone en un tile de al lado sin feature, con `CAVAR` 1.
- **TRP-4**: Los NPC con `INT` ≥ `INT_PARA_VER_TRAMPAS` (5) tratan un pozo que ven como un peligro dañino (lo evitan); los demás lo pisan.

### Criterios de aceptación

- Un lazo en un chunk con 3 conejos, con el número fijado a atrapar, deja un cadáver de conejo, quita un conejo y queda disparado.
- En un chunk sin conejos, el lazo no atrapa nunca.
- Un zombi que pasa por el pozo recibe daño en una pierna y pierde 3 turnos; un goblin lo rodea.

---

## 5. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/describirClima.ts`, `src/vistas/gamescreen/utils/sincronizarSidebar.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/vistas/gamescreen/utils/mensajesDeConstruccion.ts`, `src/vistas/gamescreen/utils/consejos.ts`.

### Requisitos

- **REFI-1**: `describirTile` dice `under a roof` de un tile techado; el sidebar muestra `Sheltered` junto al tiempo (`Weather: Rain (sheltered), 8 °C`) y, en una habitación cerrada con calor, `Warm room`.
- **REFI-2**: El menú contextual y el comando interactuar ofrecen `Bar the door` y `Reset the snare`.
- **REFI-3**: La consola: `You bar the door.`, `Your snare has caught a rabbit.` (al verlo o al volver a menos de 10 tiles), `The zombie falls into the spiked pit!`.
- **REFI-4**: Consejo de primera vez al primer muro construido: `Tip: A roof keeps the rain off. Build one within 3 tiles of a wall.`

### Criterios de aceptación

- El sidebar dice `(sheltered)` bajo techo con lluvia.
- `Bar the door` aparece en el menú contextual de una puerta cerrada con la tranca en el inventario.

### Fuera de alcance

Ataques a la base, bandas y asedios; techos de varios pisos y escaleras construidas; ventanas; puertas de piedra o de hierro y cerraduras construidas; trampas de daño a distancia y alarmas; zonas de la base (marcar dónde vive el jugador); que el techo se derrumbe o pida mantenimiento; la luz del día menor adentro; que la IA destrabe una puerta trabada por el jugador desde afuera.

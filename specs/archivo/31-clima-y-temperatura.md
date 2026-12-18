# Especificación: clima, estaciones y temperatura

Punto 31 de la hoja de ruta (`hoja-de-ruta.md`). Hasta ahora el reloj solo daba la hora (y con ella la luz natural), y el clima de los biomas (`archivo/29-biomas.md`) solo elegía el terreno. Con esto el año tiene **estaciones**, cada lugar de la superficie tiene **el tiempo que hace** (despejado, nublado, niebla, lluvia, tormenta, nieve, ventisca), que depende de su bioma y de la estación y cambia la visión, el fuego y el movimiento, y el jugador siente la **temperatura**: la del aire de su bioma, su estación, su hora y su tiempo, más el abrigo de la ropa y el calor de un fuego cercano. Pasar mucho tiempo con frío o con calor aplica efectos (hipotermia, golpe de calor) y, en el extremo, mata.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | El calendario y las estaciones | Hecho | — |
| 2 | Datos: el tiempo de los biomas, el calor, el abrigo y las necesidades de temperatura | Hecho | — |
| 3 | El tiempo que hace | Hecho | 1, 2 |
| 4 | Lo que cambia el tiempo: la visión, el fuego, el movimiento y mojarse | Hecho | 3 |
| 5 | La temperatura: el aire, la sensación térmica, el frío y el calor | Hecho | 3 |
| 6 | Contenido | Hecho | 4, 5 |
| 7 | Interfaz | Hecho | 5 |

### Decisiones de diseño (diciembre 2026)

- **El año es de juego, no de calendario**: cuatro estaciones (`primavera`, `verano`, `otono`, `invierno`) de `DIAS_POR_ESTACION` (30) días; el año empieza en primavera. La partida empieza a media primavera (el día 15), a mediodía: el inicio es templado y el invierno llega después de unos dos meses de juego, como una amenaza para la que hay que prepararse (como en CDDA). La estación se deduce del reloj (`Tiempo.obtenerTranscurrido`): no se guarda nada.
- **El tiempo que hace sale de la semilla y del reloj**, como el terreno: no se guarda ni consume el `RNG`. Dos campos de ruido suave (`RNG.getRuidoSuave`, con canales propios), uno de precipitación y otro de niebla, que se desplazan con el reloj (el ruido se evalúa en `x + velocidad × horas`): los frentes cruzan el mapa de oeste a este, un lugar pasa horas con el mismo tiempo, y dos lugares cercanos tienen casi siempre el mismo. Cada valor se lleva a percentiles (como el clima de los biomas), y el bioma de la zona dice qué fracción del tiempo llueve (`precipitacion`) y hay niebla (`niebla`). Que llueva o nieve lo decide la temperatura del aire; la niebla es más frecuente de madrugada. Las primeras 6 horas de la partida no llueve ni hay niebla (`HORAS_DE_BUEN_TIEMPO_AL_EMPEZAR`): el jugador empieza con buen tiempo, como empieza en una pradera templada.
- **Los tipos de tiempo están en código** (`TIPOS_DE_TIEMPO`), no en los datos: cada uno es un comportamiento (cuánto deja ver, si apaga el fuego, si moja, cuánto cuesta moverse, cuánto enfría). Lo que cambia por bioma, que es lo que se ajusta, sí es un dato (`tiempo` en `biomas.json`).
- **Bajo tierra no hay tiempo**: ni lluvia ni niebla, y la temperatura es fija (`TEMPERATURA_BAJO_TIERRA`, 12 °C). El subsuelo es el refugio natural. Los techos construidos no existen todavía.
- **La temperatura del aire** de un lugar de la superficie es la de su bioma (de la zona, sin mezcla) en la estación, interpolada entre la mitad de una estación y la de la siguiente (no salta al cambiar de estación), más una variación diaria (`AMPLITUD_DIARIA`, ±5 °C: lo más frío a las 3, lo más cálido a las 15) y lo que enfría el tiempo que hace (la ventisca, 8 °C).
- **La sensación térmica** del actor es la temperatura del aire de su tile más su **abrigo** y el **calor** del fuego más cercano. El abrigo es un **stat derivado** (`abrigo`, en °C, base 0): la ropa y la armadura lo suben con un `+N` (`armaduraComp.abrigo`, como `armadura`), y los efectos lo cambian con modificadores (`mojado`: −5). Así el sidebar y la pantalla del personaje ya lo explican, y una raza o un trait pueden cambiarlo con datos. El calor es un dato de las features (`calor`: `{ grados, radio }`: la fogata, el brasero, el fuego, el horno), que llega entero al lado y baja con la distancia, y no atraviesa las paredes (línea de visión).
- **El frío y el calor son necesidades**: dos entradas más de `necesidades.json` (`frio` y `calor`), con umbrales, efectos permanentes, avisos y una muerte (`hypothermia`, `heatstroke`), pero que crecen según la sensación térmica en vez de un ritmo fijo (`temperatura`: `{ sentido, limite, porGrado, recuperacion }`). Con la sensación por debajo del límite del frío (5 °C), la carencia de frío crece `porGrado` por grado y por minuto; por encima, baja (`recuperacion` más `porGrado` por grado). Así se reusa todo lo de las necesidades: el estado es `actor.carencias` (se guarda), los umbrales aplican sus efectos, cruzar uno interrumpe una actividad (despierta al que duerme con frío), la raza y los traits multiplican lo que crece (un enano siente menos el frío) y la consola avisa. Solo el jugador tiene necesidades: los monstruos no sienten el frío todavía.
- **Mojarse**: la lluvia y la tormenta mojan al que está al aire libre: el efecto `mojado` (30 min, −5 de abrigo), que se renueva mientras sigue la lluvia y se seca cuatro veces más rápido junto al calor de un fuego. Solo a los actores con la necesidad de frío (el jugador).
- **Lo que cambia el tiempo**: la niebla, la lluvia, la tormenta, la nieve y la ventisca acortan la vista (`alcanceDeLaVista`: el FOV y `puedeVer` usan el menor entre `rangoVision` y ese alcance: la niebla y la ventisca, 5 tiles); la lluvia, la tormenta, la nieve y la ventisca apagan el fuego (un `fuego` bajo la lluvia no se propaga y se gasta `RAPIDEZ_DEL_FUEGO_BAJO_LA_LLUVIA` veces más rápido; no se puede prender fuego: `It's too wet to start a fire.`); la tormenta y la ventisca hacen más caro moverse en la superficie (× 1,25 y × 1,5). Las fogatas, los braseros y las luces que se llevan no se apagan con la lluvia todavía.
- **El jugador sabe qué tiempo hace y qué siente**: el sidebar muestra la fecha (`Spring, day 15`), el tiempo con la temperatura del aire (`Weather: Rain, 8 °C`, con lo que hace en el `title`) y el abrigo (`Warmth: Cold (feels 2 °C)`, o el umbral: `Warmth: ! Hypothermic`, con de dónde sale la sensación y cuánto falta para el umbral siguiente en el `title`). La consola avisa cuando cambia el tiempo donde está (`It starts to rain.`, `The fog lifts.`).
- **Guardar y cargar conserva** el frío y el calor acumulados (carencias) y el efecto `mojado`; la estación y el tiempo salen del reloj y de la semilla. No cambia `VERSION_DEL_GUARDADO`: una partida guardada sin las carencias nuevas empieza con las iniciales (como siempre).

### Por qué este orden

1. **El calendario**: la estación de cada momento, que usan el tiempo y la temperatura.
2. **Los datos**: el tiempo de cada bioma, el calor de las features, el abrigo de la ropa y las necesidades que crecen con la temperatura.
3. **El tiempo que hace** en cada lugar y momento.
4. **Lo que cambia**: la vista, el fuego, el movimiento y mojarse.
5. **La temperatura**: del aire, la sensación térmica y las necesidades de frío y calor.
6. **El contenido**: los valores de los biomas, la ropa de abrigo y sus recetas, los efectos y las necesidades.
7. **La interfaz**: el sidebar, la consola, la descripción de los items y la pantalla del personaje.

---

## 1. El calendario y las estaciones

Archivos: `src/utils/tiempo/calendario.ts` (nuevo).

### Requisitos

- **CAL-1**: `ESTACIONES` (`primavera`, `verano`, `otono`, `invierno`, en ese orden, con su nombre para el jugador: `spring`, `summer`, `autumn`, `winter`), `DIAS_POR_ESTACION` (30) y `DIA_INICIAL` (14: la partida empieza el día 15 de la primavera, contando desde 1).
- **CAL-2**: `fechaDelJuego(transcurrido = Tiempo.obtenerTranscurrido())`: `{ año, estacion, dia }` (el año y el día desde 1); el día cambia a medianoche. `momentoDelAño(transcurrido)`: los días desde el principio del año, con decimales (para interpolar la temperatura).
- **CAL-3**: `textoDeLaFecha(fecha)`: `Spring, day 15` (y `, year 2` desde el segundo año).

### Criterios de aceptación

- Al empezar la partida es primavera, día 15, año 1; a las 12 h de juego es el día 16; a los 16 días, el día 1 del verano; después del invierno vuelve la primavera del año 2.
- `textoDeLaFecha` da `Spring, day 15` en el primer año y `Winter, day 3, year 2` en el segundo.

---

## 2. Datos: el tiempo de los biomas, el calor, el abrigo y las necesidades de temperatura

Archivos: `src/datos/esquemas/biomas.ts`, `src/datos/cargarBiomas.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/esquemas/necesidades.ts`, `src/datos/cargarNecesidades.ts`, `src/entidades/stats/tipos.ts`, `src/entidades/stats/derivados.ts`, `src/entidades/equipo.ts`.

### Requisitos

- **CLID-1**: Un bioma tiene `tiempo` (obligatorio): `temperatura` (`{ primavera, verano, otono, invierno }`, en °C: la de la mitad de cada estación, a la hora media del día), `precipitacion` (la fracción del tiempo en que llueve o nieva, de 0 a 1) y `niebla` (la fracción en que hay niebla, de 0 a 1). Los errores nombran archivo, id y campo (`biomas.json: lago: tiempo.niebla: ...`).
- **CLID-2**: Una feature puede tener `calor`: `{ grados, radio }` (`grados` > 0, `radio` entero ≥ 1 y hasta `RADIO_MAXIMO_DE_CALOR`, 4).
- **CLID-3**: `armaduraComp` acepta `abrigo` (un número, en °C). Al ponerse el item, es un `+N` a `abrigo` con la fuente del equipo (como `armadura`).
- **CLID-4**: Un stat derivado nuevo, `abrigo` (base 0, `none`; mínimo −50): `Stats.valor(actor, 'abrigo')`.
- **CLID-5**: Una necesidad tiene `porMinuto` y `porMinutoDurmiendo` **o** `temperatura` (`{ sentido: 'frio' | 'calor', limite, porGrado, recuperacion }`; `limite` en °C, `porGrado` y `recuperacion` > 0), uno de los dos. Los errores nombran el campo.

### Criterios de aceptación

- Los datos cargan.
- No cargan, y el error nombra el archivo, el id y el campo: un bioma sin `tiempo`, con una `precipitacion` mayor que 1 o sin la temperatura de una estación; una feature con `calor.radio` 0 o mayor que 4; una necesidad con `porMinuto` y `temperatura`, o sin ninguno de los dos, o con un `sentido` desconocido.
- Un jugador con un item de `abrigo` 3 puesto tiene `abrigo` 3, y la explicación nombra el item; al quitárselo, 0.

---

## 3. El tiempo que hace

Archivos: `src/mapa/meteorologia/meteorologia.ts` (nuevo).

### Requisitos

- **TIEM-1**: `TIPOS_DE_TIEMPO`: por id (`despejado`, `nublado`, `niebla`, `lluvia`, `tormenta`, `nieve`, `ventisca`), su `nombre` (`clear`, `cloudy`, `fog`, `rain`, `storm`, `snow`, `blizzard`), `alcance` (cuántos tiles deja ver; sin límite: `Infinity`), `apagaElFuego`, `moja`, `movimiento` (multiplica el costo de moverse) y `enfria` (°C que resta a la temperatura del aire).
- **TIEM-2**: `tiempoEn(posicion, transcurrido = Tiempo.obtenerTranscurrido())`: el id del tiempo que hace en el tile, o `null` bajo tierra. Con el bioma de la zona (`biomaDeLaZona`) y su `tiempo`:
  - la precipitación es el percentil de `getRuidoSuave(CANAL_DE_PRECIPITACION, x × FRECUENCIA + horas × VELOCIDAD, y × FRECUENCIA)`; si es al menos `1 − precipitacion`, llueve (o nieva, con la temperatura del aire sin el tiempo en 0 °C o menos); en la cuarta parte más alta de eso, es tormenta (o ventisca). Si está a menos de `NUBLADO` (0,15) por debajo, está nublado;
  - si no llueve, hay niebla si el percentil de su propio ruido es al menos `1 − niebla × (de madrugada, de 3 a 9, 2; si no, 0,5)`;
  - si no, despejado.
  Las primeras `HORAS_DE_BUEN_TIEMPO_AL_EMPEZAR` (6) horas de la partida, la `precipitacion` y la `niebla` valen 0 (puede estar nublado).
- **TIEM-3**: No consume el `RNG` y da lo mismo cada vez que se lo pide; con otra semilla, es otro. Al pasar las horas, cambia.

### Criterios de aceptación

- Con una semilla fija, el tiempo de un lugar y un momento es siempre el mismo y no consume el `RNG`; bajo tierra, `null`.
- Sobre muchos lugares y momentos de un bioma, la fracción con lluvia, tormenta, nieve o ventisca está cerca de su `precipitacion` (± 0,05), y la de niebla aumenta con su `niebla`.
- En un lugar fijo, el tiempo dura horas: cambia menos de una vez cada 2 h en promedio. Dos tiles vecinos tienen el mismo tiempo casi siempre.
- Con la temperatura bajo cero precipita nieve o ventisca, nunca lluvia; con más de 0 °C, nunca nieve.
- Las primeras 6 horas, en ningún lugar llueve ni hay niebla.

---

## 4. Lo que cambia el tiempo: la visión, el fuego, el movimiento y mojarse

Archivos: `src/utils/FOV/FOV.ts`, `src/entidades/fuego/Fuego.ts`, `src/entidades/acciones/Incendiar.ts`, `src/entidades/acciones/Avanzar.ts`, `src/entidades/temperatura/temperatura.ts` (nuevo), `src/utils/event-manager/eventManager.ts`, `src/datos/efectos.json`.

### Requisitos

- **TIEE-1**: `alcanceDeLaVista(actor)`: el menor entre `rangoVision` y el `alcance` del tiempo de su tile. `calcularFOV`, `puedeVer` y `veElTile` lo usan en vez de `rangoVision`. `refrescarVisionSiCambioLaLuz` recalcula el FOV del jugador también si cambió ese alcance.
- **TIEE-2**: En cada pulso, un fuego de un tile cuyo tiempo `apagaElFuego` no prende a sus vecinos (sin tirar dados) y se gasta `RAPIDEZ_DEL_FUEGO_BAJO_LA_LLUVIA` (4) pulsos. `motivoParaNoIncendiar` dice `It's too wet to start a fire.` en un tile así.
- **TIEE-3**: Moverse a un tile de la superficie multiplica el costo por el `movimiento` del tiempo que hace ahí (además del `costoMovimiento` del terreno).
- **TIEE-4**: `avanzarTemperatura(actor, ms)` (la llama `reprogramar` después de las necesidades): a un actor con la necesidad `frio`, en un tile cuyo tiempo `moja`, le aplica `mojado` (que renueva la duración); si está mojado y le llega el calor de un fuego, el efecto se seca `SECADO_JUNTO_AL_FUEGO` (4) veces más rápido.
- **TIEE-5**: Para el jugador, si el tiempo de su tile cambió desde la última vez (y los dos son de la superficie), emite `cambioDelTiempo` (`anterior`, `actual`). Lo que recuerda se reinicia con la partida y no se guarda: la primera vez no avisa.

### Criterios de aceptación

- Con niebla, el jugador no ve más allá de 5 tiles aunque sea de día, y un goblin a 8 tiles tampoco lo ve; despejado, sí. Cuando la niebla llega, el FOV se recalcula.
- Un fuego bajo la lluvia no se propaga y se apaga antes; despejado, se propaga como siempre. Con lluvia, prender fuego no se puede, con el motivo.
- Con ventisca, moverse en la superficie cuesta 1,5 veces más; bajo tierra, lo mismo de siempre.
- El jugador bajo la lluvia queda `mojado` (y su abrigo baja 5); al salir de la lluvia, se seca en 30 min, y junto a una fogata, en menos de 10.
- Al empezar a llover donde está el jugador se emite `cambioDelTiempo` una vez; al cargar una partida, no.

---

## 5. La temperatura: el aire, la sensación térmica, el frío y el calor

Archivos: `src/mapa/meteorologia/temperatura.ts` (nuevo), `src/entidades/temperatura/temperatura.ts`, `src/entidades/necesidades/Necesidades.ts`.

### Requisitos

- **TEMP-1**: `temperaturaDelAire(posicion, transcurrido?)`: bajo tierra, `TEMPERATURA_BAJO_TIERRA` (12 °C). En la superficie, la temperatura del bioma de la zona interpolada en el año (la de cada estación vale en su día 15, y en el medio se interpola linealmente, también del invierno a la primavera), más `AMPLITUD_DIARIA × cos(2π × (hora − 15) / 24)`, menos lo que `enfria` el tiempo que hace. `temperaturaSinElTiempo` es lo mismo sin el último término (la usa el tiempo para decidir si nieva).
- **TEMP-2**: `calorCercano(actor)`: el mayor calor de las features con `calor` a su `radio` o menos (Chebyshev) con línea de visión: los `grados` enteros en el tile o al lado, y a la distancia `d`, `grados × (1 − (d − 1) / radio)`.
- **TEMP-3**: `sensacionTermica(actor)`: el aire de su tile más `abrigo` más `calorCercano`. `partesDeLaSensacion(actor)` devuelve las tres partes (para explicarla).
- **TEMP-4**: Una necesidad con `temperatura` cambia por minuto según la sensación: con `d` los grados más allá del `limite` (por debajo, en el frío; por encima, en el calor), si `d` > 0 crece `d × porGrado` (por el ritmo de la raza y los traits); si no, baja `recuperacion + (−d) × porGrado`. Igual despierto que dormido. `Necesidades.cambioPorMinuto(actor, id)` da el cambio actual de cualquier necesidad, y `minutosParaMorir` y la vista lo usan (sin crecer, no se muere: `Infinity`).
- **TEMP-5**: Todo lo demás de las necesidades no cambia: los umbrales, sus efectos, el evento `necesidad`, la muerte con su causa, la interrupción de las actividades y el guardado.

### Criterios de aceptación

- Bajo tierra el aire está a 12 °C a cualquier hora y en cualquier estación.
- En la pradera, el aire a las 15 h es 10 °C más cálido que a las 3 h; a mediodía de la mitad del verano está más cálido que a mediodía de la mitad del invierno; el primer día del verano está entre la primavera y el verano.
- La ventisca enfría 8 °C; despejado, nada.
- Al lado de una fogata la sensación sube 15 °C; a 3 tiles, menos; detrás de una pared, nada.
- Con la sensación a 5 °C bajo el límite del frío, la carencia de frío crece 0,5 por minuto: a los 120 min el jugador queda `chilled`; si se calienta, baja. Con una raza de factor 0,5, crece la mitad.
- Un jugador sin abrigo, mojado, en una noche de invierno de la tundra, muere de hipotermia (`muerte` con la causa `hypothermia`); bajo tierra no le pasa nada.
- Dormir con frío se interrumpe al cruzar el primer umbral.
- Guardar y cargar conserva el frío y el calor acumulados y el efecto `mojado`.

---

## 6. Contenido

Archivos: `src/datos/biomas.json`, `src/datos/features.json`, `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/efectos.json`, `src/datos/necesidades.json`, `src/datos/actores.json`, `src/datos/razas.json`, `src/entidades/necesidades/RegistroDeNecesidades.ts`.

### Requisitos

- **CLIN-1**: El tiempo de cada bioma (temperatura de primavera, verano, otoño e invierno en °C; precipitación; niebla): montaña (2, 10, 1, −12; 0,3; 0,15), colinas (9, 19, 8, −5; 0,25; 0,08), lago (11, 20, 11, −2; 0,25; 0,25), costa (12, 21, 13, 2; 0,3; 0,2), tundra (−6, 5, −8, −22; 0,2; 0,1), pantano (14, 25, 13, 1; 0,35; 0,3), bosque profundo (10, 19, 9, −4; 0,3; 0,15), bosque (11, 20, 10, −3; 0,25; 0,1) y pradera (12, 22, 11, −3; 0,2; 0,08).
- **CLIN-2**: El calor de las features: el fuego (20 °C, 2), la fogata (15, 3), el brasero (12, 2) y el horno (10, 2).
- **CLIN-3**: Las necesidades `frio` (`cold`, `Comfortable`; límite 5 °C, 0,1 por grado, recuperación 1; umbrales 60 `con_frio` —`chilled`, −1 DEX—, 180 `hipotermia` —`hypothermic`, −2 STR y DEX—, 360 `hipotermia_grave` —`freezing`, −4 STR y DEX, −2 CON—; muerte a los 480, `hypothermia`) y `calor` (`heat`, `Comfortable`; límite 30 °C, igual de rápido; umbrales `acalorado` —`overheated`, −1 DEX—, `golpe_de_calor` —`heatstroke`, −2 STR y CON—, `golpe_de_calor_grave` —`severe heatstroke`, −4 STR, −3 CON—; muerte a los 480, `heatstroke`), con `inicial` 0. `IDS_NECESIDADES` las incluye y el jugador las tiene.
- **CLIN-4**: El efecto `mojado` (`wet`, 30 min, −5 `abrigo`, perjudicial).
- **CLIN-5**: Ropa de abrigo, hecha de cuero (sastrería, con algo para cortar): el gorro de cuero (`gorro_cuero`, cabeza, abrigo 3), las botas de cuero (`botas_cuero`, pies, abrigo 2), los pantalones de cuero (`pantalones_cuero`, piernas, abrigo 4) y el abrigo de piel (`abrigo_piel`, torso, abrigo 10, armadura 1). El gorro y las botas se conocen al empezar; los pantalones y el abrigo, con la práctica (sastrería 1). La armadura de cuero abriga 2. Van en la categoría `ropa`.
- **CLIN-6**: El enano siente menos el frío (factor 0,5 de `frio`).

### Criterios de aceptación

- Los datos cargan; las recetas nuevas se pueden hacer con sus componentes y la ventana de crafteo las muestra.
- Al empezar la partida el jugador está cómodo (sin frío ni calor acumulados y con la sensación entre los dos límites) con cualquier semilla probada.
- Con el abrigo de piel, el gorro, los pantalones y las botas, el abrigo es 19.

---

## 7. Interfaz

Archivos: `src/store/store.ts`, `src/vistas/gamescreen/utils/describirClima.ts` (nuevo), `src/vistas/gamescreen/utils/describirNecesidades.ts`, `src/vistas/gamescreen/utils/sincronizarSidebar.ts`, `src/vistas/gamescreen/components/SideBarVC.tsx`, `src/vistas/gamescreen/utils/mensajesDelTiempo.ts` (nuevo), `src/vistas/gamescreen/GameScreenVC.tsx`, `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/utils/describirStat.ts`, `src/vistas/gamescreen/utils/describirPersonaje.ts`.

### Requisitos

- **CLII-1**: El sidebar muestra, en `climaJugador` (lo copia `sincronizarSidebar` cuando cambia):
  - la fecha (`Spring, day 15`), junto a la hora;
  - `Weather: Rain, 8 °C` (bajo tierra, `Weather: Underground, 12 °C`), con lo que hace el tiempo en el `title` (`You can see only 15 tiles. Fires go out. You get wet.`);
  - `Warmth: <estado> (feels N °C)`: el umbral de frío o calor en que está (`Chilled`, con `!` desde el segundo), o, sin umbral, `Cold` si la sensación está bajo el límite del frío, `Hot` sobre el del calor, o `Comfortable`. En el `title`, de dónde sale la sensación (`Air 6 °C, warmth -5, fire 0.`) y cuánto falta para el umbral siguiente o para morir, o que se está recuperando.
  Las temperaturas se redondean a enteros. Las necesidades de temperatura no se repiten en la lista de necesidades del sidebar.
- **CLII-2**: `mensajesDelTiempo` avisa en la consola con cada `cambioDelTiempo` (`It starts to rain.`, `A storm breaks out.`, `It starts to snow.`, `A blizzard sets in.`, `Fog rolls in.`, `Clouds gather.`, y al terminar: `The rain stops.`, `The storm passes.`, `It stops snowing.`, `The blizzard dies down.`, `The fog lifts.`, `The sky clears.`). `mensajesDeNecesidades` ya avisa al cruzar los umbrales de frío y calor.
- **CLII-3**: `describirItem` dice el abrigo de la ropa (`Warmth +3.`); `describirStat` nombra el stat (`Warmth`), y la pantalla del personaje lo muestra entre los otros stats con lo que hace.

### Criterios de aceptación

- Con el jugador en la pradera, despejado, el sidebar dice `Spring, day 15`, `Weather: Clear, 15 °C` y `Warmth: Comfortable (feels 15 °C)`; bajo tierra, `Weather: Underground, 12 °C`.
- Con el jugador `chilled`, `Warmth: Chilled (...)`; `hypothermic`, `Warmth: ! Hypothermic (...)`; el `title` dice cuánto falta.
- La consola dice `It starts to rain.` cuando empieza a llover donde está el jugador.
- La descripción del gorro dice `Warmth +3.`; la pantalla del personaje muestra `Warmth`.

### Fuera de alcance

La duración del día según la estación; la luna; techos y refugios construidos (llegan con los techos); que la lluvia apague fogatas, braseros y luces; terrenos que cambian con la estación (lagos helados, nieve que se acumula, barro después de la lluvia); que la lluvia llene recipientes; el viento; los rayos; que los NPC sientan la temperatura o se refugien; que el calor dé más sed; comidas y bebidas calientes; capas de ropa (una prenda por ranura) y ropa mojada que pesa más; la temperatura en el mapa del mundo (33); el hechizo Calor interior (37).

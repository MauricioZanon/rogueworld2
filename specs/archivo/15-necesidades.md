# Especificación: necesidades (hambre, sed y cansancio)

Punto 15 de la hoja de ruta (`hoja-de-ruta.md`). El jugador tiene hambre, sed y sueño: crecen con el reloj, aplican efectos cada vez peores al cruzar sus umbrales y, si se dejan llegar al extremo, matan. Se come y se bebe (actividades cortas), se bebe del agua del mundo y se duerme (una actividad larga en la que no se ve venir a nadie).

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos de las necesidades | Hecho | — |
| 2 | Necesidades en el actor | Hecho | 1 |
| 3 | Comer y beber | Hecho | 2 |
| 4 | Dormir | Hecho | 2 |
| 5 | Interfaz y contenido | Hecho | 3, 4 |

### Decisiones de diseño (diciembre 2026)

- **Escala del tiempo** (la decisión pendiente de la hoja de ruta): se mantiene una acción ≈ 1 segundo de juego y el día de 24 horas, con necesidades de ritmo realista, como en CDDA. Hambre a las 6 h de juego, sed a las 4 h, cansancio a las 16 h despierto; dormir lleva unas 5 h bajo techo y 7 al aire libre. El tiempo pasa rápido sobre todo con las actividades largas (descansar, dormir y, más adelante, craftear): caminando, comer importa poco. Comer lleva de 5 s (una baya) a 1 min (el pan); beber, 10 s.
- **Una necesidad es una carencia que crece con el reloj**: el estado es cuánto le falta al actor de cada una (`actor.carencias`, en minutos de juego: 1 por minuto despierto). Comer, beber y dormir la bajan, sin bajar de 0. Como la regeneración y los efectos, depende del tiempo y no de los turnos (el `EventManager` la avanza con el costo de cada acción, y un actor dormido por la simulación se pone al día al despertar).
- **Datos, no código**: las necesidades están en `necesidades.json` (como los efectos y las skills: no son definiciones), con sus umbrales, el efecto de cada uno (en `efectos.json`, permanentes: los quita la necesidad) y lo que dice la consola. Un actor tiene las de su campo `necesidades` (el jugador, las tres; los monstruos, ninguna todavía). Lo que alivia un item es un dato de su `usoComp` (`alivia: { "hambre": 300 }`), por id de necesidad.
- **El extremo mata**: los umbrales aplican efectos cada vez peores (stats más bajos) y, después de un tiempo en el último (`muerte.en`: 24 h de inanición, 12 h de deshidratación o de agotamiento), el actor muere (`muerte` con la causa: `starvation`, `dehydration`, `exhaustion`). No hay daño periódico.
- **Comer y beber son actividades cortas** (las del punto 6): un item con `usoComp.tiempo` (segundos) se come o se bebe en una actividad que se interrumpe y se retoma como descansar, y que con un enemigo a la vista no se puede empezar. Se gasta al terminar. Los items sin `tiempo` (pociones, antídoto, hierba) siguen costando un turno: se usan en combate. La IA no come: solo usa los de un turno.
- **Beber del agua**: los terrenos con el flag `AGUA` se beben estando encima o al lado: una actividad que baja la sed hasta 0. Es la acción por defecto del clic en el agua profunda (en la poco profunda, caminar) y está en el menú contextual; el comando `beber` (`q`) bebe del agua de al lado.
- **Dormir no deja ver**: dormido, el jugador no ve venir a nadie. La pantalla muestra solo lo recordado y la actividad no la interrumpe un enemigo a la vista: lo despiertan recibir daño, un grito de aviso que llega hasta él o, con un enemigo a 6 tiles o menos, una chance por turno igual a su `WIS` en %. Dormir al aire libre (en la superficie) descansa un 25 % menos. Se duerme con cansancio de 8 h o más, hasta descansar del todo. Los NPC siguen viendo al jugador dormido (su FOV se calcula igual).
- **Cruzar un umbral interrumpe**: una actividad (descansar, dormir, comer) se pausa cuando una necesidad del actor empeora de umbral (`you are hungry`), como cuando aparece un enemigo. Seguir un camino no.
- **Guardar y cargar conserva** las carencias y la actividad de comer, beber o dormir a medias (con el item o el agua que estaba usando).

### Por qué este orden

1. **Los datos**: necesidades, umbrales, efectos y lo que alivia cada item, validados al cargar.
2. **El mecanismo** sobre el actor: crecer con el reloj, los umbrales, la muerte, guardar.
3. **Comer y beber**: las actividades que las bajan, con items y con el agua.
4. **Dormir**: la actividad larga, que necesita el mecanismo y cambia lo que se ve.
5. **La interfaz y el contenido**: el sidebar, la consola, los comandos y la comida y el agua del mundo.

---

## 1. Datos de las necesidades

### Problema

Archivos: `src/datos/necesidades.json` (nuevo), `src/datos/esquemas/necesidades.ts` (nuevo), `src/datos/cargarNecesidades.ts` (nuevo), `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/datos/efectos.json`, `src/types/types.ts`.

No hay dónde definir una necesidad ni cuánto alivia una comida: el pan solo cura despacio.

### Requisitos

- **NECD-1**: Las necesidades están en `src/datos/necesidades.json` (o en archivos de `necesidades/`), un array; no son definiciones (no heredan ni tienen `tipo`). Cada una tiene `id`, `nombre` (`hunger`), `normal` (lo que muestra el sidebar sin umbral: `Not hungry`), `alivio` (la consola al volver a la normalidad: `You are no longer hungry.`), `porMinuto` (cuánto crece por minuto despierto, > 0), `porMinutoDurmiendo` (por minuto dormido; negativo baja: el cansancio), `inicial` (con cuánto empieza un actor, ≥ 0), `umbrales` (uno o más `{ desde, efecto, aviso }`: `desde` en minutos, > 0 y creciente; `efecto` un id de `efectos.json`; `aviso` la frase de la consola al cruzarlo) y `muerte` (`{ en, causa }`: `en` mayor que el último `desde`). Esquemas estrictos.
- **NECD-2**: Los efectos de los umbrales tienen que existir y ser permanentes (sin `duracion`); un actor con `necesidades` solo puede nombrar necesidades existentes; las claves de `usoComp.alivia` también. Los errores nombran archivo, id y campo (`necesidades.json: hambre: umbrales.1.efecto: no existe el efecto: ...`).
- **NECD-3**: `usoComp` acepta `alivia` (`{ <necesidad>: minutos > 0 }`) y `tiempo` (segundos > 0: se usa en una actividad). `alivia` cuenta como algo que hace (un item que solo alimenta es válido).
- **NECD-4**: Flag `AGUA` (se puede beber) en `agua_poco_profunda` y `agua_profunda`.
- **NECD-5**: `IDS_NECESIDADES` (`hambre`, `sed`, `cansancio`) son las que usa el código; un test verifica que existan.
- **NECD-6**: `npm run esquemas` genera `necesidades.schema.json`, asociado en `.vscode/settings.json`.

### Criterios de aceptación

- `necesidades.json` carga con `hambre`, `sed` y `cansancio`, cada una con tres umbrales.
- Una necesidad con umbrales desordenados, con `muerte.en` menor que el último umbral, con un efecto que no existe o que tiene `duracion`, o con un campo desconocido no carga, y el error nombra archivo, id y campo.
- Un actor con `necesidades: ["hambre", "no_existe"]` y un item con `alivia: { "no_existe": 10 }` no cargan.
- Un item con `usoComp: { verbo: 'comer', alivia: { hambre: 60 } }` carga.

---

## 2. Necesidades en el actor

### Requisitos

- **NECA-1**: Un actor con `necesidades` tiene `carencias` (por id, en minutos de juego), que `crearEntidad` llena con el `inicial` de cada una. `Necesidades.carencia(actor, id)` la lee (sin la necesidad, `undefined`).
- **NECA-2**: `Necesidades.avanzar(actor, milisegundos)` suma `porMinuto` (o `porMinutoDurmiendo` si duerme, ver Dormir; al aire libre la recuperación del cansancio rinde `EFICACIA_AL_AIRE_LIBRE`, 0,75) por los minutos que pasan, sin bajar de 0. La llama el `EventManager` al reprogramar (después de la regeneración y los efectos) y al poner al día a un actor que despierta.
- **NECA-3**: El umbral de una necesidad es el último cuyo `desde` alcanza la carencia. Al cambiar, quita el efecto del anterior y aplica el del nuevo (`Efectos.aplicar`/`quitar`, fuente de sus modificadores) y emite `necesidad` (`actor`, `necesidad`, `umbral`: el nuevo o `null`, `empeoro`).
- **NECA-4**: Con la carencia en `muerte.en` o más, el actor muere (`Morir`) y se emite `muerte` con `causa` (`starvation`); el `EventManager` no lo vuelve a poner en la cola.
- **NECA-5**: `Necesidades.aliviar(actor, id, minutos)` baja la carencia (sin bajar de 0) y actualiza el umbral.
- **NECA-6**: `serializar` guarda `carencias`; `deserializar` las restaura sin volver a aplicar los efectos (ya están en `efectos`) y lanza un error si una necesidad ya no existe.

### Criterios de aceptación

- El jugador empieza con hambre 180, sed 120, cansancio 360; un goblin no tiene carencias.
- Después de 3 h de juego (por `avanzar`), el jugador tiene hambre (efecto `hambriento`) y `necesidad` se emitió con `empeoro`; los modificadores del umbral se ven en `Stats`.
- Pasar de `hambriento` a `muy_hambriento` quita el primero y aplica el segundo.
- Con la sed a un minuto de `muerte.en`, dos minutos más lo matan con causa `dehydration` y sale de la cola.
- Aliviar la sed por debajo del primer umbral quita su efecto y emite `necesidad` sin umbral.
- Un actor dormido por la simulación tiene hambre al despertar si pasó el tiempo suficiente.
- Guardar y cargar conserva las carencias y los efectos de los umbrales, sin duplicar modificadores.

---

## 3. Comer y beber

### Requisitos

- **COM-1**: `motivoParaNoUsar` también considera lo que alivia: un item que solo alivia necesidades que el objetivo no tiene o que tiene en 0 no se puede usar (`It wouldn't do anything: you aren't hungry.`). `Acciones.usar` aplica `alivia` (`Necesidades.aliviar`) y sigue siendo instantánea.
- **COM-2**: Actividades `comer` y `beber` con un item (`actividad.item`, su `idInstancia`): duran su `usoComp.tiempo`, se interrumpen y se retoman como las demás; al terminar usan una unidad del item (`usar`, con su evento). No se pueden empezar ni retomar si el item ya no está en el inventario o no se puede usar.
- **COM-3**: `beber` con agua (`actividad.origen`, la posición de un tile con `AGUA` en el que está el actor o al lado): cada paso alivia `SED_POR_SEGUNDO` (10) minutos de sed por segundo de juego; termina con la sed en 0. Motivos: `You don't get thirsty.`, `You aren't thirsty.`, `The water is too far away.`
- **COM-4**: `accionesPosibles` incluye `beber` (`Drink the water`) en el tile del actor si tiene `AGUA` (después de descansar) y en uno adyacente con `AGUA` (después de caminar); no consume el turno (`ACCIONES_SIN_TURNO`).
- **COM-5**: Una actividad se pausa si una necesidad del actor empeora de umbral (motivo: `you are hungry`, con el nombre del efecto).
- **COM-6**: La IA no usa items con `tiempo` (`valorCurativo` 0).

### Criterios de aceptación

- Empezar a comer el pan no consume el turno ni el pan; después de 60 s de juego el pan se gastó, el hambre bajó 300 y se emitió `usar`.
- Comer el pan con un goblin a la vista no se puede (`There are enemies in sight.`); si aparece a la mitad, se pausa y al retomar termina con el tiempo que faltaba.
- Soltar el pan con la actividad pausada impide retomarla (`You aren't carrying it.`).
- Beber del agua poco profunda de al lado baja la sed a 0 y termina; sin sed no se puede.
- Con la sed a 1 minuto del umbral, descansar 1 h se pausa con `you are thirsty`.
- Guardar y cargar a mitad de comer conserva el item y el progreso.

---

## 4. Dormir

### Requisitos

- **DOR-1**: Actividad `dormir` (sin duración): requiere la necesidad `cansancio` (`You don't need to sleep.`) y una carencia de `CANSANCIO_PARA_DORMIR` (480) o más (`You aren't tired enough to sleep.`); termina con el cansancio en 0. El progreso es el tiempo dormido contra el estimado.
- **DOR-2**: Mientras duerme (`duerme(actor)`), las necesidades avanzan con `porMinutoDurmiendo` (el cansancio, −3; hambre y sed, la mitad), y en la superficie (`cz` 0) la recuperación del cansancio rinde 0,75.
- **DOR-3**: Un enemigo a la vista no lo interrumpe; recibir daño sí. En cada paso, con un enemigo activo a `DISTANCIA_PARA_DESPERTAR` (6) tiles o menos en su nivel, se despierta con una chance de `WIS` % (`RNG`): se pausa con `something woke you up`. Un grito de aviso (`avisar`) a cuyo radio llega lo despierta (`a shout woke you up`).
- **DOR-4**: Dormir avanza `ACELERACION_AL_DORMIR` (10) veces los pasos por frame de las demás actividades (con el mismo tope de tiempo real).
- **DOR-5**: Mientras el jugador duerme, la pantalla muestra lo visible como recordado (sin actores), y el tooltip y mirar describen solo lo recordado.

### Criterios de aceptación

- Con cansancio 300 no se puede dormir; con 960, dormir bajo tierra termina en ≈ 320 min con el cansancio en 0, y en la superficie tarda un tercio más.
- Durmiendo 6 h, el hambre sube 180 (la mitad).
- Un goblin que entra en la vista no lo despierta; uno a 3 tiles lo despierta con `WIS` 100 y nunca con `WIS` 0 (stats fijados con modificadores).
- Un goblin que grita a 5 tiles lo despierta.
- Recibir un golpe lo despierta.
- `queSeVe` de un tile visible con el jugador dormido es `recordado`.

---

## 5. Interfaz y contenido

### Requisitos

- **NECI-1**: El sidebar muestra las tres necesidades del jugador, cada una con su estado en texto (`Not hungry`, `Hungry`, `Very hungry`, `Starving`), una marca `!` en los dos últimos umbrales y un color por nivel; el `title` tiene la descripción del efecto y, en el último umbral, cuánto falta para morir (`You will die of starvation in about 20 h.`). Los efectos de las necesidades no se repiten en la lista de efectos.
- **NECI-2**: La consola avisa al cruzar un umbral hacia arriba (su `aviso`) y al volver a la normalidad (`alivio`); los mensajes genéricos de los efectos de las necesidades no se muestran.
- **NECI-3**: Comandos `dormir` (`Z`, `Sleep`, en la barra, deshabilitado con el motivo) y `beber` (`q`, `Drink water`: el agua del tile o de al lado; sin agua, `There's no water nearby.`).
- **NECI-4**: En el inventario, comer o beber un item con `tiempo` empieza la actividad (no consume el turno); su motivo incluye el de la actividad. `describirItem` dice cuánto alivia y cuánto tarda (`Satisfies about 5 h of hunger.`, `Takes 1 min to eat.`).
- **NECI-5**: Las actividades de comer y beber no repiten `You finish eating.` (ya está el mensaje de `usar`).
- **NECI-6**: Contenido: el pan alivia 300 min de hambre (60 s), la baya 15 de hambre y 5 de sed (5 s), un item nuevo, el frasco de agua (`frasco_agua`, `flask of water`, apilable, beber, 240 de sed, 10 s); el jugador sigue empezando con un pan (el claro inicial tiene agua al lado); el frasco y las bayas aparecen en el dungeon.

### Criterios de aceptación

- El sidebar dice `Hungry` con el jugador hambriento y no muestra `hungry` en los efectos.
- Cruzar el umbral de la sed deja su aviso en la consola; beber hasta 0 deja `You are no longer thirsty.`
- `Z` con poco cansancio dice el motivo en la consola; el botón de la barra está deshabilitado con él.
- `q` al lado del agua empieza a beber; lejos, `There's no water nearby.`
- En el inventario, comer el pan muestra la actividad en el panel y no deja el mensaje de terminar.

### Fuera de alcance

Comida en mal estado, cocinar y nutrientes (19, 21); llenar recipientes (24); que los monstruos y la fauna tengan necesidades (18); ríos y lagos en el mundo (29); spawns nocturnos (18); camas, techos y refugios que mejoren el sueño (23); que el hambre o el cansancio cambien la regeneración (no es un stat); la temperatura (31); las razas que cambian el ritmo de las necesidades (26).

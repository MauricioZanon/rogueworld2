# Especificación: acciones de varios turnos

Punto 6 de la hoja de ruta (`../hoja-de-ruta.md`). Acciones que duran mucho (descansar y, más adelante, dormir, craftear, leer, talar) y que el jugador hace sin pulsar una tecla por turno: el jugador queda ocupado, el resto del mundo sigue y **se ve pasar a velocidad acelerada**, sin saltar al final. Se interrumpen como el camino del clic y se pueden retomar sin perder el progreso.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Actividades en la lógica | Hecho | — |
| 2 | Descansar | Hecho | 1 |
| 3 | Ver pasar el tiempo | Hecho | 1 |
| 4 | Interfaz de las actividades | Hecho | 2, 3 |

### Decisiones de diseño (diciembre 2026)

- **Una actividad es una sucesión de turnos normales**, no un cálculo de golpe. Cada paso es una acción del jugador que cuesta lo de siempre (≈ 1 segundo) y entre paso y paso actúa el resto del mundo, como con el camino del clic. Así la interrupción es exacta (el goblin se ve en el turno en que aparece), descansar media hora deja el mundo igual que esperar 1800 turnos a mano, y el reloj, la regeneración y los efectos no necesitan nada nuevo.
- **Se ve acelerado, no salta al final**: el game loop hace varios pasos del jugador por frame y dibuja cada frame, así que los actores se mueven y el reloj corre en pantalla. Cuántos pasos por frame es una opción (la velocidad), con un tope de tiempo real por frame para que la pantalla no se trabe en una máquina lenta o con muchos actores. La velocidad no cambia el resultado, solo cuántos pasos entran en cada frame.
- **Se interrumpe como el camino**: un enemigo nuevo a la vista o perder vida (la misma vigilancia de `PlayerAI`, que pasa a un módulo compartido). Cualquier otra acción del jugador también la detiene. Detenida, **no se pierde**: queda pausada con su progreso hasta que el jugador la retoma, empieza otra o la descarta.
- **El estado es del actor** (`actor.actividad`) y se serializa. Las actividades se definen en código (`entidades/actividades/`), no en JSON: son comportamiento (qué hace cada paso, cuándo termina, cómo se mide el progreso). Los datos que las parametrizan (el tiempo de una receta) llegan con su sistema.
- **Escala del tiempo** (decisión pendiente de la hoja de ruta, en lo que toca a este punto): una acción sigue siendo ≈ 1 segundo de juego. Con el mundo de hoy (37 actores en la cola) simular un segundo de juego cuesta ≈ 2 ms, así que una hora de juego son ≈ 7 s de cálculo: a velocidad normal, descansar una hora tarda unos 12 s. Hacer más rápido lo muy largo (dormir 8 horas) es el punto 7 (simulación por cercanía), no este. Cuánto dura dormir se decide en el 15.
- **Solo el jugador**: la IA no usa actividades todavía.

### Por qué este orden

1. **El mecanismo** primero: estado, pasos, interrupción, pausa, guardado.
2. **Descansar**, la única actividad que tiene sentido con lo que existe hoy (la regeneración); sirve de ejemplo para las que vienen.
3. **El ritmo**: cuántos pasos por frame, para que se vea pasar el tiempo.
4. **La interfaz** al final: la barra de progreso, los botones, los mensajes.

---

## 1. Actividades en la lógica

### Problema

Archivos: `src/utils/event-manager/eventManager.ts`, `src/entidades/AI-states/PlayerAI.ts`, `src/entidades/componentes/MovimientoComp.ts`, `src/entidades/serializacion.ts`.

Hoy una acción cuesta ≈ 1 segundo y no hay forma de hacer algo que dure minutos u horas sin pulsar una tecla por turno. El camino del clic ya muestra cómo hacer que el jugador actúe solo y se detenga si pasa algo; las actividades lo generalizan.

### Requisitos

- **ACT-1**: Una actividad en curso o pausada es estado del actor (`actor.actividad`): `{ id, transcurrido, duracion?, pausa? }`, con `transcurrido` y `duracion` en milisegundos de juego (sin `duracion`, termina por una condición propia) y `pausa` el motivo por el que está detenida, en una frase corta para el jugador (`ves un goblin`); sin `pausa`, está en curso. Un actor tiene como mucho una.
- **ACT-2**: Cada actividad tiene una definición en código (`Actividades.obtener(id)`, que lanza `Actividad desconocida: <id>`) con su verbo (`descansar`), su gerundio (`Descansando`), los motivos propios para no poder hacerla, cuándo terminó, su progreso y, opcional, qué hace en cada paso.
- **ACT-3**: `Actividades.motivoParaEmpezar(actor, id, opciones)` dice por qué no se puede empezar (`Hay enemigos a la vista.`, o un motivo propio de la actividad), o nada. `Actividades.empezar(actor, id, opciones)` la empieza si se puede (reemplaza la que hubiera, en curso o pausada, y descarta el camino del clic) y devuelve si la empezó. Empezar no consume el turno: los pasos los da el `EventManager`.
- **ACT-4**: `Actividades.continuar(actor)` es un paso. Sin una actividad en curso, devuelve `false`. Si la actividad ya terminó, la termina (ACT-6) y devuelve `false`. Si desde el paso anterior apareció un enemigo a la vista o el actor perdió vida, la pausa con el motivo (`ves un goblin`, el enemigo nuevo más cercano; o `pierdes vida`), emite `actividadInterrumpida` y devuelve `false`. Si no, hace el paso de la actividad y devuelve `true` (consumió el turno). En el primer paso después de empezar o de retomar solo toma lo que ve, como el camino.
- **ACT-5**: El `EventManager`, al reprogramar a un actor, avanza su actividad en curso con el costo de la acción (`transcurrido`), después de la regeneración y los efectos (que pueden matarlo: entonces no).
- **ACT-6**: Una actividad termina cuando `transcurrido` llega a `duracion` o se cumple su condición propia. Al terminar se quita del actor y se emite `actividadTerminada`.
- **ACT-7**: `Actividades.detener(actor)` pausa la actividad en curso con el motivo `la detuviste` y emite `actividadInterrumpida` (`porElJugador: true`); devuelve si había una en curso. `EventManager.accionDelJugador` la detiene antes de hacer la acción del jugador, como hoy descarta el camino.
- **ACT-8**: `Actividades.motivoParaRetomar(actor)` dice por qué no se puede retomar (`No hay nada que retomar.` si no hay una pausada, o los motivos de empezar); `Actividades.retomar(actor)` la vuelve a poner en curso con el progreso que tenía. `Actividades.descartar(actor)` quita la pausada sin emitir nada.
- **ACT-9**: La vigilancia (enemigos a la vista y salud, comparados con el paso anterior; solo los enemigos, no los neutrales) se comparte con el camino del clic, que se comporta igual que hoy.
- **ACT-10**: `serializar` guarda la actividad (id, transcurrido, duración y pausa; no la vigilancia) y `deserializar` la restaura. Una actividad que ya no existe es un error que nombra el actor y la actividad.

### Criterios de aceptación

- Empezar una actividad con un enemigo a la vista no se puede: el motivo es `Hay enemigos a la vista.` y el actor no tiene actividad.
- Empezarla descarta el camino del clic y reemplaza la que hubiera.
- Con la cola de turnos: el jugador con una actividad de 10 segundos da pasos solo (sin input) hasta terminarla; entre paso y paso actúan los demás; al terminar se emite `actividadTerminada` y es su turno otra vez, sin actividad.
- Un goblin que entra a la vista mientras el jugador descansa la pausa con `ves un goblin` y emite `actividadInterrumpida` con el goblin; el jugador no pierde el turno.
- Un goblin que entra a la vista en un tile que el jugador no ve no la interrumpe.
- Perder vida (veneno) la pausa con `pierdes vida`.
- Retomarla después conserva el tiempo transcurrido; una actividad de 10 segundos interrumpida a los 4 termina 6 segundos después de retomarla.
- Una acción del jugador (`accionDelJugador`) detiene la actividad en curso con `la detuviste`, emite `actividadInterrumpida` con `porElJugador`, y hace la acción.
- `motivoParaRetomar` sin actividad pausada: `No hay nada que retomar.`; `descartar` la quita.
- `serializar` y `deserializar` conservan la actividad; con un id que no existe, el error nombra la actividad.
- El camino del clic se sigue interrumpiendo igual (los tests de `PlayerAI` siguen pasando).

### Diseño propuesto

- `src/entidades/vigilancia.ts`: `observar(actor)` (`{ enemigosVisibles, salud }`), `buscarInterrupcion(actor, anterior, actual)` (el enemigo nuevo más cercano, o `{}` si perdió vida, o `null`) y `enemigosVisibles(actor)`. `PlayerAI` y `Actividades` lo usan.
- `src/entidades/actividades/Actividades.ts`: el registro y las operaciones, sin importar `Acciones` ni el `EventManager` (que lo importa a él). `descansar.ts`, la definición de la especificación 2.
- `Entidad` y `Actor` tienen `actividad?: Actividad`. La vigilancia de la actividad va en el mismo objeto (`vigilancia?`), y `serializar` no la guarda.
- Eventos nuevos: `actividadTerminada: { actor, actividad }` y `actividadInterrumpida: { actor, actividad, motivo, enemigo?, porElJugador? }`, con `actividad` la definición.

---

## 2. Descansar

### Problema

La regeneración (0.1 de vida por minuto para el jugador) solo sirve si el jugador espera turno por turno. Descansar es la primera actividad, y la única que tiene sentido con los sistemas de hoy.

### Requisitos

- **DESC-1**: `descansar` no hace nada en cada paso (el tiempo pasa: regenera y avanzan los efectos). Con `duracion`, termina cuando pasa ese tiempo; sin ella (descansar hasta curarse), cuando la salud llega a la `saludMaxima` efectiva.
- **DESC-2**: Sin `duracion` no se puede empezar ni retomar si el actor no está herido (`No estás herido.`) o si no se cura con el tiempo (`No te curas descansando.`: sin salud o sin `regeneracion`). Con `duracion`, solo los motivos generales.
- **DESC-3**: El progreso: con `duracion`, la fracción del tiempo (`{ tipo: 'tiempo', transcurrido, total }`); sin ella, la de la salud (`{ tipo: 'vida', actual, maxima }`).
- **DESC-4**: `accionesPosibles` en el tile del propio actor tiene `descansar` (`Descansar hasta curarte`, con los motivos de DESC-2), después de `esperar`: el clic sobre uno mismo sigue siendo esperar. `ejecutarAccion` la empieza, y como caminar, no consume el turno.
- **DESC-5**: Las duraciones que ofrece la interfaz (`DURACIONES_DE_DESCANSO`): 5 minutos, 30 minutos y 1 hora.

### Criterios de aceptación

- El jugador herido descansa hasta curarse: con la cola de turnos, al terminar tiene la salud máxima, la hora avanzó lo que tarda en regenerar esa vida y se emitió `actividadTerminada`.
- Descansar 5 minutos: termina cuando pasan 5 minutos de juego (la hora avanzó 5 minutos, con el error de un paso), aunque no esté herido.
- `motivoParaEmpezar` sin duración: `No estás herido.` con la salud llena; `No te curas descansando.` en un actor sin regeneración; con duración y la salud llena, ninguno.
- El progreso de descansar hasta curarse con 25 de 50 de vida es 0.5; el de descansar 10 minutos después de 3, 0.3.
- `accionesPosibles` en el tile del jugador herido: `descansar` disponible, después de `esperar`; con la salud llena, bloqueada con `No estás herido.`. `accionPorDefecto` sigue siendo esperar.

---

## 3. Ver pasar el tiempo

### Problema

Archivos: `src/utils/event-manager/eventManager.ts`, `src/vistas/gamescreen/utils/avanzarElJuego.ts`, `src/utils/opciones/Opciones.ts`.

Si la actividad se resolviera en una llamada, la pantalla saltaría al final; si diera un paso por frame (como el camino), una hora de juego tardaría 4 minutos. Hay que dar varios pasos por frame, y que el jugador vea lo que pasa alrededor.

### Requisitos

- **RIT-1**: `EventManager.avanzar({ pasosDeActividad, presupuestoMs })`: con una actividad en curso, el jugador da hasta `pasosDeActividad` pasos por llamada, y deja de darlos si la llamada ya lleva `presupuestoMs` milisegundos de tiempo real (siempre da al menos uno). Entre paso y paso actúan los demás. Sin actividad, como hoy: un paso del camino por llamada. Sin opciones, 20 pasos y sin tope de tiempo.
- **RIT-2**: Si la actividad se interrumpe, la llamada termina ahí: el jugador ve el momento en que apareció el enemigo.
- **RIT-3**: `MAX_ACCIONES_POR_AVANZAR` cuenta las acciones de los demás desde el último paso del jugador: sigue cortando si no hay jugador en la cola, sin limitar a las actividades.
- **RIT-4**: La velocidad de las actividades es una opción (`lenta`, `normal`, `rapida`: 4, 20 y 100 pasos por frame, o sea, a 15 frames por segundo, 1, 5 y hasta 25 minutos de juego por segundo), `normal` por defecto. Se guarda con las opciones de la pantalla (`Opciones.velocidadDeActividades`, `Opciones.cambiarVelocidadDeActividades`, que lanza un error con una que no existe), con lo guardado inválido ignorado con un aviso, como el tamaño del texto.
- **RIT-5**: `avanzarElJuego` pasa a `EventManager.avanzar` los pasos de la velocidad elegida y un presupuesto de 40 ms por frame (`PRESUPUESTO_POR_FRAME_MS`).
- **RIT-6**: La velocidad no cambia el resultado: con la misma semilla, descansar a velocidad lenta y rápida deja el mundo igual (la hora y la posición de cada actor).

### Criterios de aceptación

- Con una actividad en curso, una llamada a `avanzar({ pasosDeActividad: 5 })` da 5 pasos del jugador y deja que los demás actúen entre ellos.
- Con un presupuesto de 0 ms (el reloj mockeado), da un solo paso por llamada.
- Con 30 actores en la cola y 20 pasos, una llamada da los 20 pasos (no la corta `MAX_ACCIONES_POR_AVANZAR`); sin jugador en la cola, sigue cortando.
- Un goblin que aparece en el tercer paso: la llamada termina ahí, aunque quedaran pasos.
- Con la misma semilla y el mundo inicial, descansar 5 minutos con 1 paso por llamada y con 100 deja la misma hora y los actores en las mismas posiciones.
- `Opciones`: la velocidad por defecto es `normal`; cambiarla la guarda y se carga otra vez; una guardada que no existe se ignora con un aviso; `cambiarVelocidadDeActividades('turbo')` lanza un error.

---

## 4. Interfaz de las actividades

### Problema

Archivos: `src/vistas/gamescreen/` (sidebar, barra de acciones, comandos, teclas, ventanas, mensajes), `src/store/store.ts`.

El jugador tiene que poder empezar a descansar con el mouse y con el teclado, ver el progreso, detenerse cuando quiera, saber por qué se detuvo y retomar.

### Requisitos

- **ACTI-1**: Mientras el jugador tiene una actividad, el sidebar muestra un panel con su nombre (`Descansando` en curso; `Descansar` pausada, con el motivo: `Pausada: ves un goblin.`), una barra de progreso (con el porcentaje también en texto y `role="progressbar"`) y el detalle (`12 min de 30 min`, `Vida 30 / 50`). En curso, un botón `Detener (Esc)`; pausada, `Retomar (r)` (deshabilitado con el motivo, visible y en el `title`, si no se puede) y `Descartar`.
- **ACTI-2**: `sincronizarSidebar` copia la actividad al store (`actividadJugador`, o `null`) solo si cambió; el porcentaje va redondeado a un entero, así el panel no se re-renderiza en cada paso.
- **ACTI-3**: Comandos nuevos (en la ayuda y en las opciones, como todos): `descansar` (`z`, grupo Acciones) abre la ventana Descansar; `retomar` (`r`) retoma la actividad pausada o dice en la consola por qué no se puede. La barra de acciones tiene `Descansar` después de `Esperar`, deshabilitado con el motivo general (`Hay enemigos a la vista.`) o con la partida terminada.
- **ACTI-4**: La ventana Descansar es una lista (`ListaDeOpciones`): `Hasta curarte` (con su motivo si no se puede), `5 minutos`, `30 minutos` y `1 hora`. Elegir una cierra la ventana y empieza a descansar, si es el turno del jugador.
- **ACTI-5**: Con una actividad en curso, Escape la detiene (en lugar de preguntar si abandonar la partida); cualquier otra acción del jugador también (ACT-7). Con una ventana abierta el juego está en pausa, y la actividad también.
- **ACTI-6**: La consola avisa: `Terminas de descansar.`, `Dejas de descansar: ves un goblin.`, `Dejas de descansar: pierdes vida.` y, si la detuvo el jugador, `Dejas de descansar.` Solo las del jugador.

### Criterios de aceptación

- Con el jugador descansando 30 minutos después de 12, `sincronizarSidebar` deja en el store `Descansando`, 40 % y `12 min de 30 min`, y el panel muestra la barra con `aria-valuenow` 40 y el botón Detener. Dos llamadas sin cambios no vuelven a escribir el store.
- Pausada por un goblin: el panel muestra `Pausada: ves un goblin.` y Retomar; con el goblin todavía a la vista, Retomar está deshabilitado con `Hay enemigos a la vista.`; Descartar quita el panel.
- Pulsar `z` abre la ventana Descansar; elegir `5 minutos` la cierra y el jugador queda descansando. Con la salud llena, `Hasta curarte` está deshabilitado con `No estás herido.`
- La barra tiene `Descansar (z)`; con un enemigo a la vista, deshabilitado con el motivo.
- Escape con una actividad en curso la detiene y no abre la pregunta de abandonar; sin actividad, la abre como siempre.
- `r` retoma la pausada; sin nada que retomar, la consola dice `No hay nada que retomar.`
- Los mensajes de la consola de ACTI-6, y nada por la actividad de otro actor.
- La ventana de opciones muestra la velocidad de las actividades y la cambia con sus botones (y con `[` / `]`).

### Fuera de alcance

Dormir (con su efecto sobre el cansancio, punto 15) y las demás actividades (craftear, leer, talar: llegan con sus sistemas); actividades de la IA; que descansar regenere más rápido que estar despierto; confirmar antes de descansar en un lugar peligroso; acelerar con la simulación por cercanía (punto 7).

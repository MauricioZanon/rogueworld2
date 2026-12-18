# Especificación: simulación por cercanía

Punto 7 de la hoja de ruta (`../hoja-de-ruta.md`). Solo actúan los actores cercanos al jugador; los lejanos quedan congelados y, al volver a estar cerca, se ponen al día de forma barata. También se decide qué pasa con los chunks lejanos en memoria.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Actores activos y dormidos | Hecho | — |
| 2 | Ponerse al día al despertar | Hecho | 1 |

### Mediciones (diciembre 2026, en jest)

| Medición | Antes | Después |
|---|---|---|
| Descansar 1 hora en el mundo inicial, con el jugador en la superficie (37 actores en la cola) | 7,8 s | 43 ms (solo el jugador en la cola) |
| Chunks generados al empezar una partida | 34 | 34 |
| Memoria de un chunk | ≈ 176 KB | ≈ 176 KB (no cambia: ver Decisiones) |

Todos los NPC del mundo inicial están en el nivel 1 (cueva, dungeon y cripta), pero antes actuaban aunque el jugador estuviera en la superficie: casi todo el costo de una hora de descanso era de actores que nadie podía ver.

### Decisiones de diseño (diciembre 2026)

- **Congelados, no simulados a grandes rasgos**: un actor dormido no camina, no pelea y no cambia de estado. Solo se pone al día en lo que depende del reloj: la regeneración y los efectos (un veneno sigue haciendo daño). Simular "a grandes rasgos" (un goblin que deambula aparece unos tiles más allá) no cambia nada que el jugador pueda notar a más de 50 tiles. Cuando existan las necesidades (15) o los NPC con horarios (32), su puesta al día se agrega en el mismo lugar.
- **El radio se mide en chunks**: un actor está cerca si su chunk está en el nivel del jugador y a `RADIO_DE_SIMULACION` (2) chunks o menos del chunk del jugador (distancia de Chebyshev). Así la cola solo cambia cuando el jugador cambia de chunk, y no hace falta mirar a todos los actores en cada paso. Con 2 chunks, un dormido está siempre a más de 50 tiles: fuera de la pantalla (25 tiles a cada lado del jugador) y de la visión del jugador (19).
- **Solo el nivel del jugador**: la IA no usa escaleras, así que lo que pasa en otro nivel no puede llegar al jugador.
- **Sin histéresis**: si el jugador va y viene por el borde de un chunk, los actores de una franja de chunks se duermen y se despiertan cada vez. Es barato (sacar e insertar en la cola, y una puesta al día) y no se ve (están a más de 50 tiles), así que no hace falta un radio para dormir y otro para despertar.
- **Los dormidos se guardan por chunk** en el `EventManager`: despertar a los de los chunks cercanos no recorre a los demás actores del mundo. Ese índice es el que va a usar el guardado (8) y, si llega, la descarga de chunks.
- **Estar dormido no se guarda en el actor**: se deduce de su posición y la del jugador. Al cargar una partida (8), los actores entran a la cola y la primera revisión duerme a los lejanos. Ponerse al día usa el `proximoTurno` del actor (que ya se serializa) y el turno actual del `EventManager`, que el punto 8 tiene que guardar.
- **Los chunks no se descargan de memoria en este punto.** Un chunk ocupa ≈ 176 KB, así que explorar 1000 chunks son ≈ 170 MB: hay que resolverlo, pero no acá. Descargar un chunk modificado (un tile excavado, una puerta abierta, items en el piso) sin perder lo que cambió es guardarlo, y eso es el punto 8, que ya prevé guardar solo los chunks modificados. Ahí se decide la descarga (por ejemplo, los chunks a más de cierto radio que no se modificaron se descartan y se regeneran desde la semilla; los modificados se guardan junto con sus actores dormidos). Achicar el `Tile` también puede ayudar.

### Por qué este orden

1. **Dormir y despertar**: lo que hace el juego más rápido.
2. **Ponerse al día**: lo que hace que dormir no cambie el resultado de lo que depende del reloj.

---

## 1. Actores activos y dormidos

### Problema

Archivos: `src/utils/event-manager/eventManager.ts`, `src/mapa/builder/WorldBuilder.ts`.

Todos los actores con IA del mundo están en la cola de turnos y actúan en cada segundo de juego, estén donde estén. Con un mundo con muchas locaciones (29, 30) y con acciones largas como dormir (15), eso deja de escalar.

### Requisitos

- **SIM-1**: Un actor con IA está **activo** (en la cola de turnos) si su chunk está en el nivel del jugador y a `RADIO_DE_SIMULACION` (2) chunks o menos del chunk del jugador. Si no, está **dormido**: no está en la cola, no actúa y su `proximoTurno` no cambia. El jugador siempre está activo. Un actor sin posición (todavía no está en el mapa) está activo, y si no hay jugador en la cola o no tiene posición, están todos activos: los tests que arman la cola a mano no cambian.
- **SIM-2**: `EventManager.actualizarCercania()` revisa: duerme a los activos que están lejos y despierta a los dormidos que están cerca. Se llama sola cuando el jugador termina un turno en otro chunk o en otro nivel, y al empezar `avanzar` si entró alguien a la cola (`agregar`) desde la última revisión. `crearMundoInicial` la llama al ubicar al jugador.
- **SIM-3**: Un actor activo que termina su turno lejos (un goblin que deambula fuera del radio) se duerme ahí mismo, en lugar de volver a la cola.
- **SIM-4**: Los dormidos están indexados por chunk: revisar recorre los activos y los chunks del radio, no a todos los actores del mundo.
- **SIM-5**: Al despertar, un actor vuelve a la cola como uno nuevo: con el turno actual, si el suyo quedó en el pasado. Su posición, su estado de IA (`combat`, `searching`, la última posición en que vio a un enemigo) y su inventario quedan como estaban.
- **SIM-6**: `quitar` (y por lo tanto `Morir`) también saca a un dormido; `reiniciar` vacía los dormidos; `agregar` con un dormido no hace nada.
- **SIM-7**: `obtenerCola()` devuelve solo los activos (la usa `enemigoALaVista`: los dormidos no ven ni son vistos). `obtenerActores()` devuelve todos, activos y dormidos, y `estaDormido(actor)` dice si uno está dormido.
- **SIM-8**: La revisión ocurre en momentos de la lógica (cuando termina un turno, cuando se agrega un actor), no según los frames: la velocidad de las actividades sigue sin cambiar el resultado (RIT-6).

### Criterios de aceptación

- Con el jugador en el chunk (0, 0, 0): un goblin en el chunk (2, -2, 0) está activo; uno en (3, 0, 0) está dormido (no está en `obtenerCola`, sí en `obtenerActores`, `estaDormido` es `true`) y no actúa en 10 turnos del jugador; uno en (0, 0, 1), debajo del jugador, también está dormido.
- Un goblin sin posición sigue en la cola; sin jugador en la cola, un goblin lejano está activo.
- El jugador avanza un chunk hacia un goblin dormido a 3 chunks: en ese turno el goblin despierta y actúa antes del siguiente turno del jugador. Al volver al chunk anterior, se duerme.
- El jugador baja de nivel: los actores de la superficie se duermen y los del nivel nuevo que están cerca despiertan.
- Un goblin activo que se mueve a un chunk fuera del radio se duerme al terminar ese turno.
- Un goblin dormido que vuelve a la cola tiene el `proximoTurno` del turno actual y sigue en su estado de IA.
- `quitar` y `Acciones.morir` con un goblin dormido lo sacan de `obtenerActores`; `reiniciar` deja `obtenerActores` vacío; `agregar` con un dormido no lo pone en la cola.
- Con el mundo inicial y el jugador en la superficie, la cola solo tiene al jugador. Después de llevarlo a la entrada de la cueva (nivel 1), cada actor activo está cerca y cada dormido está lejos.
- La velocidad sigue sin cambiar el resultado (el test de RIT-6 sigue pasando, ahora comparando todos los actores).

### Diseño propuesto

- En `EventManager`: `RADIO_DE_SIMULACION = 2`, `dormidos: Map<string, Entidad[]>` por la clave del chunk (`toString` de `Posicion.ts`), el centro de la última revisión (el `ChunkPos` del jugador, o `null`) y si hay una revisión pendiente. `reprogramar` duerme al NPC lejano en lugar de insertarlo y, si es el jugador, revisa si cambió de chunk.
- `estaCerca(actor, centro)`: sin posición o sin centro, `true`; en otro nivel, `false`; si no, la distancia de Chebyshev entre los chunks.
- Los tests que cuentan los actores del mundo generado (`GeneracionMundo`, `CementerioFactory`, el reloj con los NPC del mundo inicial, RIT-6) pasan a usar `obtenerActores`.

---

## 2. Ponerse al día al despertar

### Problema

Archivos: `src/utils/event-manager/eventManager.ts`.

Un actor dormido no recibe turnos, así que tampoco regenera ni avanzan sus efectos: un goblin herido que se queda una hora lejos del jugador volvería igual de herido, y un veneno no terminaría nunca.

### Requisitos

- **DIA-1**: Al despertar, el actor se pone al día de una vez con el tiempo que estuvo dormido (desde su `proximoTurno` hasta el turno actual del `EventManager`, si es positivo): regenera salud (`regenerar`) y después avanzan sus efectos (`Efectos.avanzar`), en el mismo orden que al reprogramar. Como al dormirse ya se le cobró hasta su `proximoTurno`, ningún tiempo se cuenta dos veces.
- **DIA-2**: Si un efecto lo mata al ponerse al día (un veneno), `Morir` lo saca del mapa, deja su inventario en el tile y se emite `muerte` con la causa, como siempre; no vuelve a la cola.
- **DIA-3**: Ponerse al día no consume números aleatorios: no cambia la secuencia del `RNG`.

### Criterios de aceptación

- Un goblin con 5 de vida y regeneración que estuvo dormido 10 minutos de juego vuelve con la vida de 10 minutos de regeneración (sin pasar de la máxima).
- Un goblin envenenado que estuvo dormido 10 segundos recibe los pulsos de veneno de 10 segundos y el efecto avanza; si el veneno lo mata, no vuelve a la cola, su tile queda vacío y se emite `muerte` con la causa.
- Despertar sin haber estado dormido tiempo (en el mismo turno) no cambia la vida.

### Fuera de alcance

Descargar chunks de memoria (punto 8, ver Decisiones de diseño); simular a grandes rasgos lo que hacen los dormidos (moverse, pelear entre ellos); actores que cambian de nivel; que las velocidades de las actividades permitan dormir 8 horas en pocos segundos (con el jugador solo en la cola, el límite pasa a ser la cantidad de pasos por frame: se ajusta en el punto 15, con dormir).

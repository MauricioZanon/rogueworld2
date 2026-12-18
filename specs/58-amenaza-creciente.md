# Especificación: amenaza creciente

Punto 58 de la hoja de ruta (`hoja-de-ruta.md`). En CDDA, quedarse quieto nunca es del todo seguro: el mundo se vuelve más peligroso con el tiempo, y de noche hay cosas afuera. Hoy el peligro depende solo de adónde va el jugador: un claro limpio cerca del inicio es seguro para siempre, y lo que no se acerca a una locación no encuentra más que fauna.

Con esto, como decidió el usuario, la amenaza **crece con el tiempo**:

- **El nivel del mundo sube con los días sobrevividos** (57), así que lo que se construye después (las locaciones que el jugador todavía no vio) es más difícil.
- **Aparecen** no muertos a cualquier hora y bestias nocturnas de noche, más frecuentes y de más nivel con los meses.
- En **invierno** las manadas son más grandes y se acercan.

No hay bandas errantes ni ataques a la base: lo que protege a la base son sus muros, sus puertas y sus trampas (56) contra lo que aparece.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | El tiempo sube el nivel del mundo | Pendiente | — |
| 2 | Apariciones | Pendiente | 1 |
| 3 | El invierno | Pendiente | 2 |
| 4 | Interfaz | Pendiente | 1, 2, 3 |

Depende de los niveles del mundo (57: el nivel y los encuentros), de la IA táctica (51: los nocturnos y el rastreo), de las partidas largas (52: los pasos grandes y los chunks descargados) y del refugio (56: el techo y los muros).

### Decisiones de diseño (diciembre 2026)

- **El tiempo sube el nivel del mundo**: `nivelPorTiempo(transcurrido)` = ⌊días sobrevividos / `DIAS_POR_NIVEL_DE_AMENAZA` (30)⌋, hasta `NIVEL_MAXIMO_POR_TIEMPO` (3). Con la partida empezando a media primavera, el invierno del primer año ya suma 2 y el segundo año suma 3. Se suma al de la distancia y la profundidad (57).
- **El tiempo cambia lo que todavía no existe**: una locación se construye con el nivel del momento en que el jugador se acerca por primera vez (y lo guarda), así que lo explorado temprano queda como estaba. Lo despejado queda despejado (53): **los enemigos no reaparecen** en las locaciones.
- **Las apariciones** son grupos de enemigos que aparecen en la superficie, cerca del jugador pero fuera de su vista:
  - **Qué aparece** son los grupos de `encuentros.json` (57) con `aparicion` (`{ horario: 'siempre' | 'noche', chance, estaciones? }`): los **no muertos** a cualquier hora (`wandering_dead`: zombis y esqueletos, y desde el nivel 3 los necrófagos del 61) y las **bestias nocturnas** solo de noche (`night_prowlers`: los murciélagos gigantes; las bestias nocturnas del 61).
  - **Cuándo**: cada hora de juego, para cada chunk de la superficie a `RADIO_DE_APARICION` (3) chunks o menos del jugador, se tira un número de `getAleatorioDePosicion` con `CANAL_DE_APARICIONES` y la hora. Si es menor que `chance × (1 + meses sobrevividos × CRECIMIENTO_POR_MES)` (0,25), aparece un grupo de ese chunk, con el nivel del mundo del chunk en esa hora. Sin consumir el `RNG`: la misma partida da las mismas apariciones.
  - **Dónde**: en un tile del chunk transitable para el grupo, sin techo, a más de `DISTANCIA_MINIMA_DE_APARICION` (20) tiles del jugador, que el jugador no ve, a más de 10 tiles de una locación (las aldeas, las ruinas: no aparecen adentro) y no en el chunk del inicio los primeros `DIAS_DE_GRACIA` (3) días.
  - **Qué hacen**: los no muertos deambulan y van hacia el ruido y el rastro (51), y rompen las puertas de madera (`ROMPE_PUERTAS`). Las bestias nocturnas cazan de noche y al amanecer van a esconderse (`horario`, 51).
  - **Cuántos**: un tope de `MAXIMO_DE_APARECIDOS` (12) vivos por región. Un aparecido (`actor.aparecido`, estado que se guarda) que está dormido (lejos del jugador) más de `DIAS_PARA_DISPERSARSE` (3) días **desaparece**: así el mundo no se llena de lo que el jugador dejó atrás. Lo que llevaba desaparece con él.
- **El invierno**: los grupos de `aparicion` pueden pedir estaciones. `winter_wolves` (lobos con `manada`, de noche, solo en invierno) aparece desde el nivel 1, así que en invierno hay manadas cerca de la base. Además, en invierno la fauna de depredadores de los biomas tiene un miembro más por grupo (al poblar y al criar).
- **Lo que protege**:
  - Un tile **techado** no recibe apariciones, y un aparecido no ve a través de los muros (como todos).
  - Un no muerto rompe la puerta de madera pero no el muro de mampostería (56).
  - Dormir en una habitación cerrada de piedra es seguro.
  - Dormir al aire libre en el segundo invierno no lo es.
- **Guardar y cargar conserva** la última hora revisada (`aparicionesHasta`, estado global, se guarda en `guardado.ts` y se reinicia en `reiniciarEstadoDePartida`) y `aparecido` de cada actor. Cargar no repite las apariciones ya revisadas. Los campos son opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **El nivel por el tiempo**: lo más chico, y ya cambia las locaciones nuevas.
2. **Las apariciones**: la presión sobre el jugador quieto.
3. **El invierno**: un caso de las apariciones.
4. **La interfaz**.

---

## 1. El tiempo sube el nivel del mundo

Archivos: `src/mapa/nivelDelMundo.ts`, `src/utils/tiempo/Tiempo.ts`.

### Requisitos

- **AMT-1**: `diasSobrevividos(transcurrido)` (los días desde el comienzo de la partida) y `nivelPorTiempo(transcurrido)` = `min(NIVEL_MAXIMO_POR_TIEMPO, ⌊dias / DIAS_POR_NIVEL_DE_AMENAZA⌋)`, que `nivelDelMundo` suma.
- **AMT-2**: Una locación construida guarda su nivel (ya lo hace) y no cambia.

### Criterios de aceptación

- El día 0, el nivel a 6 chunks es 2; el día 30, 3; el día 120, 5.
- Una cueva construida el día 5 sigue siendo de nivel 2 el día 100; una que se construye el día 100 a la misma distancia es de nivel 5.

---

## 2. Apariciones

Archivos: `src/mapa/apariciones.ts` (nuevo), `src/datos/encuentros.json`, `src/datos/esquemas/encuentros.ts`, `src/utils/event-manager/eventManager.ts`, `src/entidades/serializacion.ts`, `src/utils/partida/guardado.ts`, `src/utils/partida/reiniciarPartida.ts`.

### Requisitos

- **AMA-1**: `aparicion` en los grupos de `encuentros.json` (`{ horario, chance, estaciones? }`; `chance` en (0, 1], por chunk y hora). Grupos: `wandering_dead` (`siempre`, 0,01) y `night_prowlers` (`noche`, 0,02).
- **AMA-2**: `revisarApariciones(hasta)`: para cada hora entera entre `aparicionesHasta` y `hasta`, y cada chunk de la superficie a `RADIO_DE_APARICION` del chunk del jugador (en esa hora, la posición actual), si un grupo con `aparicion` acepta el nivel, el horario y la estación, y `getAleatorioDePosicion(chunk, hora, CANAL_DE_APARICIONES)` es menor que la chance (con el crecimiento por mes), pone el `encuentro` en un tile válido (las reglas de dónde) y marca a cada uno `aparecido`. Actualiza `aparicionesHasta`. Se llama cuando el reloj cruza una hora (también dentro de los pasos grandes, que se cortan si aparece algo que interrumpe).
- **AMA-3**: No aparece si la región ya tiene `MAXIMO_DE_APARECIDOS` aparecidos vivos ni si no hay un tile válido en el chunk.
- **AMA-4**: `dispersarAparecidos()`: al despertar o revisar los dormidos, quita del `EventManager` a los `aparecido` dormidos hace más de `DIAS_PARA_DISPERSARSE`.
- **AMA-5**: Guardar y cargar conserva `aparicionesHasta` y `aparecido`.

### Criterios de aceptación

- Con el número fijado a aparecer, a medianoche aparece un grupo de `night_prowlers` a más de 20 tiles, fuera de la vista; a mediodía, solo `wandering_dead`.
- En un tile techado o dentro de una aldea no aparece nada.
- Pasados 3 días lejos, los aparecidos dormidos desaparecen.
- Guardar y cargar a las 23:30 no repite la aparición de las 23.

---

## 3. El invierno

Archivos: `src/datos/encuentros.json`, `src/mapa/fauna/Fauna.ts`, `src/mapa/apariciones.ts`.

### Requisitos

- **AMS-1**: El grupo `winter_wolves` (`predators`: 3 a 5 lobos; `aparicion: { horario: 'noche', chance: 0,02, estaciones: ['invierno'] }`).
- **AMS-2**: En invierno, los grupos de depredadores que pone la fauna (`grupoDelChunk`) y la cría tienen un miembro más (`EXTRA_DE_DEPREDADORES_EN_INVIERNO`, 1).

### Criterios de aceptación

- En invierno, de noche, con el número fijado, aparece una manada de lobos; en verano, no.

---

## 4. Interfaz

Archivos: `src/vistas/gamescreen/utils/mensajesDeIA.ts`, `src/vistas/gamescreen/components/VentanaPersonaje.tsx`, `src/vistas/gamescreen/utils/describirPersonaje.ts`, `src/vistas/gamescreen/utils/describirZona.ts`, `src/vistas/gamescreen/utils/consejos.ts`.

### Requisitos

- **AMI-1**: La pantalla del personaje muestra los días sobrevividos (`Day 34 of your survival`) y qué tan peligroso se volvió el mundo (`The world grows more dangerous with time: +1 danger.`).
- **AMI-2**: Cuando aparece un grupo a 40 tiles o menos del jugador, de noche, la consola dice algo que se oye y no se ve, una vez por grupo: `You hear a moan in the distance.` (no muertos), `Something howls in the dark.` (lobos), `Leathery wings flap somewhere above.` (murciélagos). De día, nada.
- **AMI-3**: El `Danger:` del sidebar (57) suma la parte del tiempo, y su `title` lo dice.
- **AMI-4**: Consejos de primera vez: la primera noche al aire libre (`Tip: Things roam at night. Sleep behind walls, under a roof.`) y el primer aparecido.

### Criterios de aceptación

- La pantalla del personaje muestra los días sobrevividos.
- Una aparición de no muertos de noche a 30 tiles escribe `You hear a moan in the distance.`.

### Fuera de alcance

Bandas errantes, asedios y ataques a la base; enemigos que reaparecen en las locaciones despejadas; eventos con nombre (una plaga, una invasión); que las aldeas sean atacadas o caigan; apariciones en el subsuelo; mutaciones o evolución de una misma criatura; elegir la velocidad con que crece la amenaza al empezar la partida.

# Especificación: amenaza creciente

Punto 58 de la hoja de ruta (`../hoja-de-ruta.md`). En CDDA, el mundo se vuelve más peligroso con el tiempo. Hoy el peligro depende solo de adónde va el jugador: explorar una región el primer día o al segundo año es lo mismo.

Con esto, como decidió el usuario, la amenaza **crece con el tiempo, pero solo en lo que el jugador todavía no exploró**:

- **El nivel del mundo sube con los días sobrevividos** (57), así que lo que se genera después (las locaciones y la fauna de los lugares sin explorar) es más difícil.
- En **invierno**, las manadas de depredadores que se encuentran en lugares nuevos son más grandes.
- **Ningún enemigo aparece de la nada**: todos están en el mundo desde que se genera su lugar. **Una zona despejada queda despejada**, sin importar cuánto tiempo pase.

Más adelante puede haber **eventos** que traigan enemigos; van a tener su propia especificación (ver Fuera de alcance).

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | El tiempo sube el nivel del mundo | Hecha | — |
| 2 | Lo explorado no cambia | Hecha | 1 |
| 3 | El invierno | Hecha | 2 |
| 4 | Interfaz | Hecha | 1, 2 |

Depende de los niveles del mundo (57: el nivel, los encuentros y los `niveles` de la fauna) y de la renovación del mundo (53: las estaciones y la cría de la fauna).

### Decisiones de diseño (diciembre 2026)

- **El tiempo sube el nivel del mundo**: `nivelPorTiempo(transcurrido)` = ⌊días sobrevividos / `DIAS_POR_NIVEL_DE_AMENAZA` (30)⌋, hasta `NIVEL_MAXIMO_POR_TIEMPO` (3). Con la partida empezando a media primavera, el invierno del primer año ya suma 2 y el segundo año suma 3. Se suma al de la distancia y la profundidad (57).
- **El tiempo cambia solo lo que todavía no existe**:
  - Una **locación** se construye con el nivel del momento en que el jugador se acerca por primera vez, y lo guarda (57).
  - Un **chunk de la superficie** recibe su fauna la primera vez que entra en la zona activa, y desde ahí su grupo (especie y cantidad) es siempre el de esa fecha.
- **Lo despejado queda despejado**: no hay apariciones, ni por la hora, ni por la estación, ni por los días que pasaron. Los enemigos de las locaciones no reaparecen (53).
- **La cría de la fauna sigue como está** (53): un grupo se repone solo si quedan 2 o más vivos, y nunca pasa de su tamaño original. Un grupo de lobos exterminado no vuelve.
- **El grupo de un chunk se calcula con la fecha en que se pobló**: `grupoDelChunk` se recalcula cada vez que cría, con el nivel de ese momento. Hoy da siempre lo mismo, pero con un nivel que sube podría dar otra especie u otra cantidad en un chunk ya explorado. Por eso se guarda `pobladoEn`.
- **El invierno**: un grupo de depredadores de un chunk que se puebla en invierno tiene un miembro más. Los chunks poblados antes no cambian.
- **Guardar y cargar conserva** `pobladoEn` de cada chunk poblado. El campo es opcional: no cambia `VERSION_DEL_GUARDADO`. En una partida de antes, sin el campo, vale 0 (el comienzo de la partida), que da el mismo grupo que tenía.

### Por qué este orden

1. **El nivel por el tiempo**: lo más chico, y ya cambia las locaciones nuevas.
2. **Lo explorado no cambia**: sin esto, el punto 1 altera la cría de los chunks ya poblados. Los dos van juntos.
3. **El invierno**: usa la fecha en que se pobló el chunk.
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

## 2. Lo explorado no cambia

Archivos: `src/mapa/registroDeFauna.ts`, `src/mapa/fauna/Fauna.ts`, `src/utils/partida/guardado.ts`.

### Requisitos

- **AME-1**: `RegistroDeFauna` guarda de cada chunk poblado `pobladoEn` (la fecha en que se pobló), que no cambia después. `criaEn` sigue siendo hasta cuándo se calculó la cría.
- **AME-2**: `grupoDelChunk(chunk, fecha)` usa el nivel del mundo de esa fecha: al poblar, la de ese momento; al criar, `pobladoEn`.
- **AME-3**: El paso del tiempo no agrega enemigos a un lugar ya generado: ni en una locación construida ni en un chunk poblado, salvo la cría de un grupo con 2 o más vivos (53).
- **AME-4**: Guardar y cargar conserva `pobladoEn`; un chunk poblado sin el campo se toma como poblado en la fecha 0.

### Criterios de aceptación

- El grupo de un chunk poblado el día 5 tiene la misma especie y la misma cantidad el día 100, aunque el nivel del mundo haya subido.
- Un chunk que se puebla el día 100 puede tener una especie con `niveles` que el día 0 no aceptaba ahí.
- Despejados una locación y los chunks de alrededor, después de 100 días (también esperando ahí, de noche y en invierno) no hay ningún enemigo nuevo.
- Guardar y cargar conserva `pobladoEn`, y una partida sin el campo carga y cría el mismo grupo que antes.

---

## 3. El invierno

Archivos: `src/mapa/fauna/Fauna.ts`.

### Requisitos

- **AMS-1**: Si la fecha en que se puebla el chunk es de invierno, `grupoDelChunk` da un miembro más (`EXTRA_DE_DEPREDADORES_EN_INVIERNO`, 1) a los grupos de la facción `predators`.

### Criterios de aceptación

- El mismo chunk de lobos, poblado en invierno, tiene un lobo más que poblado en verano; uno de ciervos, los mismos.
- Un chunk poblado en verano no suma lobos al llegar el invierno.

---

## 4. Interfaz

Archivos: `src/vistas/gamescreen/components/VentanaPersonaje.tsx`, `src/vistas/gamescreen/utils/describirPersonaje.ts`, `src/vistas/gamescreen/utils/describirZona.ts`.

### Requisitos

- **AMI-1**: La pantalla del personaje muestra los días sobrevividos (`Day 34 of your survival`) y qué tan peligroso se volvió lo que falta explorar (`Unexplored lands grow more dangerous with time: +1 danger.`).
- **AMI-2**: El `Danger:` del sidebar y del mapa del mundo (57) es el de la fecha en que se generó el lugar: en un chunk ya poblado (bajo tierra, el de la superficie que tiene encima), el nivel con `pobladoEn`; en uno sin explorar, el de ahora, con la parte del tiempo. Su `title` dice que lo que no se exploró se vuelve más peligroso con el tiempo.

### Criterios de aceptación

- La pantalla del personaje muestra los días sobrevividos.
- El día 100, el `Danger:` de un chunk explorado el día 0 no cambió, y el de uno sin explorar a la misma distancia subió.

### Fuera de alcance

- **Eventos que traen enemigos** (una plaga, una invasión, una banda que llega): se verán más adelante, en su propia especificación.
- Apariciones de enemigos de cualquier tipo, y enemigos que reaparecen en lo despejado.
- Bandas errantes, asedios y ataques a la base; que las aldeas sean atacadas o caigan.
- Mutaciones o evolución de una misma criatura.
- Elegir la velocidad con que crece la amenaza al empezar la partida.

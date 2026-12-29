# Especificación: balance del combate y la progresión

Punto 64 de la hoja de ruta (`hoja-de-ruta.md`). Con la stamina, las partes del cuerpo, la IA táctica (49 a 51), el equipo y las criaturas de todos los niveles (60, 61), los números de hoy dejan de tener sentido: se fijaron cuando el jugador ganaba el 95 % de los duelos. Esta spec **ajusta todo el combate** a las curvas de las herramientas de balance (48), para que el juego sea tan difícil como CDDA:

- **Jugar a lo loco** lleva a la muerte.
- **Jugar con cuidado** alcanza para progresar.
- **La progresión dura meses** de juego.

No agrega sistemas: cambia datos y constantes, y activa los tests de las curvas.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Perfiles del jugador revisados | Hecho | — |
| 2 | Las criaturas en su curva | Hecho | 1 |
| 3 | El equipo en su escalón | Hecho | 1 |
| 4 | Los escenarios: temerario contra prudente | Hecho | 2, 3 |
| 5 | El ritmo de las skills | Hecho | — |
| 6 | La documentación del balance | Hecho | 1 a 5 |

**Cómo quedó, donde no es como decía** (los números y los porqués, en `docs/balance.md`):

- El temerario pierde contra uno del nivel `N + 1` solo donde ese nivel estrena un escalón de equipo (del 2 al 3, del 4 al 5 y del 6 al 7).
- La vida que cuesta un duelo se le pide al enemigo típico de cada nivel; a las demás criaturas, que no sean más que un duelo.
- Las peleas contra dos y tres son en una sala con un paso estrecho.
- Los jefes no empiezan con skills: el esquema de los actores no las tiene, y su `DEX` hace lo mismo.
- El ritmo de las skills se comprueba con una estimación de lo que se practica por día, hasta el simulador de días (65).
- El límite de tiempo de la arena (5 s cada cien peleas, HBA-4 de la 48) pasó a 6 ms por turno: las peleas duran casi el doble de turnos.
- Se achicaron la cueva de goblins, la cripta y el túmulo.

Depende de todo lo anterior de las fases 8 y 10 (48 a 51, 57, 60 a 63): se hace cuando el contenido está.

### Decisiones de diseño (diciembre 2026)

- **Lo que se ajusta son datos y constantes con nombre**:
  - Los atributos, la vida, el daño, la armadura, la velocidad y los rasgos de los actores.
  - El daño, la armadura, el estorbo, el peso y la durabilidad del equipo.
  - Los gastos de stamina, los umbrales del dolor, la curación de las partes.
  - La experiencia por práctica.

  Ninguna fórmula nueva: si una curva no se puede alcanzar con datos, se cambia la constante y se documenta por qué.
- **Las curvas son las del 48** (HBC-1), para los ocho niveles, más:
  - **Contra el nivel siguiente**: el perfil de nivel `N` contra un enemigo típico de nivel `N + 1`. El prudente gana el 60 % o más y el temerario el 50 % o menos, así que con cuidado se puede ir un poco más lejos que el equipo que se tiene.
  - **Los jefes**: el perfil de su nivel. El temerario gana el 10 % o menos y el prudente el 40 % o más (con sus consumibles). Un jefe se prepara, no se encuentra.
  - **Los escenarios** (despejar una locación entera) son la medida principal de "jugar a lo loco lleva a la muerte": el temerario muere más del 70 % de las veces despejando el campamento de bandidos de nivel 2, la cueva de nivel 2 y la fortaleza de nivel 5, y el prudente menos del 20 %.
- **El jugador recién creado no es el perfil de nivel 1 ideal**: el soldado (el personaje recomendado) es el perfil 1. Los demás personajes armados tienen que poder ganar el duelo contra un goblin el 80 % de las veces con el prudente. El que crea un personaje débil a propósito (con los avisos de la creación) tiene un juego más difícil, y está bien.
- **Las heridas cuentan**: una pelea ganada se mide también por lo que deja. Un duelo típico de su nivel no tiene que dejar, en la mediana, ninguna parte malherida; tres a la vez, aunque gane el prudente, la dejan más de la mitad de las veces.
- **El ritmo de las skills** (`experienciaParaNivel`, `10 × n × (n + 1)`, y los puntos de práctica de cada acción):
  - Con lo que gana un jugador que pelea, craftea o recolecta un par de horas de juego por día, una skill que se usa a diario llega al **nivel 5 en unos 2 meses** de juego y al **10 en más de un año**.
  - El trasfondo da hasta el 2 o el 3, y los libros (60) hasta el 8, más lento que practicar con riesgo.
  - Se mide con un test que cuenta las acciones necesarias. No se mide en tiempo real.
- **Los monstruos también aprenden** (`archivo/12-skills-y-practica.md`), pero no pelean lo suficiente como para notarse; los jefes y las criaturas de nivel alto empiezan con skills en sus datos (`skills` en el actor, como las razas).
- **Nada nuevo en el guardado**. Los cambios de datos llegan a las partidas guardadas en lo que se calcula en cada lectura (los stats). Lo que se creó con los valores viejos (la vida actual de un actor) queda como estaba.

### Por qué este orden

1. **Los perfiles**: contra qué se mide.
2. **Las criaturas** y 3. **el equipo**: lo que se ajusta.
4. **Los escenarios**: la prueba de la dificultad.
5. **Las skills**: la duración de la partida.
6. **La documentación**: para el contenido que venga después.

---

## 1. Perfiles del jugador revisados

Archivos: `tests/balance/perfiles.json`, `tests/balance/perfiles.ts`.

### Requisitos

- **BPF-1**: Los ocho perfiles (HBP-3 del 48) con el contenido del 60: el equipo del escalón de cada nivel (I en 1–2, II en 3–4, III en 5–6, IV en 7–8), completo por parte (50), las skills de combate y de supervivencia a la altura que da el ritmo (5) y los consumibles que tendría alguien prudente (2 vendas, una férula, 2 pociones desde el nivel 3).
- **BPF-2**: Cada perfil tiene una línea que dice cómo se llega a él (`Level 5: about 3 months in, steel gear from the forge, combat skills around 5.`).

### Criterios de aceptación

- Los perfiles cargan con el contenido nuevo y cada uno lleva equipo de su escalón.

---

## 2. Las criaturas en su curva

Archivos: `src/datos/actores.json`, `src/datos/encuentros.json`, `tests/balance/curvas.ts`, `tests/balance/curvas.test.ts`, `tests/entidades/balance.test.ts`.

### Requisitos

- **BCO-1**: Cada criatura enemiga está en un nivel (sus `niveles` en los encuentros, 57) y cumple las curvas de ese nivel (HBC-1) con el perfil de ese nivel, en el reporte con 1 000 peleas y en el test con 100.
- **BCO-2**: Las curvas de `test.todo` del 48 se activan todas. Una criatura que no se puede llevar a su curva cambia de nivel en los encuentros, no la curva.
- **BCO-3**: La fauna también: el conejo y el ciervo no son peligrosos; el jabalí y el lobo solo, con el perfil 1, son un duelo de su nivel; la manada de lobos (4) es "3 a la vez" del nivel 2; el oso es un enemigo de nivel 3 a 4.
- **BCO-4**: BAL-1 de `archivo/09-combate-con-stats.md` (ningún monstruo muere de un golpe al empezar) sigue valiendo para los del nivel 1, y BAL-2 se reemplaza por las curvas.

### Criterios de aceptación

- `npm run test:balance` pasa con todas las curvas activas.
- El reporte no marca ninguna criatura con `⚠`.

---

## 3. El equipo en su escalón

Archivos: `src/datos/items.json`, `src/datos/recetas.json`.

### Requisitos

- **BEQ-1**: Cada arma de un escalón hace, contra la armadura típica de ese nivel, entre el 25 y el 35 % más de daño esperado que la del escalón anterior de la misma skill (`dañoEsperado` contra un defensor de prueba de cada nivel). Un test lo comprueba para cada skill.
- **BEQ-2**: Las skills de armas no quedan atrás unas de otras: en cada escalón, el daño esperado por turno (con el costo de stamina y la velocidad) de las mejores armas de cada skill está dentro de un 15 %. Las dos manos pegan más y no llevan escudo; la ballesta pega más y recarga.
- **BEQ-3**: El estorbo tiene un costo que se nota: con la armadura de placas, la stamina de una pelea larga (20 ataques) se agota antes que sin ella, y la esquiva baja lo que la armadura compensa contra golpes débiles, pero no contra muchos golpes de un grupo. Un test con la arena: contra tres goblins de nivel 5, la brigandina y las placas dan resultados parecidos con el prudente (±10 %).
- **BEQ-4**: Las durabilidades (54) se ajustan para que un arma de uso diario necesite reparación cada **una o dos semanas** de juego.

### Criterios de aceptación

- El test de los escalones de daño pasa para cada skill.
- La espada de acero llega a gastada en 7 a 14 días con el ritmo de pelea del simulador de días (65).

---

## 4. Los escenarios: temerario contra prudente

Archivos: `tests/balance/escenarios.ts`, `tests/balance/curvas.ts`, `tests/balance/curvas.test.ts`.

### Requisitos

- **BES-1**: Las curvas de los escenarios (`CURVAS_DE_ESCENARIOS`):

  | Escenario | Nivel | Temerario muere | Prudente muere |
  |---|---|---|---|
  | `campamento` | 2 | > 70 % | < 20 % |
  | `cueva` | 2 | > 70 % | < 20 % |
  | `cripta` | 1 | > 50 % | < 15 % |
  | `manada` (de noche) | 2 | > 60 % | < 25 % |
  | `fortin` | 4 | > 80 % | < 25 % |
  | `fortaleza` | 5 | > 85 % | < 30 % |
  | `tumulo` | 6 | > 90 % | < 35 % |

- **BES-2**: El prudente puede **retirarse** de un escenario (sale de la locación, descansa y vuelve): un escenario que el prudente solo gana retirándose cuenta como ganado, si no muere.

### Criterios de aceptación

- Las curvas de los siete escenarios pasan en `npm run test:balance`.

---

## 5. El ritmo de las skills

Archivos: `src/entidades/skills/niveles.ts`, `src/datos/skills.json`, `src/entidades/skills/`, `tests/balance/ritmoDeSkills.test.ts` (nuevo).

### Requisitos

- **BPR-1**: Un test calcula, con los puntos de práctica de los datos y el `aprendizaje` de un personaje de `INT` 10:
  - **Ataques**: cuántos ataques hacen falta para llegar al nivel 5 y al 10 de una skill de armas.
  - **Recolección y crafteo**: cuántas horas de recolección o de crafteo para las de supervivencia y crafteo.
  - **Lanzamientos**: cuántos lanzamientos para las escuelas.

  Lo compara con lo que hace el bot prudente en un día del simulador de días (65): el nivel 5 lleva de 40 a 80 días y el 10, más de 300.
- **BPR-2**: Se ajustan los puntos de práctica (y, si hace falta, `experienciaParaNivel`) para cumplirlo. Un cambio de `experienciaParaNivel` cambia el nivel de las partidas guardadas (se deduce de la experiencia): se acepta, y se dice en la nota de la versión.

### Criterios de aceptación

- El test del ritmo pasa para las armas, la recolección, la herrería y una escuela.

---

## 6. La documentación del balance

Archivos: `docs/balance.md` (nuevo), `CLAUDE.md`, `tests/CLAUDE.md`.

### Requisitos

- **BDOC-1**: `docs/balance.md` explica:
  - Las curvas y por qué son esas.
  - Los perfiles.
  - Cómo se usa la arena y el reporte.
  - Cómo se agrega una criatura o un arma nueva: en qué nivel va, qué curva tiene que cumplir y cómo se mira el reporte.
- **BDOC-2**: El índice de sistemas de `CLAUDE.md` y `tests/CLAUDE.md` lo nombran.

### Criterios de aceptación

- `docs/balance.md` existe y el índice lo nombra.

### Fuera de alcance

Una dificultad elegible al empezar, el balance de la magia contra el combate cuerpo a cuerpo más allá de que las escuelas también cumplan el ritmo, el balance de la economía y de la supervivencia (65) y el balance de varios jugadores.

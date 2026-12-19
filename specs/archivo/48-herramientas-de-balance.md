# Especificación: herramientas de balance

Punto 48 de la hoja de ruta (`hoja-de-ruta.md`). El juego tiene que ser difícil, como CDDA: pelear con descuido tiene que llevar a la muerte, y jugar con cuidado tiene que alcanzar para sobrevivir. Hoy el balance se mide con un bucle simplificado (`tests/entidades/balance.test.ts`): el jugador y un monstruo se pegan por turnos alternados, sin mapa, sin IA, sin velocidad y sin consumibles. Con el aguante, la velocidad por especie, las partes del cuerpo y la IA táctica (49 a 51), ese bucle ya no dice nada.

Esta spec arma las herramientas para medir la dificultad: una **arena** que pone al jugador (con un perfil de equipo y skills de un nivel del mundo) contra uno o varios enemigos, o en un escenario chico como despejar un campamento, con turnos de verdad. La pelea se repite muchas veces con semilla fija. Dos **bots** (temerario y prudente) juegan por el jugador, un **reporte** muestra las tablas y unas **curvas objetivo** quedan fijadas como tests. No es parte del juego: no se ve ni se guarda.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | La arena | Hecho | — |
| 2 | Perfiles del jugador por nivel | Hecho | 1 |
| 3 | Los bots | Hecho | 1 |
| 4 | Escenarios | Hecho | 1, 3 |
| 5 | El reporte | Hecho | 2, 3, 4 |
| 6 | Las curvas objetivo | Hecho | 5 |

Hecha en diciembre 2026: cómo quedó está en `docs/herramientas-de-balance.md`, y lo que cambió de esta especificación al implementarla, en **Al implementarla**, al final.

### Decisiones de diseño (diciembre 2026)

- **La arena juega de verdad**: un mapa chico armado a mano (un `Plano` de piso con paredes alrededor, en un chunk propio, sin generar el mundo), el `EventManager` con su cola, la IA real de los enemigos y las acciones de siempre (`Acciones.atacar`, `Acciones.usar`, `Avanzar`). Así lo que se mide incluye la velocidad, el aguante, rodear, huir y curarse, y no una fórmula aparte que se puede desincronizar del juego.
- **El jugador lo juega un bot**: en lugar del `PlayerAI` que espera al teclado, la arena le pone al jugador un estado de IA de prueba (`BotAI`), que decide con la misma información que tendría el jugador (lo que ve) y solo usa `Acciones`.
- **Dos políticas**, que son los dos extremos que el balance tiene que separar:
  - **Temerario**: ataca al enemigo más cercano que ve, avanza hacia él si no está al lado, nunca huye, nunca se cura, nunca espera.
  - **Prudente**: pelea en un pasillo o una puerta si hay uno a mano (para pelear de a uno), se cura con lo que lleva por debajo del 50 % de la vida, se aleja y descansa si puede romper el contacto, y no ataca a un grupo que lo superaría (usa `peligrosidad`).
- **Los perfiles son datos de los tests**: `tests/balance/perfiles.json` (nuevo) dice, para cada nivel del mundo (1 a 8), con qué equipo, skills, consumibles y atributos llega un jugador que juega bien a ese nivel. No es lo que da un trasfondo: es la expectativa contra la que se balancea el contenido, y se revisa junto con él (64).
- **Todo con semilla fija** (`RNG.setSemilla`), y cada pelea con una semilla derivada del número de pelea, así que un resultado se reproduce suelto.
- **Rápido**: una pelea son a lo sumo `MAX_TURNOS_DE_ARENA` (2000) turnos del jugador; la arena no dibuja ni emite a la vista. Los tests usan pocas peleas (100) y el reporte, muchas (1000).
- **Nada se guarda**.

### Por qué este orden

1. **La arena**: lo que todo lo demás usa.
2. **Los perfiles**: sin ellos, la arena pone al jugador recién creado contra todo.
3. **Los bots**: lo que separa jugar bien de jugar a lo loco.
4. **Los escenarios**: peleas en un lugar con forma, no solo en una sala vacía.
5. **El reporte**: las tablas que se miran al cambiar el contenido.
6. **Las curvas**: lo que el CI defiende.

---

## 1. La arena

Archivos: `tests/balance/arena.ts` (nuevo), `tests/balance/arena.test.ts` (nuevo), `src/mapa/locaciones/plano.ts`, `src/utils/event-manager/eventManager.ts`, `tests/entidades/balance.test.ts`.

### Requisitos

- **HBA-1**: `crearArena(opciones)` arma un nivel de prueba: una sala de `ancho × alto` (por defecto 15 × 15) de piso con paredes, el jugador en un lado y los enemigos en el otro (o en las posiciones que se le den), todos en la cola del `EventManager`. Reinicia el `Mapa`, el `EventManager` y el reloj antes de armarla.
- **HBA-2**: `pelear(arena, opciones)` avanza el `EventManager` hasta que muere el jugador, mueren o huyen de la sala todos los enemigos, o pasan `MAX_TURNOS_DE_ARENA` turnos del jugador (empate). Devuelve un `ResultadoDePelea`: `{ gano, murio, empate, vidaPerdida (fracción), turnos, tiempo (ms de juego), consumibles (ids y cantidades), golpesRecibidos, partesDañadas }`.
- **HBA-3**: La arena no emite a la vista (no hay store): lo que pasa sale del resultado. Los eventos del bus se pueden escuchar para contar golpes.
- **HBA-4**: `simular(armar, veces, semilla)` repite la pelea `veces` veces con semillas `semilla:n` y devuelve el promedio, la mediana y la fracción de victorias, muertes y empates.
- **HBA-5**: `tests/entidades/balance.test.ts` pasa a usar la arena (BAL-1 y BAL-2 de `09-combate-con-stats.md` siguen valiendo con el perfil de nivel 1).

### Criterios de aceptación

- La misma semilla da el mismo resultado dos veces; semillas distintas pueden dar resultados distintos.
- Un jugador sin arma contra un conejo encerrado lo mata o empata; nunca se cuelga (termina antes de `MAX_TURNOS_DE_ARENA`).
- Un goblin que huye y sale de la sala cuenta como enemigo fuera de la pelea: el jugador gana.
- Cien peleas de nivel 1 contra un goblin tardan menos de 5 s en el CI.

---

## 2. Perfiles del jugador por nivel

Archivos: `tests/balance/perfiles.json` (nuevo), `tests/balance/perfiles.ts` (nuevo).

### Requisitos

- **HBP-1**: Un perfil por nivel del mundo (1 a 8): atributos (la diferencia con la base, como `actor.atributos`), raza, skills con su nivel, equipo puesto (ids por ranura), inventario (ids y cantidades: consumibles, munición) y una línea que dice qué representa (`Level 3: iron weapon, chain mail, a few days of hunting and smithing.`).
- **HBP-2**: `jugadorDePerfil(nivel)` crea al jugador con `EntidadFactory` y le aplica el perfil. Un id que no existe es un error al cargar el perfil, con el nivel y el campo.
- **HBP-3**: Los perfiles iniciales:
  - El 1 es el soldado de `personajes.json` sin cambios.
  - Del 2 al 4, las armas y armaduras de hierro y skills de combate de 2 a 4.
  - Del 5 al 6, acero, skills de 5 a 6 y pociones.
  - Del 7 al 8, metales mágicos y skills de 7 a 8.
  - Con el contenido que no existe todavía (60), el perfil usa lo más parecido que haya, y se ajusta en el 64.

### Criterios de aceptación

- Cada perfil carga y crea un jugador con el equipo puesto y las skills en su nivel.
- Un perfil con un item que no existe da un error que nombra el nivel y el item.

---

## 3. Los bots

Archivos: `tests/balance/BotAI.ts` (nuevo), `tests/balance/bots.test.ts` (nuevo), `src/entidades/AI-states/AIStateFactory.ts`.

### Requisitos

- **HBB-1**: `BotAI` es un estado de IA (como los de `AI-states/`) que se le pone al jugador en la arena, con una política: `'temerario'` o `'prudente'`. Solo ve lo que ve el jugador (`enemigosALaVista`) y solo actúa con `Acciones`.
- **HBB-2**: **Temerario**: ataca al enemigo más cercano que ve (cuerpo a cuerpo si está al lado; si tiene un arma a distancia y munición, dispara); si no hay ninguno al lado, avanza hacia el más cercano por el A\*. Nunca usa consumibles, nunca huye, nunca espera, y no deja de correr si corre (49).
- **HBB-3**: **Prudente**:
  - Por debajo del 50 % de la vida, o con un efecto que daña periódicamente, usa el mejor consumible que lo trata (la misma elección que `consumibles.ts` de la IA).
  - Si la `peligrosidad` del grupo que ve es `masFuerte` o `mortal`, se aleja hacia el tile más lejano de ellos y, si nadie lo ve, descansa.
  - Si hay un paso estrecho (una puerta o un tile con dos vecinos transitables) a 5 tiles o menos, pelea desde ahí.
  - Ataca primero al enemigo más herido de los que tiene al lado.
- **HBB-4**: Los bots no hacen trampa: no leen la vida exacta de los enemigos más allá de lo que da `describirTile` (`wounded`, `badly wounded`), ni ven a través de las paredes.

### Criterios de aceptación

- En la arena con dos goblins, el temerario ataca al más cercano y nunca usa la venda que lleva; el prudente la usa al quedar con poca vida.
- Con un oso a la vista y el perfil de nivel 1, el prudente se aleja y el temerario lo ataca.
- Con una puerta a 3 tiles y tres goblins, el prudente pelea desde la puerta.

---

## 4. Escenarios

Archivos: `tests/balance/escenarios.ts` (nuevo), `src/mapa/locaciones/fabricas.ts`.

### Requisitos

- **HBE-1**: Un escenario es una pelea en un lugar con forma: `escenario(id, nivel)` arma, en un mundo de prueba, una locación construida por su fábrica (`FABRICAS`) con el nivel que se le pida, y pone al jugador en su entrada. Se gana al matar o hacer huir a todos los enemigos de la locación.
- **HBE-2**: Escenarios iniciales:
  - `campamento` (el campamento de bandidos).
  - `cueva` (la cueva de goblins).
  - `cripta` (el cementerio con su cripta).
  - `manada` (un grupo de lobos en la pradera, de noche).
  - Cada spec de contenido (61, 62) agrega los suyos.
- **HBE-3**: El escenario termina como la pelea (HBA-2), con un límite de `MAX_TURNOS_DE_ESCENARIO` (20 000) turnos del jugador.

### Criterios de aceptación

- `escenario('campamento', 2)` construye el campamento con los bandidos de nivel 2 y el jugador en el borde; la misma semilla da el mismo campamento.
- El temerario termina el escenario (gana, muere o empata) antes del límite.

---

## 5. El reporte

Archivos: `herramientas/balance.js` (nuevo), `tests/balance/reporte.ts` (nuevo), `package.json`.

### Requisitos

- **HBR-1**: `npm run balance` (`node herramientas/balance.js`) corre con Jest una lista de simulaciones (`tests/balance/reporte.ts`, sin expectativas) y escribe el reporte en `.balance/reporte.md` (la carpeta está en `.gitignore`).
- **HBR-2**: El reporte tiene una tabla por nivel del mundo: cada enemigo de ese nivel (de `encuentros.json` cuando exista, 57; antes, una lista fija), contra el perfil de ese nivel, con el temerario y con el prudente: victorias, muertes, vida perdida (mediana), turnos y consumibles gastados. Otra tabla para los grupos (2 y 3 a la vez) y una para los escenarios.
- **HBR-3**: Opciones: `--nivel N` (solo un nivel), `--enemigo id`, `--peleas N` (por defecto 1000), `--semilla s`. Lo que pasa fuera de las curvas (6) se marca con `⚠`.

### Criterios de aceptación

- `npm run balance -- --nivel 1 --peleas 50` escribe un reporte con la tabla del nivel 1 y termina sin error.

---

## 6. Las curvas objetivo

Archivos: `tests/balance/curvas.test.ts` (nuevo), `tests/balance/curvas.ts` (nuevo).

### Requisitos

- **HBC-1**: Las curvas son constantes con nombre en `tests/balance/curvas.ts`, para cada nivel `N` del mundo, con el perfil de nivel `N`:

| Pelea | Temerario | Prudente |
|---|---|---|
| 1 enemigo típico de nivel `N` | gana ≥ 85 %, pierde 30 a 60 % de la vida | gana ≥ 95 % |
| 2 a la vez | gana 40 a 70 % | gana ≥ 80 % |
| 3 a la vez | gana ≤ 15 % | gana ≥ 50 % |
| 1 enemigo de nivel `N + 2` | gana ≤ 20 % | gana o escapa ≥ 70 % |
| el jefe de nivel `N` (61) | gana ≤ 10 % | gana ≥ 40 % |

- **HBC-2**: `curvas.test.ts` corre las peleas de cada fila con 100 peleas y una tolerancia de 10 puntos (por el ruido de pocas muestras). Una curva que el contenido todavía no puede cumplir (los niveles 5 a 8 antes del 60 y el 61) se marca `test.todo` con el motivo, y el 64 las activa.
- **HBC-3**: Los tests de curvas van en un proyecto aparte de Jest (`balance`) que corre en el CI, pero no en `npm test` de cada día (`npm run test:balance`), porque tardan más.

### Criterios de aceptación

- Con el contenido de hoy, las curvas del nivel 1 corren y el reporte dice cuáles se cumplen (no todas tienen que pasar: el ajuste es del 64).
- Cambiar el daño del goblin al doble hace fallar la curva del temerario contra uno de nivel 1.

### Fuera de alcance

Un bot que juega partidas enteras (el simulador de días es del 65), aprendizaje automático o búsqueda de los mejores valores, una interfaz para ver las peleas, balancear el multijugador (no lo hay) y medir la diversión.

---

## Al implementarla

- **Archivos**: no hizo falta tocar `eventManager.ts`, `AIStateFactory.ts`, `plano.ts` ni `fabricas.ts`. El bot actúa en el turno del jugador con `EventManager.accionDelJugador` (la arena llama a `avanzar` hasta que le toca), y es un estado de IA que la arena le pone al jugador (`ponerBot`), sin pasar por la fábrica. En `src/` cambió poco: `peligrosidadDeGrupo` en `combate.ts` y `estadoDeSalud` exportado de `describirTile.ts`.
- **La pelea** (HBA-2): el resultado tiene además `escapo` (el jugador salió de la zona con vida: la fila de `N + 2` lo necesita) y una pelea también es un empate después de `TURNOS_SIN_NADA_QUE_HACER` (50) turnos en que el bot no ve a nadie y no tiene adónde ir (ya exploró lo que alcanza). `salidas` abre la pared con un pasillo detrás. La vida perdida es la que falta al terminar.
- **El prudente** (HBB-3): se aleja también de un grupo `parejo` (una pelea pareja es una moneda al aire; con el perfil de nivel 1, el oso es parejo, y el criterio pide que se aleje), y solo si nadie está a su lado: con uno al lado no puede romper el contacto (es tan rápido como él) y alejarse le costaba la pelea. Si se alejó con la vida entera, no vuelve a buscarlos. El paso estrecho se elige por su **frente** (cuántos le pueden pegar a la vez): detrás de una puerta, 1. Sin nadie a la vista descansa hasta curarse, que con la regeneración de hoy son miles de turnos.
- **Escenarios** (HBE-1): bajo tierra la zona son los pisos de la estructura (un goblin que sube la escalera, se fue) y el jugador no escapa. La cripta termina en empate: los esqueletos del osario están detrás de los rastrillos de la palanca, que los bots no abren. El jugador enciende una antorcha bajo tierra y de noche. La manada es un claro de pasto armado a mano (no hay una fábrica de la pradera).
- **El reporte** (HBR-2): los escenarios corren una pelea por cada 100 de las demás filas (al menos una): con el prudente descansando, una sola puede tardar segundos.
- **BAL-1 con el perfil de nivel 1 no vale** (HBA-5): un crítico de la espada corta del soldado (16) mata al goblin, al esqueleto y al bandido. BAL-1 sigue con el jugador base y lo del soldado queda como `test.todo` para el 64. BAL-2 sí vale con el perfil. Con turnos de verdad, contra tres goblins el jugador base gana el 92 % (con el bucle simplificado, el 62 %): BAL-3 y la de las razas pasan a "a veces lo matan", y las razas contra un monstruo, a ≥ 90 %.
- **Las curvas de hoy** (HBC-2): se cumplen todas las del nivel 3 y las del prudente en los niveles 1 y 2. Las que no, en `CURVAS_PENDIENTES` (`tests/balance/curvas.ts`) con lo que dan, como `test.todo`, para que el CI quede en verde: en los niveles 1 y 2 el temerario lo gana todo (pierde el 2 % de la vida contra un goblin) y en el 4 los nigromantes son demasiado. El 64 las ajusta y vacía la lista.
- **"Cambiar el daño del goblin al doble"**: con el contenido de hoy esa curva no se cumple ni sin cambiarlo, así que el criterio se probó con la que sí se cumple y está cerca del borde: con el doble de daño del oso, la del temerario contra dos a la vez de nivel 3 falla (gana el 23 %; pide 40 a 70 %). El del goblin queda como `test.todo` hasta el 64.

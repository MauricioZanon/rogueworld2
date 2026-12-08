# Especificación: stats derivados y modificadores

Punto 3 de la hoja de ruta (`../hoja-de-ruta.md`). Separa los stats base de los datos de los stats efectivos, que suman modificadores de distintas fuentes, y define los stats derivados en un solo lugar.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Stats efectivos y modificadores | Hecho | — |
| 2 | Stats derivados | Hecho | 1 |
| 3 | Explicar los stats en la interfaz | Hecho | 1, 2 |

### Decisiones de diseño (diciembre 2026)

- **Se conserva el juego**: las fórmulas de los stats derivados usan los atributos, pero los atributos de los monstruos se ajustan en el JSON para que la vida quede como estaba (goblin 10, zombi 20; el esqueleto pasa de 12 a 10). La velocidad base es 100 para todos: la `DEX` todavía no la cambia. El balance de verdad es del punto 9 (combate con stats).
- **Los modificadores no tienen duración**: la duración es de su fuente. Un efecto (punto 4) vence según el reloj y se lleva sus modificadores; el equipo (punto 10), al quitárselo. Un modificador se quita por su fuente (`quitarModificadores(actor, fuente)`), así que una fuente puede aplicar varios (uno por stat) y quitarlos juntos.
- **Una sola puerta de entrada**: todo lo que lee un stat pasa por `Stats.valor(actor, stat)`. Los datos (`statsComp.base`, `visionComp.rango`) son la base del cálculo, no el valor que usa el juego.

### Por qué este orden

1. **Stats efectivos** primero: es el mecanismo (modificadores, cálculo, guardado) del que dependen los otros dos.
2. **Stats derivados**: cambia los datos (sale `salud.max` y `pesoMaximo`) y todos los lugares que los leen.
3. **La interfaz** al final: muestra lo que calculan los anteriores.

---

## 1. Stats efectivos y modificadores

### Problema

Archivos: `src/entidades/acciones/Atacar.ts`, `src/entidades/componentes/StatsComp.ts`, `src/entidades/Actor.ts`.

- El juego lee los stats directamente de la definición (`actor.statsComp.base.STR` en `Atacar`). No hay forma de que el equipo, un efecto, una raza o un trait cambien un stat: la definición es compartida e inmutable, y el actor no tiene estado propio para eso.
- Si cada sistema futuro inventa su forma de modificar al personaje, después no se pueden combinar ni explicar ("¿por qué tengo 12 de fuerza?").

### Requisitos

- **STAT-1**: Hay un conjunto cerrado de stats: los seis atributos (`STR`, `DEX`, `INT`, `CUN`, `WIS`, `CON`) y los derivados (`saludMaxima`, `pesoMaximo`, `velocidad`, `rangoVision`, ver la especificación 2).
- **STAT-2**: `Stats.valor(actor, stat)` devuelve el valor efectivo de cualquier stat. La base de un atributo es la de `statsComp.base` de la definición (0 si no tiene); la de un derivado, su fórmula (especificación 2).
- **STAT-3**: Un modificador tiene `fuente` (un id estable: `efecto:veneno`, `equipo:12`), `nombre` (lo que se muestra: "fuerza de gigante"), `stat`, `tipo` (`suma` o `multiplicador`) y `valor`. Los modificadores son estado de la instancia (`actor.modificadores`, en el orden en que se agregaron): la definición no cambia.
- **STAT-4**: El valor efectivo es `(base + suma de las sumas) × producto de los multiplicadores`, redondeado hacia abajo y nunca menor que el mínimo del stat (0 para los atributos; ver la especificación 2 para los derivados).
- **STAT-5**: Los derivados se calculan con los atributos efectivos: un modificador de `CON` cambia la `saludMaxima`. Los modificadores de un derivado se aplican después de su fórmula.
- **STAT-6**: `Stats.agregarModificador(actor, modificador)` lo agrega y `Stats.quitarModificadores(actor, fuente)` quita todos los de esa fuente y devuelve cuántos quitó. Ninguno de los dos consume el turno.
- **STAT-7**: `serializar` guarda los modificadores y `deserializar` los restaura.
- **STAT-8**: Fuera de `src/entidades/stats/` y de la validación de los datos (`src/datos/`), ningún archivo de `src/` lee `statsComp.base` ni `visionComp.rango`.

### Criterios de aceptación

- Un goblin sin modificadores: `Stats.valor(goblin, 'STR')` es el `STR` de su definición.
- Con `+2` de `STR` (suma) y `×1.5` de `STR` (multiplicador), un `STR` base 10 vale `floor((10 + 2) × 1.5) = 18`.
- Un `-20` de `STR` deja el `STR` en 0, no en negativo.
- Dos fuentes con modificadores de `STR`: quitar una deja los de la otra, y `quitarModificadores` devuelve cuántos quitó (0 si la fuente no tenía).
- Agregar un modificador a un actor no cambia a otro actor de la misma definición ni a la definición.
- `+2` de `CON` sube la `saludMaxima` en 10 (5 por punto, especificación 2).
- `Atacar` hace el daño del `STR` efectivo: con `+3` de `STR`, el jugador le saca 13 a un actor.
- `serializar` y `deserializar` conservan los modificadores (fuente, nombre, stat, tipo, valor y orden).
- Un actor deserializado sin modificadores guardados (un guardado viejo) empieza sin modificadores.
- Un test recorre `src/` y no encuentra `statsComp.base` ni `visionComp.rango` fuera de `src/entidades/stats/` y `src/datos/`.

### Diseño propuesto

- `src/entidades/stats/stats.ts`: los tipos (`Atributo`, `StatDerivado`, `Stat`, `Modificador`) y el objeto `Stats` (`valor`, `agregarModificador`, `quitarModificadores`, `explicar`). Trabaja sobre `Entidad`, así que sirve también para las entidades armadas a mano en los tests.
- `Entidad` y `Actor` tienen `modificadores?: Modificador[]` (en el `Actor`, `[]` desde que se crea).
- El cálculo arma primero las partes (base y cada modificador) y después las suma: así `valor` y `explicar` (especificación 3) no pueden contradecirse.

### Fuera de alcance

Las fuentes de modificadores (efectos, equipo, razas, traits: puntos 4, 10, 25 y 26) y su duración. Modificadores en los datos.

---

## 2. Stats derivados

### Problema

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/actores.json`, `src/entidades/inventario.ts`, `src/entidades/regeneracion.ts`, `src/utils/event-manager/eventManager.ts`, `src/utils/FOV/FOV.ts`.

- La vida máxima (`statsComp.salud.max`) y el peso máximo (`inventarioComp.pesoMaximo`) son números fijos en los datos, sin relación con `CON` ni con `STR`: los atributos no sirven para nada salvo `STR` en el daño.
- La velocidad no existe: toda acción cuesta ≈ 1 segundo por el costo del terreno, sea quien sea el actor.
- El rango de visión se lee de la definición en `FOV.ts`: un trait como "ojo de halcón" no tendría por dónde cambiarlo.

### Requisitos

- **DER-1**: Las fórmulas de los derivados están en un solo lugar (`entidades/stats/derivados.ts`), cada una con su base, su descripción y su mínimo:

  | Stat | Base | Mínimo |
  |---|---|---|
  | `saludMaxima` | 5 × `CON` | 1 |
  | `pesoMaximo` | 3 × `STR` (kg) | 0 |
  | `velocidad` | 100 | 10 |
  | `rangoVision` | `visionComp.rango` de los datos (0 sin `visionComp`) | 0 |

- **DER-2**: `statsComp.salud.max` y `inventarioComp.pesoMaximo` ya no van en los datos: escribirlos es un error de validación que explica de dónde sale el valor. `statsComp.salud` sigue teniendo `regeneracion`.
- **DER-3**: Un actor con `statsComp.salud` o con `inventarioComp` tiene que tener `statsComp.base` (las fórmulas salen de los atributos): si no, es un error de validación.
- **DER-4**: La salud actual empieza en la `saludMaxima`. Al agregar o quitar un modificador, si la `saludMaxima` queda por debajo de la salud actual, la actual baja a la máxima; si sube, la actual no cambia (se regenera). La regeneración no pasa de la `saludMaxima` efectiva.
- **DER-5**: El peso que puede cargar un actor (`puedeCargar`, el motivo de "No puedes cargar", la ventana del inventario) es su `pesoMaximo` efectivo.
- **DER-6**: El costo de una acción se multiplica por `100 / velocidad`. Con velocidad 100 el costo y la secuencia del `RNG` son los mismos que antes.
- **DER-7**: El FOV del jugador y `puedeVer` usan el `rangoVision` efectivo.
- **DER-8**: Los datos conservan el juego: jugador 50 de vida y 30 kg; goblin 10 de vida (`CON` 2); esqueleto 10 (`CON` 2); zombi 20 (`CON` 4). Los rangos de visión no cambian.

### Criterios de aceptación

- `Stats.valor(jugador, 'saludMaxima')` es 50, y la salud actual de un jugador nuevo es 50; goblin 10, esqueleto 10, zombi 20.
- `Stats.valor(jugador, 'pesoMaximo')` es 30; con `+2` de `STR`, 36.
- Una definición con `statsComp.salud.max` no se carga, y el error nombra el archivo, el id y `statsComp.salud.max`; lo mismo con `inventarioComp.pesoMaximo`.
- Una definición con `statsComp.salud` sin `statsComp.base`, o con `inventarioComp` sin `statsComp.base`, no se carga.
- Con un jugador herido a 48/50, un `-2` de `CON` (máxima 40) baja la actual a 40; al quitarlo, la máxima vuelve a 50 y la actual sigue en 40.
- Regenerando, la salud no pasa de la `saludMaxima` efectiva (con `+2` de `CON`, llega a 60).
- Con un `-2` de `STR` (24 kg), el jugador no puede recoger un item que lo haría pasar de 24 kg, y el motivo dice `/24 kg`.
- Con `velocidad` ×2 (200), una acción cuesta la mitad que con 100 para la misma semilla; con 100, lo mismo que antes del cambio.
- Con `rangoVision` −10, el jugador ve menos tiles, y un NPC a 12 tiles con `rangoVision` 9 + 5 lo ve.
- `actores.json` carga y los valores de arriba se cumplen.

### Diseño propuesto

- `derivados.ts`: `DERIVADOS: Record<StatDerivado, { base(actor), descripcion(actor), minimo }>`. `descripcion` arma el texto de la base para la explicación ("5 × CON 10").
- `Actor` inicializa `salud.actual` con `Stats.valor(this, 'saludMaxima')`. `HPStats` pierde `max`.
- `agregarModificador` y `quitarModificadores` ajustan la salud actual (DER-4) después de cambiar la lista.
- En el `EventManager`, `Math.round(RNG.getRandomEntre(900, 1100) × multiplicador × 100 / velocidad)`.
- `calcularFOV` y `puedeVer` reciben el rango de `Stats.valor(observador, 'rangoVision')`.
- El esquema de `salud` declara `max: z.never(...)` y el de `inventarioComp`, `pesoMaximo: z.never(...)`, con el mensaje; DER-3 es un `superRefine` del esquema del actor.

### Fuera de alcance

Que `DEX` cambie la velocidad o `WIS` el rango de visión, y balancear a los monstruos (punto 9). La regeneración como stat.

---

## 3. Explicar los stats en la interfaz

### Problema

El jugador no ve sus atributos: el sidebar solo muestra la vida. Cuando haya modificadores, un número que cambia sin explicación confunde ("¿por qué tengo 12 de fuerza?"). El principio transversal pide que pasar el mouse explique y que el color no sea la única forma de dar información.

### Requisitos

- **EXP-1**: `Stats.explicar(actor, stat)` devuelve el valor y sus partes en orden: la base (con su descripción: "base 10" o "5 × CON 12") y cada modificador con su nombre, su tipo y su valor; y si el mínimo cambió el resultado, lo dice.
- **EXP-2**: `describirStat(actor, stat)` (vista) arma el texto: `Fuerza 12: base 10, +2 (fuerza de gigante)`; un multiplicador se escribe `×1.5 (bendecido)`; el mínimo, `no baja de 0`. Los nombres de los stats están en `NOMBRES_DE_STATS` (Fuerza, Destreza, Inteligencia, Astucia, Sabiduría, Constitución, Vida máxima, Peso máximo, Velocidad, Visión).
- **EXP-3**: El sidebar muestra los seis atributos del jugador con su valor efectivo. Al pasar el mouse sobre uno, o sobre la vida, aparece su explicación (`title`).
- **EXP-4**: Un stat modificado se marca con un símbolo además del color: `▲` si el efectivo es mayor que la base, `▼` si es menor.
- **EXP-5**: `sincronizarSidebar` copia los stats del jugador al store solo si cambiaron (valor o explicación).
- **EXP-6**: En la ventana del inventario, pasar el mouse sobre el peso explica el `pesoMaximo`.

### Criterios de aceptación

- `explicar(jugador, 'STR')` sin modificadores: valor 10, una parte (base 10).
- Con `+2` y `×1.5` de `STR`: tres partes en orden, y `describirStat` da `Fuerza 18: base 10, +2 (fuerza de gigante), ×1.5 (bendecido)`.
- `describirStat(jugador, 'saludMaxima')` da `Vida máxima 50: 5 × CON 10`.
- Con `-20` de `STR`: `Fuerza 0: base 10, -20 (maldición), no baja de 0`.
- El sidebar muestra `STR 10` (y los demás) y el `title` de la vida es la explicación de `saludMaxima`.
- Con `+2` de `STR`, el sidebar muestra `STR 12 ▲`; con `-2`, `STR 8 ▼`.
- `sincronizarSidebar` llamado dos veces sin cambios no vuelve a escribir los stats en el store; después de agregar un modificador, sí.
- La ventana del inventario tiene en el peso el `title` con la explicación del `pesoMaximo`.

### Diseño propuesto

- `vistas/gamescreen/utils/describirStat.ts`: `NOMBRES_DE_STATS`, `describirStat` y `statsParaElSidebar(actor)` (los seis atributos con valor, base y texto).
- Store: `statsJugador: StatMostrado[]` (`{ stat, valor, base, explicacion }`), y `saludJugador` suma `explicacion`.

### Fuera de alcance

La pantalla del personaje (punto 12) y ver las explicaciones con el teclado: hoy solo el mouse las muestra; la pantalla del personaje las va a listar.

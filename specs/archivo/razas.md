# Especificación: razas

Punto 26 de la hoja de ruta (`hoja-de-ruta.md`), el primero de la creación de personaje (el 25, la ayuda en el juego, queda para el final). Hasta ahora el jugador era siempre la misma definición (`jugador`). Con esto llegan las **razas**: una lista de datos (`razas.json`) con lo que cada una cambia (stats, skills iniciales, necesidades y cómo la tratan las facciones), y el jugador se arma con la raza que se elige al empezar una partida.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: `razas.json` | Hecho | — |
| 2 | La raza de un actor | Hecho | 1 |
| 3 | Necesidades y facciones | Hecho | 2 |
| 4 | Contenido | Hecho | 1 |
| 5 | Interfaz: elegir la raza y verla | Hecho | 2, 4 |

### Ambientación (diciembre 2026)

La decisión pendiente de la hoja de ruta ("Identidad del contenido", antes del 26) se resolvió así: **nombres clásicos con identidad propia**. Las razas se llaman como siempre (humano, enano, elfo, semielfo), pero lo que son en este mundo y lo que cambian en el juego es propio, y sale solo de los sistemas que ya existen:

- **Humanos** (`human`): la gente de las tierras bajas, de las aldeas y los caminos. No tienen ningún don del cuerpo: su fuerza es que aprenden cualquier oficio rápido.
- **Enanos** (`dwarf`): bajaron de las montañas cuando sus salones se derrumbaron. Duros y fuertes, ven en la oscuridad de las minas, pero bajo el cielo abierto ven poco lejos. Traen la herrería en la sangre.
- **Elfos** (`elf`): el pueblo feérico de los bosques. Ágiles, de vista larga y frágiles; comen poco, y las bestias del monte los reconocen como parte del bosque: los lobos y los osos los dejan en paz.
- **Semielfos** (`half-elf`): hijos de los dos mundos. La sangre feérica los hace listos y despiertos (nunca necesitan dormir), pero les deja un cuerpo más débil. Conocen las hierbas desde chicos.

Los nombres, las descripciones y los números son provisorios: se cambian en el JSON.

### Decisiones de diseño (diciembre 2026)

- **La raza es una lista de datos**, como las skills: `razas.json` no tiene definiciones de entidades ni herencia. Una raza nueva es solo un JSON.
- **La raza es estado de la instancia** (`actor.raza`, el id): el jugador sigue siendo la definición `jugador` (símbolo, inventario, recetas, necesidades), y la raza se le da al crearlo (`crearEntidad('jugador', { raza })`). Se guarda con el actor. Un actor sin raza (los monstruos, los tests, una partida de antes) no cambia en nada.
- **Lo que da se calcula en cada lectura**, como las skills: `Stats` suma los modificadores de la raza (fuente `raza:<id>`, nombre el de la raza) sin guardarlos, y las necesidades y las facciones leen la raza al usarse. Así rebalancear `razas.json` llega a las partidas guardadas.
- **Lo de la raza es lo natural del personaje**: en la explicación de un stat aparece (`Constitution 12: base 10, +2 (dwarf)`), pero no cuenta como un cambio: el sidebar y la pantalla del personaje no le ponen `▲` ni `▼` a un enano por tener `CON` 12.
- **La visión es un stat más**: ver lejos y ver en la oscuridad son modificadores de `rangoVision` y `visionEnLaOscuridad`.
- **Las skills iniciales son experiencia**: al crear al actor, la raza le da la experiencia de ese nivel en cada skill. Después se practican como cualquier otra.
- **Las necesidades cambian de ritmo**: un factor por necesidad multiplica lo que crece (despierto o durmiendo; lo que baja durmiendo no cambia). Un factor 0 quiere decir que la raza no tiene esa necesidad: un semielfo no tiene cansancio (`You don't need to sleep.`).
- **Las facciones tratan a la raza**: `relaciones` dice la actitud de una facción hacia los de esa raza, y reemplaza a la que tendría con la facción del actor (si los dos tienen una para el otro, la más hostil). Los de la misma facción siguen siendo aliados y la provocación sigue valiendo: un elfo que ataca a un lobo lo vuelve su enemigo.
- **Elegir la raza antes de la pantalla de creación** (el 28): la ventana de partida nueva pregunta el modo y después la raza, con lo que cambia cada una a la vista. El 28 la reemplaza por la pantalla completa.
- **Guardar y cargar conserva** la raza del jugador, y con ella sus stats, sus necesidades y cómo lo tratan las facciones.

### Por qué este orden

1. **Los datos**: el esquema y la validación de `razas.json`.
2. **La raza de un actor**: dársela al crearlo, los stats, las skills iniciales y el guardado.
3. **Necesidades y facciones**: el ritmo de las necesidades y las relaciones.
4. **El contenido**: las cuatro razas y el balance.
5. **La interfaz**: elegirla al empezar y verla en la pantalla del personaje.

---

## 1. Datos: `razas.json`

Archivos: `src/datos/razas.json` (nuevo), `src/datos/esquemas/razas.ts` (nuevo), `src/datos/cargarRazas.ts` (nuevo), `src/datos/cargarDefiniciones.ts`, `src/datos/index.ts`, `src/datos/esquemas/generarEsquemasJson.ts`, `.vscode/settings.json`, `src/entidades/razas/RegistroDeRazas.ts` (nuevo), `src/entidades/Definiciones.ts`.

### Requisitos

- **RAD-1**: Una raza tiene `id`, `nombre` (en minúscula, `dwarf`), `descripcion` (una frase para el jugador) y, opcionales:
  - `modificadores`: `[{ stat, tipo: 'suma' | 'multiplicador', valor }]` (`valor` distinto de 0; un multiplicador, mayor que 0);
  - `skills`: `{ <id de skill>: nivel }` (entero de 1 a `NIVEL_MAXIMO_DE_SKILL`);
  - `necesidades`: `{ <id de necesidad>: factor }` (≥ 0; 0: no la tiene);
  - `relaciones`: `{ <id de facción>: actitud }`.
- **RAD-2**: `cargarRazas` las valida dentro de `cargarDefiniciones` (que las devuelve en `razas`): el esquema, los ids sin repetir y que las skills, las necesidades y las facciones existan. Los errores nombran el archivo, el id y el campo (`razas.json: enano: skills.herreria: ...`).
- **RAD-3**: `Definiciones.recargar` las carga en `RegistroDeRazas` (sin dependencias: `obtener`, que lanza `Raza desconocida: <id>`, `existe`, `todas`). `npm run esquemas` genera `razas.schema.json`, asociado en `.vscode/settings.json`.

### Criterios de aceptación

- Los datos cargan. Un stat desconocido, un multiplicador 0, un nivel 0 o mayor que el máximo, una skill, una necesidad o una facción que no existen, un factor negativo, un campo desconocido y un id repetido no cargan, y el error nombra el archivo, el id y el campo.

---

## 2. La raza de un actor

Archivos: `src/entidades/Entidad.ts`, `src/entidades/Actor.ts`, `src/entidades/EntidadFactory.ts`, `src/entidades/razas/razas.ts` (nuevo), `src/entidades/stats/stats.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **RAZ-1**: `actor.raza` es el id de su raza (estado de la instancia) o `undefined`. `EntidadFactory.crearEntidad(id, { raza })` se la da al crearlo (lanza `Raza desconocida: <id>` si no existe); sin la opción, no tiene. `razaDe(entidad)`: los datos de su raza o `undefined`.
- **RAZ-2**: `Stats` suma los `modificadores` de la raza en cada lectura (`modificadoresDeRaza`, fuente `raza:<id>`, nombre el de la raza), antes que los demás. `Stats.explicar` los cuenta en `base` (el valor natural del personaje): un stat cambiado solo por la raza no lleva `▲` ni `▼`.
- **RAZ-3**: Un actor nuevo empieza con la salud máxima de su raza y con la experiencia de cada skill de `skills` (`experienciaParaNivel(nivel)`).
- **RAZ-4**: `serializar` guarda `raza`; `deserializar` la restaura y lanza un error que nombra al actor si ya no existe. Un actor guardado sin raza queda sin raza.

### Criterios de aceptación

- Un enano tiene `CON` 12 (`Constitution 12: base 10, +2 (dwarf)`, sin `▲`), 60 de vida al empezar y ve 5 tiles en la oscuridad; un actor sin raza, los valores de su definición.
- Un enano empieza con herrería 1, y la práctica la sigue subiendo.
- Guardar y cargar conserva la raza y sus stats; con una raza que ya no existe, cargar falla con un error que la nombra.

---

## 3. Necesidades y facciones

Archivos: `src/entidades/necesidades/Necesidades.ts`, `src/entidades/Facciones.ts`, `src/entidades/acciones/motivoParaNoAtacar.ts`, `src/entidades/AI-states/aviso.ts`, `src/entidades/AI-states/CuranderoAI.ts`, `src/entidades/AI-states/percepcion.ts`, `src/entidades/ruido.ts`, `src/vistas/gamescreen/utils/describirNecesidades.ts`.

### Requisitos

- **RAN-1**: `Necesidades.ritmo(actor, id)`: el factor de su raza para esa necesidad (1 sin raza o sin factor). `Necesidades.de(actor)` no incluye las de factor 0, así que el actor no las tiene (no empieza con su carencia ni se le muestran). `avanzar` multiplica lo que crece (despierto o durmiendo) por el factor; `minutosParaMorir` y el `title` del sidebar (cuánto falta para el siguiente umbral) lo usan.
- **RAF-1**: `Facciones.entre(a, b)`: la relación entre dos actores. Los de la misma facción son aliados; si no, si la raza de uno tiene una actitud hacia la facción del otro, la reemplaza (si los dos tienen una, la más hostil); si no, `Facciones.relacion` de sus facciones. `sonEnemigos`, `sonEnemigosPorFaccion`, `motivoParaNoAtacar`, el aviso, el curandero, las amenazas de los animales y el ruido la usan.

### Criterios de aceptación

- Un semielfo no tiene cansancio: no lo muestra el sidebar, no se cansa y dormir dice `You don't need to sleep.`; tiene hambre y sed como siempre.
- Un elfo (factor 0,75 de hambre) tiene hambre más despacio: después de 4 horas, el 75 % de la carencia que suma un humano.
- Un lobo no es enemigo de un elfo: no lo ataca ni interrumpe sus actividades; si el elfo lo ataca, sí (provocación). Un goblin sigue siendo enemigo de un elfo.

---

## 4. Contenido

Archivos: `src/datos/razas.json`.

### Requisitos

- **RAC-1**: Las cuatro razas de la ambientación (provisorias):

| Raza | Stats | Skills | Necesidades | Facciones |
|---|---|---|---|---|
| `humano`, `human` | aprendizaje +20 | — | — | — |
| `enano`, `dwarf` | `STR` +1, `CON` +2, `DEX` −1; visión en la oscuridad +4; visión −5 | herrería 1 | — | — |
| `elfo`, `elf` | `DEX` +2, `WIS` +1, `CON` −2; visión +4; visión en la oscuridad +1 | arcos 1 | hambre 0,75 | depredadores: neutral |
| `semielfo`, `half-elf` | `INT` +2, `WIS` +1, `STR` −1, `CON` −1 | herbolaria 1 | cansancio 0 | — |

- **RAC-2**: La partida nueva sin raza elegida (un hot reload, los tests) es de humano (`RAZA_POR_DEFECTO`).

### Criterios de aceptación

- Los datos cargan.
- El balance (`tests/entidades/balance.test.ts`): con cada raza, el jugador gana los duelos contra el goblin, el esqueleto y el zombi al menos el 95 % de las veces, y tres goblins a la vez siguen siendo peligrosos.

---

## 5. Interfaz: elegir la raza y verla

Archivos: `src/vistas/menuprincipal/MainScreen.tsx`, `src/utils/partida/Partida.ts`, `src/utils/partida/nuevaPartida.ts`, `src/vistas/gamescreen/utils/describirRaza.ts` (nuevo), `src/vistas/gamescreen/utils/describirPersonaje.ts`.

### Requisitos

- **RAI-1**: En la ventana de partida nueva, después del modo, se elige la raza (`Choose your race`): una `ListaDeOpciones` con una letra por raza, su nombre y su descripción, y al lado (`detalleAlLado`) lo que cambia la resaltada. Se elige con un clic, la letra o las flechas y Enter; Escape vuelve al modo. `Partida.empezarNueva(modo, raza)` y `comenzarNuevaPartida(modo, raza)` la reciben.
- **RAI-2**: `describirRaza(raza)`: lo que cambia, una línea por cosa, en el orden de los datos: los stats (`+2 Constitution`, `-5 Vision`, `×1.1 Learning`), las skills (`Starts with smithing 1.`), las necesidades (`Never needs to sleep.`, `Gets hungry 25 % slower.`, `Gets thirsty 50 % faster.`) y las facciones (`Predators leave you alone unless provoked.`, `Predators are hostile to you.`, `Predators are your allies.`).
- **RAI-3**: La pantalla del personaje empieza con el grupo `Race`: una línea con el nombre de la raza (`Dwarf`) y, al resaltarla, su descripción y `describirRaza`. Sin raza, no está.

### Criterios de aceptación

- Partida nueva: elegir el modo pide la raza; elegir enano empieza una partida con un enano (con `CON` 12) y Escape vuelve al modo.
- La lista muestra las cuatro razas con su descripción, y al resaltar el elfo dice `+4 Vision`, `Starts with bows 1.`, `Gets hungry 25 % slower.` y `Predators leave you alone unless provoked.`.
- La pantalla del personaje de un semielfo empieza con `Half-elf` y, al resaltarla, `Never needs to sleep.`.

### Fuera de alcance

Los traits innatos de una raza (27), la pantalla de creación completa, los puntos de stats, el nombre y los trasfondos (28), las razas de los NPC (los aldeanos, 32), el agua y nadar (un enano mal nadador, 36), la afinidad mágica (34), la reputación más allá de las tres actitudes (32), el aspecto del jugador según la raza (el símbolo sigue siendo `@`), la velocidad por raza y que la raza cambie durante la partida.

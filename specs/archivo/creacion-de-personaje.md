# Especificación: pantalla de creación y trasfondos

Punto 28 de la hoja de ruta (`hoja-de-ruta.md`), el último de la creación de personaje. Hasta ahora la partida nueva preguntaba el modo, la raza (punto 26) y los traits (punto 27) en ventanas sucesivas. Con esto llega la **creación de personaje** completa: el reparto de puntos de los atributos, el **trasfondo** (qué hacía el personaje antes: define su equipo, sus recetas y sus skills iniciales), el nombre, **personajes armados** listos para jugar (uno recomendado para empezar) y un personaje aleatorio con un botón. La pantalla muestra en todo momento cómo queda el personaje y avisa si la combinación es muy difícil.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: `trasfondos.json`, `personajes.json` y los nombres de las razas | Hecho | — |
| 2 | Lo que el personaje recibe: atributos, trasfondo y nombre | Hecho | 1 |
| 3 | Crear: puntos, atributos, la elección completa, avisos y azar | Hecho | 1, 2 |
| 4 | Contenido | Hecho | 1 |
| 5 | Interfaz: elegir un personaje, la pantalla de creación y verlo en el juego | Hecho | 2, 3, 4 |

### Decisiones de diseño (diciembre 2026)

- **Un solo fondo de puntos**: los traits y los atributos se pagan con los mismos puntos de creación (`PUNTOS_DE_CREACION`, 6: los 2 de los traits más 4 para los atributos). Los defectos siguen dando hasta 4 y bajar atributos da hasta 4 más. Los puntos que sobran se pierden (la pantalla lo dice, pero se puede empezar igual).
- **Los atributos se eligen alrededor de su base**: cada uno, desde el de la definición del jugador (10) hasta 3 menos o 4 más. Subir cuesta 1 punto por punto hasta +2 y 2 por punto después (un 14 cuesta 6); bajar da 1 por punto. Es estado de la instancia (`actor.atributos`: la diferencia con la base de la definición, por atributo), y `Stats` la suma a la base: un 12 elegido es `base 12`, lo natural del personaje, sin `▲`. Guardar la diferencia, no el valor, hace que un rebalanceo de la definición llegue a las partidas guardadas.
- **El trasfondo es una lista de datos** (`trasfondos.json`, como las razas): nombre, descripción, `items` (al inventario), `equipo` (puesto), `skills` (niveles iniciales) y `recetas` (que conoce). El id es estado de la instancia (`actor.trasfondo`, se guarda). Los items y las skills se dan al crear al personaje (son cosas y experiencia: después son suyas); las recetas se deducen del trasfondo en cada lectura, como las iniciales de la definición. Los niveles de skill de la raza y del trasfondo se suman (un elfo cazador empieza con arcos 2).
- **El nombre** es estado de la instancia (`actor.nombrePropio`, se guarda): de 1 a 20 letras, espacios, apóstrofos y guiones. La consola sigue hablando en segunda persona; el nombre se ve en el sidebar y en la pantalla del personaje. Cada raza tiene una lista de nombres de ejemplo (`nombres` en `razas.json`), de la que sale el nombre propuesto y el aleatorio.
- **Los personajes armados son datos** (`personajes.json`): una elección completa (raza, trasfondo, atributos y traits) con un nombre de arquetipo y una línea que dice cómo se juega; exactamente uno es el recomendado. Un test verifica que todos sean elecciones válidas y que ninguno tenga avisos.
- **La lógica sabe qué se puede elegir; la vista lo muestra**: `entidades/creacion/` tiene los puntos, los motivos de cada opción (subir, bajar, elegir un trait), la elección completa (`motivoContraLaCreacion`), los avisos de dificultad y el personaje aleatorio; la pantalla solo los muestra. `comenzarNuevaPartida` recibe la elección completa y la rechaza si es inválida, sin tocar la partida en curso.
- **Cómo queda el personaje** se calcula con un actor de vista previa (`vistaPreviaDelPersonaje`): un `Actor` que no se agrega a la cola ni recibe items, con la raza, los traits, los atributos, el trasfondo y las skills; el resumen lee sus stats con `Stats`, así que nunca se contradice con el juego.
- **Avisos de dificultad**: reglas simples sobre la vista previa (poca vida, poca fuerza para cargar, poca vista, no saber leer sin un trasfondo que lo compense no es un aviso: es una regla del juego que se explica en el trait). Con dos avisos o más, además: `This combination is very hard: not recommended for a first game.` El personaje aleatorio nunca tiene avisos.
- **El flujo**: New game → (confirmar el reemplazo) → modo → **elegir un personaje** (los armados, con el recomendado primero y marcado, `Create your own` y `Random character`) → **la pantalla de creación**, con la elección ya cargada (la del armado, una aleatoria o una por defecto), para revisarla, cambiar lo que se quiera y empezar. Elegir un armado y empezar son dos pasos (Enter, Enter).
- **La pantalla de creación** es una ventana grande con pestañas (`Race`, `Background`, `Attributes`, `Traits`, `Name`; Tab pasa a la siguiente o un clic), el contenido de la pestaña a la izquierda y, a la derecha, siempre visible, el resumen del personaje con los puntos que quedan y los avisos. Abajo, siempre visibles, `Random character` y `Start the game` (deshabilitado con el motivo). Con el teclado, la última pestaña (`Name`) tiene las dos como opciones: Tab hasta ella y Enter.
- **Fuera de este punto quedan** los hechizos iniciales del trasfondo (35) y dónde empieza (30): el trasfondo los agregará cuando existan.
- **Guardar y cargar conserva** el nombre, el trasfondo (y con él sus recetas) y los atributos elegidos (y con ellos los stats).

### Por qué este orden

1. **Los datos**: los esquemas y la validación de los trasfondos, los personajes armados y los nombres de las razas.
2. **El personaje**: darle los atributos, el trasfondo y el nombre al crearlo, los stats, las recetas y el guardado.
3. **Crear**: los puntos, los motivos, la elección completa, los avisos y el azar, sin interfaz.
4. **El contenido**: los trasfondos y los personajes armados.
5. **La interfaz**: elegir un personaje, la pantalla de creación y verlo en el juego.

---

## 1. Datos: `trasfondos.json`, `personajes.json` y los nombres de las razas

Archivos: `src/datos/trasfondos.json` y `src/datos/personajes.json` (nuevos), `src/datos/esquemas/trasfondos.ts` y `src/datos/esquemas/personajes.ts` (nuevos), `src/datos/cargarTrasfondos.ts` y `src/datos/cargarPersonajes.ts` (nuevos), `src/datos/esquemas/razas.ts`, `src/datos/cargarDefiniciones.ts`, `src/datos/index.ts`, `src/datos/esquemas/generarEsquemasJson.ts`, `.vscode/settings.json`, `src/entidades/trasfondos/RegistroDeTrasfondos.ts` y `src/entidades/creacion/RegistroDePersonajes.ts` (nuevos), `src/entidades/Definiciones.ts`.

### Requisitos

- **CRD-1**: Un trasfondo tiene `id`, `nombre` (en minúscula, `hunter`), `descripcion` (una frase para el jugador) y, opcionales:
  - `items`: ids de items o `{ id, cantidad }`, como `inventarioComp.inicial`;
  - `equipo`: ids de items que empieza con puestos;
  - `skills`: `{ <id de skill>: nivel }` (de 1 al máximo);
  - `recetas`: ids de recetas que conoce.
- **CRD-2**: `cargarTrasfondos` los valida dentro de `cargarDefiniciones` (que los devuelve en `trasfondos`): el esquema, los ids sin repetir, que los items sean items (apilables si la cantidad es mayor que 1), que el equipo sea equipable y no comparta ranura, y que las skills y las recetas existan. Los errores nombran el archivo, el id y el campo (`trasfondos.json: cazador: equipo.0: ...`).
- **CRD-3**: Un personaje armado tiene `id`, `nombre` (`hunter`, el arquetipo), `descripcion` (cómo se juega, en una línea), `raza`, `trasfondo`, `atributos` opcionales (`{ STR: 2 }`: la diferencia con la base, entera, sin ceros), `traits` opcionales y `recomendado` opcional (`true`). `cargarPersonajes` los valida dentro de `cargarDefiniciones` (que los devuelve en `personajes`): el esquema, los ids sin repetir, que la raza, el trasfondo y los traits existan y que haya exactamente un recomendado (si hay alguno). Que la elección sea válida (los puntos, las exclusiones) lo verifica un test (ver el punto 4).
- **CRD-4**: Una raza puede tener `nombres`: nombres de ejemplo (de 1 a 20 caracteres) para el nombre propuesto y el aleatorio.
- **CRD-5**: `Definiciones.recargar` carga los trasfondos en `RegistroDeTrasfondos` y los personajes en `RegistroDePersonajes` (sin dependencias: `obtener`, que lanza `Trasfondo desconocido: <id>` / `Personaje desconocido: <id>`, `existe`, `todos`). `npm run esquemas` genera `trasfondos.schema.json` y `personajes.schema.json`, asociados en `.vscode/settings.json`.

### Criterios de aceptación

- Los datos cargan.
- Un trasfondo con un item, una skill o una receta que no existen, un item no apilable con cantidad, un equipo que no se equipa o dos que comparten ranura, un nivel de skill fuera de rango, un campo desconocido o un id repetido no cargan, y el error nombra el archivo, el id y el campo.
- Un personaje armado con una raza, un trasfondo o un trait que no existen, un atributo desconocido o en 0, o dos recomendados no cargan.
- Una raza con un nombre vacío o de más de 20 caracteres no carga.

---

## 2. Lo que el personaje recibe: atributos, trasfondo y nombre

Archivos: `src/entidades/Actor.ts`, `src/entidades/Entidad.ts`, `src/entidades/EntidadFactory.ts`, `src/entidades/trasfondos/trasfondos.ts` (nuevo), `src/entidades/stats/stats.ts`, `src/entidades/crafteo/conocimiento.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **CRP-1**: `EntidadFactory.crearEntidad(id, { raza, traits, atributos, trasfondo, nombre })` (el constructor de `Actor` recibe las mismas opciones). `actor.atributos` es la diferencia elegida con la base de cada atributo (sin ceros; `{}` sin ninguna; lanza `Atributo desconocido: <stat>` con uno que no es un atributo); `actor.trasfondo`, el id (lanza `Trasfondo desconocido: <id>`); `actor.nombrePropio`, el nombre. Que la elección sea válida (los rangos, los puntos) lo revisa quien la arma (`creacion/`).
- **CRP-2**: La base de un atributo es la de la definición más la elegida (`Strength 12: base 12`, sin `▲`). Un actor nuevo empieza con la salud máxima de sus atributos.
- **CRP-3**: Al crearlo, el actor recibe la experiencia del nivel de cada skill de su raza más la de su trasfondo (los niveles se suman, hasta el máximo), los `items` del trasfondo en el inventario (después de los de su definición) y el `equipo`, puesto.
- **CRP-4**: `conoceReceta` también es verdad para las `recetas` del trasfondo (`trasfondoDe(actor)`), que no se guardan en `recetasAprendidas`.
- **CRP-5**: `serializar` guarda `atributos` (si tiene alguno), `trasfondo` y `nombre` (si tiene); `deserializar` los restaura y lanza un error que nombra al actor si el trasfondo ya no existe.

### Criterios de aceptación

- Un jugador con `STR +2` tiene `Strength 12` (`base 12`, sin `▲`) y uno con `CON +2`, 10 de vida más, la máxima.
- Un elfo cazador empieza con arcos 2, el arco puesto y las flechas en el inventario, y conoce las flechas sin haberlas aprendido (`recetasAprendidas` vacío).
- Un atributo desconocido o un trasfondo que no existe lanzan un error al crear el actor.
- Guardar y cargar conserva el nombre, el trasfondo (y las recetas que da), los atributos y sus stats; con un trasfondo que ya no existe, cargar falla con un error que lo nombra.

---

## 3. Crear: puntos, atributos, la elección completa, avisos y azar

Archivos: `src/entidades/creacion/puntos.ts`, `src/entidades/creacion/creacion.ts`, `src/entidades/creacion/avisos.ts`, `src/entidades/creacion/aleatorio.ts` (nuevos), `src/entidades/traits/eleccion.ts`, `src/utils/partida/nuevaPartida.ts`, `src/utils/partida/Partida.ts`.

### Requisitos

- **CRC-1**: Una elección de personaje es `{ raza, trasfondo, atributos, traits, nombre }`. `PUNTOS_DE_CREACION` (6) reemplaza a `PUNTOS_DE_TRAITS`; `puntosRestantes(eleccion)` descuenta los traits (como antes) y los atributos: `costoDeAtributo(diferencia)` es 1 por punto hasta +2, 2 por punto después y −1 por punto abajo de la base. `puntosPorBajarAtributos`: lo que dan los atributos bajados.
- **CRC-2**: Los atributos van de `MINIMO_DE_ATRIBUTO` (−3) a `MAXIMO_DE_ATRIBUTO` (+4) alrededor de la base. `motivoParaSubir(eleccion, stat)`: `Strength can't go above 14.`, `Not enough points: it costs 2 and you have 1 left.`; `motivoParaBajar(eleccion, stat)`: `Strength can't go below 7.`, `Lowering attributes can't give more than 4 points.`. Bajar uno ya subido devuelve sus puntos y nunca tiene motivo por los puntos.
- **CRC-3**: `motivoParaElegir` y `motivoParaQuitar` (de los traits) cuentan los atributos en los puntos. Un defecto nunca dice que no alcanzan los puntos.
- **CRC-4**: `motivoContraElNombre(nombre)`: `Choose a name.` (vacío), `The name can't be longer than 20 characters.`, `Use only letters, spaces, ' and -.`, o `undefined`. Se compara sin los espacios de los extremos.
- **CRC-5**: `motivoContraLaCreacion(eleccion)`: el primer problema de una elección completa, o `undefined`: una raza, un trasfondo, un trait o un atributo que no existen (errores para el desarrollador, en castellano), un atributo fuera de rango o lo que dieron de más los bajados, lo de `motivoContraLaEleccion` para los traits, los puntos (`Not enough points: you've spent 2 more than you have.`) y el nombre, si tiene. `comenzarNuevaPartida(modo, eleccion)` y `Partida.empezarNueva(modo, eleccion)` reciben la elección (cualquier campo puede faltar: sin raza, `RAZA_POR_DEFECTO`); con una inválida, lanzan `Personaje inválido: <motivo>` sin tocar la partida en curso.
- **CRC-6**: `vistaPreviaDelPersonaje(eleccion)`: un actor con la elección y las skills iniciales, sin items, que no está en la cola de turnos ni gasta ids de instancia. `avisosDeLaCreacion(eleccion)`: una frase por regla que se cumple, en este orden: salud máxima de menos de 40 (`Very little health: a few blows can kill you.`), peso máximo de 25 kg o menos (`Very weak: you can carry little.`), visión de 12 o menos (`Short-sighted: you'll see danger late.`); con dos o más, al final, `This combination is very hard: not recommended for a first game.`
- **CRC-7**: `personajeAleatorio(azar)` (`azar(n)`: un entero de 0 a n − 1; por defecto, `RNG.getRandomHasta`): una raza y un trasfondo al azar, un nombre de la raza y, al azar, hasta dos defectos, atributos y ventajas mientras haya puntos. Siempre es válido y sin avisos (reintenta). `eleccionDelPersonaje(id)` (un armado, con un nombre de su raza) y `eleccionPorDefecto()` (la primera raza y el primer trasfondo, sin atributos ni traits, con el primer nombre de la raza).

### Criterios de aceptación

- Sin nada elegido quedan 6 puntos; con `STR +2` y ojo de halcón, 3; con `STR +4`, 0; con `WIS −2` y frágil, 10.
- `STR +4` no se puede subir (`Strength can't go above 14.`); `STR −3` no se puede bajar (`Strength can't go below 7.`); con `WIS −2` y `CUN −2`, bajar otro dice que ya dan el máximo; con 1 punto, subir de +2 a +3 dice que no alcanzan; bajar uno subido no tiene motivo.
- Con `STR +4` (0 puntos), robusto dice que no alcanzan y miope se puede elegir; quitar frágil con los puntos gastados en atributos dice que ya se gastaron.
- Los nombres: vacío, de 21 letras y con números tienen motivo; `Aldric`, `Mira-Lou` y `O'Neil` no.
- `comenzarNuevaPartida` con una elección válida crea al jugador con todo lo elegido; con `STR +4` y robusto lanza `Personaje inválido: Not enough points...` y no la empieza.
- Un humano con `CON −3` y frágil tiene solo el aviso de la vida; un enano miope con `STR −3` tiene el de la fuerza, el de la vista y el de la combinación. Un elfo sin nada elegido no tiene avisos.
- Con la misma semilla, `personajeAleatorio` da el mismo personaje; 200 personajes aleatorios son válidos y no tienen avisos.

---

## 4. Contenido

Archivos: `src/datos/trasfondos.json`, `src/datos/personajes.json`, `src/datos/razas.json`.

### Requisitos

- **CRT-1**: Los trasfondos (provisorios; el nombre en inglés). Todos se suman a lo que ya lleva el jugador (pan, dos antorchas, el yesquero y tres vendas):

| Trasfondo | Items | Equipo | Skills | Recetas |
|---|---|---|---|---|
| `vagabundo`, `wanderer` | frasco de agua, 10 bayas | — | recolección 1 | — |
| `cazador`, `hunter` | 20 flechas, cuchillo de piedra | arco corto | arcos 1 | flechas |
| `herrero`, `smith` | 2 lingotes de hierro, 5 clavos | martillo | herrería 1, contundentes 1 | hacha, pico |
| `acolito`, `acolyte` | 3 milenramas, 2 hierbas curativas, 3 vendas | — | herbolaria 1 | cataplasma de milenrama |
| `desertor`, `deserter` | — | espada corta, armadura de cuero | armas cortas 1, esquiva 1 | — |

- **CRT-2**: Los personajes armados (provisorios):

| Personaje | Raza | Trasfondo | Atributos | Traits |
|---|---|---|---|---|
| `soldado`, `soldier` (recomendado) | humano | desertor | `STR +2`, `CON +2` | robusto |
| `cazador`, `hunter` | elfo | cazador | `DEX +3`, `WIS +1`, `CUN −1` | ojo de halcón, recolector |
| `herrero`, `smith` | enano | herrero | `STR +2`, `CON +2`, `INT −1` | sangre de forja, piel gruesa |
| `curandero`, `healer` | semielfo | acólito | `INT +2`, `WIS +1`, `CON +1` | aprende rápido |

- **CRT-3**: Cada raza tiene al menos seis nombres de ejemplo.

### Criterios de aceptación

- Los datos cargan; cada personaje armado es una elección válida, sin avisos, que no gasta más puntos de los que hay.
- El balance (`tests/entidades/balance.test.ts`): el soldado recomendado gana los duelos contra el goblin, el esqueleto y el zombi al menos el 95 % de las veces.

---

## 5. Interfaz: elegir un personaje, la pantalla de creación y verlo en el juego

Archivos: `src/vistas/menuprincipal/MainScreen.tsx`, `src/vistas/menuprincipal/VentanaCreacion.tsx`, `src/vistas/gamescreen/components/VentanaPersonaje.tsx`, `src/vistas/menuprincipal/RepartoDeAtributos.tsx` y `src/vistas/menuprincipal/controlCreacion.ts` (nuevos), `src/vistas/menuprincipal/styles.css`, `src/vistas/gamescreen/utils/describirTrasfondo.ts` (nuevo), `src/vistas/gamescreen/utils/describirPersonaje.ts`, `src/vistas/gamescreen/components/SideBarVC.tsx`, `src/vistas/gamescreen/utils/sincronizarSidebar.ts`, `src/store/store.ts`.

### Requisitos

- **CRI-1**: Después del modo, la ventana `Choose a character` lista los personajes armados (el recomendado primero, con `(recommended)`), con una letra, el nombre, la raza y el trasfondo (`Soldier: human deserter (recommended)`) y al lado (`detalleAlLado`) su descripción y el resumen del personaje; después `Create your own` y `Random character`. Elegir cualquiera abre la pantalla de creación con esa elección cargada. Escape vuelve al modo.
- **CRI-2**: La pantalla de creación (`Create your character`) tiene pestañas `Race`, `Background`, `Attributes`, `Traits` y `Name` (Tab pasa a la siguiente; un clic elige una), el contenido de la pestaña y, al lado, siempre visible, el resumen (`resumenDelPersonaje`): el nombre, la raza y el trasfondo, `Points left: N` (y, si sobran, `Unspent points are lost.`), los atributos, la vida, la visión, la visión en la oscuridad, la carga, el aprendizaje, las skills iniciales, lo que lleva el trasfondo y los avisos (con `!`). Abajo, `Random character` y `Start the game` (deshabilitado, con el motivo en el `title`, si la elección es inválida). Escape vuelve a `Choose a character`.
  - `Race` y `Background`: una lista con una letra por opción, la elegida con `[x]`, y al lado la descripción y lo que da (`describirRaza`, `describirTrasfondo`). Cambiar la raza quita los traits que ya no puede tener y propone un nombre de la raza nueva si el nombre era uno de los de la anterior.
  - `Attributes`: una fila por atributo con su valor elegido (sin la raza), su costo, lo que hace y botones `−` y `+` (deshabilitados con el motivo); las flechas arriba y abajo eligen la fila y izquierda y derecha (o `-` y `+`) lo bajan y lo suben. Debajo, `Lowering an attribute gives points; raising it costs 1 per point, 2 above +2.`
  - `Traits`: la lista de traits del punto 27 (sin `Start the game`).
  - `Name`: el nombre, que se escribe con el teclado (Backspace borra), su motivo si tiene y las opciones `Start the game`, `Random name` y `Random character`, sin letras.
- **CRI-3**: `describirTrasfondo(trasfondo)`: una línea por cosa (`Starts with: a short bow (worn), 20 arrows and a stone knife.`, `Skills: bows 1.`, `Knows how to make: arrows.`).
- **CRI-4**: El sidebar muestra el nombre del jugador arriba (`nombreJugador` en el store, lo copia `sincronizarSidebar`). La pantalla del personaje tiene el grupo `Background` después de `Race`: una línea con el trasfondo y, al resaltarla, su descripción y `describirTrasfondo`; el título de la ventana lleva el nombre (`Character: Aldric`, o `Character` sin nombre).

### Criterios de aceptación

- Partida nueva: después del modo, `Choose a character` con el soldado primero, recomendado. Elegirlo abre la pantalla de creación con humano, desertor, `STR 12`, `CON 12` y robusto, `Points left: 0`; `Start the game` empieza una partida con eso y un nombre humano.
- `Create your own`: humano, vagabundo, `Points left: 6`. En `Attributes`, la flecha derecha sube la fuerza a 11 y deja 5 puntos; el `+` de la fuerza en 14 está deshabilitado con `Strength can't go above 14.`.
- En `Traits`, elegir ojo de halcón deja un punto menos; en `Race`, elegir enano marca la visión en la oscuridad como innata.
- En `Name`, escribir cambia el nombre; vaciarlo deshabilita `Start the game` con `Choose a name.`.
- Una combinación con dos avisos muestra el de la combinación en el resumen.
- `Random character` cambia la elección por una válida; Escape vuelve a `Choose a character`.
- El sidebar muestra el nombre; la pantalla del personaje de un cazador tiene `Background` con `Hunter` y, al resaltarlo, `Skills: bows 1.`.

### Fuera de alcance

Los hechizos iniciales del trasfondo (35) y dónde empieza (30); retratos o apariencia; guardar personajes propios como plantillas; reglas de trasfondo que todavía no tienen un sistema (relaciones con aldeas: 32); la dificultad como opción aparte del modo.

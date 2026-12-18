# Especificación: traits

Punto 27 de la hoja de ruta (`hoja-de-ruta.md`), el segundo de la creación de personaje. Hasta ahora el personaje se distinguía solo por su raza (punto 26). Con esto llegan los **traits**: rasgos que se eligen al empezar, positivos (cuestan puntos) y negativos (dan puntos), que cambian stats, el ritmo de las necesidades o reglas del juego (saber leer). Algunos son excluyentes entre sí o son solo de algunas razas, y una raza puede tener traits innatos.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: `traits.json` y los traits innatos de las razas | Hecho | — |
| 2 | Los traits de un actor | Hecho | 1 |
| 3 | Elegir: puntos y restricciones | Hecho | 1 |
| 4 | Contenido | Hecho | 1 |
| 5 | Interfaz: elegirlos y verlos | Hecho | 2, 3, 4 |

### Decisiones de diseño (diciembre 2026)

- **Los traits son una lista de datos**, como las razas: `traits.json`, sin herencia. Un trait nuevo es solo un JSON, salvo que necesite una regla que todavía no existe.
- **Lo que hacen sale de los sistemas que ya existen**: `modificadores` de stats, `necesidades` (un factor que multiplica lo que crece, como en las razas) y flags que agregan o quitan (`quitaFlags: ['LEE']`: el analfabeto). No aplican efectos permanentes: un modificador calculado en cada lectura hace lo mismo y un rebalanceo llega a las partidas guardadas.
- **Los traits son estado de la instancia** (`actor.traits`, los ids elegidos, en el orden de los datos): se dan al crear al actor (`crearEntidad('jugador', { raza, traits })`) y no cambian. Se guardan con el actor. Lo que dan se calcula en cada lectura, como la raza.
- **Los traits innatos son de la raza** (`traits` en `razas.json`): el actor los tiene por su raza, no cuestan puntos, no se eligen ni se quitan y no se guardan (se deducen de la raza). El enano tiene la visión en la oscuridad como trait innato (`dark sight`): antes era un modificador de la raza, con el mismo valor.
- **Lo de los traits es lo natural del personaje**, como lo de la raza: aparece en la explicación del stat (`Vision 23: base 19, +4 (hawk eye)`) pero no lleva `▲` ni `▼`.
- **Los flags del actor ya los tienen en cuenta**: `actor.flags` es el de su definición con lo que agregan y quitan sus traits, así que todo lo que pregunta `flags.has('LEE')` funciona sin cambios. Los monstruos no tienen traits: para ellos sigue siendo el conjunto de la definición.
- **El sueño es un stat**: `alerta` (la chance, en %, de despertarse en cada paso con un enemigo cerca) era la `WIS`; ahora es un derivado con esa base, y el sueño liviano y el pesado la cambian.
- **Los puntos**: se empieza con `PUNTOS_DE_TRAITS` (2); un trait positivo cuesta su `costo` y uno negativo da el suyo, pero los negativos no dan más de `MAXIMO_DE_PUNTOS_POR_DEFECTOS` (4) en total. Los puntos que sobran no se guardan: el 28 (la pantalla de creación) los juntará con los de los stats.
- **Elegirlos antes de la pantalla de creación** (el 28): la ventana de partida nueva pregunta el modo, la raza y después los traits (opcionales), con los puntos y lo que cambia cada uno a la vista. El 28 la reemplaza por la pantalla completa.
- **Guardar y cargar conserva** los traits del jugador, y con ellos sus stats, sus necesidades y sus flags.

### Por qué este orden

1. **Los datos**: el esquema y la validación de `traits.json` y de los traits innatos de las razas.
2. **Los traits de un actor**: dárselos al crearlo, los stats, las necesidades, los flags, el sueño y el guardado.
3. **Elegir**: los puntos, las exclusiones y las razas.
4. **El contenido**: los traits y el balance.
5. **La interfaz**: elegirlos al empezar y verlos en la pantalla del personaje.

---

## 1. Datos: `traits.json` y los traits innatos de las razas

Archivos: `src/datos/traits.json` (nuevo), `src/datos/esquemas/traits.ts` (nuevo), `src/datos/cargarTraits.ts` (nuevo), `src/datos/esquemas/razas.ts`, `src/datos/cargarRazas.ts`, `src/datos/cargarDefiniciones.ts`, `src/datos/index.ts`, `src/datos/esquemas/generarEsquemasJson.ts`, `.vscode/settings.json`, `src/entidades/traits/RegistroDeTraits.ts` (nuevo), `src/entidades/Definiciones.ts`, `src/entidades/EntidadRepository.ts`.

### Requisitos

- **TRD-1**: Un trait tiene `id`, `nombre` (en minúscula, `hawk eye`), `descripcion` (una frase para el jugador), `costo` (entero distinto de 0: positivo, cuesta puntos; negativo, da puntos) y, opcionales:
  - `modificadores`: `[{ stat, tipo, valor }]`, como los de las razas (`valor` distinto de 0);
  - `necesidades`: `{ <id de necesidad>: factor }` (≥ 0);
  - `agregaFlags` y `quitaFlags`: flags de `FLAGS`;
  - `excluye`: ids de traits con los que no se puede tener (la exclusión vale en los dos sentidos);
  - `razas`: las únicas razas que lo pueden tener; `excluyeRazas`: las que no.
- **TRD-2**: Una raza puede tener `traits`: los ids de sus traits innatos.
- **TRD-3**: `cargarTraits` los valida dentro de `cargarDefiniciones` (que los devuelve en `traits`): el esquema, los ids sin repetir, que las necesidades, los traits de `excluye` (y no el propio) y las razas existan. `cargarRazas` valida que los traits innatos existan, que la raza los pueda tener (por `razas` y `excluyeRazas`) y que no se excluyan entre sí. Los errores nombran el archivo, el id y el campo (`traits.json: miope: excluye.dragon: ...`).
- **TRD-4**: `Definiciones.recargar` los carga en `RegistroDeTraits` (sin dependencias: `obtener`, que lanza `Trait desconocido: <id>`, `existe`, `todos`). Las reglas de los datos (`seExcluyen`, `razaLoPermite`) están en `traits/reglas.ts`, sin dependencias. `npm run esquemas` genera `traits.schema.json`, asociado en `.vscode/settings.json`.

### Criterios de aceptación

- Los datos cargan. Un costo 0 o con decimales, un stat o un flag desconocidos, un modificador de valor 0, una necesidad, un trait excluido o una raza que no existen, un trait que se excluye a sí mismo, un factor negativo, un campo desconocido y un id repetido no cargan, y el error nombra el archivo, el id y el campo.
- Una raza con un trait innato que no existe, que la raza no puede tener o que excluye a otro de sus innatos no carga.

---

## 2. Los traits de un actor

Archivos: `src/entidades/Entidad.ts`, `src/entidades/Actor.ts`, `src/entidades/EntidadFactory.ts`, `src/entidades/traits/traits.ts` (nuevo), `src/entidades/stats/stats.ts`, `src/entidades/stats/tipos.ts`, `src/entidades/stats/derivados.ts`, `src/entidades/necesidades/Necesidades.ts`, `src/entidades/actividades/dormir.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **TRA-1**: `actor.traits` son los ids de los traits elegidos (estado de la instancia), en el orden de los datos y sin repetir; sin ninguno, `[]`. `EntidadFactory.crearEntidad(id, { raza, traits })` se los da (lanza `Trait desconocido: <id>` si uno no existe). `traitsDe(entidad)`: los datos de sus traits, primero los innatos de su raza y después los elegidos, sin repetir.
- **TRA-2**: `Stats` suma los `modificadores` de los traits en cada lectura (`modificadoresDeTraits`, fuente `trait:<id>`, nombre el del trait), después de los de la raza y antes que los demás. `Stats.explicar` los cuenta en `base`: un stat cambiado solo por la raza y los traits no lleva `▲` ni `▼`. Un actor nuevo empieza con la salud máxima de sus traits.
- **TRA-3**: `Necesidades.ritmo(actor, id)` multiplica el factor de la raza por el de cada trait. Con un factor 0, el actor no tiene esa necesidad.
- **TRA-4**: `actor.flags` es el conjunto de su definición más los `agregaFlags` y menos los `quitaFlags` de sus traits (inmutable, como el de la definición). Sin traits que cambien flags, es el de la definición.
- **TRA-5**: El stat derivado `alerta` (`Alertness`, mínimo 0) tiene como base la `WIS`. Dormir lo usa en vez de la `WIS`: con un enemigo cerca, cada paso se despierta con una chance de `alerta` %.
- **TRA-6**: `serializar` guarda `traits` (si tiene alguno); `deserializar` los restaura y lanza un error que nombra al actor si uno ya no existe. Un actor guardado sin traits queda sin traits.

### Criterios de aceptación

- Un jugador con ojo de halcón ve 4 tiles más (`Vision 23: base 19, +4 (hawk eye)`, sin `▲`); uno robusto empieza con 10 de vida más, la máxima; un actor sin traits, los valores de su definición.
- Un enano tiene el trait innato de la visión en la oscuridad: ve 5 tiles sin luz, como antes, y `traitsDe` lo incluye aunque no lo eligió.
- Un jugador con metabolismo rápido tiene hambre más rápido: después de 4 horas, el 150 % de la carencia que suma uno sin traits; un elfo con metabolismo rápido, el 112,5 %.
- Un analfabeto no tiene el flag `LEE`: no puede leer el manual del flechero (`You can't read.`) pero sí el patrón de la armadura de cuero. Los flags de su definición no cambian.
- `alerta` vale la `WIS` sin traits; con el sueño liviano, 30 más. Dormido con un enemigo cerca, un jugador de `alerta` 0 no se despierta nunca.
- Guardar y cargar conserva los traits y sus stats; con un trait que ya no existe, cargar falla con un error que lo nombra.

---

## 3. Elegir: puntos y restricciones

Archivos: `src/entidades/traits/eleccion.ts` (nuevo), `src/utils/partida/nuevaPartida.ts`, `src/utils/partida/Partida.ts`.

### Requisitos

- **TRE-1**: Una elección es `{ raza, traits }`. `puntosRestantes(eleccion)`: `PUNTOS_DE_TRAITS` menos el costo de los elegidos (los negativos suman); `puntosPorDefectos(eleccion)`: lo que dan los negativos.
- **TRE-2**: `motivoParaElegir(eleccion, id)`: por qué no se puede agregar el trait, o `undefined`: que ya lo tiene (`Your race already has it.` si es innato), que no es para su raza (`Only available to the dwarf race.`, `Not available to the half-elf race.`), que lo excluye uno que tiene (`It can't go with near-sighted.`), que no alcanzan los puntos (`Not enough points: it costs 2 and you have 1 left.`) o que los defectos ya dan el máximo (`Drawbacks can't give more than 4 points.`).
- **TRE-3**: `motivoParaQuitar(eleccion, id)`: por qué no se puede sacar un trait elegido (los puntos que da un negativo ya se gastaron: `You've spent the points it gives: remove an advantage first.`), o `undefined`.
- **TRE-4**: `motivoContraLaEleccion(eleccion)`: el primer problema de una elección completa, o `undefined`: un trait que no existe (`Trait desconocido: <id>`) o lo de TRE-2 para cada uno contra los anteriores, primero los defectos (que dan los puntos) y después las ventajas, en el orden de la elección. `comenzarNuevaPartida(modo, raza, traits = [])` y `Partida.empezarNueva(modo, raza, traits)` los reciben; con una elección inválida, lanza `Traits inválidos: <motivo>` sin tocar la partida en curso.

### Criterios de aceptación

- Sin traits quedan 2 puntos; con ojo de halcón (1) y frágil (−2), 3.
- Ojo de halcón no se puede elegir con miope, ni miope con ojo de halcón; el sueño liviano no es para un semielfo; la sangre de forja solo es para un enano; la visión en la oscuridad de un enano dice que su raza ya la tiene.
- Con 1 punto, un trait de 2 dice que no alcanzan; con frágil y torpe (4 puntos de defectos), un tercer defecto dice que ya dan el máximo.
- Con frágil, robusto no se puede (se excluyen); con frágil y dos ventajas de 2, quitar frágil dice que sus puntos ya se gastaron.
- `comenzarNuevaPartida` con una elección inválida lanza un error y no empieza la partida.

---

## 4. Contenido

Archivos: `src/datos/traits.json`, `src/datos/razas.json`.

### Requisitos

- **TRC-1**: Los traits (provisorios; el nombre en inglés):

| Trait | Costo | Qué hace | Restricciones |
|---|---|---|---|
| `robusto`, `robust` | 2 | `CON` +2 | excluye `fragil` |
| `ojo_de_halcon`, `hawk eye` | 1 | visión +4 | excluye `miope` |
| `vision_en_la_oscuridad`, `dark sight` | 3 | visión en la oscuridad +4 | — |
| `aprende_rapido`, `quick learner` | 2 | aprendizaje +20 | — |
| `dedos_habiles`, `nimble fingers` | 1 | forzar cerraduras +15, ritmo de crafteo +10 | excluye `torpe` |
| `recolector`, `forager` | 1 | ritmo de recolección +25 | — |
| `sueno_liviano`, `light sleeper` | 1 | alerta +30 | excluye `sueno_pesado`; no el semielfo |
| `piel_gruesa`, `thick skin` | 2 | armadura +1 | — |
| `sangre_de_forja`, `forge-blooded` | 1 | ritmo de crafteo +20 | solo el enano |
| `fragil`, `frail` | −2 | `CON` −2 | — |
| `miope`, `near-sighted` | −1 | visión −6 | — |
| `torpe`, `clumsy` | −2 | `DEX` −2 | — |
| `metabolismo_rapido`, `fast metabolism` | −1 | hambre ×1,5, sed ×1,25 | — |
| `analfabeto`, `illiterate` | −1 | sin `LEE` | — |
| `sueno_pesado`, `heavy sleeper` | −1 | alerta ×0,5 | no el semielfo |

- **TRC-2**: El enano tiene `vision_en_la_oscuridad` como trait innato, en lugar del modificador de su raza.

### Criterios de aceptación

- Los datos cargan.
- El balance (`tests/entidades/balance.test.ts`): un humano frágil y torpe (los defectos más duros) sigue ganando los duelos contra el goblin, el esqueleto y el zombi al menos el 80 % de las veces.

---

## 5. Interfaz: elegirlos y verlos

Archivos: `src/vistas/menuprincipal/MainScreen.tsx`, `src/vistas/gamescreen/utils/describirTrait.ts` (nuevo), `src/vistas/gamescreen/utils/describirRaza.ts`, `src/vistas/gamescreen/utils/describirPersonaje.ts`, `src/vistas/gamescreen/utils/describirStat.ts`.

### Requisitos

- **TRI-1**: En la ventana de partida nueva, después de la raza, se eligen los traits (`Choose your traits`, con `Points left: 2` a la vista): una `ListaDeOpciones` con `Start the game` primero y después una opción por trait en el orden de los datos, agrupadas (`Advantages`, `Drawbacks`), con una letra, `[x]` o `[ ]`, el nombre y el costo (`costs 1`, `gives 2`, `innate`), y al lado (`detalleAlLado`) la descripción, lo que cambia y sus restricciones. Elegir un trait lo agrega o lo quita; uno que no se puede agregar o quitar está deshabilitado con el motivo. `Start the game` empieza con la raza y los traits elegidos. Escape vuelve a la raza.
- **TRI-2**: `describirTrait(trait)`: lo que cambia, una línea por cosa, como `describirRaza` (`+4 Vision`, `×0.5 Alertness`, `Gets hungry 50 % faster.`) y los flags (`Can't read: only learns from drawings.`). `restriccionesDelTrait(trait)`: `Can't go with near-sighted.`, `Only available to the dwarf race.`, `Not available to the half-elf race.`. `describirRaza` agrega una línea por trait innato (`Innate: dark sight.`), después de los stats.
- **TRI-3**: La pantalla del personaje tiene el grupo `Traits` después de `Race`: una línea por trait (`Hawk eye`, `Dark sight (innate)`) y, al resaltarla, su descripción y `describirTrait`. Sin traits, no está. `alerta` aparece en `Other`, con su descripción; la de la `WIS` dice que da alerta.

### Criterios de aceptación

- Partida nueva: elegir la raza pide los traits, con `Points left: 2`. Elegir ojo de halcón lo marca y deja `Points left: 1`; volver a elegirlo lo quita. Miope queda deshabilitado con el motivo mientras está ojo de halcón. `Start the game` empieza una partida con esos traits; Escape vuelve a la raza.
- Un enano ve la visión en la oscuridad como innata, deshabilitada y marcada.
- La pantalla del personaje de un jugador miope tiene `Traits` con `Near-sighted` y, al resaltarlo, `-6 Vision`.

### Fuera de alcance

La pantalla de creación completa, los puntos de stats, el nombre, los trasfondos y los personajes armados (28); los traits de la magia (sangre arcana, torpe con la magia: 34); traits de los NPC; traits que se ganan o se pierden durante la partida (mutaciones, adicciones); reglas especiales que todavía no tienen un sistema (sigilo, nadar: 36; el frío: 31); y las relaciones con las facciones por trait.

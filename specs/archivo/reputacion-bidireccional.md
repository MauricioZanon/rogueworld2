# Especificación: reputación bidireccional

Hoy la relación entre un actor y una facción sale de dos mecanismos separados. Por un lado está la **actitud** fija de `facciones.json` (`aliado`/`neutral`/`hostil`, más la de la raza). Por otro, la **reputación** del actor, que solo sirve para empeorar: con −30 o menos, la facción es hostil. Subirla no hace nada. Con 100 de reputación con los goblins, un goblin ataca igual, porque `goblins → jugador` es `hostil` en los datos.

Esta especificación reemplaza los dos mecanismos por **un solo número por par**, de −100 a 100. Los datos dan el valor inicial y la reputación del actor lo reemplaza. La actitud se deduce siempre del número, en los dos sentidos: baja y sube. Quedan aparte las facciones **implacables** (no muertos, depredadores), cuya relación es fija.

Formato y flujo como en `specs/archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño y fuera de alcance. Cambia lo descrito en `docs/facciones.md`, `docs/aldeas.md` (Reputación) y `docs/razas.md` (`relaciones`), y la spec archivada `specs/archivo/32-aldeas-npc-y-comercio.md` (REP-1, REP-2) queda reemplazada en ese punto.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Relaciones numéricas en los datos | Hecho | — |
| 2 | La relación entre dos actores | Hecho | 1 |
| 3 | Cambiar la reputación y avisarlo | Hecho | 2 |
| 4 | La interfaz | Hecho | 3 |

Implementada en diciembre de 2026: el sistema está descrito en `docs/facciones.md` y en la sección Reputación de `docs/aldeas.md`, y los tests, en `tests/entidades/reputacionBidireccional.test.ts` (más los ajustes de `tests/aldea/`, `tests/datos/` y `tests/vistas/`).

### Decisiones de diseño (diciembre 2026)

- **Una sola escala**: la relación es un número de `REPUTACION_MINIMA` (−100) a `REPUTACION_MAXIMA` (100). `actitudDeValor(valor)`: con `UMBRAL_HOSTIL` (−30) o menos, `hostil`; con `UMBRAL_ALIADO` (30) o más, `aliado`; en el medio, `neutral`. Las actitudes siguen existiendo como resultado (`Actitud`, `Facciones.entre`), así que la IA, el ruido, el curandero y los motivos para no atacar no cambian: solo cambia de dónde sale la actitud.
- **Simétrica y única entre facciones**: el par `goblins ↔ jugador` tiene un solo valor. Se puede escribir en cualquiera de las dos facciones. Escribirlo en las dos con valores distintos es un error de validación.
- **La reputación es ese mismo número, propio del actor**: `reputacionCon(actor, faccion)` es `actor.reputacion[faccion]` si existe y, si no, el valor base del par (la raza o la facción del actor con esa facción). Solo se guarda lo que difiere de la base.
- **Entre dos actores se usa un único valor**: el explícito, si alguno de los dos tiene reputación propia con la facción del otro. Si los dos tienen, el más bajo. Si ninguno, la base. Así, el jugador con 100 con los goblins es aliado de cualquier goblin, aunque el goblin no tenga nada guardado.
- **Implacables**: una facción con `implacable: true` no mira la reputación. Su relación con cada facción es siempre la de los datos (y la raza). La reputación con ella se puede guardar, pero no tiene efecto, y la interfaz no la muestra. Hoy son implacables `no_muertos` y `depredadores`.
- **Un aliado por reputación es un aliado**: como cualquier aliado, no se puede atacar (`It's your ally.`), lo cura el curandero y recibe los avisos de la IA. Para volver a poder atacarlo hay que bajar de 30.
- **Las partidas guardadas siguen sirviendo sin cambiar `VERSION_DEL_GUARDADO`**: hasta ahora la reputación guardada era absoluta (partía de 0, sin ceros). Ahora, una facción sin valor guardado toma la base de los datos, y para los pares que eran `neutral` (base 0) eso da lo mismo que antes. Los pares que eran `hostil` arrancan en −50, que sigue siendo hostil.

### Por qué este orden

1. **Los datos**: el esquema numérico, la simetría, `implacable` y la conversión de los JSON actuales. Lo demás lee de acá.
2. **`Facciones.entre`**: la regla única entre dos actores, que usan la IA y las acciones.
3. **Cambiar la reputación**: el tope, los avisos al cruzar un umbral (para los dos lados) y el debug.
4. **La interfaz**: la pantalla del personaje y la de la raza.

---

## 1. Relaciones numéricas en los datos

Archivos: `src/datos/esquemas/facciones.ts`, `src/datos/esquemas/razas.ts`, `src/datos/cargarFacciones.ts`, `src/datos/cargarRazas.ts`, `src/datos/facciones.json`, `src/datos/razas.json`, `src/entidades/Facciones.ts`, `src/mapa/fauna/Fauna.ts`, `npm run esquemas`.

### Requisitos

- **RB-1**: En `esquemaFaccion`, `relaciones` es un registro `id → número entero` de −100 a 100, y `actitudPorDefecto` se reemplaza por `relacionPorDefecto` (el mismo rango; sin el campo, 0). Se agrega `implacable` (booleano opcional).
- **RB-2**: `cargarFacciones` da un error si un par está definido en las dos facciones con valores distintos (`goblins: relaciones: jugador: −50 no coincide con jugador: relaciones: goblins: 0`). Si coinciden, no es un error.
- **RB-3**: `Facciones.valorBase(a?, b?)`: si `a === b`, `REPUTACION_MAXIMA`. Si el par tiene valor (en `a` o en `b`), ese valor. Si no, el menor de los `relacionPorDefecto` de las dos (una facción que falta o no existe cuenta como 0). `Facciones.relacion(a?, b?)` pasa a ser `actitudDeValor(valorBase(a, b))`.
- **RB-4**: En `razas.json`, `relaciones` es un número por facción (el mismo rango): el valor base del par entre la raza y esa facción. Reemplaza al de las facciones del actor, como hoy reemplaza la actitud.
- **RB-5**: Los JSON se convierten sin cambiar el comportamiento actual: `hostil` → −50, `neutral` → 0, `aliado` → 50. `no_muertos` (`relacionPorDefecto: −50`) y `depredadores` (`relacionPorDefecto: −50`, `fauna: 0`) son `implacable`. Las relaciones de `goblins` y `bandidos` entre sí se escriben una sola vez (en `goblins`), y la de `goblins` con `no_muertos` se borra: la da el `relacionPorDefecto` de los no muertos.

### Criterios de aceptación

- `Facciones.valorBase('goblins', 'jugador')` y `('jugador', 'goblins')` son los dos −50; `Facciones.relacion` da `hostil`.
- `Facciones.valorBase('no_muertos', 'aldeanos')` es −50 (por defecto); `('depredadores', 'fauna')`, 0.
- Una facción con `relaciones: { b: 10 }` y otra `b` con `relaciones: { a: 20 }` da un error de validación; con 10 y 10, ninguno.
- Un valor de 150 o `"hostil"` en `relaciones` da un error de validación (de facciones y de razas).
- `esHostilAlJugador` (`Fauna.ts`) sigue dando lo mismo para cada animal de `actores.json`.
- Con los datos convertidos, los tests actuales de facciones, razas y fauna siguen pasando sin cambiar lo que esperan.

---

## 2. La relación entre dos actores

Archivos: `src/entidades/Facciones.ts`, `src/entidades/reputacion.ts`.

### Requisitos

- **RB-6**: `reputacionBase(actor, faccion)`: la relación de la raza del actor con la facción, si la raza la define; si no, `Facciones.valorBase(actor.faccion, faccion)`. `reputacionCon(actor, faccion)` = `actor.reputacion[faccion] ?? reputacionBase(actor, faccion)`.
- **RB-7**: `Facciones.valorEntre(a, b)`, el número del par de actores:
  1. Misma facción: `REPUTACION_MAXIMA`.
  2. Si la facción de alguno es `implacable`: el más bajo entre la base de `a` con la facción de `b` y la de `b` con la de `a` (`reputacionBase`, sin reputación).
  3. Si alguno de los dos tiene reputación propia con la facción del otro (`actor.reputacion[...]` definido): la más baja de esas.
  4. Si no: el más bajo de las dos `reputacionBase`.
- **RB-8**: `Facciones.entre(a, b)` = `actitudDeValor(valorEntre(a, b))`. `hostilPorReputacion` desaparece: `sonEnemigos`, `ofensaDeAtacar` y `motivoParaNoAtacar` usan `entre` como hoy.

### Criterios de aceptación

- El jugador con reputación 100 con `goblins`: un goblin no es su enemigo (`sonEnemigos` es `false`) y `entre` da `aliado`. Con 0, `neutral`. Sin reputación guardada, `hostil`.
- El jugador con 100 con `no_muertos`: un esqueleto sigue siendo hostil.
- El jugador con −40 con `aldeanos`: un aldeano es hostil; sin reputación guardada, neutral.
- Un aliado por reputación: `motivoParaNoAtacar` da `It's your ally.`, `ofensaDeAtacar` da `undefined`.
- Un goblin con reputación −60 con `aldeanos` y un aldeano sin nada: hostiles. Con un humano y un elfo (las relaciones de la raza con los depredadores), el resultado es el mismo que hoy.
- *(regresión)* El caso que motivó esta spec: el debug pone la reputación con los goblins en 100, se crea un goblin junto al jugador y, después de varios turnos, el goblin no atacó.

---

## 3. Cambiar la reputación y avisarlo

Archivos: `src/entidades/reputacion.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/debug/actores.ts`, `src/entidades/Actor.ts`, `src/entidades/Entidad.ts`, `src/entidades/serializacion.ts`, `src/utils/eventos/Eventos.ts`, `src/vistas/gamescreen/utils/mensajesDeAldea.ts`.

### Requisitos

- **RB-9**: `cambiarReputacion(actor, faccion, cantidad)` parte de `reputacionCon` (que incluye la base) y limita el resultado a [−100, 100]. Si el resultado es igual a `reputacionBase`, la facción sale de `actor.reputacion` (sin valores iguales a la base, en lugar de sin ceros). `REPUTACION_MINIMA` y `REPUTACION_MAXIMA` se mudan del debug a `reputacion.ts`.
- **RB-10**: El evento `reputacion` lleva `actitudAntes` y `actitudDespues` (de `actitudDeValor`) en lugar de `hostil`. `mensajesDeAldea` avisa al jugador cuando cambia la actitud: `The goblins are now hostile to you.`, `The goblins are no longer hostile to you.`, `The goblins are now your allies.`, `The goblins are no longer your allies.`. Con una facción implacable no hay aviso.
- **RB-11**: Atacar a un neutral sigue restando `PERDIDA_POR_ATAQUE` (50), ahora desde el valor actual (base incluida).
- **RB-12**: `fijarReputacion` (debug) usa el rango de `reputacion.ts` y pone el valor absoluto.

### Criterios de aceptación

- `cambiarReputacion(jugador, 'goblins', +80)` sin nada guardado: queda en 30, `actitudAntes` es `hostil` y `actitudDespues` es `aliado`.
- Subir a 200 deja 100; bajar a −500 deja −100.
- Volver a −50 con los goblins borra la entrada de `jugador.reputacion`.
- Atacar a un aldeano neutral (base 0) deja −50 y lo vuelve hostil, como hoy.
- Guardar y cargar conserva la reputación cambiada, también un valor positivo.
- Una partida guardada antes de este cambio, con `reputacion: { aldeanos: -50 }`, carga con los aldeanos hostiles y los goblins hostiles.

---

## 4. La interfaz

Archivos: `src/vistas/gamescreen/utils/describirPersonaje.ts`, `src/vistas/gamescreen/utils/describirRaza.ts`, `src/vistas/gamescreen/components/VentanaDebug.tsx`.

### Requisitos

- **RB-13**: El grupo `Reputation` de la pantalla del personaje lista cada facción no implacable distinta de la del jugador, con el valor (`reputacionCon`) y la actitud (`Goblins: -50 (hostile)`). El detalle explica los umbrales: `At -30 or less, they are hostile to you; at 30 or more, they are your allies.`
- **RB-14**: `describirRaza` muestra las relaciones de la raza con su actitud (`Predators: neutral`), como hoy.
- **RB-15**: El debug lista todas las facciones con `reputacionCon` (la base incluida), y marca las implacables con `(implacable)`, porque cambiarlas no tiene efecto.

### Criterios de aceptación

- Con una partida nueva, el grupo `Reputation` muestra `Goblins: -50 (hostile)`, `Villagers: 0 (neutral)`, `Animals: 0 (neutral)` y `Bandits: -50 (hostile)`, y no muestra a los no muertos, a los depredadores ni al jugador.
- Con 40 con los aldeanos, muestra `Villagers: 40 (ally)`.

---

## Fuera de alcance

- **Formas de subir la reputación jugando** (misiones, regalos, comerciar, matar enemigos de la facción). Por ahora solo sube con el debug; la spec deja el número listo para que la usen.
- **Reputación entre facciones que cambia con el tiempo** (guerras, alianzas): los datos dan el valor base y es fijo.
- **Que un aliado por reputación te siga o pelee a tu lado**: la IA ya trata a los aliados como hoy, sin comportamientos nuevos.
- **Atacar a un aliado con confirmación**, como a un neutral: hoy no se puede, y se mantiene.

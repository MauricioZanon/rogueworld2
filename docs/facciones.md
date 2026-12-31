# Facciones

**Facciones** (`src/datos/facciones.json`, validadas por `datos/cargarFacciones.ts` dentro de `cargarDefiniciones`, que las devuelve en `facciones`; no son definiciones ni heredan): `id`, `nombre`, `relacionPorDefecto` (de −100 a 100, por defecto 0), `relaciones` (un número de −100 a 100 por id) e `implacable`. Un actor tiene `faccion` (validada al cargar).

**Una sola relación por par** (spec `specs/archivo/reputacion-bidireccional.md`): la relación entre dos facciones es un número (`RELACION_MINIMA` −100 a `RELACION_MAXIMA` 100, en `datos/esquemas/facciones.ts`) y la actitud sale de él con `actitudDeValor` (`entidades/Facciones.ts`): con `UMBRAL_HOSTIL` (−30) o menos, `hostil`; con `UMBRAL_ALIADO` (30) o más, `aliado`; en el medio, `neutral`. El par se escribe en cualquiera de las dos facciones; si está en las dos con valores distintos, `cargarFacciones` da un error. `Facciones.valorBase(a, b)`: la misma facción, 100; el valor del par, si está; si no, el menor de los `relacionPorDefecto` (sin facción o sin el campo, 0). `Facciones.relacion(a, b)` es su actitud (la usa `esHostilAlJugador` de la fauna). La carga `Definiciones.recargar`; `Facciones.todas()` las lista en el orden de los datos.

**Entre dos actores**, `Facciones.valorEntre(a, b)` y su actitud, `Facciones.entre(a, b)` (todo lo que compara actores usa `entre`, no `relacion`):
1. La misma facción: 100 (aliados).
2. Si la facción de alguno es `implacable`, la base del par, sin mirar la reputación.
3. Si alguno tiene reputación propia con la facción del otro (`actor.reputacion[faccion]`), la más baja de esas (ver Reputación en Aldeas).
4. Si no, la base: la relación que define la raza de alguno con la facción del otro (la más baja, si son dos; ver Razas) o, si ninguna la define, `valorBase` de sus facciones.

`reputacionBase(actor, faccion)` es lo mismo desde un solo actor: la de su raza o la de su facción. Así, con 100 de reputación con los goblins, el jugador es aliado de cualquier goblin, aunque los datos digan −50.

Hoy: `player`, `goblins` (−50 con jugador, aldeanos y bandidos), `undead` (implacables, −50 con todos), `villagers` (los de las aldeas, ver Aldeas), `animals` (neutral), `predators` (implacables, −50 con todos salvo 0 con la fauna), `troglodytes` y `constructs` (implacables, −50 con todos: los trogloditas y los gólems, ver Criaturas) `sorcerers` (el hechicero de la torre y sus gólems: neutral; ver Magia) y `bandits` (−50 con jugador y aldeanos, y con los goblins por el par que escriben ellos: el `bandit` y el `bandit_archer`, ver Locaciones). Se puede atacar a un neutral (no a uno mismo ni a un aliado, tampoco a uno que lo es por reputación: `motivoParaNoAtacar`), pero si no es un `ANIMAL` baja la reputación con su facción (`ofensaDeAtacar`, ver Aldeas). `sonEnemigos(a, b)` es verdad si `entre` da `hostil` o si uno provocó al otro (ver Fauna y caza); `sonEnemigosPorFaccion`, sin las provocaciones.

**Los que siguen a alguien** (ver Seguidores): cuentan como su jefe en `valorEntre` y `sonEnemigos` (`representante`), y los de un mismo grupo son aliados. Un cautivo atado no es enemigo de nadie.

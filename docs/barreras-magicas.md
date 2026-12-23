# Barreras mágicas

**Barreras mágicas** (spec `specs/archivo/37-barreras-magicas.md`): la magia es una forma más de pasar barreras.

**Solo con magia**: `sealed_door`, `sealed_portcullis` (las ruinas antiguas) y `living_rock` (`pisoEquivalente: stone_floor`; también la cava un pico de acero, `CAVAR` 3: ver Materiales y equipo), intransitables con `paso` sin `con` (`A magic seal holds the door shut.`); los transforma el `transforma` de `break_seal` (mente 1: en `closed_door` / `portcullis`; la palanca solo alterna `portcullis`) y `shape_stone` (tierra 2: en `stone_floor`, también la `stone_wall`).

**Bajo el agua**: `flooded_passage` (el pasaje inundado: `paso` con `NADA`, el efecto `water_breathing` o `JUGADOR`; `peligro` `drowning`, que se renueva cada turno sin reiniciar el pulso: daña 8 cada 10 s, salvo con `water_breathing`); El jugador puede cruzarlos igual, conteniendo la respiración y perdiendo vida (ver Transitabilidad por actor); con `water_breathing`, sin daño, también el agua profunda. Lo dan el hechizo `water_breathing` (vida) y la `water_breathing_potion`.

**El pantano**: `cursed_mire` (`peligro` `marsh_sick`, 6 h, que evoluciona en `rotting`, permanente y con daño periódico: no deja dormir; salvo a quien ya tiene una de las dos); `cleanse` quita las dos y el `bitter_tonic` quita la podredumbre y aplica la fiebre.

**Frío**: `inner_warmth` (elementos, +10 a `abrigo` 1 h).

**Dónde**: los grimorios (elementos, mente y tierra), el curandero (respirar bajo el agua; lleva dos tónicos), el ermitaño (calor interior) y los pergaminos en el `botin` (desde el nivel 2).

**Pistas** (`entidades/magia/barreras.ts`): `hechizosQueAbren(terreno)`, `pistasParaPasar(actor, terreno)` (`The spell break seal could open it.`, `The spell water breathing would get you through.`), `pistasParaElPeligro` (los que aplican un efecto de su `salvo`: `The spell water breathing would protect you.`): las nombra `describirTile` aunque el jugador no las conozca; `hechizoParaElTile(actor, tile)` (el primer hechizo disponible de objetivo `tile` que transforma ese terreno) es la acción `lanzarSobre` de `accionesPosibles` (`Cast break seal (55%)`, nunca por defecto; en el menú contextual y en el comando interactuar).

**Locaciones**: las ruinas antiguas sellan los rastrillos de su cámara, la mina tiene una cámara en roca viva (`camaraProfunda`), las `sunken_ruins` (`mapa/sumergidas/RuinasSumergidasFactory.ts`, fábrica `sumergidas`: una isla en el agua profunda de un lago y, abajo, un pasaje inundado de `16 + 2 × nivel` con una bolsa de aire en el medio y una cámara con una puerta sellada, un cofre y zombis) y el `cursed_mire` (`mapa/pantano/PantanoMalditoFactory.ts`, fábrica `pantano`: barro maldito a 8 tiles del centro, un sarcófago con botín en el medio, un tónico y vendas en el borde y zombis alrededor). No agrega estado para guardar.

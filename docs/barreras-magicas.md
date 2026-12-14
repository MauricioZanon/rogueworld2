# Barreras mágicas

**Barreras mágicas** (spec `specs/archivo/barreras-magicas.md`): la magia es una forma más de pasar barreras.

**Solo con magia**: `puerta_sellada`, `rastrillo_sellado` (las ruinas antiguas) y `roca_viva` (`pisoEquivalente: piso_piedra`), intransitables con `paso` sin `con` (`A magic seal holds the door shut.`); los transforma el `transforma` de `romper_sello` (mente 1: en `puerta_cerrada` / `rastrillo_cerrado`; la palanca solo alterna `rastrillo_cerrado`) y `moldear_piedra` (tierra 2: en `piso_piedra`, también la `pared_piedra`).

**Bajo el agua**: `agua_sumergida` (el pasaje inundado: `paso` con `NADA` o el efecto `respirar_agua`; `peligro` `ahogo`, que se renueva cada turno sin reiniciar el pulso: daña 8 cada 10 s, salvo con `respirar_agua`); `respirar_agua` deja pisar también el agua profunda. Lo dan el hechizo `respirar_bajo_el_agua` (vida) y la `pocion_respirar_agua`.

**El pantano**: `barro_maldito` (`peligro` `fiebre_del_pantano`, 6 h, que evoluciona en `podredumbre`, permanente y con daño periódico: no deja dormir; salvo a quien ya tiene una de las dos); `purificar` quita las dos y el `tonico_amargo` quita la podredumbre y aplica la fiebre.

**Frío**: `calor_interior` (elementos, +10 a `abrigo` 1 h).

**Dónde**: los grimorios (elementos, mente y tierra), el curandero (respirar bajo el agua; lleva dos tónicos), el ermitaño (calor interior) y los pergaminos en el `botin` (desde el nivel 2).

**Pistas** (`entidades/magia/barreras.ts`): `hechizosQueAbren(terreno)`, `pistasParaPasar(actor, terreno)` (`The spell break seal could open it.`, `The spell water breathing would get you through.`), `pistasParaElPeligro` (los que aplican un efecto de su `salvo`: `The spell water breathing would protect you.`): las nombra `describirTile` aunque el jugador no las conozca; `hechizoParaElTile(actor, tile)` (el primer hechizo disponible de objetivo `tile` que transforma ese terreno) es la acción `lanzarSobre` de `accionesPosibles` (`Cast break seal (55%)`, nunca por defecto; en el menú contextual y en el comando interactuar).

**Locaciones**: las ruinas antiguas sellan los rastrillos de su cámara, la mina tiene una cámara en roca viva (`camaraProfunda`), las `ruinas_sumergidas` (`mapa/sumergidas/RuinasSumergidasFactory.ts`, fábrica `sumergidas`: una isla en el agua profunda de un lago y, abajo, un pasaje inundado de `16 + 2 × nivel` con una bolsa de aire en el medio y una cámara con una puerta sellada, un cofre y zombis) y el `pantano_maldito` (`mapa/pantano/PantanoMalditoFactory.ts`, fábrica `pantano`: barro maldito a 8 tiles del centro, un sarcófago con botín en el medio, un tónico y vendas en el borde y zombis alrededor). No agrega estado para guardar.

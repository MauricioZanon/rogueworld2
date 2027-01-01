# Stamina, estorbo, encumbrance, velocidad y correr

Lo que cansa y lo que frena a un actor (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`). Nada de esto usa el `RNG`. Los stats (`velocidad`, `staminaMaxima`, `recuperacionDeStamina`, `estorbo`) están en `entidades/stats/derivados.ts`.

## Velocidad por especie

La base del stat `velocidad` es `movimientoComp.velocidad` del actor (entero de 10 a 300, opcional) o `VELOCIDAD_BASE` (100). Una acción cualquiera, no solo moverse, cuesta `100 / velocidad` de lo normal: un lobo (160) hace 16 acciones por cada 10 del jugador, y un zombi (70), 7.

Hoy: el conejo y el ciervo, 200; el caballo, 180; el lobo, 160; el jabalí y el pez, 150; el oso, 140; la mula, 130; el esqueleto, 90; el zombi, 70; los demás, 100 (también el murciélago gigante, la rata y la araña). La `velocidad` de una montura es otra cosa: multiplica el costo del paso de quien la monta (ver Monturas y carros).

## Stamina (`entidades/stamina.ts`)

Una reserva como el maná: `staminaDe(actor)` es `actor.stamina` (estado, con decimales; sin el campo, llena) recortada a `staminaMaxima` = 4 × `CON` + 2 × `STR` (el jugador base, 60). Un actor sin atributos no tiene, y los no muertos son incansables (`aiComp.incansable`): no gastan nada ni se cansan.

**Qué gasta** (`gastarStamina(actor, cantidad, { caminando? })`):

| Qué | Constante | Cuánto |
|---|---|---|
| un ataque cuerpo a cuerpo | `GASTO_POR_ATAQUE` | 1 + el peso del arma en kg |
| un disparo o algo arrojado | `GASTO_POR_DISPARO` | 1 |
| esquivar un ataque | `GASTO_POR_ESQUIVA` | 0,5 |
| un paso caminando | `GASTO_POR_PASO` | 0,5 (montado, nada) |
| un paso nadando | `GASTO_POR_PASO_NADANDO` | 2, en lugar del de caminar (lo que nada por naturaleza, como el pez, no lo paga) |
| un paso en la balsa | `GASTO_POR_PASO_REMANDO` | 1, en lugar del de caminar (ver Pesca y botes) |
| un paso corriendo | `GASTO_POR_PASO_CORRIENDO` | 3, en lugar del de caminar |

Todo se multiplica por `multiplicadorDeGasto(actor)`: 1 + 0,03 por punto de estorbo + lo del encumbrance. Los ataques los cobra `golpear`; los pasos, `Avanzar`.

**La recuperación** corre con el reloj: `regenerar` llama a `recuperarStamina`, que suma `recuperacionDeStamina` (1 + ⌊`CON` / 5⌋, no menos de 1) por segundo de juego, salvo en el turno en que gastó en otra cosa que caminar (`actor.gastoStamina`, que no se guarda). Caminar gasta menos de lo que se recupera. Un NPC que despierta de la simulación por cercanía tiene la stamina llena (`llenarStamina`).

**Poca stamina**: por debajo de `UMBRAL_AGITADO` (25 %), el efecto `winded` (−3 `punteria` y `esquiva`); en 0, `spent` (−6, y −33 de `velocidad`). Son efectos permanentes que `fijarStamina`, la única que cambia el campo, pone y quita sola. No cuentan como algo que haya que curar (`necesitaCura`, en `AI-states/consumibles.ts`).

## Estorbo (`entidades/estorbo.ts`; en la interfaz, `Bulk`)

`armaduraComp.estorbo` (entero de 0 a 10, opcional): la armadura de cuero y el escudo de madera, 1; la cota de malla, 3. El stat `estorbo` es la suma de lo puesto, y cada punto quita 1 de `esquiva` y 2 de `sigilo` y de `lanzarHechizos` (`STATS_POR_ESTORBO`, con la fuente `estorbo`) y sube 3 % el gasto de stamina. `Stats` suma esos modificadores en cada lectura: no se guardan.

## Encumbrance (`entidades/encumbrance.ts`)

Se puede cargar más que el `pesoMaximo`, hasta `CARGA_MAXIMA` (2) veces. `nivelDeEncumbrance(actor)` (`inventario.ts`) sale de `UMBRALES_DE_ENCUMBRANCE`:

| Lo cargado | Nivel | `velocidad` | Gasto de stamina |
|---|---|---|---|
| hasta el 100 % | `normal` | — | — |
| más del 100 % | `cargado` (`encumbered`) | −10 | +25 % |
| más del 125 % | `muyCargado` (`heavily encumbered`) | −25 | +50 % |
| más del 150 % | `sobrecargado` (`overloaded`) | −50 | +100 %, y no corre |

- Como el estorbo, los modificadores se suman al leer el stat. Los mercaderes (`comercio`) están exentos: su mercadería no los frena.
- `puedeCargar` y `cantidadQuePuedeCargar` aceptan hasta 2 × `pesoMaximo` para el jugador y hasta 1 × para la IA. Vale para recoger, comprar y sacar de un contenedor, sin confirmación.
- Recolectar y craftear dejan en el suelo lo que pasa del 100 %: nadie queda encumbrado sin pedirlo.
- Quitarse la mochila o desmontar no se puede si quedaría por encima del 200 %.
- Los motivos no dicen el peso (`You can't carry that much.`): está en el sidebar.

## Correr (`entidades/correr.ts`)

Un modo del jugador, como andar sigiloso: `actor.corriendo`, con `corre`, `cambiarCorrer` (emite `correr`; no es una acción ni consume el turno) y `motivoParaNoCorrer` (también con una pierna malherida: `Your leg is too hurt to run.`, ver Partes del cuerpo). Cada paso (`Avanzar`) cuesta `COSTO_CORRIENDO` (0,5), gasta 3 de stamina y se oye a `RUIDO_AL_CORRER` (6) tiles, en lugar de los 2 de caminar.

- No se corre montado, con un carro, con más del 150 % de carga, a oscuras (salvo quien ve sin luz a 2 tiles o más) ni exhausto.
- Prender correr apaga andar sigiloso, y al revés. Montar lo apaga.
- `correEstePaso` mira los motivos antes de cada paso: si ya no puede, apaga el modo y lo avisa (`correr` con `motivo`).
- Al quedar exhausto (`descansarSiNoDaMas`) deja de correr, y también el camino del clic o el viaje que seguía.
- Los NPC no tienen el modo: `HuirAI` da cada paso con `corriendoSiPuede`, mientras no esté agitado. Los que pelean en grupo se turnan para recuperar el aliento (ver IA táctica).

## Guardado

`stamina` y `corriendo` del actor (`entidades/serializacion.ts`), opcionales: sin ellos, llena y sin correr. No cambió `VERSION_DEL_GUARDADO`.

## Interfaz

- **El sidebar**: `Stamina 34 / 50` con `Winded` o `Spent` (`describirStamina.ts`), `Load 34 / 30 kg (encumbered)` (`describirCarga.ts`) y el botón `Run: on` / `Run: off` (`BotonDeCorrer.tsx`), cada uno con su explicación en el `title`. `winded` y `spent` no se repiten en la lista de efectos ni se anuncian en la consola.
- **El comando** `correr` (`R`, `Run`), también en el menú de acciones (`Stop running` mientras corre). `mensajesDeCorrer.ts` avisa los cambios: `You stop running. You're out of breath.`
- **La ventana del personaje** muestra la velocidad, la stamina, el estorbo y el encumbrance; la descripción de una armadura, `Bulk 4` y lo que quita.
- **Otros actores** (`describirVelocidad.ts`): `describirTile` dice `fast` o `slow` si la diferencia con el jugador es de 10 o más, y la enciclopedia, la velocidad de la especie en palabras (`Very fast: you can't outrun it.`).
- **Consejos**: `agitado` y `encumbrance` (ver Ayuda en el juego).

## Tests

`tests/entidades/stamina/stamina.test.ts`, `tests/entidades/stamina/correr.test.ts` y `tests/vistas/staminaEnLaInterfaz.test.tsx`. Lo que cambió en las peleas está en `docs/herramientas-de-balance.md`.

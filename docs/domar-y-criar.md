# Domar y criar

Animales que se amansan con comida y viven en un corral (spec `specs/archivo/68-domar-y-criar.md`): dan leche, huevos, lana y crías, y en invierno hay que darles forraje. Manso no es mascota: el ganado no pelea ni ocupa un cupo de seguidor, y los depredadores no lo cazan.

| Animal | Dónde | Confianza por comida | Da |
|---|---|---|---|
| `goat` | colinas y montañas; 45 monedas | 15 | un `flask_of_milk` por día, con un `empty_flask`; guarda 2. No en invierno |
| `sheep` | pradera; 40 monedas | 20 | 3 `wool` cada 60 días de primavera y verano, con algo que corte |
| `hen` | la granja abandonada; 12 monedas | 25 | un `egg` por día en el suelo del corral, hasta 5 por gallina. No en invierno |

## Datos

En `actores.json`: `domable` (`{ come, confianza }`, pide `ganado`), `ganado` (`{ pasto, forraje, precio, cria }`: los tiles de pasto que lo alimentan, cuántas unidades de cada item son la comida de un día, el precio final y la cría) y `produce` (`{ da, cantidad?, cada, estaciones?, maximo, herramienta?, usa?, accion? }`; sin `accion`, lo deja en el suelo). `comercio.ganado` es lo que vende un mercader.

## La confianza (`entidades/domar.ts`)

- `actor.confianza` es `{ de, valor, comioEn?, vistoEn }`, de 0 a 100. Se lee siempre con `confianzaDe`, que descuenta los días sin ver al jugador (−5 por día entero; un manso no pierde).
- **Darle de comer** (`acciones/Alimentar.ts`): de la mano (`darDeComer`, la acción `alimentar`), con 30 de confianza o más, suma lo de sus datos; del suelo (`comerDelSuelo`), la mitad. Cuenta una comida cada 8 horas: antes no tiene hambre y no come. Cada nivel de `animal_handling` suma un 5 %.
- **Va solo a la comida** (`AI-states/irPorLaComida.ts`, desde `DeambularAI`): la que ve a 6 tiles o menos, si el jugador no está a la vista, sin sigilo y cerca de ella.
- **Cuánto se deja acercar** es `distanciaDeHuidaAnte(animal, otro)`, que usa `amenazasALaVista`: baja en proporción a la confianza, y es 0 si el jugador lleva algo que le gusta y ya come de su mano. Con esto se lo puede alcanzar sin correrlo.
- En 100 es **manso** (`amansar`, evento `amansado`): `vincular` le pone el vínculo de un seguidor con la orden `esperar` y su `corral`. Comprado (`acciones/ComprarGanado.ts`) ya lo es.
- **Pegarle** a uno que confiaba le saca toda la confianza; si era propio, deja de serlo, y los otros a 6 tiles pierden 30 (`traicionar`). Con menos de 100, uno propio no se deja manejar hasta que se le dé de comer. Atacar a uno propio pide confirmar; `Slaughter` no espanta a nadie.

## Manejarlo

- `esManso`, `esGanado` y `ganadoDe(jefe)` los distinguen de los compañeros: `seguidoresDe` **no** los trae, así que no comen del jugador, no cobran, no usan escaleras ni oyen órdenes.
- `AI-states/GanadoAI.ts` (el `idle` mientras es manso): con un enemigo de su dueño a la vista huye, y después vuelve a su `lugar`; con `seguir` va detrás del dueño; con `esperar` deambula por su corral o a 3 tiles de donde lo dejaron. No pisa las tranqueras ni los comederos.
- `Lead` y `Leave here` no gastan el turno. Siguen 3 a la vez, como mucho.
- `Milk`, `Shear` y `Slaughter` son actividades (`actividades/atenderGanado.ts`: 2, 10 y 1 min); mientras tanto el animal se queda quieto. Lo que hacen al terminar está en `acciones/Ordenar.ts`.

## El corral (`mapa/corrales.ts`)

- `corralDe(tile)`: los tiles transitables conectados, hasta 100, que rodean cercos, muros y puertas, con o sin techo. Una puerta abierta es borde, pero no lo cierra. `null` es campo abierto. Se guarda hasta que cambia un terreno (`versionDelTerreno`).
- Todo pasa **por día y por fecha**, como los lazos: cada animal guarda en `corral.dia` hasta cuándo se calculó, y `revisarGanado` resuelve los días que faltan, el corral entero junto. Lo llama el `EventManager` cada hora de juego y al despertar los chunks (`ausente`). Volver a los 40 días da lo mismo que quedarse. No consume el `RNG` (`CANAL_DE_GANADO`, 20).
- **Comen** (`comerUnDia`, en `entidades/ganado.ts`) por orden de antigüedad: primero el pasto (6 tiles por cabra u oveja, 2 por gallina; nada con nieve ni en invierno) y lo que falta, del comedero (`trough`). En invierno, los que no entran en los tiles techados comen el doble. Al que no le alcanza, no come nada.
- **Con hambre** no dan ni crían. En un corral abierto se van a unos tiles de la tranquera y siguen siendo mansos; en uno cerrado mueren a los 10 días, con el cadáver fechado.
- **A campo abierto** no se mueren de hambre y dan si tienen pasto al lado, pero no crían.
- **Crías**: cada pareja de adultos comidos tiene una a los 40 días (la gallina, 20), sin contar el invierno, si el corral es cerrado y tiene 4 tiles para cada uno. `nacioEn` dice cuándo nació: por 30 días no da ni cría (`esCria`), y su cadáver da la mitad (`cadaverDe`).

## Construir y cocinar

- `fence` (intransitable, pero se ve por encima), `closed_fence_gate` / `open_fence_gate` (una puerta común, `ESTRECHO`) y `trough` (30 kg). Las tres se conocen desde el principio.
- `bundles_of_hay`: 8 fibras, 12 h, en el secadero o al sol (`alSol`, ver Recetas y crafteo), da 4 fardos.
- `fried_egg`, `wheel_of_cheese` (4 de leche y 2 de sal, devuelve los frascos; aguanta 120 días), `wool_coat` y 4 de lana en lugar del hilo de un `bolt_of_cloth`. El huevo entra en el guiso.

## Interfaz

- Mirar al animal (`describirGanado.ts`): `Wary`, `Curious` (30), `Trusting` (60) o `Tame` (100), qué le gusta después de la primera comida y, de uno propio, si es una cría, los días sin comer y si se lo puede ordeñar o esquilar.
- Mirar el comedero o una puerta del corral: `5 animals. Fodder for about 12 days.` y `The pen isn't closed.` `diasDeForraje` simula los días que vienen sin gastar nada.
- Moverse contra uno propio cambia de lugar; contra uno que come de la mano, le da de comer.
- `mensajesDeGanado.ts` (la consola), los consejos `corral` y `forraje`, y `Buy a hen (12 c)` en la conversación con el mercader.

## Guardado

`confianza`, `corral` y `nacioEn`, opcionales, en `entidades/serializacion.ts`: no cambió `VERSION_DEL_GUARDADO`.

## Pendiente

Los números son los de la spec, sin balancear. Uno para mirar: la partida empieza el 15 de la primavera, así que a la primera oveja le faltan días de primavera y verano para dar lana el primer año.

## Tests

`tests/ganado/`: `confianza`, `corral` e `interfaz`, sobre el campo de `corralDePrueba.ts`.

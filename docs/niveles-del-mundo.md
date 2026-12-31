# Niveles del mundo

Specs `specs/archivo/57-niveles-del-mundo.md` y `specs/archivo/58-amenaza-creciente.md`. Qué tan peligroso es cada lugar, quién aparece y qué se encuentra. Una criatura, un item o un grupo nuevo se reparte por el mundo solo con datos.

**El nivel** (`mapa/nivelDelMundo.ts`, sin dependencias del mapa): `nivelDelMundo(chunk, transcurrido?)`, de 1 a `NIVEL_MAXIMO` (8), suma `nivelPorDistancia` (1 cada `CHUNKS_POR_NIVEL`, 6 chunks del inicio), `nivelPorProfundidad` (`cz − 1`: el primer subsuelo no suma) y `nivelPorTiempo` (ver La amenaza creciente). `peligroDelNivel` lo dice en una palabra: `low` (1 y 2), `moderate` (3 y 4), `high` (5 y 6), `deadly` (7 y 8).

**De una locación**: `Locacion.nivel` es el del mundo en su centro en ese momento (las del inicio, 1) hasta que se construye; desde ahí es el guardado (`RegionesConstruidas.nivelDe`; `nivel` en `locaciones` de la partida). En una partida de antes, sin el campo, el que le daba su distancia, hasta 5.

**En los datos**, `niveles: { min?, max? }` (`esquemas/niveles.ts`, los dos incluidos; `aceptaNivel`) dice dónde aparece un grupo, una entrada de botín o una especie de la fauna. Los sorteos por peso son de `utils/porPeso.ts` (`porPeso`, `elegirPorPeso` —con una sola opción no pide un número— y `cantidadAlAzar`).

## La amenaza creciente

El mundo se vuelve más peligroso con el tiempo, pero solo en lo que falta explorar. `nivelPorTiempo(transcurrido)` suma 1 cada `DIAS_POR_NIVEL_DE_AMENAZA` (30) días sobrevividos (`diasSobrevividos`, en `utils/tiempo/Tiempo.ts`: días enteros desde el comienzo), hasta `NIVEL_MAXIMO_POR_TIEMPO` (3): el primer invierno ya suma 2 y el segundo año, 3.

- **Lo generado queda con el nivel de su fecha**: una locación guarda el suyo al construirse, y un chunk, cuándo se pobló (`RegistroDeFauna.pobladoEn`, que no cambia y se guarda; en una partida de antes, sin el campo, 0). Todo lo que pregunte por un lugar que ya existe tiene que usar esa fecha, no la de ahora: `nivelDelMundo(chunk, pobladoEn)`, `grupoDelChunk(chunk, pobladoEn)`.
- **Lo despejado queda despejado**: el tiempo no agrega enemigos en ningún lugar generado. Lo único que suma animales es la cría de un grupo con 2 o más vivos, hasta el tamaño que tuvo (ver Renovación del mundo).
- **El invierno**: un grupo de la facción `predators` de un chunk que se puebla en invierno tiene `EXTRA_DE_DEPREDADORES_EN_INVIERNO` (1) más. De los de presas queda una parte (`PRESAS_EN_INVIERNO`, 0,4): ver Fauna y caza.
- **Fuera de alcance**: eventos que traen enemigos (van a tener su especificación), bandas errantes, ataques a la base y elegir la velocidad de la amenaza.

Tests: `tests/amenaza/`.

## Encuentros

`encuentros.json` (`esquemas/encuentros.ts`, `cargarEncuentros.ts`, `RegistroDeEncuentros`): grupos `{ id, faccion, niveles, peso, rol?, jefe?, miembros: [{ id, cantidad, porNivel? }] }`. `encuentro(faccion, nivel, azar?, rol?)` (`mapa/locaciones/encuentros.ts`) elige uno por peso entre los que aceptan el nivel y devuelve los ids, con el jefe primero.

- `porNivel` se suma por cada nivel después del `min` del grupo y puede ser una fracción: se redondea la suma (0,5: uno más cada dos niveles).
- `rol`: `errantes` (deambulan), `guardianes` (esperan), `jefe` (aparece solo donde se lo pide) o `unico` (el de un lugar en particular, que lo pide por su id). Un grupo sin `rol` sirve para todo menos para jefe: es lo normal en uno nuevo. Si no hay ninguno del rol pedido, sale cualquiera de la facción que no sea `jefe` ni `unico` (`esAparte`).
- `grupo(id, nivel, azar?)` da los miembros de un grupo por su id: es como se pide uno `unico` (`barrow_court`, `spider_queens_brood`).
- Al cargar, cada facción que pide una locación (su `faccion` o un `extra`) tiene que tener un grupo en cada nivel desde el de su distancia mínima (1 las del inicio) hasta el 8: `nivelesSinGrupo`.

## Botín

`botin.json` (`esquemas/botin.ts`, `cargarBotin.ts`, `RegistroDeBotin`): tablas `{ id, entradas: [{ id | tabla, peso, niveles?, cantidad? }] }`. Una entrada es un item o un sorteo en otra tabla. `botin(tabla, nivel, cuantos, azar?)` (`mapa/locaciones/botin.ts`) hace `cuantos` sorteos. Al cargar se valida que los items y las tablas existan, que ninguna tabla se nombre a sí misma (tampoco a través de otras) y que todas tengan algo en cada nivel.

- `general` es la de los cofres de casi todas las locaciones. El peso de cada tabla que nombra es la cantidad de items que esa tabla tiene en ese nivel, así todos salen con la misma chance: al agregar un item a una de ellas, revisar su peso en `general` (y `tests/datos/encuentrosYBotin.test.ts`, que compara con las frecuencias de antes de las tablas).
- `weapons`, `armor`, `books` y `magic` tienen entradas solo de los primeros niveles, en los que `general` no las nombra: están para que la tabla sirva sola en cualquier nivel.
- El equipo se reparte por escalones (I: niveles 1 a 3; II: 3 a 5; III: 5 a 7; IV: 7 y 8, con poco peso): ver Materiales y equipo.
- `reward` es lo que da una aldea por despejar una locación (ver Encargos).
- `coins` da 5 por nivel. `farm_tools`, `dungeon_floor` y `grimoires` son las de la granja, los pisos del dungeon y la cámara de la torre. `food` y `materials` todavía no las usa ninguna locación.
- Un actor con `botin: { tabla, cuantos }` lo lleva, además de su `inventarioComp.inicial`, cuando lo crea la fábrica de una locación, con el nivel de ella (`habitantes.ts`: `darBotin`, `crearHabitante`): lo tienen las criaturas nuevas y, aparte, los jefes (`jefe.botin`; ver Criaturas).

## Las fábricas

Cada tipo de `locaciones.json` dice su `faccion` y su tabla de `botin`, que le llegan a la fábrica en el contexto; la fábrica pone los grupos con `Plano.encuentro(dx, dy, faccion, nivel, { dz, radio, aceptar, rol, puestos })` o, si reparte por pisos al azar, con `ponerGrupo` (`habitantes.ts`: el primero al azar y los demás alrededor), y los cofres con `Plano.botin(dx, dy, tabla, nivel, cuantos)` (los items y las monedas). `habitantes.factor` multiplica los grupos, y un `extra` puede ser `{ encuentro: faccion, cantidad }`: esa cantidad de grupos, con sus miembros repartidos por toda la locación. Lo que es de la escena (el barril de la granja, el cofre de la ermita, la llave del campamento) sigue en el código.

## Fauna

Cada especie de la `fauna` de un bioma puede tener `niveles` y `distanciaMinima` (en chunks del inicio): `grupoDelChunk` elige entre las que aceptan el nivel del chunk; si no hay ninguna, el chunk no tiene grupo. Los biomas del subsuelo tienen además `encuentros` (ver El subsuelo profundo). El lobo aparece desde los 3 chunks y el nivel 2 (solo; en manada, desde el 3); el oso, desde el nivel 3; las bestias de los niveles altos están en Criaturas.

## Interfaz

El sidebar dice `Danger: low` debajo del bioma (`zonaJugador.peligro`, `describirZona.ts`: `textoDelPeligro`), el cursor del mapa del mundo, el peligro del chunk (también sin explorar) y los rumores, el de la locación si tiene enemigos (`..., and that it's dangerous.`). Las locaciones de cada nivel están en Locaciones. El reporte de balance lista los enemigos de cada nivel desde estos datos (`enemigosDelNivel`, ver Herramientas de balance).

`textoDelPeligro` da el peligro de la fecha en que se pobló el chunk (en el primer subsuelo, el de la superficie que tiene encima; más abajo, el suyo) o, sin explorar, el de ahora; su `title` (`TITULO_DEL_PELIGRO`), en el sidebar y en el mapa, dice que lo que no se exploró se vuelve más peligroso con el tiempo. Arriba de la pantalla del personaje, `lineasDeSupervivencia` (`describirPersonaje.ts`): `Day 34 of your survival` y `Unexplored lands grow more dangerous with time: +1 danger.`

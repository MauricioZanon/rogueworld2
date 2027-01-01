# Agricultura, cocina y conservación

Spec `specs/archivo/55-agricultura-y-conservacion.md`: la comida se pudre según la temperatura, el agua sin hervir puede enfermar, se cultiva, se cocina y se conserva.

## Pudrirse (`entidades/perecedero.ts`)

Un item con `perecedero` (segundos que aguanta a temperatura normal; no en una luz) guarda `podredumbre` (cuánto se pudrió, en esos segundos), `revisadoEn` (hasta cuándo se contó) y, congelado, `porDescongelar`. Nada corre mientras nadie lo mira: `revisar(item)` suma lo que pasó desde `revisadoEn`, día por día, con el factor de la temperatura media del día (`mediaDelDia`, `mapa/invierno.ts`) y la `conservacion` del contenedor.

| Media del día | Factor (`FACTORES_DE_TEMPERATURA`) |
|---|---|
| menos de 0 °C | 0: se congela |
| 0 a 5 °C | 0,25 |
| 5 a 15 °C (bajo tierra, 12) | 0,5 |
| 15 a 25 °C | 1 |
| 25 °C o más | 1,5 |

- **El lugar** lo dicen los que tienen items: `Tile` y el inventario llaman a `ubicar(item, lugar)` al recibirlos y al soltarlos, y ahí se cuenta lo del lugar anterior. No se guarda (un `WeakMap`). Un item que no está en ningún lado se pudre a temperatura normal. Lo que lleva un actor usa el lugar donde está él, revisado cada 10 minutos (`revisarLoQueLleva`, desde el `EventManager`).
- **Congelado** (`item.congelado`, `(frozen)`): no se pudre ni se usa (`It's frozen solid.`). Se descongela en una hora (`DESCONGELAR`) arriba de 0 °C o al lado de una feature con `calor`. Cambiar la feature de un tile por una con calor (o sacarla) revisa antes los items de alrededor (`revisarAlrededor`).
- **Leerlo**: `item.podrido`, `item.congelado` y `item.restanteParaPudrirse` (al ritmo de ahora; `Infinity` si ahí no se pudre). `apilaCon` pide el mismo estado; juntar promedia la podredumbre por la cantidad y separar la copia.
- **Contenedores**: `contenedor.conservacion` multiplica. La despensa (`pantry`), 0,5; el sótano de raíces (`root_cellar`), 0,25, que solo se construye en tierra o, bajo tierra, en cualquier piso (`terrenos` de la receta, ver Construcción y muebles).

## Agua (`entidades/agua.ts`)

`aguaDe(tile)` da el agua de la feature (el pozo, `well`, con `AGUA`: siempre limpia) o la del terreno: `aguaSucia` (la chance de enfermar, de 0 a 1: el lago, 0,1; el barro y el barro maldito, 0,4) y `aguaSalada` (`salt_water`, la costa: no se bebe). El barro se bebe pero no llena un frasco.

- **Beber** del tile (`actividades/consumir.ts`) tira con el primer trago, una vez por bebida (`enfermarPorElAgua`, con el `RNG`; con agua limpia no tira): interrumpirla no evita el riesgo y retomarla no lo repite. Si enferma, `stomach_sick`, 6 h, −2 `CON`, dolor, hambre y sed una vez y media más rápidas y se descansa peor. El antídoto lo quita. La tecla de beber elige el agua más limpia de alrededor (`aguaCerca`).
- **Frascos**: beber un `flask_of_water` deja un `empty_flask` (`usoComp.deja`). `Acciones.llenar(actor, frasco, tile)` da `flask_of_unboiled_water` o, en el pozo, `flask_of_water`; `usoComp.aguaSucia` es la chance de enfermar del frasco sin hervir.
- **Hervir**: la receta `boil_water`, con algo que tenga `HERVIR` (la olla, `cooking_pot`) junto al fuego.

## Cultivos (`mapa/rebrotes.ts`)

- **Arar** es la recolección `superficie` del pasto, la tierra y el suelo del bosque (`CAVAR` 1, 5 min; ver Herramientas y recolección): deja `tilled_soil`. Solo en `z = 0` y sin feature.
- **Sembrar**: `Acciones.sembrar(actor, semilla, tile)` gasta una semilla (`semillaComp.cultivo`: la feature del brote) sobre tierra labrada libre, propia o de al lado. Un turno. En `accionesPosibles` hay una acción por semilla (`sembrar:<id>`).
- **Crecer**: cada etapa es una feature con `crece` (`{ a, dias, estaciones?, helada? }`), que usa el mismo `cambioEn` que `rebrota` (`cicloDe`). `rebrotar` pasa de una vez todas las etapas que correspondan, cada una desde que terminó la anterior.
- **La helada**: un día con la media bajo `helada` (por defecto `UMBRAL_DE_HELADA`, 0 °C) mientras crece deja `dead_crop`, que se limpia con las manos. Cuentan todos los días, también los de las estaciones en que no crece: el invierno mata lo que no llegó a madurar. Lo maduro no se hiela.

| Cultivo | Días | Estaciones | Helada | Da |
|---|---|---|---|---|
| Trigo | 30 (3 etapas y la madura) | primavera y verano | 0 °C | 4 a 8 espigas, 1 a 3 semillas |
| Nabo | 20 | primavera a otoño | −3 °C | 2 a 4 nabos, 1 a 2 semillas |
| Cebolla | 25 | primavera a otoño | 0 °C | 3 a 6 cebollas, 1 a 2 semillas |

Las semillas se compran al mercader, están en el cofre de la granja abandonada y la cebolla silvestre (`wild_onion`, en la pradera y el bosque) da las suyas.

## Cocina y conservación

Son recetas de `cooking` (`recetas.json`, ver Recetas y crafteo): harina en el molinillo (`quern`), pan en el horno, gachas, sopa, guiso (3 raciones). `devuelve` da además el frasco vacío del agua que se usó. Pan y sopa se aprenden con `cooking` 1 y el guiso con 2. `well_fed` da +10 % a `recuperacionDeStamina` y a la curación de las partes (`curacionDePartes`).

| Conservar | Dónde | Tarda | Dura a 20 °C |
|---|---|---|---|
| Ahumar carne o pescado (2 troncos) | `smoking_rack` | 4 h | 30 días |
| Secar carne | `drying_rack` | 12 h | 20 días |
| Secar 10 bayas | `drying_rack` | 12 h | 60 días |
| Salar carne (2 de sal) | en cualquier lado | 30 min | 60 días |

Ahumar y secar se pueden hacer **de a tanda** (`specs/archivo/65-balance-de-supervivencia.md`, BSN-1): `batch_of_smoked_meat`, `batch_of_smoked_fish` y `batch_of_dried_meat` hacen 8 piezas en lo que tarda una (el ahumado, con 3 troncos), y `batch_of_dried_berries`, 50 bayas. Las conoce el jugador desde el principio. De a una pieza, juntar comida para el invierno pedía más horas de las que tiene el otoño.

Del corral (`specs/archivo/68-domar-y-criar.md`, ver Domar y criar): el huevo dura 14 días, la leche, 2, y el queso (4 de leche y 2 de sal, 6 h), 120.

La sal se cava de los depósitos (`salt_deposit`: 3 por mina, `MinaFactory.ponerSal`, y en la arena de la costa), que no vuelven, o se compra.

## Interfaz

- La frescura (`describirItem`: `Fresh for about 2 days here. Keeps longer somewhere cold.`), y los cultivos, las semillas y lo que conserva un contenedor (`utils/describirCultivo.ts`: `Wheat, growing. Ready in about 12 days.`, `A frost would kill it.`). El riesgo de helada usa las temperaturas medias de los días que faltan.
- Beber agua sucia de un tile abre siempre la ventana `beberAguaSucia`; retomar una bebida pausada no vuelve a preguntar.
- `Fill the flask` y `Sow` están en el menú contextual (con el tile elegido) y en las acciones del inventario, donde el tile lo eligen `dondeLlenar` (el agua más limpia) y `dondeSembrar` (la primera tierra labrada libre).
- Los consejos `agua_sucia` y `conservar_carne`.

## Guardado y tests

`VERSION_DEL_GUARDADO` 7: `migrarDe6` convierte `vence` a `podredumbre` y `revisadoEn`. Los tests están en `tests/agricultura/`; `usarMediaDePrueba` (`mapa/invierno.ts`) fija la temperatura media, con un número o una función de la posición y el momento.

**El molino** (`specs/archivo/62-locaciones-por-nivel.md`): la muela de un molino abandonado (`millstone`) sirve de molinillo y muele cuatro veces más rápido; al lado hay un campo de trigo maduro. Ver Locaciones.

**Con los lagos helados** se bebe y se llenan frascos por un hoyo en el hielo, con la suciedad del agua de abajo: ver Pesca y botes.

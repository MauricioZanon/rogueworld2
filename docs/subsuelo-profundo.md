# El subsuelo profundo

Spec `specs/archivo/63-subsuelo-profundo.md`. Bajo el primer subsuelo hay cuatro niveles más (`cz` 2 a 5, `PROFUNDIDAD_MAXIMA`), con sus biomas, sus vetas, sus criaturas y sus locaciones. Todo sale de la semilla y nada consume la secuencia principal del `RNG`; se guarda y se descarga solo lo modificado, como en la superficie. El primer subsuelo (`upper_caves`) genera el mismo terreno que antes de que hubiera biomas abajo.

## Biomas

Están en `biomas.json` con los de la superficie, marcados con `subsuelo: true`: los campos de los datos y cómo se elige uno, en Biomas. `RegistroDeBiomas.todos()` da los de la superficie y `delSubsuelo()`, estos.

| Bioma | Niveles | Qué tiene |
|---|---|---|
| `upper_caves` | 1 | paredes de tierra y de piedra con hierro; lejos del inicio, el oso de las cavernas |
| `fungal_caverns` | 2 a 4 | piso de musgo, hongos gigantes (`giant_mushroom`), columnas que brillan (`glowing_mushroom_column`), hongos comestibles; plata y, desde el 3, mithril; arañas, reptadores y trogloditas |
| `underground_lake` | 2 a 5 | agua profunda con islas; plata y mithril en la roca; peces ciegos y el acechador de las profundidades |
| `chasms` | 3 a 5 | roca caliente y ríos de magma, a 35 °C; hierro, oricalco desde el 4 y adamantino en el 5; trogloditas |

- **El magma** (`magma`): intransitable salvo para el jugador, que lo confirma y se quema (`peligro` `burning`). Da luz (`luzComp`, 3) y calor. Un río tiene vados: el 30 % de sus tiles es roca caliente.
- **La oscuridad es total** salvo por el magma y las columnas que brillan (ver Luz y fuego).
- **Los hongos**: el gigante se tala y da `mushroom_wood`, que sirve en todas las recetas que piden troncos. `cave_mushroom_patch` da `cave_mushroom` (crudo o en guiso) y vuelve a dar a los 7 días.

## Bajar

**Las escaleras naturales** (`mapa/subsuelo/descensos.ts`): `descensoDeLaRegion(region, cz)` da la bajada (`chasm_descent`) de esa región del nivel 2 al 4, o `null`. La subida (`chasm_ascent`) está en el mismo tile del nivel de abajo. Se busca desde el centro de la región, corrido hasta 10 tiles, el lugar más cercano que en los dos niveles se transita con sus vecinos y da a una caverna (`daAUnaCaverna`: 250 tiles comunicados), a 6 tiles o más de la subida. `contenidoNatural` las pone al generar el tile (`escaleraNaturalEn`), así que no se guardan.

**Las entradas al nivel 2** (`mapa/subsuelo/entradas.ts`) las construyen algunas locaciones de la superficie:

- El salón enano y la fortaleza goblin ya llegan al nivel 2: su piso más bajo tiene una `salida` cavada hasta la caverna más cercana (`abrirPaso`).
- La mina de nivel 5 o más tiene una escalera al fondo una de cada dos veces (`bajarAlProfundo`).
- La cueva profunda (`deep_cave`), una variante de la cueva desde el nivel 6, con el cambio `bajar` (ver Locaciones).

**La confirmación**: la primera vez que el jugador baja al nivel 2 o más, `intentar` abre la ventana `bajarAlProfundo` (`PREGUNTA_BAJAR_AL_PROFUNDO`). Si ya estuvo ahí se deduce de su memoria (`estuvoEnLoProfundo`): no agrega nada al guardado.

## Locaciones del subsuelo

Tipos de `locaciones.json` con `subsuelo: true`. `RegionPos` suma `cz`, solo en las regiones del subsuelo profundo: sin él es la de la superficie, así que una partida de antes sigue valiendo (`claveDeRegion`, `copiaDeRegion`, `regionDelSubsuelo`). Al copiar una región hay que usar `copiaDeRegion`, y al compararlas, `claveDeRegion`: con `rx` y `ry` solos se confunden las de distintos niveles.

- **Cuál tiene cada región**: `CHANCE_DE_LOCACION_DEL_SUBSUELO` (0,5), por peso entre las de ese nivel que encuentran un lugar en sus `biomas`, entero adentro de la región y lejos de las escaleras. En el nivel 2 no hay ninguna bajo una locación que ya llega o baja hasta ahí.
- `debajoDe`: bajo esa locación de la superficie hay una siempre, en su primer nivel. Son las ruinas enanas bajo el salón enano, en el 3.
- **Cuándo se construyen**: `construirCerca`, con las de su nivel y las del siguiente, para que bajar no las encuentre a medio hacer.

| Tipo | Niveles | Fábrica | Qué tiene |
|---|---|---|---|
| `dwarven_ruins` | 3 a 5 | `RuinasEnanasFactory` | gólems rúnicos; una palanca en la sala de guardia levanta los rastrillos de la forja abandonada y del tesoro, con una pieza de mithril o de adamantino |
| `spider_queen_lair` | 2 a 4, en las cavernas de hongos | `NidoDeAranasFactory` | Vexthra y sus arañas, con lo que llevaban los que cayeron; se entra por una garganta |

## Habitantes

`poblar` puebla los chunks del subsuelo como los de la superficie: la `fauna` de su bioma y, además, un grupo de `encuentros.json` con la chance y las facciones de `encuentros` (`ponerEncuentro`). Nadie aparece en una escalera, en lo que construyó alguien ni a menos de `DISTANCIA_AL_JUGADOR` (8) tiles del jugador. Ver Fauna y caza.

## Interfaz

- **El sidebar** dice el bioma y la profundidad (`Fungal caverns, depth 3`); en el nivel 1, `Underground`.
- **El mapa del mundo** muestra los biomas del nivel, las escaleras encontradas (`>` y `<`) y las locaciones de ese nivel. Ver Mapa del mundo.
- **El consejo** `subsuelo_profundo`, al llegar al nivel 2.
- **El menú de debug**: `Level down` baja de a un nivel, y `Teleport to a location…` lista las locaciones del nivel en que está el jugador.

## Tests

`tests/subsuelo/`: `biomas.test.ts` (también compara el primer subsuelo con la fórmula de antes), `descensos.test.ts`, `recursos.test.ts`, `habitantes.test.ts` e `interfaz.test.tsx`.

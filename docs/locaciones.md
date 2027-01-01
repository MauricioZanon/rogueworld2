# Locaciones

**Locaciones** (spec `specs/archivo/30-locaciones-procedurales.md`, `mapa/locaciones/`): **datos**: `src/datos/locaciones.json` (`id`, `nombre`, `descripcion`, `fabrica` —una de `FABRICAS_DE_LOCACIONES`, `nombresDeFabricas.ts`, sin dependencias—, `peso`, `radio` —hasta cuántos tiles de su centro se la nombra— y, opcionales, `faccion` (la de sus enemigos) y `botin` (la tabla de sus cofres; ver Niveles del mundo), `biomas`, `distancia` `{ min?, max? }` en chunks y, si la fábrica admite variantes, `cambios`, `habitantes` y `variantes`: ver Variantes), validados por `datos/cargarLocaciones.ts` (después de los biomas y con las definiciones, para las referencias) y cargados en `RegistroDeLocaciones` (`version`).

**Regiones** (`regiones.ts`): de 4 × 4 chunks (`TAMAÑO_REGION`), corridas para que el chunk 0,0 quede en el medio de la región 0,0 (`regionDe`, `primerChunkDe`, `claveDeRegion`).

**Qué locación tiene cada una** (`locacionDeLaRegion.ts`, sin las fábricas, para que la generación del subsuelo la mire sin ciclos; `locaciones.ts` lo reexporta): `locacionDeLaRegion(region)` (`{ region, tipo, variante, centro, distancia, nivel, fija }` o `null`, con caché por semilla y versión de los datos): la 0,0 ninguna, las cuatro de `LOCACIONES_DEL_INICIO` (la cueva, el dungeon, el cementerio y la aldea del este, en la región 1,0; nivel 1) fijas y las demás de `getAleatorioDePosicion` con `CANAL_DE_LOCACIONES` (no consume el `RNG`): `CHANCE_DE_LOCACION`, el centro en los 2 × 2 chunks del medio y el tipo por peso entre los que aceptan el bioma de su centro (`biomaDeLaZona`) y su distancia; su `nivel` es el del mundo en su centro o, si ya se construyó, el de ese momento (ver Niveles del mundo). `locacionEn(posicion)`: en la que está (a su `radio` del centro, en cualquier nivel).

**Construir**: `construirRegion` (una vez: la marca en `mapa/regionesConstruidas.ts`, que vacía `Mapa.reiniciar` y se guarda, corre la fábrica dentro de `RNG.conSecuencia` y anota la región en `actor.locacion`, que se guarda, de los hostiles al jugador que puso: así se sabe si quedó despejada, ver Encargos), `construirLasDelInicio` y `construirCerca(centro)` (las de centro a `RADIO_DE_LOCACIONES`, 4 chunks, o menos: fuera de la zona activa, porque la superficie de una locación no pasa de `alcanceDe` su fábrica, 24 tiles como mucho), que llama `poblarMundo` (el poblador del `EventManager`).

**Fábricas** (`fabricas.ts`, `FABRICAS`: una por nombre, con `ContextoDeFabrica` `{ centro, nivel, factor?, faccion?, botin? }`): la cueva, el dungeon y el cementerio (ver arriba) y `GranjaFactory` (con el pozo y semillas en el cofre), `ErmitaFactory` (sin enemigos; el ermitaño), `CirculoFactory` (el círculo de piedras: un santuario en el centro), `CampamentoFactory` (bandidos y el `iron_bound_chest`, cuya `iron_key` lleva el primero), `MinaFactory` (galería con vetas y depósitos de sal, un ramal tras un derrumbe, una cámara en roca viva al fondo con botín, zombis), `TorreFactory` (sótano con esqueletos y una cámara tras una puerta trabada o un túnel derrumbado) `RuinasFactory` (una cámara con sarcófagos tras rastrillos sellados, con la palanca en otro cuarto), `RuinasSumergidasFactory` y `PantanoMalditoFactory` (ver Barreras mágicas), `BovedaArcanaFactory` (ver Contenido mágico) y `AldeaFactory` (ver Aldeas), en `mapa/<locacion>/`; usan `Plano` (`plano.ts`: posiciones relativas al centro, `terreno`, `feature`, `items`, `actor`, `despejar`, `rectangulo`, `piso`, `encuentro`, `botin`): los enemigos y lo que hay en los cofres salen de `encuentros.json` y `botin.json` (ver Niveles del mundo). El sidebar nombra la locación debajo del bioma (`zonaJugador.lugar`, de `zonaParaElSidebar`).

## Variantes

Spec `specs/archivo/47-variantes-de-locaciones.md`. Una locación subterránea (la cueva, el dungeon, el cementerio y la mina: `FABRICAS_CON_VARIANTES`, en `nombresDeFabricas.ts`) puede ser una **variante** de su tipo: otro terreno y otros habitantes, con las mismas recompensas.

**Datos**: `variantes` de un tipo en `locaciones.json`, cada una con `id` (único entre tipos y variantes), `nombre`, `descripcion`, `peso`, `cambios` y `habitantes` (`{ factor?, extra? }`: `factor` multiplica los grupos de enemigos que pone la fábrica, hacia arriba, con `conFactor`; `extra` agrega actores: `id` —o `encuentro`, una facción: grupos de `encuentros.json`—, `cantidad`, `porNivel`, `donde: 'fondo'`). El tipo también puede tener `cambios` y `habitantes`: son los de la locación **normal** (la `cave`: hongos, murciélagos, ratas y arañas), y una variante los reemplaza. Los errores nombran el archivo, el tipo, la variante y el campo.

**Cuál toca**: `Locacion.variante` (`null` si es normal): con `CHANCE_DE_VARIANTE` (0,25), una por peso entre las que aceptan su nivel (`niveles`, opcional: el de su distancia al inicio, que no cambia con el tiempo), de las tiradas 6 y 7 de la región (no consume el `RNG`). Las del inicio se sortean igual. `construirRegion(region, variante?)` la construye; con un id o `null` (la normal), esa en lugar de la sorteada (el debug). `RegionesConstruidas.marcar` la anota y se guarda (`locaciones: [{ rx, ry, variante, nivel }]`): desde ahí vale la construida (`varianteConstruida`). En un guardado de antes, sin el campo, la cueva es `goblin_cave` y las demás, normales (`VARIANTES_DE_ANTES`). En los tests, `usarVariantes` las fija (ver `tests/CLAUDE.md`).

**La estructura** (`estructura.ts`): las fábricas que admiten variantes devuelven una `Estructura` `{ subida, pisos, puertas, fondo }` (con `armarEstructura`), sobre la que trabajan los cambios sin saber qué locación es: `alcanzablesDesde(estructura, bloqueados?)` (abriendo puertas y levantando rastrillos; sin pasar por derrumbes, zarzas, agua profunda ni atajos trabados), `distanciaALaSubida`, `vecinosDe`, `porCercania` y `cortesPosibles(estructura, ancho)` (los pasos que, tapados, dejan entre el 5 % y el 40 % de los pisos del otro lado). Dos reglas valen para todos: a `DISTANCIA_LIBRE` (6) tiles o menos de la subida no cambia nada que corte ni aparecen enemigos extra, y siempre se llega a `PARTE_LIBRE` (40 %) de los pisos sin cruzar agua profunda ni una barrera (`quedaSuficienteLibre`).

**Los cambios** (`cambios/`, en el orden de los datos, con la secuencia de la región; los aplica `aplicarContenido.ts`, que después pone los habitantes extra):

- `inundar` (`parte` de los pisos): el agua crece desde un paso al azar. El borde queda en agua poco profunda y lo de adentro en agua profunda, con un lugar con aire cada `MAXIMO_SIN_AIRE` (3) pasos o menos, así que ningún tramo mata a un personaje sano. No hay agua profunda donde hay una feature, un item o un actor. Si el agua deja menos de la parte libre, no se achica: se abre un **vado** (agua poco profunda por el camino más corto).
- `cortar` (`terreno` intransitable que se puede sacar, `cortes`): tapa pasos de un tile con un derrumbe o zarzas, sin que dos corten la misma parte. Si no hay ninguno de un tile (una cueva abierta), una garganta recta de 2 a 5 tiles (`ANCHO_MAXIMO`); si tampoco hay, no corta.
- `bajar`: una escalera al segundo subsuelo, lo más al fondo que se llega (ver El subsuelo profundo).
- `esparcir` (`feature`, `cantidad`, `en: 'agua'`, `items`): en pisos libres y alcanzables, o en agua poco profunda. Un fuego nunca tapa el único paso.

**Contenido**: la cueva de goblins (`goblin_cave`, la de siempre: un grupo de goblins, 6 en el nivel 1, y 6 fogatas), la inundada, la derrumbada, la guarida de bestias (lobos y un oso) y la profunda (`deep_cave`, desde el nivel 6: baja al subsuelo 2); el dungeon inundado, el derrumbado y el invadido por goblins (`factor` 0: sin no muertos); el cementerio cubierto de zarzas y el profanado (un nigromante en el osario); la mina inundada, la derrumbada y la embrujada.

**Qué sabe el jugador**: la variante se descubre al entrar o por un rumor; hasta entonces, una cueva inundada es una `Cave` (ver Mapa del mundo).

Lo que se encuentra en una locación, y lo que llevan sus enemigos, viene gastado (`gastarBotin`), salvo en la aldea, la ermita, el pueblo y la torre del hechicero: ver Desgaste y reparación.

**Los jefes**: desde el nivel 4, el campamento de bandidos pide el grupo de un capitán (`rol: 'jefe'`). Los demás están en las locaciones de su nivel: ver Criaturas.

## Las locaciones de los niveles

Spec `specs/archivo/62-locaciones-por-nivel.md`. Trece tipos (el pueblo y doce más) que llenan la partida del nivel 1 al 8: cada uno tiene una razón para ir y una barrera, y aparece desde 6 × (nivel − 1) chunks del inicio (la cabaña, desde 3, donde ya hay lobos; el molino, desde 2; el nido, desde 48).

| Tipo | Nivel | Fábrica | Para qué | Barrera |
|---|---|---|---|---|
| `hunters_cabin` | 1 | `CabanaFactory` | un refugio con chimenea, ahumadero, lazos y un cuchillo de desollar | el lobo que ronda (`LOBOS`), o la manada desde el nivel 2 (fauna del chunk) |
| `abandoned_mill` | 1 | `MolinoFactory` | trigo maduro y la muela (`millstone`) | el sótano, a oscuras |
| `waystation` | 2 | `PuestoFactory` | una caja fuerte y un tramo de camino | la llave la lleva el primer salteador |
| `deserter_fort` | 3 | `FortinFactory` | el cofre del capitán (equipo de hierro) | el portón trabado por dentro o la brecha, que se despeja cavando |
| `ravaged_village` | 3 | `AldeaSaqueadaFactory` | la herrería: un yunque y una forja a medio hacer (`unfinished_forge`) | el derrumbe de la puerta, los necrófagos |
| `troll_den` | 4 | `GuaridaDelTrolFactory` | lo que llevaban los que cruzaron | el barro maldito; el trol se regenera salvo con fuego |
| `town` | 3 | `PuebloFactory` | la biblioteca, el maestro herrero, el alquimista, la posada (ver Aldeas) | la muralla, cerrada de noche |
| `goblin_stronghold` | 5 | `FortalezaGoblinFactory` | la armería (acero) y el botín del caudillo, dos niveles abajo | los rastrillos y su palanca, o el pasaje inundado |
| `royal_barrow` | 6 | `TumuloFactory` | un libro de los metales profundos y la espada del señor | el sello, o la entrada lateral, que pide `CAVAR` 2 (`collapsed_passage`) |
| `sorcerer_tower` | 5 | `TorreDelHechiceroFactory` | un maestro de dos escuelas y grimorios (ver Magia) | el sello y los gólems del cuarto |
| `dwarven_hall` | 8 | `SalonEnanoFactory` | la forja enana y la escalera al subsuelo 2 | la puerta de roca viva, o el respiradero (`narrow_vent`) |
| `wyvern_roost` | 8 | `NidoDeGuivernosFactory` | los nidos | la ladera (`steep_slope`), el frío y la ventisca |
| `ruined_citadel` | 8 | `CiudadelaFactory` | la cámara, con el mejor botín | un sello, roca viva y un pasaje inundado, los tres |

También de nivel 1, la casilla del pescador (`fishing_shack`, `PesqueraFactory`), en lagos y costas: ver Pesca y botes.

Lo que tienen de nuevo los datos y el reparto:

- `cadaRegiones` (el pueblo, 5): el tipo no entra en el sorteo por peso. Hay uno por cada cuadrado de ese lado de regiones, en la primera (en un orden que sale de la semilla) cuyo centro acepta (`esSuRegion`). En un cuadrado sin lugar, ninguno.
- `rumor` `{ dicho, pista }`: lo que se dice de ella, con la pista de su barrera (ver Aldeas).
- `alcanceDe(fabrica)`: el pueblo y la ciudadela llegan a `ALCANCE_DE_LAS_GRANDES` (24 tiles) en la superficie; las demás, a `ALCANCE_EN_SUPERFICIE` (15). Los dos son menos de un chunk, así que se construyen fuera de la zona activa.
- `Plano` suma `grupo` (un grupo de `encuentros.json` por su id), `pared` (solo donde no hay nada construido) y `pasillo`.
- El pueblo y la torre del hechicero tienen todo entero (`FABRICAS_CON_TODO_ENTERO`), como la aldea y la ermita.

No agregan nada al guardado: el terreno, las features y los actores se guardan como los demás.

Los tests están en `tests/mapa/locacionesPorNivel.test.ts` (los planos), `tests/entidades/reglasDeLasLocaciones.test.ts` (las reglas) y `tests/mapaDelMundo/rumoresDeLasLocaciones.test.ts`.

## Las del subsuelo

Los tipos con `subsuelo: true` (`profundidad` `{ min, max }`, `debajoDe` opcional) están del `cz` 2 para abajo, en regiones propias de cada nivel (`RegionPos.cz`). `RegistroDeLocaciones.deLaSuperficie()` y `delSubsuelo()` los separan. `locacionEn` y el mapa del mundo miran las del nivel en que está el jugador. Ver El subsuelo profundo.

**Acompañantes** (`mapa/locaciones/compañia.ts`, ver Seguidores): el escudero, el mercenario, el sabueso de la cabaña y el cautivo de un campamento o una fortaleza goblin los ponen las fábricas, con `CANAL_DE_SEGUIDORES`, sin consumir el `RNG`.

**La granja abandonada** tiene tres gallinas sueltas en el huerto (`specs/archivo/68-domar-y-criar.md`; ver Domar y criar).

# Especificación: locaciones procedurales

Punto 30 de la hoja de ruta (`hoja-de-ruta.md`). Hasta ahora el mundo tenía tres estructuras en posiciones fijas (la cueva, el dungeon y el cementerio, a 4 chunks del inicio) que armaba `crearMundoInicial`, y más allá solo biomas. Con esto, el mundo se divide en **regiones** y cada una puede tener una **locación**: qué tipo es (`locaciones.json`), dónde está y qué tan difícil es salen de la semilla, y se construye cuando el jugador se acerca. La cueva, el dungeon y el cementerio pasan a ser tipos de locación (las tres del inicio siguen donde estaban), y se agregan seis: la granja, la ermita, el campamento de bandidos, la mina abandonada, la torre en ruinas y las ruinas antiguas.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: `locaciones.json` | Hecho | — |
| 2 | Las regiones y la locación de cada una | Hecho | 1 |
| 3 | Generar las locaciones | Hecho | 2 |
| 4 | La cueva, el dungeon y el cementerio como locaciones | Hecho | 3 |
| 5 | Contenido nuevo | Hecho | 3 |
| 6 | Interfaz | Hecho | 2 |

### Decisiones de diseño (diciembre 2026)

- **Los tipos de locación son una lista de datos**, como los biomas: `locaciones.json`, sin herencia. Cada uno dice qué **fábrica** lo construye (código: la forma de una cueva no cabe en un JSON), en qué biomas aparece, con qué **peso** frente a los demás y a qué **distancia** del inicio (en chunks). Un tipo nuevo que usa una fábrica existente es solo un JSON.
- **Una locación por región, como máximo**: la superficie se divide en regiones de 4 × 4 chunks (100 × 100 tiles), alineadas para que el chunk del inicio quede en el medio de la región 0,0. El centro de la locación de una región está en uno de sus 2 × 2 chunks del medio, así que dos locaciones vecinas quedan a 3 chunks o más: en la superficie no se pisan.
- **Qué hay en una región sale de la semilla, sin consumir el `RNG`**: un número por región (`getAleatorioDePosicion` con un canal propio) decide si tiene locación, dónde está su centro y qué tipo es entre los que aceptan el bioma de la zona de su centro y su distancia. Se puede preguntar en cualquier momento (la interfaz lo hace) y da siempre lo mismo.
- **Las tres del inicio son fijas**: la región 0,0 no tiene locación (es el claro del jugador), y las regiones de la cueva (0,−1), el dungeon (0,1) y el cementerio (−1,0) tienen esas, en sus posiciones de siempre. Así el principio de la partida y sus pruebas no cambian.
- **Cerca del inicio, locaciones fáciles; la dificultad crece con la distancia**: cada tipo tiene una distancia mínima (la granja y la ermita desde 2 chunks; la cueva, el dungeon, el cementerio y la mina desde 6; el campamento desde 8; la torre desde 10; las ruinas desde 14), y la fábrica recibe un **nivel** (1 a 5, uno cada 6 chunks) con el que escala lo que pone: más goblins, más bandidos, más no muertos, mejor botín. Las tres del inicio tienen nivel 1 y, con él, lo mismo que antes (20 goblins, 6 zombis).
- **Se construyen al acercarse, no al generar el chunk**: construir una locación toca muchos chunks (los genera) y crea actores, así que hacerlo dentro de `Mapa.obtenerChunk` sería reentrante y haría que cualquier lectura del mapa (la luz, el FOV, un test) llenara el mundo de goblins. Se hace como la fauna: el `EventManager` avisa al poblador cuando el jugador cambia de chunk, y el poblador construye las regiones cuyo centro está a `RADIO_DE_LOCACIONES` (4) chunks o menos del jugador (en x e y, en cualquier nivel), antes de poblar la fauna. Como la superficie de una locación no pasa de 15 tiles de su centro, cuando se construye está fuera de la zona activa (2 chunks): nadie la ve aparecer y todavía no hay animales ahí.
- **Cada locación tiene su propia secuencia de azar**: la fábrica corre con un generador derivado de la semilla y de la región (`RNG.conSecuencia`), y al terminar la secuencia principal sigue donde estaba. Lo que hay en una locación depende solo de la semilla y de su región, no del momento ni del camino por el que llegó el jugador, y construirla no cambia lo que pasa después en el resto del mundo.
- **Se guarda lo construido, no lo que se puede deducir**: lo que arma una fábrica es una diferencia más de los chunks (como antes con la cueva); el guardado agrega solo las regiones ya construidas, para no volver a construirlas al cargar. Cambia `VERSION_DEL_GUARDADO` (3): un guardado anterior no sabe qué regiones se construyeron.
- **Las locaciones usan las barreras que ya existen**: la oscuridad (todo lo subterráneo), las puertas trabadas y los derrumbes (la torre), los rastrillos con su palanca (las ruinas) y un cofre cerrado con llave cuya llave lleva el jefe de los bandidos. La llave de una barrera está siempre en la misma locación.
- **El jugador sabe dónde está**: el sidebar nombra la locación cuando el jugador está cerca de su centro, en la superficie o debajo (`Goblin cave`, la descripción en el `title`).

### Por qué este orden

1. **Los datos**: el esquema y la validación de `locaciones.json`.
2. **Las regiones**: qué locación tiene cada región, sin construir nada.
3. **La generación**: construir cada región una vez, con su secuencia de azar, al acercarse el jugador; guardar y cargar.
4. **Las de siempre**: la cueva, el dungeon y el cementerio como fábricas, con el nivel.
5. **El contenido**: las seis locaciones nuevas, con su facción, sus actores y sus items.
6. **La interfaz**: el nombre de la locación en el sidebar.

---

## 1. Datos: `locaciones.json`

Archivos: `src/datos/locaciones.json` (nuevo), `src/datos/esquemas/locaciones.ts` (nuevo), `src/datos/cargarLocaciones.ts` (nuevo), `src/datos/cargarDefiniciones.ts`, `src/datos/index.ts`, `src/datos/esquemas/generarEsquemasJson.ts`, `.vscode/settings.json`, `src/mapa/locaciones/RegistroDeLocaciones.ts` (nuevo), `src/mapa/locaciones/nombresDeFabricas.ts` (nuevo), `src/entidades/Definiciones.ts`.

### Requisitos

- **LOCD-1**: Un tipo de locación tiene `id`, `nombre` (en minúscula, `goblin cave`), `descripcion` (una frase para el jugador), `fabrica` (una de `FABRICAS_DE_LOCACIONES`, sin dependencias, en `mapa/locaciones/nombresDeFabricas.ts`), `peso` (> 0), `radio` (entero > 0: hasta cuántos tiles de su centro se la nombra) y, opcionales, `biomas` (ids, al menos uno; sin `biomas`, aparece en cualquiera) y `distancia` (`{ min?, max? }`, enteros ≥ 0 en chunks, `min` ≤ `max`; los dos incluidos).
- **LOCD-2**: `cargarLocaciones` los valida dentro de `cargarDefiniciones` (que los devuelve en `locaciones`), después de los biomas: el esquema, los ids sin repetir y que los biomas existan. Los errores nombran el archivo, el id y el campo (`locaciones.json: granja: biomas.0: no existe el bioma: ...`).
- **LOCD-3**: `Definiciones.recargar` los carga en `RegistroDeLocaciones` (sin dependencias: `obtener`, que lanza `Locación desconocida: <id>`, `existe`, `todos`, `version`). `npm run esquemas` genera `locaciones.schema.json`, asociado en `.vscode/settings.json`.

### Criterios de aceptación

- Los datos cargan.
- No cargan, y el error nombra el archivo, el id y el campo: un campo desconocido, un id repetido, una fábrica que no existe, un bioma que no existe, una distancia con `min` > `max` o negativa, un peso de 0, un radio de 0.
- Cada nombre de `FABRICAS_DE_LOCACIONES` tiene su fábrica.

---

## 2. Las regiones y la locación de cada una

Archivos: `src/mapa/locaciones/regiones.ts` (nuevo), `src/mapa/locaciones/locaciones.ts` (nuevo).

### Requisitos

- **LOCR-1**: `TAMAÑO_REGION` = 4 chunks. La región `{ rx, ry }` tiene los chunks con `cx` entre `4·rx − 2` y `4·rx + 1` (y lo mismo en y): el chunk 0,0 está en el medio de la región 0,0. `regionDe(chunk)` (ignora `cz`).
- **LOCR-2**: `locacionDeLaRegion(region)` devuelve `{ region, tipo, centro, distancia, nivel, fija }` o `null`:
  - la región 0,0 no tiene;
  - las de `LOCACIONES_DEL_INICIO` tienen la suya, con nivel 1: la cueva con centro en el chunk 0,−4 (tile 0,0), el dungeon en 0,4 (12,12) y el cementerio en −4,0 (12,12);
  - las demás, con números de `getAleatorioDePosicion` en el canal `CANAL_DE_LOCACIONES` (3): con chance `CHANCE_DE_LOCACION` (0,7) tienen una; el centro está en uno de los 2 × 2 chunks del medio de la región, en un tile entre 6 y 18 de cada eje; la `distancia` es la de Chebyshev en chunks del chunk 0,0 al del centro; el tipo se elige por peso entre los que aceptan el bioma de la zona del centro (`biomaDeLaZona`) y esa distancia. Sin candidatos, `null`.
  
  No consume el `RNG` y da siempre lo mismo con la misma semilla y los mismos datos.
- **LOCR-3**: `nivelPorDistancia(distancia)` = `1 + ⌊distancia / CHUNKS_POR_NIVEL⌋` (6), hasta `NIVEL_MAXIMO_DE_LOCACION` (5).

### Criterios de aceptación

- `regionDe`: el chunk 0,0 y el 1,1 son de la región 0,0; el −3,0 y el 0,−3, de la −1,0 y la 0,−1; el 2,0, de la 1,0.
- La región 0,0 no tiene locación; las tres del inicio son las fijas, con su centro y nivel 1.
- Pedirla dos veces da lo mismo y no consume el `RNG`; con otra semilla, el mapa de locaciones es otro.
- Sobre muchas regiones: cada locación es de un tipo que acepta el bioma de su centro y su distancia; su centro está en los chunks del medio de su región; la fracción de regiones con locación está cerca de `CHANCE_DE_LOCACION` (salvo donde no hay candidatos); aparecen todos los tipos.
- A menos de 6 chunks del inicio solo hay granjas y ermitas (fuera de las fijas); el nivel crece con la distancia y no pasa de 5.

---

## 3. Generar las locaciones

Archivos: `src/utils/RNG/RNG.ts`, `src/mapa/locaciones/locaciones.ts`, `src/mapa/locaciones/fabricas.ts` (nuevo), `src/mapa/regionesConstruidas.ts` (nuevo), `src/mapa/Mapa.ts`, `src/utils/event-manager/eventManager.ts`, `src/mapa/builder/WorldBuilder.ts`, `src/utils/partida/guardado.ts`.

### Requisitos

- **LOCG-1**: `RNG.conSecuencia(clave, accion)`: corre `accion` con un generador propio derivado de la semilla y de `clave`, y después (aunque lance un error) la secuencia principal sigue donde estaba. No cambia el ruido ni `getAleatorioDePosicion`.
- **LOCG-2**: `construirRegion(region)` construye la locación de la región una sola vez (`RegionesConstruidas`, sin dependencias, la marca antes de construir; también las que no tienen): llama a la fábrica de su tipo (`FABRICAS`, en `fabricas.ts`) con `{ centro, nivel }` dentro de `RNG.conSecuencia('locacion <rx>,<ry>')`. `Mapa.reiniciar` vacía el registro.
- **LOCG-3**: `crearMundoInicial` construye las regiones de las locaciones fijas (con o sin jugador). Con jugador, usa el poblador `poblarMundo(chunks, centro)`: primero `construirCerca(centro)` (las regiones cuyo centro está a `RADIO_DE_LOCACIONES` chunks o menos del chunk del jugador, en x e y, en cualquier nivel) y después la fauna (`poblar`). El `EventManager` le pasa al poblador el chunk del jugador además de los de la zona activa.
- **LOCG-4**: Una fábrica no pone un terreno intransitable donde hay un actor (queda un hueco en la pared) y su superficie no pasa de `ALCANCE_EN_SUPERFICIE` (15) tiles de su centro (Chebyshev).
- **LOCG-5**: El guardado agrega `locaciones` (las regiones construidas, si hay alguna); cargar las marca antes de armar la cola, así que no las vuelve a construir. `VERSION_DEL_GUARDADO` pasa a 3.

### Criterios de aceptación

- `conSecuencia`: la secuencia principal da los mismos números que si no se hubiera llamado; con la misma clave, la acción ve los mismos números; si la acción lanza un error, la secuencia principal también vuelve.
- Una región se construye una vez: construirla de nuevo no cambia nada.
- Lo que construye una región es igual si antes se construyó otra (o se consumió el `RNG`): el terreno, las features, los items y los actores de su área.
- Una partida nueva construye las fijas y las regiones a 4 chunks o menos; ninguna más lejos. Al caminar, se construyen las que quedan a 4 chunks; las que se construyen así tienen su superficie fuera de la zona activa. Bajar a la cueva también construye las cercanas (en x e y).
- Una partida nueva sigue teniendo en la cola solo al jugador y a los animales (las locaciones cercanas al inicio no tienen enemigos).
- Guardar y cargar: el guardado tiene las regiones construidas; cargar no duplica actores ni vuelve a construir; guardar, seguir y llegar a otra región da lo mismo que cargar lo guardado y hacer lo mismo.

---

## 4. La cueva, el dungeon y el cementerio como locaciones

Archivos: `src/mapa/locaciones/fabricas.ts`, `src/mapa/builder/WorldBuilder.ts`, `src/mapa/cueva/CuevaFactory.ts`, `src/mapa/dungeon/DungeonFactory.ts`, `src/mapa/cementerio/CementerioFactory.ts`, `src/datos/locaciones.json`.

### Requisitos

- **LOCF-1**: Las fábricas `cueva`, `dungeon` y `cementerio`: la cueva y el dungeon tienen la entrada en el tile libre más cercano al centro; el cementerio, en el centro. Con el nivel: la cueva tiene `20 + 4 × (nivel − 1)` goblins; el cementerio, `6 + 2 × (nivel − 1)` zombis; el dungeon, desde el nivel 2, `2 × (nivel − 1)` esqueletos quietos en habitaciones que no son la de entrada. Con nivel 1, lo de antes.
- **LOCF-2**: `crearCueva`, `crearDungeon` y `crearCementerio` siguen existiendo (los usan las pruebas) y usan la secuencia en curso: las fábricas de locación las llaman dentro de la suya.

### Criterios de aceptación

- Las pruebas del mundo inicial siguen valiendo: el jugador empieza en (12,12) en el claro, la cueva tiene 20 goblins, las entradas están donde estaban y llevan a lo suyo, con sus barreras y sus libros.
- Una cueva de nivel 3 tiene 28 goblins; un dungeon de nivel 2, 2 esqueletos; un cementerio de nivel 2, 8 zombis.

---

## 5. Contenido nuevo

Archivos: `src/datos/locaciones.json`, `src/datos/facciones.json`, `src/datos/actores.json`, `src/datos/items.json`, `src/datos/features.json`, `src/types/types.ts`, `src/mapa/locaciones/plano.ts` (nuevo), `src/mapa/granja/`, `src/mapa/ermita/`, `src/mapa/campamento/`, `src/mapa/mina/`, `src/mapa/torre/`, `src/mapa/ruinas/` (nuevos).

### Requisitos

- **LOCN-1**: Los tipos, con nombres en inglés (provisorio):

  | id | nombre | fábrica | distancia | biomas |
  |---|---|---|---|---|
  | `granja` | abandoned farm | `granja` | 2–24 | pradera, colinas, bosque, costa |
  | `ermita` | hermitage | `ermita` | 2 o más | bosque, bosque profundo, colinas, montaña, tundra, pantano |
  | `cueva_goblin` | goblin cave | `cueva` | 6 o más | colinas, montaña, bosque, bosque profundo, pradera, tundra |
  | `dungeon` | old dungeon | `dungeon` | 6 o más | todos menos el lago |
  | `cementerio` | graveyard | `cementerio` | 6 o más | pradera, colinas, bosque, pantano, tundra |
  | `mina_abandonada` | abandoned mine | `mina` | 6 o más | montaña, colinas, tundra |
  | `campamento_bandidos` | bandit camp | `campamento` | 8 o más | pradera, bosque, colinas, costa, bosque profundo |
  | `torre_en_ruinas` | ruined tower | `torre` | 10 o más | colinas, pradera, costa, tundra, montaña, pantano |
  | `ruinas_antiguas` | ancient ruins | `ruinas` | 14 o más | bosque profundo, pantano, pradera, tundra, colinas |

- **LOCN-2**: `Plano` (`mapa/locaciones/plano.ts`): un ayudante para las fábricas, relativo al centro: `tile(dx, dy, dz)`, `terreno`, `feature`, `items`, `actor` (en el tile libre más cercano), `despejar` (lo intransitable de la superficie pasa a su piso, o a pasto) y `rectangulo` (paredes y piso); respeta LOCG-4.
- **LOCN-3**: **La granja** (sin enemigos): una casa de madera con puerta, una cama, un barril con comida y un cofre con herramientas; un huerto cercado con empalizada (con una abertura) y filas de arbustos de bayas; un pozo (agua poco profunda).
- **LOCN-4**: **La ermita** (sin enemigos): una choza de piedra con puerta, una cama, un brasero encendido, un altar con una poción de curación encima (el herbario ya está en el osario de la cripta) y un cofre con vendas, hierbas, milenrama y un antídoto; milenrama alrededor.
- **LOCN-5**: **El campamento de bandidos**: una empalizada cuadrada con un portón, una fogata en el medio, camas alrededor, barriles con comida y flechas, y el **cofre de los bandidos** (`cofre_bandidos`, cerrado con la llave `llave_bandidos`: se abre con ella o se fuerza) con monedas (5 por nivel) y `1 + nivel` items al azar del botín de su nivel (`mapa/locaciones/botin.ts`: pociones, vendas, flechas; desde el nivel 2, armas y armaduras). `2 + nivel` bandidos (uno de cada tres, arquero) quietos en el campamento; el primero lleva la llave. Datos: la facción `bandidos` (hostil con el jugador, los aldeanos y los goblins), los actores `bandido` (humanoide, con un garrote, unas monedas y pan; `quieto` / `meleeCombat`, huye con poca vida, avisa a los suyos) y `bandido_arquero` (arco corto y flechas, `aDistancia`).
- **LOCN-6**: **La mina abandonada**: en la superficie, un cobertizo de madera con la escalera; abajo, una galería principal (de `10 + 2 × nivel` tiles hacia cada lado) con ramales y cámaras al final, vetas de hierro en sus paredes, un ramal tapado por un derrumbe con un farol, aceite y mineral detrás, un pico tirado y `1 + nivel` zombis (los mineros) lejos de la escalera.
- **LOCN-7**: **La torre en ruinas**: en la superficie, un muro circular de piedra con huecos y piedras sueltas, la entrada al sur y la escalera en el centro; abajo, un sótano con `nivel` esqueletos y, al lado, la **cámara** con un cofre (botín según el nivel), cerrada por una puerta trabada del lado de la cámara: se entra rompiéndola o por un túnel tapado por un derrumbe que da la vuelta.
- **LOCN-8**: **Las ruinas antiguas**: en la superficie, una grilla de 3 × 3 cuartos de ladrillo con paredes derrumbadas, huesos y piedras; en el cuarto del medio, la **cámara** (sarcófagos con botín según el nivel), cerrada por rastrillos; la palanca que los levanta, en otro cuarto. `2 + nivel` no muertos (esqueletos y zombis) entre las ruinas.

### Criterios de aceptación

- Los datos cargan; el jugador le gana el duelo a un bandido al menos el 90 % de las veces y pierde vida.
- Con varias semillas, cada fábrica: su superficie no pasa de 15 tiles del centro; los actores están en tiles transitables y de a uno; las escaleras van de la superficie a abajo; la granja y la ermita no tienen actores.
- Lo que guarda cada locación se alcanza con lo que hay en ella: el cofre de los bandidos está cerrado y la llave la lleva un bandido; la cámara de la torre está cerrada por una puerta trabada que se destraba desde adentro, y se llega por el túnel del derrumbe; la palanca de las ruinas levanta los rastrillos de la cámara; detrás del derrumbe de la mina están el farol y el mineral.
- La mina tiene vetas de hierro y zombis; el número de enemigos crece con el nivel.

---

## 6. Interfaz

Archivos: `src/mapa/locaciones/locaciones.ts`, `src/store/store.ts`, `src/vistas/gamescreen/utils/describirZona.ts`, `src/vistas/gamescreen/components/SideBarVC.tsx`.

### Requisitos

- **LOCI-1**: `locacionEn(posicion)`: la locación (de la región de la posición o de una vecina) cuyo centro está a su `radio` o menos de la posición (Chebyshev, en x e y, en cualquier nivel), o `null`. Sin consumir el `RNG`, con una caché por región que se vacía al cambiar la semilla o los datos.
- **LOCI-2**: El sidebar muestra, debajo del bioma (o de `Underground`), el nombre de la locación con mayúscula inicial y su descripción en el `title` (`zonaJugador.lugar`). Lo copia `sincronizarSidebar` solo cuando cambia.

### Criterios de aceptación

- Al lado de la entrada de la cueva, el sidebar dice `Goblin cave`, también abajo, en la cueva; en el claro del inicio, ninguna locación.

### Fuera de alcance

Una llave en una locación que abre otra; locaciones del subsuelo sin entrada en la superficie y locaciones que ocupan varias regiones; que las locaciones se vean en el mapa del mundo (33) o se anoten como descubiertas; aldeas y NPC que hablan (32); sellos mágicos en las ruinas (37); pisos altos (una torre con escaleras para arriba); que las locaciones se repueblen; que el nivel cambie el tipo de los enemigos (solo cuántos son).

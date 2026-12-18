# Especificación: biomas

Punto 29 de la hoja de ruta (`hoja-de-ruta.md`), el primero del mundo abierto. Hasta ahora la superficie era una sola cosa: un ruido que daba tierra, pasto y alguna pared de piedra, con los mismos recursos y la misma fauna en todas partes. Con esto, el mundo tiene **biomas**: un mapa de clima a gran escala (altitud, temperatura y humedad, por semilla) elige el bioma de cada lugar, y cada bioma (`biomas.json`) define sus terrenos, su ruido, sus recursos y su fauna. Entre dos biomas no hay una línea: hay una franja en la que se mezclan.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: `biomas.json` | Hecho | — |
| 2 | El clima y el bioma de cada lugar | Hecho | 1 |
| 3 | El terreno y los recursos de cada bioma | Hecho | 2 |
| 4 | La fauna de cada bioma | Hecho | 2 |
| 5 | Contenido | Hecho | 3, 4 |
| 6 | Interfaz | Hecho | 2 |

### Decisiones de diseño (diciembre 2026)

- **Los biomas son una lista de datos**, como las razas: `biomas.json`, sin herencia. Un bioma nuevo es solo un JSON (con los terrenos y features que necesite).
- **El clima es un mapa de ruido a gran escala**: tres campos (`altitud`, `temperatura`, `humedad`), cada uno un ruido suave propio de la semilla, de 2D y de baja frecuencia (una región mide del orden de 10 chunks). Cada valor se lleva a un **percentil** (de 0 a 1, repartido de forma pareja), así que los umbrales de los datos se leen como fracciones del mundo: `altitud ≥ 0.92` es el 8 % más alto.
- **El bioma de un clima es el primero de la lista que lo acepta**: cada bioma tiene, opcional, un rango por campo (`clima`), y el orden de `biomas.json` es la prioridad (la montaña antes que las colinas, el lago antes que la costa). El último no tiene `clima`: acepta todo, así que todo lugar tiene un bioma. Es más fácil de pensar y de ajustar que un punto ideal por bioma, y los biomas vecinos salen solos (alrededor de una montaña hay colinas, alrededor de un lago, costa).
- **La transición es una mezcla**: para elegir el terreno, cada tile mueve un poco su clima (`MEZCLA`): un ruido suave de alta frecuencia hace que el borde serpentee y deje manchas de un bioma en el otro, y un número por tile lo deshilacha. Ninguno consume el `RNG`. (Solo con el número por tile, las zonas grandes con el clima cerca de un umbral se veían como sal y pimienta.) Para todo lo demás (la fauna, el nombre que ve el jugador) vale el **bioma de la zona**, el del clima sin mezclar: no parpadea al caminar por el borde.
- **El terreno de cada bioma sale del ruido de detalle de siempre** (el de la superficie, también en percentiles), con una `escala` propia (las colinas y la montaña, más quebradas) y sus **capas**: el terreno de cada franja del ruido. Como es el mismo ruido para todos, un afloramiento de piedra sigue del otro lado del borde. Los **recursos** (árboles, arbustos, piedras sueltas) son por bioma y por terreno: en el bosque, el 30 % del pasto son árboles.
- **La pradera es la superficie de antes**: sus capas y sus recursos son los que generaba el código (con los umbrales pasados a percentiles), así que lo que se probó con el claro inicial sigue valiendo.
- **El inicio es templado**: cerca del chunk 0,0 el clima se lleva hacia el de una pradera (`CLIMA_DEL_INICIO`), del todo hasta 2 chunks y cada vez menos hasta 6. El jugador nunca empieza en un lago, una montaña o la tundra, y lo que está a 4 chunks (las entradas de la cueva, el dungeon y el cementerio) ya puede estar en otro bioma.
- **El subsuelo no tiene biomas todavía**: sigue como antes (paredes de tierra y de piedra con vetas de hierro).
- **La fauna es por bioma**: cada uno tiene su chance de grupo y sus especies con su peso y su cantidad. Las hostiles al jugador (los depredadores) siguen sin aparecer a menos de 3 chunks del inicio; ya no hace falta marcarlas: se deduce de su facción.
- **Generar un chunk no puede volverse mucho más caro**: el clima del ruido se calcula en una rejilla cada 5 tiles (alineada en todo el mundo, con una caché por semilla) y se interpola, y el ruido de la mezcla solo se calcula en los tiles cuyo clima está cerca de un umbral. Un chunk de la superficie cuesta menos del doble que antes (≈ 9 ms contra ≈ 5).
- **Nada de esto se guarda**: el bioma se deduce de la semilla y la posición, como el terreno natural. Como cambia lo que genera la semilla, cambia `VERSION_DEL_GUARDADO`: una partida guardada antes no carga (el menú dice por qué).
- **El jugador sabe dónde está**: el sidebar muestra el nombre del bioma de la zona (`Deep forest`), con su descripción en el `title`; bajo tierra, `Underground`.

### Por qué este orden

1. **Los datos**: el esquema y la validación de `biomas.json`.
2. **El clima y el bioma**: el mapa de clima, la elección del bioma, la mezcla y el inicio templado.
3. **El terreno**: las capas, la escala y los recursos de cada bioma, en `contenidoNatural`.
4. **La fauna**: los grupos de cada chunk según su bioma.
5. **El contenido**: los biomas y los terrenos y features nuevos.
6. **La interfaz**: el nombre del bioma en el sidebar.

---

## 1. Datos: `biomas.json`

Archivos: `src/datos/biomas.json` (nuevo), `src/datos/esquemas/biomas.ts` (nuevo), `src/datos/cargarBiomas.ts` (nuevo), `src/datos/cargarDefiniciones.ts`, `src/datos/index.ts`, `src/datos/esquemas/generarEsquemasJson.ts`, `.vscode/settings.json`, `src/mapa/biomas/RegistroDeBiomas.ts` (nuevo), `src/entidades/Definiciones.ts`, `src/entidades/EntidadRepository.ts`.

### Requisitos

- **BIOD-1**: Un bioma tiene `id`, `nombre` (en minúscula, `deep forest`), `descripcion` (una frase para el jugador) y:
  - `clima` (opcional): `{ altitud?, temperatura?, humedad? }`, cada uno `{ min?, max? }` entre 0 y 1 (`min` < `max`); acepta un clima si cada campo está en su rango (`min` incluido, `max` excluido);
  - `terreno`: `{ escala?, capas }`: `escala` (> 0; por defecto 1) multiplica la frecuencia del ruido de detalle; `capas` es una lista de `{ hasta?, id }`: el terreno de los tiles cuyo ruido (en percentiles) es menor que `hasta`; los `hasta` crecen y el último no tiene (es el resto);
  - `recursos` (opcional): `{ <id de terreno>: [{ chance, terreno? | feature? }] }`: la fracción de los tiles de ese terreno que tienen ese recurso (un terreno que lo reemplaza o una feature, uno de los dos);
  - `fauna` (opcional): `{ chance, especies: [{ id, peso, cantidad }] }`: la chance de que un chunk tenga un grupo, y las especies, con su peso (> 0) y cuántos van juntos (un número o `{ min, max }`).
- **BIOD-2**: `cargarBiomas` los valida dentro de `cargarDefiniciones` (que los devuelve en `biomas`), después de las definiciones: el esquema, los ids sin repetir, que haya al menos uno, que el último no tenga `clima` y que ningún otro deje de tenerlo (los de después no se elegirían nunca); que los terrenos de las capas y de los recursos sean terrenos, las features sean features y las especies, actores; que cada terreno de `recursos` esté en las capas y que sus chances no sumen más de 1. Los errores nombran el archivo, el id y el campo (`biomas.json: bosque: recursos.piso_pasto.0.terreno: ...`).
- **BIOD-3**: `Definiciones.recargar` los carga en `RegistroDeBiomas` (sin dependencias: `obtener`, que lanza `Bioma desconocido: <id>`, `existe`, `todos`). `npm run esquemas` genera `biomas.schema.json`, asociado en `.vscode/settings.json`.

### Criterios de aceptación

- Los datos cargan.
- No cargan, y el error nombra el archivo, el id y el campo: un campo desconocido, un id repetido, un rango con `min` ≥ `max` o fuera de 0 a 1, capas con `hasta` que no crecen, una última capa con `hasta` o una anterior sin él, un terreno de las capas que no existe o que es una feature, un recurso con terreno y feature a la vez o sin ninguno, un recurso de un terreno que no está en las capas, chances que suman más de 1, una especie que no es un actor, un peso de 0, una cantidad con `min` > `max`.
- Una lista vacía no carga; un último bioma con `clima`, o uno sin `clima` que no es el último, tampoco.

---

## 2. El clima y el bioma de cada lugar

Archivos: `src/utils/RNG/RNG.ts`, `src/mapa/biomas/clima.ts` (nuevo), `src/mapa/biomas/biomas.ts` (nuevo).

### Requisitos

- **BIOC-1**: `RNG.getRuidoSuave(canal, x, y)`: un ruido 2D de pocas octavas, entre 0 y 1, con un generador propio por canal derivado de la semilla: no consume números de la secuencia ni cambia `getNoise`.
- **BIOC-2**: `climaEn(x, y)` (posición global): `{ altitud, temperatura, humedad }`, cada uno el percentil de su ruido suave (frecuencia `FRECUENCIA_DEL_CLIMA`). Cerca del inicio se mezcla con `CLIMA_DEL_INICIO` (una pradera): del todo a `RADIO_TEMPLADO` (2 chunks) o menos del centro del chunk 0,0 y cada vez menos hasta `RADIO_SIN_INICIO` (6 chunks).
- **BIOC-3**: `biomaDelClima(clima)`: el primer bioma de `RegistroDeBiomas.todos()` que lo acepta (BIOD-1). Sin biomas cargados, lanza `No hay biomas cargados`.
- **BIOC-4**: `biomaDeLaZona(posicion)`: el bioma del clima del tile, sin mezclar; `biomaDelChunk(chunk)`: el de la zona del centro del chunk. `biomaDelTile(posicion)`: el del clima del tile movido hasta `MEZCLA` por campo: un ruido suave de alta frecuencia (el borde serpentea y deja manchas) más un número propio del tile (`getAleatorioDePosicion`, canales propios); es el que elige el terreno. Ninguno consume el `RNG`. Solo tienen sentido en la superficie (`z = 0`).

### Criterios de aceptación

- Con una semilla fija, el clima y el bioma de un lugar dan lo mismo cuando se los pida y no consumen el `RNG`; con otra semilla, el mapa es otro.
- Sobre una zona grande (lejos del inicio), cada campo del clima se reparte parejo (cada décimo tiene entre el 5 % y el 15 % de los lugares) y aparecen todos los biomas; ninguno pasa del 40 %.
- Un clima con altitud alta es montaña; uno sin nada especial, pradera (el último).
- El chunk 0,0 y sus vecinos son pradera con cualquier semilla; a 6 chunks o más, el clima es el del ruido.
- El bioma del tile es el de la zona en más del 90 % de los tiles; de los que no, más del 90 % tiene ese bioma en la zona a 8 tiles o menos.

---

## 3. El terreno y los recursos de cada bioma

Archivos: `src/mapa/builder/ChunkFactory.ts`.

### Requisitos

- **BIOT-1**: `contenidoNatural(posicion)` en la superficie: el bioma del tile (`biomaDelTile`); el ruido de detalle de siempre en `(x × escala, y × escala)`, llevado a percentil; el terreno de su capa; y el recurso del terreno en ese bioma, con el número del tile de `CANAL_DE_RECURSOS` (las chances se acumulan en el orden de los datos). Sigue sin crear tiles ni consumir el `RNG`.
- **BIOT-2**: El subsuelo no cambia.

### Criterios de aceptación

- Generar un chunk sigue sin consumir el `RNG`, y el mismo chunk generado en otro orden es igual.
- En la pradera, la proporción de árboles, arbustos de bayas, ramas, milenrama y piedras sueltas es la de antes.
- En el bosque hay muchos más árboles que en la pradera; en el lago casi todo es agua profunda; en la tundra, nieve; en la montaña, más de la mitad es pared de piedra.
- Cada terreno que genera un bioma es una de sus capas o uno de sus recursos.
- Guardar y cargar sigue guardando solo las diferencias con lo natural.

---

## 4. La fauna de cada bioma

Archivos: `src/mapa/fauna/Fauna.ts`.

### Requisitos

- **BIOF-1**: `grupoDelChunk(chunk)` usa la `fauna` del bioma del chunk: su chance de grupo y sus especies por peso; un bioma sin `fauna` no tiene. Las especies hostiles al jugador (por su facción, `Facciones.relacion(faccion, 'jugador')`) siguen sin aparecer a menos de `DISTANCIA_DE_DEPREDADORES` chunks del inicio. Lo demás (FAUM-1 y FAUM-2 de `archivo/18-fauna-y-caza.md`) no cambia.

### Criterios de aceptación

- Los grupos de un chunk son de especies de su bioma, con una cantidad en su rango; sobre muchos chunks de un bioma, la chance de grupo es la del bioma.
- Un lago no tiene animales; nunca hay depredadores cerca del inicio.
- Lo de antes sigue: no consume el `RNG`, da lo mismo cuando se lo pida, el chunk 0,0 y el subsuelo no tienen.

---

## 5. Contenido

Archivos: `src/datos/biomas.json`, `src/datos/terrenos.json`, `src/datos/features.json`, `src/mapa/builder/WorldBuilder.ts`, `src/utils/partida/guardado.ts`.

### Requisitos

- **BION-1**: Los biomas, en este orden (la prioridad), con nombres en inglés y ambientación propia (provisorio):
  - `montana` (`mountains`, el 8 % más alto): piso y pared de piedra, vetas de hierro, piedras sueltas; osos y lobos, pocos.
  - `colinas` (`hills`, la altitud que sigue): pasto, tierra, afloramientos de piedra con vetas, muchas piedras sueltas; ciervos, conejos, lobos.
  - `lago` (`lake`, lo más bajo): agua profunda con algo de poco profunda; sin animales.
  - `costa` (`shore`, lo que sigue en altitud): arena, agua poco profunda, pasto con juncos, ramas que trae el agua; conejos, jabalíes.
  - `tundra` (`tundra`, lo más frío): nieve, pinos, piedras; lobos, ciervos, osos.
  - `pantano` (`swamp`, lo más húmedo y no frío): barro, agua poco profunda, juncos, milenrama; jabalíes, conejos, lobos.
  - `bosque_profundo` (`deep forest`, muy húmedo): hojarasca y pasto, árboles y árboles viejos que tapan la vista; lobos, osos, jabalíes.
  - `bosque` (`forest`, húmedo): pasto con muchos árboles, bayas y ramas; ciervos, jabalíes, conejos, lobos, osos.
  - `pradera` (`meadow`, el resto): la superficie de antes, con su fauna.
- **BION-2**: Terrenos nuevos: `piso_arena` (`sand`), `piso_barro` (`mud`, cuesta 2 moverse), `piso_nieve` (`snow`), `piso_hojarasca` (`forest floor`, inflamable), `pino` (`pine tree`, como el árbol, queda nieve) y `arbol_viejo` (`old tree`, intransitable y opaco, se tala con más tiempo y da más troncos). La feature `juncos` (`reeds`): se juntan a mano y dan fibra.
- **BION-3**: El muestrario del claro inicial tiene un tile de cada terreno nuevo (el claro se agranda hacia el oeste).
- **BION-4**: `VERSION_DEL_GUARDADO` pasa a 2.

### Criterios de aceptación

- Los datos cargan; desde el inicio se ve un tile de cada terreno.
- Con varias semillas, en una zona grande aparecen los nueve biomas.
- Las pruebas del mundo inicial siguen valiendo: el jugador empieza en (12,12) en el claro, y las entradas de la cueva, el dungeon y el cementerio están donde estaban y llevan a lo suyo.

---

## 6. Interfaz

Archivos: `src/store/store.ts`, `src/vistas/gamescreen/utils/sincronizarSidebar.ts`, `src/vistas/gamescreen/components/SideBarVC.tsx`.

### Requisitos

- **BIOI-1**: El sidebar muestra, debajo de la posición, el nombre del bioma de la zona del jugador con mayúscula inicial (`Deep forest`) y su descripción en el `title`; bajo tierra, `Underground`. Lo copia `sincronizarSidebar` (`zonaJugador` en el store) solo cuando cambia.

### Criterios de aceptación

- Con el jugador en la pradera, el sidebar dice `Meadow` y el `title` es su descripción; al bajar al subsuelo, `Underground`.

### Fuera de alcance

Biomas del subsuelo (cuevas de hongos, ríos subterráneos); ríos y caminos que crucen los biomas; que la altitud se vea como relieve; el clima, las estaciones y la temperatura (31), que van a usar el clima de cada lugar; locaciones por bioma (30); el mapa del mundo (33), que va a pintar cada chunk con su bioma (los biomas no tienen color todavía); que un pantano enferme (37); fauna nueva por bioma (peces, aves); que la vegetación vuelva a crecer.

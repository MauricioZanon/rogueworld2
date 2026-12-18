# Especificación: el subsuelo profundo

Punto 63 de la hoja de ruta (`hoja-de-ruta.md`). Hoy el subsuelo es un solo tipo de terreno: paredes de tierra y de piedra con recursos (`RECURSOS_DEL_SUBSUELO`), igual en todo el mundo y a cualquier profundidad, y las locaciones que bajan (la cueva, el dungeon, la mina) lo hacen a `cz` 1. No hay razón para bajar más.

Como los laboratorios de CDDA, el final de la partida está **abajo**:

- **Niveles de profundidad del 2 al 5**, a los que se baja desde algunas locaciones.
- **Biomas del subsuelo**.
- La **oscuridad total**.
- Las **vetas de los metales mágicos**.
- Las **criaturas** del 61.

Cada nivel de profundidad suma al nivel del mundo (57), así que bajar es lo más peligroso que se puede hacer.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Biomas del subsuelo | Pendiente | — |
| 2 | Bajar: las escaleras profundas | Pendiente | 1 |
| 3 | Vetas y recursos | Pendiente | 1 |
| 4 | Habitantes | Pendiente | 1, 2 |
| 5 | Interfaz | Pendiente | 1 a 4 |

Depende de:

- Las partidas largas (52): los chunks del subsuelo también se descargan.
- Los niveles del mundo (57): la profundidad suma al nivel.
- El equipo (60): los metales.
- Las criaturas (61).
- Las locaciones (62): el salón enano es la entrada principal.

### Decisiones de diseño (diciembre 2026)

- **Los biomas del subsuelo** son una lista aparte en `biomas.json` (`subsuelo: true`), con el mismo formato de capas, recursos y fauna (`archivo/29-biomas.md`), elegidos por un clima propio de dos campos de ruido (humedad y calor, sin la altitud) y **la profundidad** (`profundidad: { min, max }`). El `cz` 1 sigue como hoy (el bioma `upper_caves`, con las paredes y los recursos de siempre), así que nada de lo construido cambia.
  - **Cavernas de hongos** (`fungal_caverns`, `cz` 2–4):
    - Piso de musgo y columnas de hongos gigantes (`giant_mushroom`, intransitable, que se tala con `TALAR` y da madera de hongo, `mushroom_wood`, que sirve como troncos).
    - El hongo luminoso y hongos comestibles (`cave_mushroom`, que se recolectan y vuelven a dar a los 7 días).
    - Algunas columnas dan luz débil (`luzComp` de radio 2).
    - Arañas y reptadores.
  - **El lago subterráneo** (`underground_lake`, `cz` 2–5):
    - Agua profunda a oscuras con islas.
    - Peces ciegos (`blind_fish`, fauna).
    - El acechador de las profundidades.
    - En las islas, vetas.
  - **Las grietas** (`chasms`, `cz` 3–5):
    - Piso de roca caliente: la temperatura es de 35 °C, no los 12 de siempre (`temperatura` en el bioma).
    - Ríos de magma (`magma`, intransitable, peligro de `burning`, da luz y calor).
    - Vetas de oricalco y de adamantino.
    - Trogloditas.
  - **Las ruinas enanas** (`dwarven_ruins`, `cz` 3–5):
    - Pasillos de mampostería, salas con puertas de piedra (rastrillos y palancas), gólems rúnicos y forjas abandonadas.
    - Cofres con botín del escalón IV.
    - Lo construye una fábrica por región (una locación del subsuelo, `subsuelo: true` en `locaciones.json`, con su nivel por profundidad), no el ruido.
- **La oscuridad es total** en todo el subsuelo profundo, salvo la luz de los hongos y del magma: sin una luz, una raza que ve en la oscuridad o el hechizo, no se ve.
- **Bajar**:
  - Las escaleras al `cz` 2 están solo en algunos lugares:
    - El salón enano (62), siempre.
    - La mina de nivel 5 o más, en una de cada dos, al fondo.
    - La fortaleza goblin, en su nivel más bajo.
    - La cueva profunda (`deep_cave`), una variante nueva de la cueva para el nivel 6 o más.
  - Desde el `cz` 2 en adelante, cada nivel tiene una **escalera natural** (`chasm_descent`, una feature de bajada) por región, en el centro de la región, que el jugador tiene que encontrar.
  - Del `cz` 5 no se baja más.
  - La escalera de subida está siempre en el mismo tile, en el nivel de abajo.
- **La profundidad suma al nivel del mundo**: `cz − 1` (57). Con el nivel 1 a 6 chunks del inicio y el `cz` 5, el nivel es 5 o más en cualquier lado.
- **La temperatura** del subsuelo es la del bioma (12 °C en las capas altas, 35 °C en las grietas), sin estaciones ni tiempo.
- **Nada se guarda salvo las diferencias**: el subsuelo sale de la semilla, como la superficie, y lo modificado se guarda (y se descarga, 52) igual.
- **Nada usa el `RNG`**: el terreno sale del ruido y de `getAleatorioDePosicion`; las ruinas, de la secuencia de su región.

### Por qué este orden

1. **Los biomas**: el terreno.
2. **Bajar**: cómo se llega.
3. **Las vetas y los recursos**: para qué se baja.
4. **Los habitantes**: lo que lo hace peligroso.
5. **La interfaz**.

---

## 1. Biomas del subsuelo

Archivos: `src/datos/biomas.json`, `src/datos/esquemas/biomas.ts`, `src/datos/cargarBiomas.ts`, `src/mapa/biomas/biomas.ts`, `src/mapa/biomas/clima.ts`, `src/mapa/builder/ChunkFactory.ts`, `src/datos/terrenos.json`, `src/datos/features.json`, `src/mapa/meteorologia/meteorologia.ts`.

### Requisitos

- **SUB-1**: `subsuelo` (booleano) y `profundidad` (`{ min, max }`) en los biomas; `temperatura` acepta un número fijo para los del subsuelo. `biomaDelSubsuelo(posicion)`: el primero que acepta la profundidad y el clima del subsuelo (dos campos de ruido propios, con su canal).
- **SUB-2**: `ChunkFactory` genera los chunks con `cz ≥ 2` con el bioma del subsuelo; los de `cz` 1, con `upper_caves` (el de hoy, sin cambios en lo que genera: un test compara con una semilla).
- **SUB-3**: Terrenos y features nuevos:
  - `moss_floor` y `hot_rock_floor`.
  - `magma`: intransitable, con `peligro` de `burning`, `luzComp` y `calor`.
  - `giant_mushroom`, el hongo gigante, con su `recoleccion`.
  - `glowing_mushroom_column`, con luz de radio 2.
  - `cave_mushroom_patch`, con `rebrota`.
  - `chasm_descent` y `chasm_ascent`.
  - Las vetas del 60.
- **SUB-4**: `temperaturaDelAire` bajo tierra usa la del bioma (por defecto 12 °C, `TEMPERATURA_BAJO_TIERRA`).

### Criterios de aceptación

- Con una semilla, el subsuelo 1 es igual al de antes de este cambio.
- En el subsuelo 3 hay cavernas de hongos y grietas en distintas zonas, y en las grietas hace 35 °C.
- El magma quema a quien lo pisa y da luz.

---

## 2. Bajar: las escaleras profundas

Archivos: `src/mapa/subsuelo/descensos.ts` (nuevo), `src/mapa/builder/ChunkFactory.ts`, `src/mapa/mina/MinaFactory.ts`, `src/mapa/cueva/`, `src/datos/locaciones.json`, `src/entidades/acciones/Descender.ts`, `src/entidades/acciones/Ascender.ts`.

### Requisitos

- **SUD-1**: `descensoDeLaRegion(region, cz)`: para `cz` 2 a 4, la posición de la `chasm_descent` de esa región (el tile transitable más cercano al centro de la región, de `getAleatorioDePosicion`); el nivel de abajo tiene la `chasm_ascent` en el mismo tile. No hay descenso en `cz` 5.
- **SUD-2**: Las entradas al `cz` 2: la escalera del salón enano (62), la del fondo de la mina de nivel 5+ (una de cada dos, por la secuencia de la mina), la del nivel más bajo de la fortaleza goblin y la variante `deep_cave` de la cueva (nivel 6+).
- **SUD-3**: Bajar a `cz` 2 o más avisa la primera vez (confirmación: `The darkness below is deeper than any you have known. Go down?`).

### Criterios de aceptación

- Con una semilla, una mina de nivel 5 tiene una escalera al subsuelo 2; bajar deja al jugador en el subsuelo 2 junto a la subida.
- En el subsuelo 2 hay una bajada por región; en el 5 no hay ninguna.

---

## 3. Vetas y recursos

Archivos: `src/datos/biomas.json`, `src/datos/items.json`, `src/datos/actores.json` (el pez ciego).

### Requisitos

- **SUV-1**: Recursos de los biomas del subsuelo:
  - **Cavernas de hongos**: los hongos comestibles, el hongo luminoso y la madera de hongo; vetas de plata y de mithril (desde el `cz` 3).
  - **Lago**: los peces ciegos y vetas de mithril en las islas.
  - **Grietas**: vetas de oricalco (desde el 4) y de adamantino (en el 5).
  - **Ruinas enanas**: el botín.
- **SUV-2**: Los hongos comestibles (`cave_mushroom`, se comen crudos o en guiso, 55) y el pez ciego (`blind_fish`, fauna del lago subterráneo, `soloPor: ['AGUA']`).

### Criterios de aceptación

- Con una semilla, el subsuelo 5 tiene vetas de adamantino en las grietas; el 2 no.
- Una veta de mithril se mina con el pico de acero y no con el de hierro.

---

## 4. Habitantes

Archivos: `src/datos/biomas.json`, `src/datos/encuentros.json`, `src/datos/locaciones.json`, `src/mapa/ruinasEnanas/RuinasEnanasFactory.ts` (nuevo), `src/mapa/fauna/Fauna.ts`, `src/mapa/locaciones/regiones.ts`.

### Requisitos

- **SUH-1**: La fauna de los biomas del subsuelo: las arañas gigantes y los reptadores en las cavernas, el acechador en el lago, el oso de las cavernas en las capas altas. El poblador (`poblar`) puebla los chunks del subsuelo como los de la superficie.
- **SUH-2**: Grupos de encuentros del subsuelo (57): trogloditas (con el chamán) en las grietas y las cavernas, y gólems en las ruinas enanas.
- **SUH-3**: Locaciones del subsuelo (`subsuelo: true` en `locaciones.json`): las ruinas enanas (`dwarven_ruins`, `cz` 3–5) y la guarida de la reina araña (`spider_queen_lair`, `cz` 2–4, en las cavernas de hongos), por región del subsuelo, con su nivel por profundidad. Se construyen al acercarse, como las de la superficie.

### Criterios de aceptación

- Con una semilla, la región bajo el salón enano en el subsuelo 3 tiene unas ruinas enanas con gólems y un cofre.
- Las cavernas de hongos tienen arañas.

---

## 5. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirZona.ts`, `src/vistas/gamescreen/components/VentanaMapa.tsx`, `src/vistas/gamescreen/controllers/controlMapa.ts`, `src/vistas/gamescreen/utils/consejos.ts`.

### Requisitos

- **SUU-1**: El sidebar dice el bioma del subsuelo y la profundidad (`Fungal caverns, depth 3`).
- **SUU-2**: El mapa del mundo muestra el nivel del jugador también bajo tierra (hoy `▒`): con los biomas del subsuelo, cada uno con su símbolo y su color, y las bajadas encontradas.
- **SUU-3**: Consejo de primera vez al bajar al `cz` 2: `Tip: The deep is pitch dark and only gets more dangerous. Bring light, food and a way back.`

### Criterios de aceptación

- En el subsuelo 3 el sidebar muestra el bioma y la profundidad.
- El mapa del mundo del subsuelo 2 muestra los biomas y la bajada encontrada.

### Fuera de alcance

Pisos más hondos que el 5, el agua que inunda niveles, derrumbes que se caen solos, una ciudad subterránea habitada, comerciar con los trogloditas, transporte vertical (pozos, ascensores) y llevar la montura o el carro abajo.

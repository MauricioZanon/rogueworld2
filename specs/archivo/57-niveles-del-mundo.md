# Especificación: niveles del mundo

Punto 57 de la hoja de ruta (`../hoja-de-ruta.md`). Hoy el nivel de una locación (1 a 5, uno cada `CHUNKS_POR_NIVEL`, 6 chunks del inicio) solo cambia cuántos enemigos pone la fábrica y qué hay en el botín:

- **Los enemigos** están en el código de cada fábrica: un goblin es un goblin en el nivel 1 y en el 5.
- **El botín** es una lista en el código (`src/mapa/locaciones/botin.ts`).
- **La fauna de un bioma** es la misma al lado del inicio que a 30 chunks.

Para repartir el contenido desde el principio hasta el final de la partida (60 a 63), eso tiene que estar en los datos:

- **Un nivel del mundo** que suma la distancia, la profundidad y el tiempo, hasta el 8.
- **Encuentros**: qué grupo de qué facción aparece en cada nivel.
- **Tablas de botín** por tipo y por nivel.
- **La fauna** escala con el nivel.

Así una criatura, un item o una locación nueva es solo un JSON.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | El nivel del mundo | Hecha | — |
| 2 | Encuentros en datos | Hecha | 1 |
| 3 | Botín en datos | Hecha | 1 |
| 4 | Las fábricas usan los encuentros y el botín | Hecha | 2, 3 |
| 5 | La fauna escala con el nivel | Hecha | 1 |
| 6 | Interfaz | Hecha | 1 |

Depende de las herramientas de balance (48): el reporte lista los enemigos de cada nivel desde `encuentros.json`.

**Al implementarla** cambió esto (ver `docs/niveles-del-mundo.md`):

- El nivel con que se construyó una locación no se guardaba: ahora sí. En una partida de antes, vale el de su distancia, hasta 5.
- Un grupo puede tener un `rol` (`errantes`, `guardianes` o `jefe`) y su `porNivel` puede ser una fracción: sin eso, pedir por facción no reproducía el contenido de antes.
- El rumor dice el peligro al final de la frase de siempre: `They say there's a bandit camp to the north, a fair walk from here, and that it's dangerous.`
- Los ids de las tablas de botín están en inglés, como los demás ids de los datos: `weapons`, `armor`, `tools`, `food`, `medicine`, `ammunition`, `scrolls`, `books`, `magic`, `coins` y `materials` son las que esta spec llama `armas`, `armaduras`, `herramientas`, `comida`, `medicina`, `municion`, `pergaminos`, `libros`, `magia`, `monedas` y `materiales`.

### Decisiones de diseño (diciembre 2026)

- **El nivel del mundo** es `nivelDelMundo(posicion, transcurrido)` = el nivel por distancia + el de la profundidad + el del tiempo, entre 1 y `NIVEL_MAXIMO` (8). Lo usan las locaciones al construirse, la fauna al poblar, las apariciones (58) y los encargos (59).
  - **Por distancia**: el de hoy, 1 cada `CHUNKS_POR_NIVEL` (6) chunks.
  - **Por la profundidad**: el subsuelo `cz` suma `cz − 1` (el nivel 1 del subsuelo no suma, el 2 suma 1, …, el 5 suma 4).
  - **Por el tiempo**: lo define la amenaza (58); hasta entonces, 0.
  - Una locación guarda el nivel con que se construyó (ya pasa: `nivel` en `locacionDeLaRegion`), y lo que se construyó no cambia de nivel aunque pase el tiempo.
- **`NIVEL_MAXIMO_DE_LOCACION` pasa de 5 a 8**: el 6 empieza a 36 chunks del inicio, el 8 a 48. El contenido de los niveles 6 a 8 llega con el 60 al 63; mientras tanto las tablas de esos niveles usan lo del 5.
- **Encuentros** (`encuentros.json`, una lista como `biomas.json`): un **grupo** tiene:
  - Un `id` y una `faccion`.
  - Los niveles en que aparece (`niveles: { min, max }`) y un `peso`.
  - Sus `miembros`: el id de cada actor, cuántos (`cantidad`, con un rango y `porNivel`, cuántos más por nivel sobre el mínimo), y un `jefe` opcional (uno solo).
  - El equipo y lo que llevan sigue estando en la definición del actor: un grupo dice quiénes, no con qué.
  - `encuentro(faccion, nivel, azar)` elige un grupo por peso entre los de esa facción que aceptan ese nivel y devuelve los actores. Así "bandidos de nivel 4" son el veterano y tres bandidos, y no cuatro bandidos.
- **Las fábricas piden encuentros**: cada fábrica, en vez de poner `goblin` × N, pide `encuentro('goblins', nivel)` para cada lugar donde va un grupo (`Plano.encuentro(x, y, faccion)`, que reparte a los miembros alrededor del punto). La cantidad de grupos por locación sigue en la fábrica (la cueva tiene 4 grupos en el nivel 1 y uno más por nivel) y las variantes (`habitantes`) siguen multiplicando (`factor`) o agregando (`extra`), ahora en grupos.
- **El botín** (`botin.json`): **tablas** con nombre:
  - Cada una con `entradas` (un item o **otra tabla**, con su `peso`, su rango de niveles y su cantidad), así que una tabla `armas` reúne todas las armas y una `cofre_de_bandidos` mezcla `armas`, `comida` y `monedas` con sus pesos.
  - Las tablas base: `armas`, `armaduras`, `herramientas`, `comida`, `medicina`, `municion`, `pergaminos`, `libros`, `magia`, `monedas` y `materiales`.
  - `botin(tabla, nivel, cuantos, azar)` saca `cuantos` items de la tabla con los que aceptan ese nivel. Reemplaza a `BOTIN` y `OBJETOS_MAGICOS` de `botin.ts`, con el mismo contenido de hoy.
  - Las fábricas nombran la tabla de cada cofre, sarcófago o cadáver.
- **Lo de las criaturas**: un actor puede tener `botin` (una tabla y cuántos): lo que lleva además de su `inventarioComp.inicial`, sacado al crearse en una fábrica con su nivel. Así el bandido de nivel 5 lleva cosas de nivel 5.
- **La fauna escala**: cada especie de `fauna` en `biomas.json` puede tener `niveles` (`{ min, max }`). El poblador elige solo entre las que aceptan el nivel del mundo del chunk. Hoy `DISTANCIA_DE_DEPREDADORES` (3 chunks) aleja a los depredadores del inicio; pasa a ser un `niveles.min` de 1 con la misma regla de la distancia mínima, y el oso y los depredadores nuevos (61) piden niveles más altos.
- **El azar**: lo que se construye sigue usando la secuencia de la locación (`RNG.conSecuencia`) y la fauna, `getAleatorioDePosicion`. Elegir un grupo y sacar el botín consumen esa misma secuencia, así que lo que hay en una región sigue dependiendo solo de la semilla, de la región y (desde el 58) del día en que se construyó.
- **El contenido de hoy cambia lo menos posible**: los encuentros y las tablas nuevas reproducen lo que ponen las fábricas hoy (un test compara, con una semilla, que la cueva de nivel 1 tenga los mismos actores). El contenido nuevo es del 60 al 63, y el ajuste, del 64.
- **Guardar y cargar**: no agrega estado. El nivel de las locaciones construidas ya se guarda con ellas.

### Por qué este orden

1. **El nivel del mundo**: lo que todo lo demás consulta.
2. **Los encuentros** y 3. **el botín**: los datos.
4. **Las fábricas**: dejan de tener números en el código.
5. **La fauna**: el mismo nivel para los animales.
6. **La interfaz**.

---

## 1. El nivel del mundo

Archivos: `src/mapa/locaciones/locaciones.ts`, `src/mapa/nivelDelMundo.ts` (nuevo), `src/mapa/locaciones/regiones.ts`.

### Requisitos

- **NVM-1**: `nivelDelMundo(posicion, transcurrido = Tiempo.obtenerTranscurrido())`: `nivelPorDistancia` (el de hoy, con el máximo nuevo) + `nivelPorProfundidad(cz)` (`max(0, cz − 1)`) + `nivelPorTiempo(transcurrido)` (0 hasta el 58), entre 1 y `NIVEL_MAXIMO` (8). `NIVEL_MAXIMO_DE_LOCACION` = `NIVEL_MAXIMO`.
- **NVM-2**: `locacionDeLaRegion` usa `nivelDelMundo` del centro con el momento en que se construye (el de la caché sigue siendo por semilla y región; el nivel de una región ya construida es el que se guardó).

### Criterios de aceptación

- A 6 chunks del inicio, en la superficie, el nivel es 2; a 50, 8; en el subsuelo 3 justo debajo del inicio, 3.
- El nivel de una locación construida no cambia al cargar la partida.

---

## 2. Encuentros en datos

Archivos: `src/datos/encuentros.json` (nuevo), `src/datos/esquemas/encuentros.ts` (nuevo), `src/datos/cargarEncuentros.ts` (nuevo), `src/datos/index.ts`, `src/mapa/locaciones/encuentros.ts` (nuevo), `package.json` (`npm run esquemas`).

### Requisitos

- **ENU-1**: `encuentros.json`: grupos con `id`, `faccion` (validada contra `facciones.json`), `niveles: { min, max }` (1 a `NIVEL_MAXIMO`), `peso`, `miembros` (`{ id, cantidad: número | { min, max }, porNivel? }`, actores existentes) y `jefe` opcional (un actor). Se valida que cada facción con enemigos tenga al menos un grupo en cada nivel en que aparecen sus locaciones (si no, error con la facción y el nivel).
- **ENU-2**: `encuentro(faccion, nivel, azar)`: elige por peso entre los grupos que aceptan el nivel y devuelve la lista de ids de los miembros (la cantidad con el azar y `porNivel × (nivel − min)`), con el jefe primero si lo hay.
- **ENU-3**: Grupos iniciales que reproducen lo de hoy:
  - `goblin_band`: goblins, un arquero uno de cada cinco y un chamán uno de cada diez, como `CuevaFactory`.
  - `bandit_gang`: el bandido y el arquero.
  - `undead_rabble`: zombis y esqueletos.
  - `necromancer_coven`: el nigromante con esqueletos.
  - `cave_vermin`: los murciélagos, las ratas y las arañas de la cueva normal.
  - Todos de nivel 1 a 8 hasta que el 61 agregue los de cada nivel.

### Criterios de aceptación

- Los datos cargan; un grupo con un actor que no existe no; una facción sin grupo para un nivel en que aparece no.
- `encuentro('goblins', 1, azar)` con una semilla da la misma lista dos veces.

---

## 3. Botín en datos

Archivos: `src/datos/botin.json` (nuevo), `src/datos/esquemas/botin.ts` (nuevo), `src/datos/cargarBotin.ts` (nuevo), `src/datos/index.ts`, `src/mapa/locaciones/botin.ts`.

### Requisitos

- **BTN-1**: `botin.json`: tablas con `id` y `entradas` (`{ id?: item, tabla?: otra tabla, peso, niveles?: { min, max }, cantidad? }`, exactamente uno de `id` o `tabla`). Se valida: los items existen, las tablas nombradas existen, no hay ciclos, y cada tabla tiene algo en cada nivel de 1 a `NIVEL_MAXIMO` (si no, error con la tabla y el nivel).
- **BTN-2**: `botin(tabla, nivel, cuantos, azar)`: `cuantos` sorteos por peso entre las entradas que aceptan el nivel; una entrada `tabla` sortea en esa tabla. Devuelve `ItemDelPlano[]` (con la cantidad y `gastado` del 54). `objetoMagico(nivel)` pasa a ser `botin('magia', nivel, 1)`.
- **BTN-3**: Las tablas base con el contenido de `BOTIN` y `OBJETOS_MAGICOS` de hoy, repartido por tipo, con el `desde` de hoy como `niveles.min`, y una tabla `general` que las mezcla con pesos que dan, con una semilla, lo mismo que hoy en promedio (el test compara las frecuencias con 10 % de tolerancia).
- **BTN-4**: `botin` en los actores (`{ tabla, cuantos }`, opcional): al crearse en una fábrica con su nivel, lleva además esos items.

### Criterios de aceptación

- Los datos cargan; una tabla que se nombra a sí misma no; una tabla vacía en el nivel 5 no.
- `botin('magia', 2, 1)` no da nada de nivel 3; `botin('magia', 4, 1)` puede dar la espada de escarcha.

---

## 4. Las fábricas usan los encuentros y el botín

Archivos: `src/mapa/locaciones/plano.ts`, `src/mapa/locaciones/fabricas.ts`, `src/mapa/locaciones/aplicarContenido.ts`, `src/mapa/cueva/`, `src/mapa/dungeon/`, `src/mapa/cementerio/`, `src/mapa/campamento/`, `src/mapa/mina/`, `src/mapa/torre/`, `src/mapa/ruinas/`, `src/mapa/sumergidas/`, `src/mapa/pantano/`, `src/mapa/boveda/`, `src/mapa/aldea/`, `src/datos/locaciones.json`, `src/datos/esquemas/locaciones.ts`.

### Requisitos

- **NVF-1**: `Plano.encuentro(x, y, faccion, nivel)`: pone los miembros de un `encuentro` en el punto y los tiles libres más cercanos, con el azar de la fábrica.
- **NVF-2**: Cada fábrica reemplaza los actores enemigos puestos a mano por grupos (cuántos grupos, como hoy cuántos actores, escalados con el nivel), y el botín de cada contenedor por una tabla (`Plano.botin(x, y, tabla, cuantos)`).
- **NVF-3**: `habitantes` de las variantes en `locaciones.json`: `factor` multiplica los grupos; `extra` acepta `{ encuentro: faccion, cantidad }` además de `{ id, … }` de hoy.
- **NVF-4**: `faccion` y `botin` (la tabla de los contenedores) por tipo de locación en `locaciones.json`, para que una locación nueva (62) solo pida datos y una fábrica.

### Criterios de aceptación

- Con una semilla, la cueva de nivel 1 tiene los mismos actores (ids y cantidades) que antes de este cambio, y el campamento de nivel 1 los mismos bandidos.
- Un campamento de nivel 4, cuando haya grupos de nivel 4 (61), tiene enemigos distintos a uno de nivel 1.
- Una variante con `extra: { encuentro: 'goblins', cantidad: 2 }` agrega dos grupos goblins.

---

## 5. La fauna escala con el nivel

Archivos: `src/datos/biomas.json`, `src/datos/esquemas/biomas.ts`, `src/mapa/fauna/Fauna.ts`.

### Requisitos

- **NVA-1**: `niveles` (`{ min, max }`, opcional) en cada especie de `fauna` de un bioma. `grupoDelChunk` elige solo entre las especies que aceptan `nivelDelMundo` del centro del chunk; si ninguna, no hay grupo.
- **NVA-2**: `DISTANCIA_DE_DEPREDADORES` desaparece: el lobo tiene `niveles.min` 1 y la regla de no estar a menos de 3 chunks del inicio pasa a `distanciaMinima` (chunks) en la especie; el oso, `niveles.min` 2.

### Criterios de aceptación

- Con una semilla, el chunk de nivel 1 de un bosque nunca tiene un oso; uno de nivel 3 puede tenerlo.
- La fauna de la pradera del inicio no cambia.

---

## 6. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirZona.ts`, `src/vistas/gamescreen/components/VentanaMapa.tsx`, `src/vistas/gamescreen/controllers/controlMapa.ts`, `src/entidades/rumores.ts`.

### Requisitos

- **NVU-1**: El sidebar dice debajo del bioma qué tan peligrosa es la zona, en palabras (`Danger: low` hasta `Danger: deadly`, de `nivelDelMundo` del tile del jugador: 1–2 bajo, 3–4 moderado, 5–6 alto, 7–8 mortal), con el `title` que lo explica (`Lands farther from where you started, and deeper underground, are more dangerous.`).
- **NVU-2**: El cursor del mapa del mundo dice el peligro del chunk seleccionado, y los rumores dicen el de la locación (`They say the bandit camp to the north is dangerous.`).

### Criterios de aceptación

- El sidebar muestra `Danger: low` en el inicio y `Danger: high` a 30 chunks.

### Fuera de alcance

El contenido nuevo de cada nivel (60 a 63), que el nivel cambie el bioma, niveles por facción (una zona con goblins de nivel alto y bandidos de nivel bajo), escalar los atributos de un mismo actor con el nivel (una criatura más fuerte es otra definición) y una dificultad elegible al empezar la partida.

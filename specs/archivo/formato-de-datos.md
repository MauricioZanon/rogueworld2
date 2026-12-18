# Especificación: formato de los datos del juego

Cómo se guardan las definiciones de entidades (terrenos, features, actores y, más adelante, items, razas, traits, recetas, hechizos y biomas). El objetivo es que el formato escale al juego planeado: un survival medieval de mundo abierto con cientos de definiciones. Cada sección es una especificación independiente que se implementa por separado, en el orden indicado.

Mismo formato y flujo que `mejoras-tecnicas.md`:
- Cada especificación tiene **Problema**, **Requisitos** (con identificador), **Criterios de aceptación** (cada uno se convierte en un test de jest antes de implementar, salvo los marcados *(manual)*), **Diseño propuesto**, **Tareas** y **Fuera de alcance**.
- Flujo: escribir los tests de los criterios (deben fallar) → implementar → los tests pasan → actualizar `CLAUDE.md` → marcar el estado como `Hecho`.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Identificadores estables | Hecho | — |
| 2 | Datos sin estado de partida | Hecho | — |
| 3 | Esquema único de tipos y validación | Hecho | 1, 2, decisión D1 |
| 4 | Un archivo por tipo de definición | Hecho | 3 |
| 5 | Plantillas con herencia | Hecho | 3, 4 |
| 6 | Terrenos y features compartidos (flyweight) | Hecho | 1, 2 |
| 7 | Instancias de actores y serialización | Hecho | 3, 6 |

## Situación actual

Todas las definiciones están en un solo array, en `src/assets/entidades.json` (13 entidades). `EntidadRepository` lo importa y `normalizarEntidades` lo valida. `EntidadFactory` guarda un prototipo por nombre y `crearEntidad(nombre)` lo clona entero (`fast-clone`).

Lo que conviene mantener:
- **La estructura por componentes**: una definición tiene los mismos campos que `Entidad` (`renderComp`, `statsComp`...), sin una capa de traducción.
- **Los flags** como forma de identificar comportamiento (`INTRANSITABLE`, `PISO`...): la lógica no pregunta por nombres.
- **La validación al cargar**, con errores que nombran la entidad y el campo.
- **JSON versionado en el repo.** El contenido del juego es parte del código. No conviene usar YAML (peor soporte de esquemas en el editor) ni una base de datos (las partidas guardadas son otro problema, ver la especificación 7).

Problemas:
1. **El nombre visible es el identificador.**
   - `crearEntidad` recibe nombres en 19 lugares de `src/` (`ChunkFactory`, `WorldBuilder`, `CuevaFactory`, `Excavador`, `DungeonFactory`, `HabitacionDungeon`, `nuevaPartida`, `GameScreenVC`).
   - `pisoEquivalente` referencia otro nombre, y `EntidadFactory` indexa los prototipos por `nombreComp.nombre`.
   - Corregir o traducir un nombre rompe las referencias.
   - El `id` numérico (0 a 12) se asigna a mano y nadie lo usa.
2. **La lista de nombres está duplicada a mano** en `NOMBRES_ENTIDADES` (`src/types/types.ts`), y `tests/entidades/EntidadRepository.test.ts` exige que coincida exactamente con el JSON. Con cientos de definiciones, cada una obligaría a tocar el código.
3. **Las definiciones traen estado de partida**:
   - `"salud": { "actual": 10 }` es estado de una entidad concreta;
   - cuatro terrenos tienen `"statsComp": {}` vacío;
   - `EntidadFactory` le asigna una `posicion` a cada prototipo.
4. **Cada tile clona su terreno completo**: 625 clones profundos por chunk (≈2 ms) y la mayor parte de la memoria del mapa. Es el punto 3 de Rendimiento en `01-revision-bugs-y-mejoras.md`, que quedó pendiente porque necesita separar definición e instancia.
5. **No hay herencia**: una variante (un goblin arquero, una pared musgosa) obliga a copiar la definición entera.
6. **Los tipos y la validación están separados.**
   - `normalizarEntidades` valida a mano;
   - los tipos se escriben aparte en `Entidad.ts` y `componentes/`, y pueden divergir;
   - un campo mal escrito (`colrSimbolo`) no da error;
   - el editor no autocompleta nada.
7. **Un solo archivo**: con items, recetas y hechizos se vuelve inmanejable, y los merges en git son conflictivos.

## Decisiones pendientes

- **D1: biblioteca de esquemas.** *Decidido* (con la especificación 3): **zod 4**.
  - Un esquema por tipo de definición da el tipo de TypeScript (`z.infer`), la validación con la ruta exacta del error y el JSON Schema para el editor (`z.toJSONSchema`, incluido en zod 4).
  - Es una dependencia nueva (de runtime, chica y sin dependencias propias).
  - Alternativa sin dependencias: seguir validando a mano en `normalizarEntidades` y escribir los tipos y el JSON Schema aparte, con un test que compare los campos de los tres. Es más código y las divergencias solo se detectan si el test es completo.
  - Bloquea la especificación 3.
- **D2: idioma de los ids.** *Decidido* (con la especificación 1): castellano en `snake_case` (`pared_tierra`), como el resto del código.
  - Los nombres visibles hoy están en inglés (`dirt wall`) y no se tocan en estas especificaciones: con ids estables se pueden traducir después sin romper nada.

### Por qué este orden

1. **Ids** primero: es el cambio que más referencias toca. Hacerlo antes de que exista más contenido lo mantiene chico.
2. **Datos sin estado**: es independiente de la 1 y chico, y deja limpias las definiciones antes de escribirles un esquema.
3. **Esquema**: sobre datos ya limpios, el esquema se escribe una sola vez. Reemplaza a `normalizarEntidades` y a los tipos escritos a mano.
4. **Un archivo por tipo**: con el esquema, cada archivo valida su tipo y los errores nombran el archivo.
5. **Plantillas**: necesitan el esquema, para validar la definición ya resuelta, y varios archivos, porque el padre puede estar en otro.
6. **Flyweight**: necesita ids (el tile guarda el id o la definición) y datos sin estado (si no, compartir la definición compartiría la salud). No necesita el esquema; se puede hacer en paralelo con la 3 a 5.
7. **Instancias y serialización**: la más grande. Generaliza la 6 a los actores y prepara el guardado de partidas.

Las especificaciones 1 y 2 no dependen entre sí, y la 6 tampoco depende de la 3 a 5.

---

## 1. Identificadores estables

### Problema

Ver los problemas 1 y 2 de la situación actual.

### Requisitos

- **ID-1**: Cada definición tiene un `id` de texto, único entre todas las definiciones, con el formato `^[a-z][a-z0-9_]*$`. Reemplaza al `id` numérico.
- **ID-2**: `EntidadFactory.crearEntidad` recibe un id. Con un id que no existe lanza `Entidad desconocida: <id>`.
- **ID-3**: Las referencias entre definiciones (hoy solo `pisoEquivalente`) usan ids, y se validan al cargar: un id inexistente da un error que nombra la definición, el campo y el id.
- **ID-4**: El nombre visible (`nombreComp.nombre`) solo se usa para mostrar: ningún índice, comparación ni referencia lo usa. Dos definiciones pueden tener el mismo nombre visible.
- **ID-5**: Un id repetido o con formato inválido da un error al cargar que lo nombra.
- **ID-6**: El tipo `IdEntidad` contiene solo los ids que el código referencia directamente (los literales de `crearEntidad`), no todos los del JSON. Un test verifica que cada uno exista en los datos. Agregar una definición que solo se referencia desde los datos no obliga a tocar el código.

### Criterios de aceptación

- `crearEntidad('pared_tierra')` devuelve una entidad con `nombreComp.nombre === 'dirt wall'`.
- `crearEntidad('dirt wall')` lanza `Entidad desconocida: dirt wall`.
- Unos datos con dos definiciones de id `piso_tierra` dan un error al cargar que contiene `piso_tierra` y `repetido`.
- Unos datos con `"id": "Pared Tierra"` dan un error de formato que contiene el id.
- Unos datos con `"pisoEquivalente": "no_existe"` dan un error que contiene el id de la definición, `pisoEquivalente` y `no_existe`.
- Dos definiciones con el mismo `nombreComp.nombre` y distinto id cargan sin error, y `crearEntidad` devuelve la de cada id.
- Excavar una `pared_tierra` la convierte en `piso_tierra` (test de `Excavador`).
- Cada id de `IDS_ENTIDADES` existe en los datos. Reemplaza al test que exige que la lista coincida con el JSON.
- `grep -rn "nombreComp.nombre" src/` solo encuentra usos de presentación: mensajes, `Tile.toString` y los mensajes de error de `Tile`.

### Diseño propuesto

Ids (con la decisión D2):

| Nombre actual | Id |
|---|---|
| grass floor | `piso_pasto` |
| dirt floor | `piso_tierra` |
| stone floor | `piso_piedra` |
| wooden floor | `piso_madera` |
| brick floor | `piso_ladrillo` |
| dirt wall | `pared_tierra` |
| stone wall | `pared_piedra` |
| wooden wall | `pared_madera` |
| brick wall | `pared_ladrillo` |
| downstairs | `escalera_bajada` |
| upstairs | `escalera_subida` |
| goblin | `goblin` |
| player | `jugador` |

- `NOMBRES_ENTIDADES` / `NombreEntidad` pasan a `IDS_ENTIDADES` / `IdEntidad`.
- `EntidadFactory` indexa los prototipos por `id`.
- `ListaEntidades` pasa a ser un `Map<string, Entidad>`: los datos pueden tener ids que no están en `IdEntidad`.
- Los tests que comparan por nombre (`GeneracionMundo`, `EntidadesJson`, `EntidadRepository`, el muestrario de `WorldBuilder`) pasan a comparar por id.

### Tareas

1. Escribir los tests de los criterios.
2. Agregar los ids al JSON y validar formato, unicidad y referencias en `normalizarEntidades`.
3. Cambiar `EntidadFactory`, `Excavador` y las llamadas a `crearEntidad`.
4. Reemplazar `NOMBRES_ENTIDADES` y actualizar los tests que usaban nombres.
5. Actualizar `CLAUDE.md` (sección Entidades).

### Fuera de alcance

- Traducir los nombres visibles.
- Renombrar componentes o campos (`pisoEquivalente` sigue llamándose así).

---

## 2. Datos sin estado de partida

### Problema

Ver el problema 3 de la situación actual. Si las definiciones traen estado, compartirlas (especificación 6) compartiría ese estado. Además, el guardado de partidas no puede distinguir qué es dato y qué es estado.

### Requisitos

- **EST-1**: Las definiciones no incluyen estado de partida. La salud se define con `max` (y `regeneracion`), sin `actual`.
- **EST-2**: `crearEntidad` inicializa el estado de la instancia: `salud.actual = salud.max`.
- **EST-3**: Una definición con `salud.actual` da un error al cargar que dice que es estado de la partida.
- **EST-4**: No hay componentes vacíos: un componente ausente significa que la entidad no lo tiene. Un componente vacío (`"statsComp": {}`) da un error al cargar.
- **EST-5**: Los prototipos no tienen `posicion`. La posición de una entidad la asigna el tile al colocarla, como hoy.

### Criterios de aceptación

- `crearEntidad('goblin').statsComp.salud` es `{ max: 10, actual: 10, regeneracion: 1 }`, sin que el JSON tenga `actual`.
- Dos goblins creados: bajarle la salud a uno no cambia la del otro.
- Unos datos con `"salud": { "max": 10, "actual": 10 }` dan un error que contiene `salud.actual`.
- Unos datos con `"statsComp": {}` dan un error que contiene `statsComp`.
- Los terrenos no tienen `statsComp`, y todo lo que lee `statsComp` sigue funcionando (`Atacar`, `PlayerAI`, `sincronizarSidebar` ya usan `?.` o solo se aplican a actores).

### Diseño propuesto

- Quitar `actual` del JSON y los `statsComp` vacíos.
- Validar los dos casos en `normalizarEntidades`.
- Inicializar la salud en `EntidadFactory.crearEntidad`, junto con `AIComp`.

### Tareas

1. Tests.
2. Datos.
3. Validación.
4. Inicialización.
5. `CLAUDE.md`.

### Fuera de alcance

- Separar la definición de la instancia en el código (especificaciones 6 y 7): acá solo se limpian los datos.

---

## 3. Esquema único de tipos y validación

### Problema

Ver el problema 6 de la situación actual. Cada sistema nuevo (items, razas, recetas) necesitaría su propio validador a mano y sus tipos aparte.

### Requisitos

- **ESQ-1**: Hay un esquema por tipo de definición (terreno, feature, actor), y los tipos de TypeScript de los datos se derivan de él. No hay tipos de datos escritos a mano que dupliquen el esquema.
- **ESQ-2**: Los datos se validan al cargar. Un error indica el id de la definición y la ruta del campo (`goblin: statsComp.base.STR: se esperaba un número`). Si hay varios errores, se informan todos juntos, no solo el primero.
- **ESQ-3**: Las referencias se validan por existencia y por tipo: `pisoEquivalente` tiene que ser un `TERRENO` con el flag `PISO`.
- **ESQ-4**: Un campo desconocido es un error (detecta errores de tipeo como `colrSimbolo`).
- **ESQ-5**: Los stats son números en el JSON: ya no se aceptan textos numéricos (`"6"`).
- **ESQ-6**: Hay un JSON Schema generado desde el esquema (`npm run esquemas`). VS Code lo usa para autocompletar y marcar errores en los archivos de datos (`json.schemas` en `.vscode/settings.json`). Un test verifica que el JSON Schema versionado está al día con el esquema.
- **ESQ-7**: Se conserva lo que valida hoy `normalizarEntidades`:
  - el símbolo y el color del símbolo son obligatorios;
  - los flags pertenecen a `FLAGS`;
  - `aiComp.idle` existe;
  - un estado de IA inexistente que no sea `idle` solo avisa una vez.

### Criterios de aceptación

- Cada caso de error de `tests/entidades/normalizarEntidades.test.ts` sigue dando error, con la ruta del campo en el mensaje.
- Unos datos con `colrSimbolo` dan un error que contiene `colrSimbolo`.
- Unos datos con `"pisoEquivalente": "goblin"` dan un error: no es un terreno.
- Unos datos con `"pisoEquivalente": "pared_piedra"` dan un error: no es un piso.
- Unos datos con dos errores en dos definiciones distintas dan un solo error que menciona los dos ids.
- `"STR": "6"` da un error.
- El JSON Schema generado coincide con el versionado.
- `npm run typecheck` pasa sin tipos de datos escritos a mano para los componentes que vienen del JSON. *(manual: revisar el diff)*

### Diseño propuesto

Con la decisión D1 (zod 4):
- `src/datos/esquemas/`: un esquema por tipo (`esquemaTerreno`, `esquemaFeature`, `esquemaActor`) y una unión discriminada por `tipo`. Cada componente es un esquema reutilizable (`esquemaRender`, `esquemaStats`...).
- Los esquemas son `strict()`: rechazan los campos desconocidos.
- Las referencias se validan en una segunda pasada, con todos los ids ya conocidos.
- `normalizarEntidades` se reemplaza por `cargarDefiniciones(datos)`, que valida y devuelve las definiciones tipadas.
- `npm run esquemas` escribe `src/datos/esquemas/*.schema.json` con `z.toJSONSchema`.

Sin zod: el mismo diseño, pero los esquemas se escriben como funciones de validación y los tipos aparte, con un test que verifique que cubren los mismos campos.

### Tareas

1. Tests.
2. Instalar zod.
3. Esquemas de los componentes y de cada tipo.
4. `cargarDefiniciones` y la validación de referencias.
5. Reemplazar los tipos escritos a mano.
6. Script del JSON Schema y configuración de VS Code.
7. Borrar `normalizarEntidades`.
8. `CLAUDE.md`.

### Fuera de alcance

- Renombrar componentes (`renderComp` sigue siendo `renderComp`).
- Esquemas de tipos que todavía no existen (items, razas...): se agregan con su propia especificación, siguiendo este patrón.

---

## 4. Un archivo por tipo de definición

### Problema

Ver el problema 7 de la situación actual.

### Requisitos

- **ARCH-1**: Los datos viven en `src/datos/<tipo>.json`, un archivo por tipo de definición (`terrenos.json`, `features.json`, `actores.json`), con un array de definiciones de ese tipo. Si un archivo crece demasiado, se puede partir en archivos de una carpeta con el mismo nombre (`actores/goblins.json`), que conviven con él, sin tocar el código.
- **ARCH-2**: `src/datos/index.ts` importa cada archivo explícitamente. Así funciona igual en webpack y en jest, sin `fs` (el renderer no tiene acceso a Node) y sin `require.context` (que jest no soporta).
- **ARCH-3**: Un test falla si hay un `.json` en `src/datos/` que no está en el índice (el test sí puede usar `fs`).
- **ARCH-4**: Los ids son únicos entre todos los archivos. Un id repetido da un error que nombra los dos archivos.
- **ARCH-5**: Los errores de validación nombran el archivo, además del id y el campo.
- **ARCH-6**: El `tipo` de cada definición coincide con el de su archivo o carpeta: un `ACTOR` en `terrenos.json` o en `terrenos/` es un error. Un archivo de un tipo desconocido también.

### Criterios de aceptación

- Mover una definición de un archivo a otro (y registrar el archivo en el índice si es nuevo) no cambia el resultado de `crearEntidad`.
- El test del índice falla con un `.json` sin registrar, y el mensaje nombra el archivo.
- Un id repetido en `terrenos.json` y `terrenos/tierra.json` (o en dos archivos de `terrenos/`) da un error que nombra los dos archivos.
- Un `ACTOR` en `terrenos.json` o en `terrenos/` da un error que nombra el archivo y el id, y dice dónde va.
- `actores.json` y `actores/arqueros.json` se cargan juntos, y una definición de uno puede heredar de una del otro.
- `src/assets/entidades.json` ya no existe.

### Diseño propuesto

```
src/datos/
  index.ts        importa cada archivo y lo asocia a su ruta (para los errores)
  esquemas/       (especificación 3)
  terrenos.json   plantillas (piso, pared) y los terrenos
  features.json   escaleras
  actores.json    plantilla (humanoide), jugador y goblins
```

Los archivos de items, razas, traits, recetas, hechizos y biomas se crean con la especificación de cada sistema.

**Revisión**: la primera versión tenía una carpeta por tipo con un archivo por tema (`terrenos/tierra.json`...). Se cambió a un archivo por tipo, que con la cantidad de datos actual es más simple de recorrer y de registrar; la carpeta queda como opción para cuando un tipo crezca.

### Tareas

1. Tests.
2. Partir `entidades.json`.
3. `index.ts`.
4. Adaptar `EntidadRepository` para leer del índice y validar con el archivo de origen.
5. `CLAUDE.md`: la sección Entidades dice dónde viven los datos y cómo registrar un archivo.

### Fuera de alcance

- Cargar datos de mods o de fuera del bundle.

---

## 5. Plantillas con herencia

### Problema

Ver el problema 5 de la situación actual. Con cientos de definiciones, sin herencia cada variante repite decenas de campos, y un cambio en la base hay que replicarlo a mano.

### Requisitos

- **HER-1**: Una definición puede tener `copiaDe: <id>`. La definición resultante es la del padre (ya resuelta) combinada con la propia:
  - los objetos se combinan en profundidad;
  - los arrays (por ejemplo `flags`) y los valores simples reemplazan a los del padre.
- **HER-2**: Una definición con `abstracto: true` puede estar incompleta. Solo existe para heredar: `crearEntidad` con su id lanza un error que dice que es abstracta, y no aparece entre las definiciones instanciables.
- **HER-3**: La resolución no depende del orden de los archivos ni de las definiciones: el padre puede estar después o en otro archivo.
- **HER-4**: Un ciclo (`a` → `b` → `a`) da un error con la cadena completa. Un padre inexistente da un error con los dos ids.
- **HER-5**: El esquema (especificación 3) valida la definición ya resuelta. Una definición no abstracta que hereda de una abstracta tiene que quedar completa.
- **HER-6**: `copiaDe` y `abstracto` no quedan en la definición resuelta.

### Criterios de aceptación

Con datos de prueba:
- `goblin_arquero` (`copiaDe: goblin`, con otro color) tiene los stats del goblin y su propio color.
- Una definición con `flags: ["OPACO"]` que hereda de una con `["OPACO", "INTRANSITABLE"]` queda solo con `["OPACO"]`.
- Cambiar un stat en el padre cambia el de los hijos que no lo redefinen.
- `crearEntidad` con un id abstracto lanza un error que contiene `abstracta`.
- Un hijo definido antes que su padre, en otro archivo, se resuelve igual.
- `a → b → a` da un error que contiene `a → b → a`.
- Un hijo de un abstracto al que le falta `renderComp.simbolo` da un error que nombra al hijo.

### Diseño propuesto

`resolverHerencia(definiciones)`:
- corre antes de validar con el esquema;
- recorre cada definición siguiendo `copiaDe` con memoización, detectando ciclos con la pila de ids en curso;
- la combinación es una función pura y testeable aparte.

Ejemplo:
```json
[
	{ "id": "humanoide", "abstracto": true, "tipo": "ACTOR",
	  "visionComp": { "rango": 9 }, "movimientoComp": { "tipoMovimiento": "walk" } },
	{ "id": "goblin", "copiaDe": "humanoide", "nombreComp": { "nombre": "goblin" },
	  "renderComp": { "simbolo": "g", "colorSimbolo": "#963955" } }
]
```

### Tareas

1. Tests.
2. `resolverHerencia` y la combinación.
3. Integrarla en la carga.
4. Usarla en los datos existentes donde reduzca repetición (actores con IA y movimiento comunes).
5. `CLAUDE.md`.

### Fuera de alcance

- Operadores para modificar arrays heredados (`extender`, `quitar`, como en otros juegos del género). Se agregan si el contenido lo pide.

---

## 6. Terrenos y features compartidos (flyweight)

### Problema

Ver el problema 4 de la situación actual. Clonar el terreno de cada tile cuesta tiempo al generar chunks y es lo que más memoria usa. El mundo abierto va a generar muchos más chunks que hoy.

### Requisitos

- **FLY-1**: Las definiciones son inmutables (congeladas en profundidad) y compartidas. Modificar una lanza `TypeError`.
- **FLY-2**: Los terrenos y las features no se clonan: el tile guarda la definición. Generar un chunk no clona ninguna entidad.
- **FLY-3**: La variación de color del fondo (hoy: 0 % a 14 % hacia el color del símbolo) se guarda en el tile y depende solo de la semilla y de la posición del tile, como el ruido del terreno. No consume números de `RNG`, así que no depende del momento en que se genera el chunk.
- **FLY-4**: Todo lo que hoy lee `tile.terreno.flags`, `tile.terreno.renderComp` o `pisoEquivalente` funciona igual.
- **FLY-5**: Cambiar el terreno de un tile (excavar) reemplaza la definición y recalcula la variación de color.
- **FLY-6**: Los actores no cambian en esta especificación (ver la 7).

### Criterios de aceptación

- Dos tiles de `piso_tierra` tienen `tile.terreno` idéntico (`toBe`).
- Generar un chunk no llama a `fast-clone` (con un mock).
- Con la misma semilla, el color de fondo de un tile es el mismo aunque los chunks se generen en otro orden.
- Excavar una `pared_tierra` deja el tile con la definición `piso_tierra` y un color de fondo dentro del rango de variación.
- Intentar modificar `tile.terreno.flags` o `tile.terreno.renderComp.simbolo` lanza `TypeError`.
- Los snapshots del FOV de la superficie no cambian: dependen del terreno, no de los colores ni del RNG.
- *(manual)* Medir el tiempo de generar un chunk antes y después, y anotarlo en la tabla de Rendimiento de `01-revision-bugs-y-mejoras.md`.

### Diseño propuesto

- `Tile` guarda `terreno` y `feature` como referencias a definiciones, más un `variacionFondo` calculado con un hash de la semilla y la posición global.
- `Tile.actualizarGraficos` calcula `colorFondo` a partir de la definición y la variación, con la escala cacheada que ya existe en `EntidadFactory` (`escalas`), movida a un módulo de colores.
- `EntidadFactory.obtenerDefinicion(id)` devuelve la definición compartida; `crearEntidad` sigue creando instancias, solo para actores.

**Efecto en los tests deterministas**:
- Hoy, cada terreno que se crea consume un número de `RNG`, y excavar la cueva crea terrenos.
- Al dejar de consumirlos, con la misma semilla la cueva sale distinta.
- Los snapshots del FOV de la cueva (`tests/utils/FOV/FOV.test.ts`) van a cambiar. Antes de regenerarlos, verificar con el snapshot de la superficie (que no depende del RNG) que el FOV da lo mismo.
- Revisar también los tests con semillas fijas que cuentan o ubican goblins.

### Tareas

1. Tests.
2. Congelar las definiciones.
3. Variación de color por posición.
4. Cambiar `Tile` y los creadores de terreno (`ChunkFactory`, `Excavador`, `CuevaFactory`, `DungeonFactory`, `HabitacionDungeon`, `WorldBuilder`).
5. Regenerar los snapshots que corresponda, según lo indicado arriba.
6. Medir.
7. Marcar el punto 3 de Rendimiento en `01-revision-bugs-y-mejoras.md`.
8. `CLAUDE.md`.

### Fuera de alcance

- Descargar chunks (punto 4 de Rendimiento): el flyweight lo abarata, pero es otro diseño.

---

## 7. Instancias de actores y serialización

### Problema

Los actores también se clonan enteros: la definición (nombre, símbolo, stats base, flags) se copia en cada instancia, mezclada con su estado (salud actual, posición, camino, memoria del FOV). Esto trae tres consecuencias:
- guardar una partida serializaría las definiciones completas;
- un cambio en los datos (por ejemplo, rebalancear un goblin) no llega a las partidas guardadas;
- no hay un límite claro entre lo que el código puede modificar y lo que no.

### Requisitos

- **INST-1**: Una instancia de actor tiene un id de instancia único, una referencia a su definición y solo su estado propio:
  - salud actual;
  - posición, asignada por el tile;
  - el estado de la IA y del movimiento (`proximoTurno`, `path`, `vigilancia`);
  - la memoria del FOV;
  - los colores aleatorios, si los tiene.
- **INST-2**: Los datos de la definición se leen a través de la instancia con la misma API que hoy (`entidad.renderComp`, `entidad.flags`, `entidad.statsComp.base`). El resto del código no cambia.
- **INST-3**: Los flags y los stats base de la definición son de solo lectura desde la instancia. Los modificadores temporales (efectos, equipo) van en el estado de la instancia, en una especificación futura.
- **INST-4**: `serializar(entidad)` devuelve un objeto JSON con el id de la definición, el id de instancia y el estado. No incluye datos de la definición. `deserializar` lo reconstruye.
- **INST-5**: Un cambio en una definición se refleja en las instancias existentes y en las deserializadas.
- **INST-6**: Deserializar una instancia cuya definición ya no existe da un error que nombra el id.

### Criterios de aceptación

- `deserializar(serializar(goblin))` tiene la misma salud, posición y estado de IA que el goblin original.
- `JSON.stringify(serializar(goblin))` no contiene `renderComp` ni `nombreComp`.
- Con una definición de prueba: crear un actor, cambiar `STR` en la definición y verificar que `actor.statsComp.base.STR` devuelve el valor nuevo.
- Dos goblins: bajarle la salud a uno no cambia la del otro (sigue valiendo lo de la especificación 2).
- `entidad.flags.add('OPACO')` en una instancia lanza `TypeError`.
- Deserializar `{ definicion: 'no_existe', ... }` da un error que contiene `no_existe`.
- La suite completa pasa sin cambios en `entidades/acciones/`, `EventManager` ni la vista. *(manual: revisar el diff)*

### Diseño propuesto

- `Entidad` pasa a tener una `definicion` (compartida, congelada) y un `estado`.
- Los componentes de definición se exponen con getters (`get renderComp()`); los de estado, como campos propios.
- `statsComp` se divide: `base` viene de la definición y `salud.actual`, del estado.
- `serializacion.ts` con `serializar` y `deserializar`.
- El id de instancia sale de un contador de la partida, que `comenzarNuevaPartida` reinicia.

### Tareas

1. Tests.
2. Separar `Entidad` en definición y estado.
3. Getters.
4. Serialización.
5. Revisar los usos de `flags` que modifican la instancia (hoy, `crearEntidad` le copia un `Set` propio).
6. `CLAUDE.md`.

### Fuera de alcance

- El formato del archivo de partida guardada, guardar y cargar desde el menú, y guardar chunks: es otra especificación, que se apoya en esta.
- Items e inventario: van a seguir el mismo modelo de definición e instancia (una espada tiene definición y su propia durabilidad), en su propia especificación.

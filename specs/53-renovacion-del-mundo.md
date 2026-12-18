# Especificación: el mundo se renueva

Punto 53 de la hoja de ruta (`hoja-de-ruta.md`). En una partida larga, lo que se gasta tiene que volver o el jugador tiene que moverse. Hoy nada vuelve: un arbusto cosechado queda pelado para siempre, la fauna aparece una sola vez por chunk y el mercader se queda sin mercadería. Con esto, el mundo se renueva **en parte**, como decidió el usuario:

- **Las plantas vuelven a dar** según la estación.
- **La fauna se reproduce**, si quedan al menos 2 animales.
- **Los mercaderes reponen** cada semana.
- **El invierno cambia el terreno**: nieve, agua helada y nada que juntar.

Lo que no vuelve hace que importe dónde vive el jugador y qué consume:

- **Los árboles no vuelven a crecer**: la madera se agota cerca de la base.
- **Los enemigos no reaparecen**: una locación despejada queda despejada.
- **La fauna cazada hasta el último ejemplar no vuelve**.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Las plantas vuelven a dar | Pendiente | — |
| 2 | La fauna se reproduce | Pendiente | — |
| 3 | Los mercaderes reponen | Pendiente | — |
| 4 | El invierno en el terreno | Pendiente | — |
| 5 | Interfaz | Pendiente | 1 a 4 |

Depende de las partidas largas (52): todo lo que vuelve se calcula al cargar un chunk, y los chunks se descargan.

### Decisiones de diseño (diciembre 2026)

- **Todo es perezoso y por fecha**: nada corre mientras el jugador está lejos. Lo que vuelve se calcula cuando hace falta (al cargar un chunk, al despertar a los actores de un chunk, al hablar con un mercader), con la fecha guardada de la última vez y el reloj. Nada usa el `RNG`: cuando hace falta azar (dónde aparece un animal), sale de `getAleatorioDePosicion` con un canal propio y la fecha.
- **Las plantas cosechadas son otra feature**: cosechar un arbusto de bayas ya lo deja en otra feature (`queda: 'bush'`). Pasa a dejarlo en una feature propia (`picked_berry_bush`), con `rebrota` en sus datos:
  - `a`: en qué feature vuelve a crecer.
  - `dias`: cuántos días tarda.
  - `estaciones`: en cuáles crece.

  El tile guarda cuándo cambió su feature (`cambioEn`, solo si la nueva tiene `rebrota`; se guarda en la diferencia del chunk). Los días solo cuentan en las estaciones que dice el dato: unas bayas cosechadas en otoño vuelven a dar en verano. Las hierbas que hoy desaparecen al cosecharse (la milenrama, el hongo luminoso, la raíz amarga, las algas, la flor de escarcha) también dejan una feature cosechada.
- **Qué vuelve**:
  - Las bayas: 10 días, primavera y verano.
  - La milenrama: 7 días, primavera a otoño.
  - El hongo luminoso: 14 días, todo el año (bajo tierra no hay estaciones).
  - La raíz amarga: 20 días, primavera a otoño.
  - Las algas: 7 días, primavera a otoño.
  - La flor de escarcha: 14 días, invierno.
  - Los juncos: 14 días, primavera y verano.
  - Las piedras sueltas, los árboles, las vetas, la tierra cavada y el pasto cortado **no vuelven**.
- **La fauna se reproduce por zona**: la zona de un animal es el chunk donde lo puso el poblador (`actor.origen`, la clave del chunk, estado que se guarda). Cada `DIAS_DE_CRIA` (10) días, al poblar o despertar un chunk:
  - Si de su especie quedan vivos **2 o más** de los que salieron de ahí, y menos que la cantidad del grupo original, aparece uno más (hasta la cantidad original).
  - Con 0 o 1, esa especie no vuelve a esa zona nunca.
  - Lo que lleva cada zona (la fecha de la última cría) se guarda en `RegistroDeFauna`.
  - Los depredadores se reproducen igual que las presas.
- **Los enemigos no reaparecen**: los goblins, los bandidos, los no muertos y los jefes de las locaciones no se crían ni se reponen, y el botín de una locación no vuelve. Esto no es código nuevo: es una regla que el poblador de la fauna no aplica a los actores de las locaciones (no tienen `origen`) y que esta spec deja escrita. Lo que aparece con el tiempo es otra cosa: la amenaza (58).
- **Los mercaderes reponen** cada `DIAS_PARA_REPONER` (7) días, al abrir la conversación:
  - Vuelven a tener lo que su definición y su nivel les dan al crearse (`inventarioComp.inicial` y lo de `AldeaFactory`), sin duplicar lo que todavía tienen.
  - Vuelven a tener las monedas de su nivel, si tienen menos.
  - Lo que el jugador les vendió y sigue ahí después de `DIAS_PARA_DESCARTAR` (14) días desaparece (se lo vendieron a otro), así que la mercadería no crece sin fin.
  - La fecha de la última reposición se guarda en el mercader (`repuestoEn`).
  - Lo que el botín de la aldea les dio al crearse no se repone: solo lo de los datos.
- **El invierno en el terreno**, sin estado, deducido del clima (`archivo/31-clima-y-temperatura.md`):
  - Cuando la temperatura media del día en un lugar de la superficie (`temperaturaSinElTiempo`, sin la variación diaria, para que no cambie cada hora) es menor a `UMBRAL_DE_NIEVE` (0 °C), los terrenos con `enInvierno` en sus datos se ven y se comportan como ese otro terreno: el pasto, la tierra, la hojarasca y la arena pasan a nieve.
  - Con menos de `UMBRAL_DE_HIELO` (−5 °C), el agua poco profunda y la profunda pasan a **hielo** (`ice`, un terreno nuevo, transitable, cuesta 1,5).
  - El terreno de verdad (el que se guarda) no cambia: lo que cambia es el **terreno efectivo**, que es lo que leen el movimiento, la transitabilidad, el dibujo, la recolección y la descripción. Construir o cavar usa el de verdad.
  - Un actor sobre el hielo cuando se derrite queda en el agua (si no nada, se aplica la regla de `archivo/36-transitabilidad-por-actor.md`: queda donde está y la descripción lo avisa).
- **Nada que juntar en invierno**: un recurso con `estaciones` (las bayas, las hierbas) no se recolecta fuera de ellas (`There are no berries this time of year.`), y la fauna de presas es la mitad en invierno (el poblador cría cada 20 días en invierno en lugar de 10).
- **Guardar y cargar conserva** el `cambioEn` de los tiles, el `origen` de los animales, el registro de la cría por zona y el `repuestoEn` de los mercaderes. Los campos son opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **Las plantas**: la comida que vuelve sin hacer nada, y la base del 55 (los cultivos crecen igual).
2. **La fauna**: la otra comida que vuelve.
3. **Los mercaderes**: la economía de una partida larga.
4. **El invierno**: lo que hace que las estaciones importen en el mapa.
5. **La interfaz**.

---

## 1. Las plantas vuelven a dar

Archivos: `src/datos/esquemas/definiciones.ts`, `src/datos/features.json`, `src/mapa/Tile.ts`, `src/mapa/serializacionMapa.ts`, `src/mapa/rebrotes.ts` (nuevo), `src/entidades/recoleccion.ts`, `src/utils/tiempo/Tiempo.ts`.

### Requisitos

- **RNR-1**: `rebrota` en las features (`{ a, dias, estaciones? }`; `a` es una feature, validado al cargar). Las features cosechadas nuevas: `picked_berry_bush`, `picked_yarrow`, `picked_glowcaps`, `dug_bitterroot`, `picked_waterweed`, `picked_frostbloom` y `cut_reeds`, con el símbolo de la planta en otro color y la descripción (`A berry bush, picked clean.`). Las features recolectables pasan a dejar la suya (`queda`).
- **RNR-2**: `Tile.cambioEn` (ms de juego): lo pone el setter de `feature` cuando la nueva tiene `rebrota`; se serializa en `TileSerializado` (solo si está).
- **RNR-3**: `diasDeCrecimiento(desde, hasta, estaciones)`: los días entre las dos fechas que caen en esas estaciones (sin `estaciones`, todos). `rebrotar(tile)`: si los días de crecimiento desde `cambioEn` alcanzan los `dias`, cambia la feature a `a`.
- **RNR-4**: Se llama `rebrotar` en cada tile con `cambioEn` al cargar un chunk (`Mapa.obtenerChunk`) y, para los chunks cargados, cada hora de juego (`RegistroDeRebrotes`: las posiciones con `cambioEn` de los chunks cargados, que se arma al cargar y no se guarda).
- **RNR-5**: `motivoParaNoRecolectar` de un recurso con `estaciones` fuera de ellas (los datos de `recoleccion.estaciones`, nuevo): `There are no berries this time of year.`.

### Criterios de aceptación

- Cosechar un arbusto de bayas en primavera lo deja en `picked_berry_bush`; a los 10 días de primavera y verano vuelve a `berry_bush`.
- Cosechado a fines del verano, no vuelve en otoño ni en invierno, y sí a los días que faltan de la primavera siguiente.
- Un árbol talado no vuelve.
- Guardar y cargar conserva el `cambioEn` y el arbusto vuelve en la misma fecha.

---

## 2. La fauna se reproduce

Archivos: `src/mapa/fauna/Fauna.ts`, `src/mapa/registroDeFauna.ts`, `src/entidades/serializacion.ts`, `src/utils/event-manager/eventManager.ts`.

### Requisitos

- **RNF-1**: `actor.origen` (la clave del chunk que lo pobló; estado, se guarda) en los animales que pone `poblar`.
- **RNF-2**: `RegistroDeFauna` guarda, por chunk poblado, la fecha de la última cría (`criaEn`).
- **RNF-3**: `criar(chunk)`: al poblar o despertar un chunk ya poblado, por cada `DIAS_DE_CRIA` (o el doble en invierno) desde `criaEn`, si los vivos de la especie del grupo con ese `origen` (en todo el `EventManager`, activos y dormidos) son 2 o más y menos que la cantidad del grupo, agrega uno en un tile libre que pueda pisar cerca del centro del grupo (el tile, de `getAleatorioDePosicion` con `CANAL_DE_CRIA` y la fecha). Actualiza `criaEn`.
- **RNF-4**: Con 0 o 1 vivos de su `origen`, no agrega nunca más.

### Criterios de aceptación

- Un grupo de 4 ciervos con 2 vivos vuelve a 3 a los 10 días y a 4 a los 20.
- Con 1 vivo, a los 100 días sigue habiendo 1.
- Un goblin muerto en la cueva no vuelve.
- Guardar y cargar conserva el `origen` y la fecha de la cría: cargar no agrega animales de más.

---

## 3. Los mercaderes reponen

Archivos: `src/entidades/comercio.ts`, `src/entidades/reposicion.ts` (nuevo), `src/mapa/aldea/AldeaFactory.ts`, `src/vistas/gamescreen/controllers/conversacion.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **RNM-1**: `actor.repuestoEn` (estado, se guarda; lo pone la fábrica al crear al mercader). `actor.mercanciaInicial` (los ids y cantidades que le dieron sus datos y su nivel; estado, se guarda) y, en cada item que el mercader compra, `compradoEn` (estado del item, se guarda).
- **RNM-2**: `reponer(mercader)`: si pasaron `DIAS_PARA_REPONER`, agrega de `mercanciaInicial` lo que le falte (la diferencia de cantidades), sube las monedas hasta las de su nivel si tiene menos, quita los items con `compradoEn` de hace más de `DIAS_PARA_DESCARTAR` y pone `repuestoEn` en la fecha actual. Se llama al abrir la conversación.

### Criterios de aceptación

- Comprarle todo el pan al mercader y volver a los 7 días: tiene el pan de nuevo.
- Venderle 20 cueros y volver a los 15 días: ya no los tiene.
- Antes de los 7 días no repone.

---

## 4. El invierno en el terreno

Archivos: `src/datos/esquemas/definiciones.ts`, `src/datos/terrenos.json`, `src/mapa/Tile.ts`, `src/mapa/invierno.ts` (nuevo), `src/mapa/meteorologia/meteorologia.ts`, `src/entidades/transitabilidad.ts`, `src/vistas/gamescreen/utils/describirTile.ts`.

### Requisitos

- **RNI-1**: `enInvierno` (un terreno, opcional) y `alHelarse` (un terreno, opcional) en los terrenos. Los de superficie con piso natural tienen `enInvierno: 'snow'`; el agua poco profunda y la profunda, `alHelarse: 'ice'`. El terreno `ice` (transitable, `costoMovimiento` 1,5, flag `HIELO`, no `AGUA`: no se bebe de él, se puede romper para beber —fuera de alcance: ver abajo—).
- **RNI-2**: `terrenoEfectivo(tile)`: en la superficie, con la temperatura media del día bajo `UMBRAL_DE_HIELO` y `alHelarse`, ese; bajo `UMBRAL_DE_NIEVE` y `enInvierno`, ese; si no, el terreno. Sin estado: se calcula con el reloj.
- **RNI-3**: `Tile.terreno` sigue siendo el de verdad. Leen el efectivo: `Avanzar` y los costos, `puedePisar`, el A\* y los caminos, el dibujo, `describirTile`, la recolección (no se corta pasto bajo la nieve) y beber (no se bebe del hielo: `The water is frozen.`).

### Criterios de aceptación

- En invierno, en un lugar con media bajo 0 °C, el pasto se dibuja y se describe como nieve; en primavera vuelve a ser pasto, sin que el chunk esté modificado.
- Con media bajo −5 °C, el lago se cruza caminando sobre el hielo, y no se bebe de él.
- Construir un muro sobre el pasto nevado deja el muro.

---

## 5. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/entradaDeLaEnciclopedia.ts`, `src/vistas/gamescreen/utils/mensajesDeAldea.ts`, `src/vistas/gamescreen/utils/consejos.ts`.

### Requisitos

- **RNU-1**: La descripción de una planta cosechada dice cuándo vuelve a dar (`It should bear berries again in about 6 days.` o `It won't bear fruit until spring.`); la enciclopedia, en qué estaciones da.
- **RNU-2**: Al abrir la conversación con un mercader que repuso: `Aldric has new stock.` en la consola.
- **RNU-3**: Consejo de primera vez al primer invierno: `Tip: Nothing grows in winter. Stock up on preserved food and firewood.`

### Criterios de aceptación

- Mirar un arbusto cosechado dice cuándo vuelve a dar.

### Fuera de alcance

Árboles que vuelven a crecer o se plantan (la agricultura de árboles), que la fauna migre o colonice zonas nuevas, enemigos que reaparecen (ver la amenaza, 58), romper el hielo para pescar o beber, deshielos que inundan, que el mercader pague según lo que tiene de cada cosa (oferta y demanda) y que las aldeas cambien con el tiempo.

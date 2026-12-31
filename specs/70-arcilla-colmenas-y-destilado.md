# Especificación: arcilla, colmenas y destilado

Punto 70 de la hoja de ruta (`hoja-de-ruta.md`), de la fase 13, «oficios». Hoy la base tiene herrería, carpintería y despensa, pero casi todo sale de la madera y el metal, y lo que se guarda para el invierno se guarda de cuatro maneras. Falta, además, una forma casera de curar una infección sin milenrama y algo que arda en la mano de quien no sabe magia.

Con esto:

- La **arcilla** se cuece: vasijas que conservan y ladrillos.
- Una **colmena** da miel, que no se pudre, y cera para velas.
- Lo que **fermenta** se bebe; lo que se **destila** desinfecta o prende fuego.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | La arcilla y el horno de barro | Pendiente | — |
| 2 | Las colmenas | Pendiente | — |
| 3 | Fermentar y destilar | Pendiente | 1, 2 |
| 4 | El frasco de fuego | Pendiente | 3 |
| 5 | Interfaz y balance | Pendiente | 1 a 4 |

Depende de la agricultura y la conservación (55), de la renovación del mundo (53), del refugio (56) y de los materiales (60). No depende de ningún punto nuevo.

### Decisiones de diseño (diciembre 2026)

- **Todo con lo que ya hay**: recursos, recetas, talleres, contenedores y plantas que rebrotan. Lo único nuevo en los datos son tres campos: `colmena` en una feature, `incendia` en un arrojadizo y `bajoTecho` en una receta.
- **Sin skills nuevas**: la arcilla es de `woodworking` (que ya es dar forma a madera y piedra), la miel y lo fermentado de `cooking`, y lo destilado de `herbalism`.
- **La calidad no existe**: una vasija es una vasija y un hidromiel es un hidromiel.
- **La colmena trabaja sola y por fecha**, como el lazo: da lo mismo volver en un mes que quedarse. Pide una decisión: cuánta miel dejarle para el invierno.
- **Fermentar es esperar**, no una actividad: una feature que madura con los días (el mismo mecanismo que `rebrota`), y el jugador hace otra cosa mientras.
- **El frasco de fuego es fuerte, caro y peligroso**: prende lo que hay, también a quien lo tira y a su casa.
- **Nada consume el `RNG`**: los yacimientos y los panales silvestres son `recursos` de los biomas.
- **Guardar y cargar conserva** hasta cuándo se calculó cada colmena, sus panales y si sigue viva, con el tile; campos opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **La arcilla**: las vasijas las piden los demás.
2. **Las colmenas**: la miel, para el hidromiel.
3. **Fermentar y destilar**: usa las dos.
4. **El frasco de fuego**: lo que sale del alambique.
5. **La interfaz y el balance**.

---

## 1. La arcilla y el horno de barro

Archivos: `src/datos/features.json`, `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/biomas.json`, `src/datos/terrenos.json`, `src/entidades/perecedero.ts`.

### Requisitos

- **ARC-1**: `clay_deposit`: una feature del lago, la costa y el pantano (`recursos`), con `recoleccion` de `CAVAR` 1 (5 min): 3 a 5 `lump_of_clay` (0,5 kg). No vuelve, como el depósito de sal.
- **ARC-2**: `kiln` (10 piedras y 8 de arcilla): un taller. No funde metales, y el horno (`furnace`) no cuece arcilla: `cerca: ["kiln"]`. Da calor como un brasero mientras no llueva; no da luz.
- **ARC-3**: Lo que se cuece (con `charcoal` o troncos):

| Receta | Pide | Para qué |
|---|---|---|
| `clay_jars` (4) | 4 de arcilla, 1 h | el envase de las conservas; vacío, `clay_jar` |
| `large_clay_jar` | 12 de arcilla, `woodworking` 1, 4 h | un contenedor de 40 kg con `conservacion` 0,3, que se construye en cualquier piso |
| `clay_pot` | 3 de arcilla, 1 h | tiene `HERVIR` 1: una olla sin hierro, que se gasta el doble |
| `bricks` (8) | 6 de arcilla, 2 h | con 4 y un poco de arcilla cruda, un `brick_wall`; con 2, un `brick_floor` |

- **ARC-4**: **Conservas**: `jar_of_pickled_vegetables` (3 nabos o cebollas, 1 de sal, un frasco de agua) y `jar_of_potted_meat` (2 de carne asada, 1 de sal), con `cooking` 2: aguantan 180 días y devuelven la vasija al comerlas (`usoComp.deja`).
- **ARC-5**: `brick_wall` y `brick_floor` se construyen y se desarman, no arden y no se rompen a golpes, como `masonry_wall`. El piso cuenta como techado, igual que hoy.

### Criterios de aceptación

- Un nabo en una vasija grande dura más de tres veces lo que dura en el suelo, a la misma temperatura.
- Comer una conserva devuelve una `clay_jar`.
- El horno de fundir no sirve para cocer ladrillos, y al revés.

---

## 2. Las colmenas

Archivos: `src/datos/features.json`, `src/datos/items.json`, `src/datos/efectos.json`, `src/datos/recetas.json`, `src/datos/biomas.json`, `src/datos/esquemas/componentes.ts`, `src/mapa/colmenas.ts` (nuevo), `src/mapa/rebrotes.ts`, `src/entidades/recoleccion.ts`.

### Requisitos

- **COL-1**: `wild_beehive`: en el bosque, el bosque profundo y la pradera. `Take the honeycomb` (2 min): 2 `honeycomb`, y las abejas pican (`stung`: 1 de vida y 15 de dolor cada 20 s, 2 min) a quien no tiene **humo**: una luz encendida con `prendeFuego` en la mano o un fuego a 2 tiles o menos. Con un `straw_skep` (6 de fibra), `Take the swarm` da un `bee_swarm`. Desde ahí, queda vacía (`empty_wild_beehive`) y rebrota en 40 días de primavera y verano.
- **COL-2**: `beehive`: un mueble (6 tablas, 8 clavos, 4 de fibra) que se puebla con un `bee_swarm`. Solo al aire libre.
- **COL-3**: **Lo que da**: un panal cada `DIAS_POR_PANAL` (6) en primavera y verano, y cada 12 en otoño, hasta 6, si tiene **flores**: 20 o más tiles de pasto o suelo del bosque, plantas o cultivos a `RADIO_DE_LAS_ABEJAS` (10). Con menos, en proporción. Dos colmenas a menos de esa distancia se reparten las flores.
- **COL-4**: **El invierno**: las abejas comen un panal cada 15 días. Si no queda ninguno, la colmena muere (`empty_beehive`) y hay que buscar otro enjambre. Es decir: 2 panales la pasan.
- **COL-5**: `revisarColmena(tile, ahora)`, por fecha (`cambioEn`), al cargar el chunk y cada hora, con el registro de las plantas y los lazos. Sacar panales de una propia pide humo igual.
- **COL-6**: Un `honeycomb` se separa a mano (una receta sin herramienta): 1 `honey` y 1 `beeswax`.
  - `honey`: 150 de hambre, no es perecedero. Endulza: `porridge` y pan con miel alivian un tercio más.
  - `honey_dressing` (una venda y una miel, `herbalism` 1): quita `bleeding` y `wounded` y da `tended`. No cura una infección, pero no se pudre.
  - `candle` (1 de cera y 1 de fibra): `luzComp` de radio 3 y 6 h, con `prendeFuego`; pesa 0,1. Peor que un farol y mejor que diez antorchas.
- **COL-7**: Las abejas pican a los enemigos que pasan por el tile de la colmena, y no a los animales mansos (68).

### Criterios de aceptación

- Una colmena con flores, puesta el primer día de primavera, tiene 6 panales a los 36 días; revisarla cada día o una vez da lo mismo.
- Con 1 panal al empezar el invierno (30 días) muere; con 2, llega a la primavera.
- Sacar miel sin humo pica; con una antorcha en la mano, no.
- En medio de la roca, no da nada.

---

## 3. Fermentar y destilar

Archivos: `src/datos/features.json`, `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/efectos.json`, `src/mapa/rebrotes.ts`.

### Requisitos

- **FER-1**: Recetas que construyen un barril que madura: `barrel_of_must`, con `rebrota` (`a`: el listo, todas las estaciones). Se construye bajo techo o bajo tierra (un requisito `bajoTecho` de la receta) y, listo, se vacía con una recolección que pide los frascos vacíos y deja el `barrel`.

| Fermenta | Pide (y un barril) | Días | Da |
|---|---|---|---|
| `mead` | 4 de miel, 4 frascos de agua | 20 | 6 `bottle_of_mead` |
| cerveza | 12 de trigo, 4 frascos de agua | 10 | 6 `flask_of_beer` |
| vino | 30 bayas, 2 frascos de agua | 25 | 4 `bottle_of_wine` |

- **FER-2**: `bottle_of_mead`: calma (20) como la cerveza y además da `well_fed` por 2 horas. Dos bebidas seguidas dan `drunk` en lugar de `tipsy`: −3 `DEX`, −3 `percepcion`, 1 h, y calma 25.
- **FER-3**: `still` (6 lingotes de cobre, 4 de arcilla; la enseñan las `alchemists_notes` y el alquimista): un taller, cerca de un fuego. `flask_of_spirits`: 2 cervezas, hidromieles o vinos y 1 de carbón, `herbalism` 2, 1 h.
- **FER-4**: **El alcohol desinfecta**: usarlo en una parte quita `wounded` e `infected` (no `septic`) y duele (15). Es la forma de tratar una infección en invierno sin milenrama. Beberlo da `drunk` en el acto.
- **FER-5**: Con alcohol en lugar de agua, el `antidote` y la `healing_potion` rinden 2 (una receta aparte, `herbalism` 4).

### Criterios de aceptación

- Un barril de hidromiel puesto el día 1 está listo el 21, también si nadie se acercó.
- Usar el alcohol en una pierna infectada quita la infección, suma dolor y gasta uno.
- No se puede armar un barril a la intemperie: `It has to be under a roof.`

---

## 4. El frasco de fuego

Archivos: `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/esquemas/componentes.ts`, `src/entidades/acciones/Arrojar.ts`, `src/entidades/acciones/Incendiar.ts`, `src/entidades/fuego/Fuego.ts`, `src/entidades/distancia.ts`.

### Requisitos

- **FDF-1**: `fire_flask`: un `flask_of_spirits`, un `flask_of_lamp_oil` y 1 de fibra. `arrojadizoComp.incendia: { radio: 1, duracion: 6 }`.
- **FDF-2**: Al arrojarlo hace falta con qué encenderlo (`tieneConQueEncender`; si no, `You have nothing to light it with.`). Siempre se rompe. Donde cae, prende los tiles a `radio` que se pueden prender, y en los que no arden deja un `fire` que dura `duracion` segundos sin propagarse, salvo en el agua y sobre un muro. A quien está ahí, `burning`.
- **FDF-3**: Errar el tiro lo hace caer en un tile de al lado del objetivo (el `RNG`, como cualquier arrojadizo). Practica `throwing`.
- **FDF-4**: El fuego es el de siempre: se propaga por el pasto, quema la madera, evita que el trol se regenere y espanta a los NPC. Bajo la lluvia dura la mitad.
- **FDF-5**: Los bandidos emboscadores desde el nivel 4 llevan uno (`bandit_ambusher`), que arrojan antes de acercarse, nunca con un aliado a 2 tiles del blanco.

### Criterios de aceptación

- Arrojarlo a un grupo de tres goblins en un piso de piedra prende a los que están a 1 tile, y a los 6 segundos no queda fuego.
- En el pasto seco, el fuego sigue.
- Arrojarlo sin yesquero ni antorcha dice por qué no se puede y no gasta el turno.

---

## 5. Interfaz y balance

Archivos: `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/utils/describirColmena.ts` (nuevo), `src/vistas/gamescreen/controllers/apuntar.ts`, `src/vistas/gamescreen/utils/mensajesDeRecoleccion.ts`, `src/vistas/gamescreen/utils/consejos.ts`, `src/datos/actores.json`, `src/datos/botin.json`, `tests/balance/`.

### Requisitos

- **ACD-1**: Mirar una colmena: `3 honeycombs. The bees need 2 to get through the winter.` y `Few flowers around here.` Mirar un barril: `Mead, ready in about 6 days.`
- **ACD-2**: Sacar panales sin humo pide confirmar (`The bees will sting you. Light a torch first.`). Sacar de más en otoño, también: `Too few will be left for the winter.`
- **ACD-3**: Apuntar con un frasco de fuego marca los tiles que van a arder y avisa si el jugador, un seguidor (66) o algo suyo queda adentro.
- **ACD-4**: El mercader vende miel y velas; el posadero, hidromiel; el alquimista compra y enseña lo destilado. Tres entradas en `botin.json`, con pesos revisados en `general`.
- **ACD-5**: **Balance**: un frasco de fuego cuesta entre 20 y 30 monedas de materiales y vale en la arena como un `scroll_of_fire_dart` contra uno y como dos contra tres juntos. Dos colmenas atendidas dan menos de un quinto de la comida del año. Ninguna receta de este punto se compra y se revende con ganancia (`economia.test.ts`).

### Criterios de aceptación

- `tests/materiales/dondeSeConsigue.test.ts` y los de economía pasan con lo nuevo.
- La enciclopedia dice de cada feature nueva qué da y cuándo, sin textos escritos a mano que repitan las reglas.

### Fuera de alcance

Vidrio y botellas de vidrio, esmaltes y adornos, polinizar los cultivos, enjambres que atacan, recetas de tragos, adicción al alcohol, explosivos y calidad de lo cocido o lo fermentado.

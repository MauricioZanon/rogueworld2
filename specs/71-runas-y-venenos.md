# Especificación: runas y venenos

Punto 71 de la hoja de ruta (`hoja-de-ruta.md`), de la fase 13, «oficios». Hoy un arma es lo que dicen sus datos: conseguida la del escalón, no hay nada que hacer con ella hasta el siguiente, y los objetos encantados solo se encuentran. Los venenos existen para los enemigos y para una daga, no para quien los quiera usar.

Con esto, el jugador decide qué hace especial a su equipo:

- Una **runa** grabada para siempre en un arma, una armadura o un escudo.
- Una **piedra de afilar** y **venenos**, que duran unos golpes.
- **Gemas**, que se pican en lo profundo y con las que se tallan las runas.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Lo que se unta: afilar y envenenar | Pendiente | — |
| 2 | Las gemas y el banco de runas | Pendiente | — |
| 3 | Las runas | Pendiente | 2 |
| 4 | De dónde salen y quién las usa | Pendiente | 1, 3 |
| 5 | Interfaz | Pendiente | 1 a 4 |
| 6 | Balance | Pendiente | 1 a 4 |

Depende de los materiales y el equipo (60), del subsuelo profundo (63), de la alquimia (38), de las criaturas (61) y del balance (64). No depende de ningún punto nuevo.

### Decisiones de diseño (diciembre 2026)

- **La calidad no existe**: dos espadas iguales siguen siendo iguales, las haya hecho quien las haya hecho. Una runa es otra cosa: algo que se agrega, con un efecto fijo y con nombre, igual para todos. Nada depende de la skill de quien fabrica ni de una tirada.
- **Una runa por objeto, para siempre.** Se puede borrar, y se pierde. Un objeto encantado (`ENCANTADO`) no la acepta: ya es lo que es.
- **Una sola cosa untada a la vez**: afilar o envenenar. Lo nuevo reemplaza a lo anterior.
- **Una runa vale medio escalón**, no uno entero (punto 6). Es la diferencia entre dos espadas de acero, no la forma de saltarse el mithril.
- **El veneno no mata solo**: acorta una pelea contra lo que está vivo, y no le hace nada a un muerto, un esqueleto o un gólem.
- **Con el azar que ya hay**: los efectos al golpear son las tiradas de `alGolpear`, con el `RNG` de la pelea. Las gemas son `recursos` de los biomas.
- **Guardar y cargar conserva** la runa y lo untado de cada item (también en `esquemaItem` de `guardado.ts`, que descarta lo que no conoce); campos opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **Lo que se unta**: es temporal, barato y del principio de la partida.
2. **Las gemas**: el material.
3. **Las runas**.
4. **El contenido**: quién las vende, quién las lleva y quién envenena al jugador.
5. **La interfaz** y 6. **el balance**, que es la parte delicada.

---

## 1. Lo que se unta: afilar y envenenar

Archivos: `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/efectos.json`, `src/datos/esquemas/componentes.ts`, `src/entidades/untar.ts` (nuevo), `src/entidades/acciones/Untar.ts` (nuevo), `src/entidades/acciones/Acciones.ts`, `src/entidades/combate.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/Item.ts`, `src/entidades/serializacion.ts`, `src/utils/partida/guardado.ts`.

### Requisitos

- **UNT-1**: Un item acepta `untaComp`: `{ usos, tipos, daño?, alGolpear?, gasta }`. `usos` son los golpes que dura, `tipos` los tipos de daño de las armas que lo aceptan, y `gasta` si se consume al usarlo (la piedra no: tiene durabilidad).
- **UNT-2**: `item.untado`: `{ id, usos }`. `Acciones.untar(actor, con, arma)`: 3 turnos con la piedra, 1 con un frasco. `motivoParaNoUntar`: no es un arma, es contundente (`You can't put an edge on a mace.`), está rota.
- **UNT-3**: Cada golpe que acierta y hace daño gasta un uso; en 0, se va (`The venom on your dagger is spent.`). Su `daño` se suma al del arma, y su `alGolpear` a la del arma, con una tirada propia (`dados.untado`). Un golpe que erra no gasta.
- **UNT-4**: **La munición**: un frasco alcanza para 5 flechas, virotes o jabalinas, que pasan a ser otra pila (`apilaCon` compara lo untado). Se gasta con el disparo que acierta.
- **UNT-5**: El contenido:

| Item | Para | Usos | Hace | Sale de |
|---|---|---|---|---|
| `whetstone` | corte y perforación | 25 | +1 de daño | 2 piedras y agua; el herrero |
| `weapon_poison` | corte y perforación | 10 | 50 % de `poisoned` | la glándula de una araña gigante |
| `numbing_poison` | corte y perforación | 10 | 40 % de `dazed` | la de una sanguijuela y raíz amarga |
| `deadly_poison` | corte y perforación | 8 | 60 % de `badly_poisoned` (2 de vida cada 2 s, 20 s) | la de un reptador o un guiverno |

- **UNT-6**: `venom_gland` y `strong_venom_gland`: se sacan de esos cadáveres con `CARNEAR` 1, que pasan a tener `recoleccion`. Los venenos son recetas de `alquimia` (`herbalism` 1, 2 y 5), cerca de la mesa.
- **UNT-7**: **Inmunes**: un actor con `NO_MUERTO` o el flag nuevo `SIN_SANGRE` (los gólems) no recibe `poisoned`, `badly_poisoned` ni `bleeding`, vengan de donde vengan. Es una regla de `Efectos.aplicar`, con los ids en los datos del efecto (`noAfecta`: flags).
- **UNT-8**: Comer un animal muerto por un veneno no enferma. El antídoto quita `badly_poisoned` también.

### Criterios de aceptación

- Una espada afilada hace 1 de daño más durante 25 golpes y después lo de siempre; una maza no se afila.
- Envenenar un arma afilada le quita el filo.
- Un esqueleto golpeado con una daga envenenada no se envenena, y el uso se gasta igual.
- 20 flechas y un frasco dejan una pila de 15 y otra de 5; guardar y cargar conserva las dos.

---

## 2. Las gemas y el banco de runas

Archivos: `src/datos/terrenos.json`, `src/datos/biomas.json`, `src/datos/items.json`, `src/datos/features.json`, `src/datos/recetas.json`, `src/datos/botin.json`.

### Requisitos

- **GEM-1**: `gem_vein`: un terreno con `recoleccion` de `CAVAR` 2 que da una `rough_gem`, en la roca del lago subterráneo, las cavernas de hongos y las grietas (`cz` 2 o más), más rara que la plata. En la mina, desde el nivel 4, una veta como mucho.
- **GEM-2**: Tallar una `rough_gem` (`smithing` 3, con `MARTILLAR` 2, 1 h) da a elección una de cuatro: `ruby`, `sapphire`, `emerald` o `topaz`. Son cuatro recetas: no hay sorteo.
- **GEM-3**: `rune_bench`: un taller (4 piedras, 2 lingotes de plata y un martillo de herrería; `smithing` 3). El salón enano tiene uno mejor (`dwarven_rune_bench`: `taller` con `como: 'rune_bench'` y `ritmo` 1,5).
- **GEM-4**: Las gemas valen entre 60 y 90 monedas y también se venden como tesoro.

### Criterios de aceptación

- En el nivel 2 del subsuelo hay vetas de gemas con la misma semilla en el mismo lugar.
- Sin el banco cerca, las recetas de las runas dicen qué falta.

---

## 3. Las runas

Archivos: `src/datos/runas.json` (nuevo), `src/datos/esquemas/runas.ts` (nuevo), `src/datos/cargarRunas.ts` (nuevo), `src/datos/index.ts`, `src/entidades/runas/RegistroDeRunas.ts` (nuevo), `src/entidades/runas/runas.ts` (nuevo), `src/entidades/actividades/grabar.ts` (nuevo), `src/entidades/combate.ts`, `src/entidades/equipo.ts`, `src/entidades/efectos/concedidos.ts`, `src/entidades/serializacion.ts`, `src/utils/partida/guardado.ts`.

### Requisitos

- **RUN-1**: `runas.json`, una lista: `id`, `nombre`, `descripcion`, `en` (`arma`, `armadura`, `escudo`), `componentes`, `nivel` (de `smithing`), y lo que hace: `alGolpear`, `modificadores`, `concede`, `estorbo`, `plata`, `perfora`. Se valida al cargar como los campos iguales de un arma o una armadura.
- **RUN-2**: Las diez primeras:

| Runa | En | Hace | Pide |
|---|---|---|---|
| `ember` | arma | 20 % de `burning` | `ruby`, carbón; 4 |
| `frost` | arma | 25 % de `frost_chilled` | `sapphire`; 4 |
| `keenness` | arma | +5 de `critico` | `topaz`, lingote de acero; 5 |
| `banishing` | arma | cuenta como de plata | `emerald`, 2 lingotes de plata; 4 |
| `sundering` | arma | ignora 2 de armadura (`perfora`) | `ruby`, `topaz`; 7 |
| `warding` | armadura, escudo | +1 de armadura en lo que cubre | `emerald`, lingote de acero; 5 |
| `lightness` | armadura | −1 de estorbo | `topaz`; 4 |
| `hearth` | armadura | +4 de abrigo | `ruby`; 3 |
| `silence` | armadura | +3 de `sigilo` | `sapphire`; 5 |
| `vigor` | armadura, escudo | +8 de `staminaMaxima` | `emerald`; 5 |

- **RUN-3**: `Grabar` es la actividad `grabar` (`item`, `runa`; 2 h, cerca del banco, con `MARTILLAR` 2): gasta los componentes al terminar y pone `item.runa`. `motivoParaNoGrabar`: no la conoce, ya tiene una (`It already bears a rune.`), es encantado, no es de esa clase, está roto, los faltantes.
- **RUN-4**: Lo que hace una runa se suma a lo del item en los mismos lugares que hoy: el ataque (`ataqueDe`, `ataqueADistancia`), los modificadores al equipar, los efectos concedidos y la armadura por parte. Un item roto no tiene runa hasta repararlo.
- **RUN-5**: Dos piezas con la misma runa de armadura no suman (`warding` sí, porque cada una protege su parte). El nombre del stat dice de dónde viene.
- **RUN-6**: `Scrape off the rune` (30 min, sin banco): la borra y no devuelve nada.
- **RUN-7**: **Qué conoce**: `actor.runasAprendidas`, como los hechizos. Las enseña `lecturaComp.runas`: `runecarvers_notes` (las de nivel 3 a 5) y `runes_of_the_deep_halls` (las demás); el maestro herrero enseña `hearth`, `lightness` y `ember`.
- **RUN-8**: El precio de un item con runa suma el de su gema (`valorDe`). Los mercaderes lo compran así.

### Criterios de aceptación

- Una espada de acero con `banishing` hace 1,5 veces el daño a un zombi, y con `ember` a veces prende a un lobo.
- Una coraza con `warding` protege el torso un punto más y no la cabeza.
- Grabar una segunda runa dice por qué no; rasparla deja grabar otra.
- La espada llameante no acepta runas.
- Guardar y cargar conserva la runa, y una runa que ya no existe en los datos se ignora con un aviso.

---

## 4. De dónde salen y quién las usa

Archivos: `src/datos/botin.json`, `src/datos/actores.json`, `src/mapa/locaciones/habitantes.ts`, `src/mapa/locaciones/botin.ts`, `src/mapa/salonEnano/SalonEnanoFactory.ts`, `src/mapa/ruinasEnanas/RuinasEnanasFactory.ts`, `src/entidades/AI-states/emboscada.ts`.

### Requisitos

- **RVC-1**: Una entrada de `botin.json` acepta `runa: true`: el item sale con una runa de las que admite, elegida por la secuencia de la locación. La tabla `runed` (armas y armaduras de los escalones II y III) entra en `general` desde el nivel 5, con poco peso, y en `reward`.
- **RVC-2**: `runecarvers_notes` está en el botín desde el nivel 4 y en la biblioteca del pueblo; `runes_of_the_deep_halls`, solo en el salón enano y en las ruinas enanas.
- **RVC-3**: Los jefes desde el nivel 5 llevan un arma con runa. La de Skarra Bonegrinder y la de Othric Palehand son siempre la misma, así que la leyenda es verdad.
- **RVC-4**: El emboscador y el explorador goblin, desde el nivel 3, llegan con el arma envenenada (`untado` en su equipo inicial): `The goblin scout's blade is wet with venom.` al mirarlo. Es la primera razón para tener un antídoto encima.
- **RVC-5**: El alquimista vende `weapon_poison`; los demás venenos no se venden en una aldea.

### Criterios de aceptación

- Cien locaciones de nivel 5 dan menos de una pieza con runa cada cuatro (`tests/balance/botin.test.ts`).
- El arma del caudillo goblin tiene la misma runa en dos partidas con distinta semilla.

---

## 5. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/utils/describirRuna.ts` (nuevo), `src/vistas/gamescreen/components/VentanaCrafteo.tsx`, `src/vistas/gamescreen/controllers/controlCrafteo.ts`, `src/vistas/gamescreen/controllers/controlInventario.ts`, `src/vistas/gamescreen/utils/mensajesDeItems.ts`, `src/vistas/gamescreen/utils/consejos.ts`.

### Requisitos

- **RVI-1**: El nombre dice lo que tiene: `steel longsword of ember (venom, 7)`, `bronze dagger (sharp, 12)`. `describirItem` explica la runa y lo untado, con los números.
- **RVI-2**: La ventana de crafteo tiene la pestaña `Runes`: las que conoce, con lo que piden; elegir una pregunta en qué objeto (la lista de los que la aceptan, con el motivo de los que no).
- **RVI-3**: El inventario ofrece `Apply` sobre una piedra o un frasco (elige el arma; la de la mano, primero) y `Scrape off the rune` con confirmación.
- **RVI-4**: La enciclopedia muestra las runas que conoce en la entrada de cada gema. Consejo `veneno`, la primera vez que lo envenenan.
- **RVI-5**: El menú de debug pone una runa o unta el arma de la mano.

### Criterios de aceptación

- La comparación de la ventana de equipo cuenta la runa y lo untado de los dos lados.
- Con una runa que no conoce, el objeto encontrado la muestra igual: se sabe lo que hace, no cómo grabarla.

---

## 6. Balance

Archivos: `tests/balance/equipo.test.ts`, `tests/balance/perfiles.json`, `docs/balance.md`.

### Requisitos

- **RVB-1**: Contra la armadura típica de su nivel, un arma con la mejor runa para ese enemigo hace entre 8 y 15 % más de daño por turno (contando el cansancio); afilada, entre 5 y 12 % en los escalones I a III, y menos en el IV. El arma del escalón siguiente, sin nada, sigue siendo mejor.
- **RVB-2**: Un frasco de veneno en un duelo del nivel ahorra entre 10 y 25 % de la vida que se pierde. Con el `deadly_poison`, hasta 30 %.
- **RVB-3**: Los perfiles de los niveles 5 a 8 llevan una runa en el arma y una en la armadura, y las curvas de las criaturas no salen de su rango. Si salen, se cambia la runa, no la criatura.

### Criterios de aceptación

- `equipo.test.ts` comprueba las tres reglas para todas las armas y todas las runas.
- Los arcos y las ballestas también las cumplen, con una runa en el arma y la munición untada.

### Fuera de alcance

Calidad de lo fabricado, combinar o mejorar runas, más de una por objeto, runas con cargas, encantar anillos y amuletos, desencantar objetos, venenos para la comida o para las trampas y que los NPC graben runas.

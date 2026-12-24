# Materiales y equipo

Spec `specs/archivo/60-materiales-y-equipo.md`. El equipo mejora a lo largo de toda la partida, y cada escalón cuesta: metales más raros, otro taller, herramientas mejores y más skill. **No hay un campo de material**: cada item es una definición propia, lo que lo hace mejor está en sus datos y el metal es un componente de su receta.

## Los escalones

No son un dato: es cómo se reparte el contenido (los tests los tienen en `tests/materiales/escalones.ts`).

| Escalón | Niveles del botín | Metal | Taller | Skill |
|---|---|---|---|---|
| I | 1 a 3 | piedra, hueso, cuero, tela, bronce | fogata, banco, horno, yunque | 0 a 2 |
| II | 3 a 5 | hierro | horno, yunque | 2 a 4 |
| III | 5 a 7 | acero, plata | forja | 4 a 6 |
| IV | 7 y 8 | mithril, oricalco, adamantino | forja | 7 a 9 |

**Agregar un item de equipo**: la definición en `items.json` (con `durabilidad` y `valor`), su receta (`armeria` para armas y armaduras), una entrada en su tabla de `botin.json` con los niveles del escalón (y revisar los pesos de `general`: ver Niveles del mundo), el libro o la práctica que la enseña y, si es del I o del II, lo que vende y enseña el herrero (`actores.json`). `tests/materiales/dondeSeConsigue.test.ts` falla si falta en el botín.

## Metales y talleres

- **Vetas** (terrenos con `recoleccion`): `copper_vein`, `tin_vein`, `iron_vein` y `silver_vein` piden `CAVAR` 2; `mithril_vein`, `orichalcum_vein` y `adamantine_vein`, `CAVAR` 3 (el pico de acero). El cobre y el estaño salen en la roca de las montañas (`biomas.json`; en las colinas, solo cobre) y en la mina abandonada; la plata, en el subsuelo desde `z = 2` (los `recursos` de sus biomas) y en la mina desde el nivel 4 (`METALES_DE_LAS_VETAS` en `MinaFactory`). El metal de cada veta de la mina sale de `getAleatorioDePosicion`: no consume el `RNG`. **Las vetas de los metales mágicos** están en el subsuelo profundo: el mithril en el lago desde el `cz` 2 y en las cavernas de hongos desde el 3; el oricalco, en las grietas desde el 4, y el adamantino, en el 5. Si no, esos metales salen del botín de nivel 7 y 8.
- **Fundir**: en el horno (`furnace`), el cobre, el estaño, el hierro, la plata y el bronce (2 lingotes de cobre y 1 de estaño); en la forja (`forge`), el acero (2 de hierro y 2 de carbón) y los mágicos (con 2 de carbón).
- **Talleres** (features que se construyen y se desarman): la carbonera (`charcoal_kiln`: 4 troncos dan 4 de carbón en 8 h), la forja, el telar (`loom`: la tela, `bolt_of_cloth`) y el curtidero (`tanning_rack`: el cuero curtido, con corteza de sauce o sal, en un día). Las recetas los piden con `cerca`. Las actividades largas se retoman, como cualquier otra.
- **Sin skill**: la carbonera, el curtidero, el carbón, el cuero curtido, las tablas (`planks`) y la aguja de hueso son recetas iniciales del jugador, porque no hay práctica que las enseñe.

**Los talleres mejores** (`specs/archivo/62-locaciones-por-nivel.md`): una feature con `taller` (`{ como, ritmo? }`) cuenta como otra para las recetas que la piden `cerca` (`sirveDe`) y divide su tiempo por `ritmo` (`ritmoDelTaller`). Son la muela del molino (`millstone`, un molinillo × 4) y la forja enana (`dwarven_forge`, una forja × 1,5). La forja a medio hacer de una aldea saqueada (`unfinished_forge`) se termina con cuatro lingotes: la receta `finish_forge`, que se hace `sobre` ella (ver Recetas y crafteo).

## Cualidades

`CARNEAR` (carnear un cadáver), `COSER` (las recetas de sastrería) y `ASERRAR` (las tablas, el cofre, el telar). Un nivel por encima del pedido hace el trabajo un 25 % más rápido (`RITMO_POR_NIVEL_DE_CUALIDAD`): `tiempoConElItem` en `entidades/herramientas.ts` divide por `1 + 0,25 × niveles de más`, para recolectar, desarmar y craftear. Si una receta usa varias herramientas, manda la más lenta (`duracionDeCrafteo`), y cada cualidad usa la herramienta con la que se tarda menos (`herramientasQueUsa`), que es la que se gasta. El hacha corta pero no carnea.

## Armas y munición

- **`PLATA`** (flag de un arma o una munición) y **`NO_MUERTO`** (flag de la plantilla `undead`): `golpeContra` (`entidades/combate.ts`) multiplica el daño por `MULTIPLICADOR_CONTRA_NO_MUERTOS` (1,5). `rangoDeDaño` y `dañoEsperado` lo cuentan si se les da el defensor, y así también la peligrosidad.
- **`municionComp`** (`{ daño }`): lo que la munición suma al daño del disparo (`ataqueADistancia(atacante, municion)`). `municionPara(actor, objetivo?)` elige la de más daño; la de plata, solo contra un no muerto o si no hay otra.
- **Las ballestas**: `armaComp.recarga` (turnos de más por disparo: 3, así que cada uno cuesta 4) es el `multiplicadorDeCosto` de `Disparar`, y `armaComp.mitadDeSkill` hace que la skill sume la mitad a la puntería (`conElArma` en `skills/bonificaciones.ts`). A cambio traen puntería propia: fuertes sin práctica, y lentas.
- **Los arcos** nuevos hacen más daño que lo que decía la spec (4 a 8 el largo, 5 a 9 el compuesto, 6 a 11 el de mithril): con los números de la spec eran peores que el arco corto (3 a 7).
- El tendón (`sinew`) sale de carnear el ciervo, el jabalí, el lobo y el oso; el asta (`antler`), del ciervo.

## Armaduras

Las de siempre, con `cubre` y `estorbo` (ver Equipo, Partes del cuerpo y Stamina). El mithril estorba y pesa mucho menos que el acero y protege un punto menos; el adamantino protege más que nada. El **oricalco** no estorba (`estorbo` 0, así que no resta de `lanzarHechizos`) y da `manaMaximo` y `lanzarHechizos` como modificadores comunes.

## Libros

- **Manuales** (`lecturaComp.skill`: `{ id, hasta, puntos }`, validado al cargar): cada lectura completa da esa experiencia (por `aprendizaje`), sin pasar de la del nivel `hasta`, y se pueden releer. En el tope: `You've learned all this book can teach you.` Hay tres por skill que no es de magia: hasta 2 (30 puntos), hasta 5 (60) y hasta 8 (120); el 9 y el 10 solo se alcanzan practicando. Ver Aprender recetas.
- **Libros de recetas**: `armorers_pattern_book` (II), `plate_armorers_pattern_book` (III) y `deep_kings_pattern_book` (IV) para las armaduras, `weaponsmiths_book` para las armas, `master_fletchers_book` para los arcos y la munición, y `treatise_on_the_deep_metals` para fundir y forjar los mágicos, que no se aprenden de otra forma.

## Dónde se consigue

El herrero de la aldea vende el equipo y las herramientas de los escalones I y II y enseña sus recetas; el mercader, los minerales comunes y los manuales básicos. Lo del escalón III lo vende y lo enseña el maestro herrero de un pueblo, que tiene además una biblioteca con los manuales hasta 5 y los libros de recetas (ver Aldeas); lo del IV no se vende. Lo demás sale del botín, por nivel.

## Interfaz

`describirItem` dice qué enseña un manual y en qué nivel está el lector (`Teaches smithing up to level 5. You're at 3.`), `Silver: deals more damage to the undead.`, `Slow to reload.` y `Ammunition: damage +1.`; de un arma a distancia nombra solo la primera munición, porque las demás son versiones mejores. La ventana de equipo, el tooltip y el modo apuntar cuentan la munición que saldría (los dos últimos, contra ese objetivo). En la pantalla de crafteo, las categorías `metales` (`Metalwork`) y `armeria` (`Arms & armor`).

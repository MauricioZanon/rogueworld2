# Especificación: materiales y equipo

Punto 60 de la hoja de ruta (`../hoja-de-ruta.md`). Hoy el equipo termina pronto: la mejor arma es la espada larga de hierro (3 a 8), la mejor armadura la cota de malla (2) y todo se consigue en los primeros niveles. Para una partida larga, como en CDDA, el equipo tiene que mejorar a lo largo de toda la partida y cada escalón tiene que costar:

- **Materiales** más difíciles de conseguir: bronce, hierro, acero, plata y, al final, los **metales mágicos** (mithril, oricalco y adamantino).
- **Talleres** nuevos.
- **Herramientas** con cualidades más altas.
- **Skills** más altas.

No hay un campo de material: cada item es una definición propia, y lo que lo hace mejor está en sus datos. El metal es un componente de su receta.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Metales y talleres | Hecha | — |
| 2 | Cualidades nuevas y herramientas | Hecha | 1 |
| 3 | Armas | Hecha | 1, 2 |
| 4 | Armaduras y escudos | Hecha | 1, 2 |
| 5 | Libros de skills y de recetas | Hecha | 3, 4 |
| 6 | Dónde se consigue cada cosa | Hecha | 1 a 5 |
| 7 | Interfaz | Hecha | 5 |

Depende de:

- El estorbo (49).
- La armadura por parte (50, `cubre`) y los tipos de daño.
- La durabilidad (54).
- Las tablas de botín (57).
- El subsuelo profundo (63), para las vetas de los metales mágicos. Hasta entonces, los metales mágicos solo salen del botín.

### Decisiones de diseño (diciembre 2026)

- **Escalones del equipo** (no son un dato, sino cómo se reparte el contenido), por el nivel del mundo donde se consigue:

  | Escalón | Niveles | Metal | Taller | Skill de la receta |
  |---|---|---|---|---|
  | I | 1–2 | piedra, hueso, madera, cuero, **bronce** | fogata, banco, horno | 0–2 |
  | II | 3–4 | **hierro** | horno, yunque | 2–4 |
  | III | 5–6 | **acero**, **plata** | **forja** | 4–6 |
  | IV | 7–8 | **mithril**, **oricalco**, **adamantino** | forja | 7–9 |
- **Los metales** son componentes:
  - Mineral → lingote en el horno (el bronce: cobre y estaño juntos).
  - El acero: hierro y carbón en la forja.
  - **El carbón** (`charcoal`) se hace de troncos en una carbonera (`charcoal_kiln`, un mueble).
  - **La plata** daña más a los no muertos: un arma con el flag `PLATA` hace `MULTIPLICADOR_CONTRA_NO_MUERTOS` (1,5) a los actores `NO_MUERTO`, y es una de las pocas cosas que dañan al espectro (61).
  - **Los metales mágicos**:
    - **El mithril**: el equipo de mithril pesa la mitad y estorba la mitad que el de acero, y protege 1 menos.
    - **El oricalco**: da afinidad mágica. El equipo de oricalco da modificadores de `manaMaximo` y `lanzarHechizos`, y no estorba al lanzar (su estorbo no resta de `lanzarHechizos`).
    - **El adamantino**: el más duro. Protege y daña más que todo, su durabilidad es la más alta y estorba como el acero.
    - Salen de vetas del subsuelo profundo (63) que piden `CAVAR` 3, y raramente del botín de nivel 7 u 8.
- **Las cualidades nuevas**: `CARNEAR` (hoy carnear un cadáver pide `CORTAR`), `COSER` (las recetas de sastrería, que hoy piden `CORTAR`) y `ASERRAR` (las tablas y los muebles finos). Una cualidad más alta trabaja más rápido (`RITMO_POR_NIVEL_DE_CUALIDAD`, 25 % por nivel sobre el pedido, como hoy la recolección) y la piden las recetas y los recursos difíciles. Por ejemplo:
  - **Carnear**: la daga oxidada y los cuchillos tienen `CARNEAR` 1, el cuchillo de desollar 2 y el cuchillo de carnicero de acero 3.
  - **Coser**: la aguja de hueso tiene `COSER` 1 y la de acero 2.
  - **Aserrar**: la sierra de hierro tiene `ASERRAR` 1 y la de acero 2.
  - **Martillar**: el martillo de piedra tiene `MARTILLAR` 1, el de hierro 2 y el de forja de acero 3.
  - **Cavar**: el pico de acero tiene `CAVAR` 3.
  - **Talar**: el hacha de leñador de acero tiene `TALAR` 3.

  Las recetas de cuero pasan a pedir `COSER` 1. La aguja de hueso es una receta inicial del jugador, para no trabar el principio.
- **Los libros de skills** enseñan practicando: `lecturaComp.skill` (`{ id, hasta, puntos }`) da `puntos` de experiencia de la skill por cada lectura completa, sin pasar del nivel `hasta`. Por cada skill hay un manual básico (hasta 2), uno de oficial (hasta 5) y uno de maestro (hasta 8); el 9 y el 10 solo se alcanzan practicando. Releerlo sigue dando experiencia hasta el tope, así que un libro es una forma lenta y segura de subir, no un atajo. Los libros de recetas nuevos usan `lecturaComp.recetas`, como hoy.
- **Los talleres nuevos**:
  - **La forja** (`forge`): el acero y los metales mágicos; pide carbón como combustible de cada receta.
  - **La carbonera** (`charcoal_kiln`).
  - **El telar** (`loom`): la tela (`bolt_of_cloth`) de fibra, para el gambesón y la ropa.
  - **El curtidero** (`tanning_rack`): el cuero curtido (`tanned_leather`) de cuero crudo y corteza o sal; tarda un día. Lo piden las armaduras de cuero endurecido y lo mejor de sastrería.
- **Valores**: la tabla de cada sección da el orden de magnitud (daño, armadura, estorbo, abrigo, durabilidad, peso y valor); el ajuste fino es del 64, con la arena (48). Un arma de un escalón más hace ≈ 30 % más de daño esperado; una armadura completa de un escalón más resta ≈ 1,5 más por parte.
- **Nada usa el `RNG`** (las recetas y los datos); el botín, la secuencia de la locación.
- **Guardar y cargar**: no agrega estado. Los items nuevos son definiciones; la durabilidad ya se guarda (54).

### Por qué este orden

1. **Los metales y los talleres**: los componentes de todo lo demás.
2. **Las cualidades y las herramientas**: lo que piden las recetas nuevas.
3. **Las armas** y 4. **las armaduras**: el equipo.
5. **Los libros**: cómo se llega a la skill que piden.
6. **Dónde se consigue**: las tablas de botín, los mercaderes y las vetas.
7. **La interfaz**.

---

## 1. Metales y talleres

Archivos: `src/datos/items.json`, `src/datos/terrenos.json`, `src/datos/features.json`, `src/datos/recetas.json`, `src/datos/biomas.json`, `src/mapa/mina/MinaFactory.ts`.

### Requisitos

- **MTL-1**: Minerales y lingotes (apilables), con su veta:

  | Mineral | Veta (terreno) | Dónde | Pide | Lingote |
  |---|---|---|---|---|
  | `chunk_of_copper_ore` | `copper_vein` | colinas, montañas, la mina | `CAVAR` 2 | `copper_ingot` |
  | `chunk_of_tin_ore` | `tin_vein` | montañas, la mina | `CAVAR` 2 | `tin_ingot` |
  | (el de hoy) | `iron_vein` | el subsuelo, la mina | `CAVAR` 2 | `iron_ingot` |
  | `chunk_of_silver_ore` | `silver_vein` | la mina (nivel 4+), el subsuelo 2+ | `CAVAR` 2 | `silver_ingot` |
  | `chunk_of_mithril_ore` | `mithril_vein` | subsuelo 3+ (63) | `CAVAR` 3 | `mithril_ingot` |
  | `chunk_of_orichalcum_ore` | `orichalcum_vein` | subsuelo 4+ | `CAVAR` 3 | `orichalcum_ingot` |
  | `chunk_of_adamantine_ore` | `adamantine_vein` | subsuelo 5 | `CAVAR` 3, el doble de tiempo | `adamantine_ingot` |

  Más el `bronze_ingot` (2 de cobre y 1 de estaño en el horno, herrería 1), el `steel_ingot` (2 de hierro y 2 de carbón en la forja, herrería 4) y el `charcoal`.
- **MTL-2**: Talleres (features de construcción, que se desarman):

  | Taller | Receta | Skill | Sirve de `cerca` para |
  |---|---|---|---|
  | `charcoal_kiln` | 20 piedras | — | el carbón (4 troncos, 8 h) |
  | `forge` | 30 piedras, 4 lingotes de hierro | herrería 3 | el acero y lo de los escalones III y IV |
  | `loom` | 8 troncos, 10 clavos | carpintería 2 | la tela (6 fibras) |
  | `tanning_rack` | 6 ramas, 2 troncos | — | el cuero curtido |
- **MTL-3**: Las recetas de fundir piden el horno (el bronce, el hierro, la plata) o la forja (el acero y los mágicos: mithril herrería 7, oricalco herrería 7, adamantino herrería 8; los tres con 2 de carbón).
- **MTL-4**: El flag `PLATA` y `MULTIPLICADOR_CONTRA_NO_MUERTOS` en `resolverAtaque` (contra el flag `NO_MUERTO`, que se agrega a la plantilla `undead`).

### Criterios de aceptación

- Los datos cargan; cada mineral sale de su veta con la herramienta pedida.
- Con el horno, 2 de cobre y 1 de estaño dan un lingote de bronce; sin estaño, no.
- Una daga de plata hace 1,5 veces el daño a un zombi.

---

## 2. Cualidades nuevas y herramientas

Archivos: `src/entidades/cualidades.ts`, `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/actores.json` (las recetas iniciales del jugador), `src/entidades/recoleccion.ts`, `src/entidades/crafteo/crafteo.ts`.

### Requisitos

- **CUAL-1**: `CARNEAR` (`butcher`, `a butchering knife`), `COSER` (`sew`, `a needle`) y `ASERRAR` (`saw`, `a saw`) en `CUALIDADES`.
- **CUAL-2**: Carnear un cadáver pide `CARNEAR` 1 (en vez de `CORTAR`); las recetas de sastrería que hoy piden `CORTAR`, `COSER` 1; las de muebles finos (la tabla, `plank`; el cofre; el telar), `ASERRAR` 1.
- **CUAL-3**: `RITMO_POR_NIVEL_DE_CUALIDAD`: la duración de una actividad que pide una cualidad se divide por `1 + 0,25 × (nivel que tiene − nivel pedido)`, en la recolección y en el crafteo.
- **CUAL-4**: Herramientas:

  | Item | Cualidades | Escalón | Receta |
  |---|---|---|---|
  | `bone_needle` | `COSER` 1 | I | un hueso, `CORTAR` (inicial del jugador) |
  | `skinning_knife` | `CORTAR` 1, `CARNEAR` 2 | I | bronce, herrería 1 |
  | `bronze_axe` | `TALAR` 2, `CORTAR` 1 | I | bronce, herrería 1 |
  | `bronze_pickaxe` | `CAVAR` 2 | I | bronce, herrería 2 |
  | `iron_saw` | `ASERRAR` 1 | II | hierro, herrería 2 |
  | `steel_needle` | `COSER` 2 | III | acero, herrería 4 |
  | `steel_saw` | `ASERRAR` 2 | III | acero, herrería 4 |
  | `butchers_cleaver` | `CORTAR` 1, `CARNEAR` 3 | III | acero, herrería 4 |
  | `smithing_hammer` | `MARTILLAR` 3 | III | acero, herrería 5 |
  | `steel_pickaxe` | `CAVAR` 3 | III | acero, herrería 5 |
  | `felling_axe` | `TALAR` 3, `CORTAR` 1 | III | acero, herrería 5 |
- **CUAL-5**: Los items de hoy con `CORTAR` (los cuchillos, las dagas, las espadas cortas) suman `CARNEAR` 1.

### Criterios de aceptación

- Carnear un ciervo con la daga oxidada funciona; con el hacha (sin `CARNEAR`), no; con el cuchillo de desollar, tarda 25 % menos.
- La armadura de cuero pide una aguja; el jugador sabe hacer la de hueso desde el principio.

---

## 3. Armas

Archivos: `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/esquemas/componentes.ts`.

### Requisitos

- **ARMA-1**: Armas cuerpo a cuerpo (daño mínimo a máximo, en orden de magnitud; las dos manos con `2M`):

  | Skill | I | II | III | IV |
  |---|---|---|---|---|
  | `short_blades` | `bronze_dagger` 2–5 | (la espada corta) | `steel_dagger` 3–8, `silver_dagger` 3–7 | `mithril_dagger` 4–10 |
  | `long_blades` | `bronze_sword` 3–7 | (la espada larga) | `steel_longsword` 4–11, `silver_sword` 4–10 | `mithril_sword` 5–13, `adamantine_greatsword` 2M 8–18 |
  | `axes` | `bronze_axe` 3–7 | (el hacha) | `battle_axe` 2M 5–14 | `adamantine_axe` 6–15 |
  | `blunt_weapons` | `bronze_mace` 3–6 | `iron_mace` 3–8 | `war_hammer` 2M 5–13 | `adamantine_maul` 2M 8–17 |
  | `spears` | `bronze_spear` 2M 4–9 | `iron_spear` 2M 5–10 | `halberd` 2M 6–14 | `mithril_spear` 2M 7–16 |

  Con `tipoDeDaño` (50) por skill; el martillo de guerra y el mazo fracturan más (`alGolpear` con `dazed`).
- **ARMA-2**: Armas a distancia y munición (apilable):

  | Item | Daño | Alcance | Munición | Escalón |
  |---|---|---|---|---|
  | `longbow` (2M) | 2–5 | 12 | flechas | II (carpintería 4) |
  | `composite_bow` (2M) | 3–6 | 12 | flechas | III (carpintería 6: madera, cuerno, tendón) |
  | `crossbow` (2M) | 4–9 | 10 | virotes | II (herrería 3, carpintería 3) |
  | `heavy_crossbow` (2M) | 6–13 | 10 | virotes | III |
  | `mithril_longbow` (2M) | 4–8 | 14 | flechas | IV |

  - **La ballesta** usa la skill `bows`. Su puntería suma solo la mitad de la skill y cada disparo cuesta `RECARGA_DE_BALLESTA` (3) turnos, así que es fuerte sin mucha práctica y lenta.
  - **La munición**: las flechas con punta de hierro y de acero (`iron_arrow`, `steel_arrow`, +1 y +2 de daño), las de plata (`PLATA`), los virotes (`bolt`, `steel_bolt`), las jabalinas (`javelin`, arrojadizas, 3–8) y las hachas arrojadizas (`throwing_axe`, 3–7).
  - **El tendón** (`sinew`) sale de carnear los animales grandes.
- **ARMA-3**: `armaComp.recarga` (turnos extra por disparo, opcional) y `armaComp.mitadDeSkill` (opcional) en el esquema.

### Criterios de aceptación

- Los datos cargan, con su receta, su durabilidad (54) y su tabla de botín (6).
- La ballesta tarda 4 turnos por disparo; con `bows` 0, su puntería es casi la de un arco con `bows` 4.
- La espada de acero, en la arena, hace ≈ 30 % más de daño esperado que la espada larga.

---

## 4. Armaduras y escudos

Archivos: `src/datos/items.json`, `src/datos/recetas.json`.

### Requisitos

- **ARMD-1**: Armaduras. Cada fila da la ranura y lo que cubre (`cubre`, 50), la armadura, el estorbo (49) y el abrigo:

  | Item | Ranura → cubre | Arm. | Estorbo | Abrigo | Escalón |
  |---|---|---|---|---|---|
  | `gambeson` | torso → torso, brazos | 1 | 1 | 6 | I (sastrería 1, tela) |
  | `padded_hood` | cabeza | 1 | 0 | 4 | I |
  | `leather_bracers` | brazos | 1 | 0 | 1 | I |
  | `hardened_leather_cuirass` | torso | 2 | 2 | 2 | II (sastrería 3, cuero curtido) |
  | `bronze_helm` | cabeza | 2 | 1 | 1 | I (herrería 2) |
  | `chain_coif` | cabeza | 2 | 1 | 1 | II |
  | `chain_leggings` | piernas | 2 | 2 | 1 | II |
  | `brigandine` | torso → torso, brazos | 4 | 4 | 3 | III (herrería 5, acero y cuero) |
  | `steel_helm` | cabeza | 3 | 1 | 1 | III |
  | `steel_gauntlets` | brazos | 3 | 1 | 1 | III |
  | `steel_greaves` | piernas | 3 | 2 | 1 | III |
  | `plate_armor` | torso → torso, brazos | 6 | 6 | 2 | III (herrería 6) |
  | `mithril_shirt` | torso → torso, brazos | 5 | 1 | 1 | IV (herrería 8) |
  | `orichalcum_circlet` | cabeza | 1 | 0 | 0 | IV (+5 `manaMaximo`, +5 `lanzarHechizos`) |
  | `orichalcum_robe` | torso → torso, brazos, piernas | 2 | 0 | 5 | IV (+10 `manaMaximo`, +10 `lanzarHechizos`) |
  | `adamantine_plate` | torso → torso, brazos | 8 | 6 | 2 | IV (herrería 9) |
  | `adamantine_helm` | cabeza | 5 | 1 | 1 | IV |

  La cota de malla (hoy, torso) pasa a cubrir el torso y los brazos (50).
- **ARMD-2**: Escudos (mano secundaria, sin `cubre`: dan esquiva):

  | Item | Esquiva | Estorbo | Escalón |
  |---|---|---|---|
  | `buckler` | +1 | 0 | I |
  | (el escudo de madera) | +2 | 1 | I |
  | `kite_shield` | +3 | 2 | II |
  | `pavise` | +5 | 4 | III |
  | `adamantine_shield` | +5 | 2 | IV |

### Criterios de aceptación

- Los datos cargan; la brigandina cubre el torso y los brazos, y el casco de acero la cabeza.
- Con la armadura de placas completa, un golpe en el torso resta 6 y la esquiva baja 6 por el estorbo.
- La túnica de oricalco no baja `lanzarHechizos` por el estorbo y suma 10.

---

## 5. Libros de skills y de recetas

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/items.json`, `src/entidades/lectura.ts`, `src/entidades/actividades/leer.ts`.

### Requisitos

- **LIBR-1**: `lecturaComp.skill` (`{ id, hasta, puntos }`, opcional, junto o en lugar de `recetas`). Al terminar de leer, suma `puntos` de experiencia a la skill (por `aprendizaje`), sin pasar de la experiencia del nivel `hasta`; si ya está en `hasta`, no se puede leer para eso (`You've learned all this book can teach you.`).
- **LIBR-2**: Manuales para las skills de combate, de supervivencia y de crafteo: el básico (`hasta` 2, 1 h, 30 puntos), el de oficial (`hasta` 5, 3 h, 60) y el de maestro (`hasta` 8, 6 h, 120). Nombres con identidad propia (`A Smith's Primer`, `The Journeyman's Anvil`, `Secrets of the Master Smith`). Las escuelas de magia no tienen manuales: sus grimorios ya existen.
- **LIBR-3**: Libros de recetas por escalón: los patrones de armaduras (II, III, IV), el libro del armero (las armas II y III), el del flechero mayor (los arcos y la munición II y III) y el tratado de los metales profundos (fundir y forjar los mágicos, IV). Lo que no se aprende con la práctica se aprende de ellos o de un maestro (el herrero de la aldea enseña hasta el II; el del pueblo, 62, hasta el III).

### Criterios de aceptación

- Leer el manual básico de herrería con herrería 0 da 30 puntos por lectura (por el aprendizaje); con herrería 2, no se puede.
- El tratado de los metales profundos enseña a forjar el mithril.

---

## 6. Dónde se consigue cada cosa

Archivos: `src/datos/botin.json`, `src/datos/actores.json`, `src/mapa/aldea/AldeaFactory.ts`.

### Requisitos

- **TALL-1**: Cada item nuevo está en una tabla de botín (57) con los niveles de su escalón (I: 1–3, II: 3–5, III: 5–7, IV: 7–8, este último con peso bajo), y cada manual y libro de recetas, en `books` con su escalón.
- **TALL-2**: El herrero de la aldea vende el equipo y las herramientas de los escalones I y II; el mercader, los manuales básicos y los minerales comunes. Los escalones III y IV no se venden en la aldea (el pueblo, 62, vende el III).
- **TALL-3**: Los enemigos llevan el equipo de su nivel en su definición (61): el bandido veterano, hierro; el caballero desertor, acero.

### Criterios de aceptación

- Ninguna tabla da un item del escalón III en el nivel 2.
- El herrero de la aldea vende la cota de malla y no la brigandina.

---

## 7. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/components/VentanaCrafteo.tsx`, `src/vistas/gamescreen/utils/entradaDeLaEnciclopedia.ts`.

### Requisitos

- **MATI-1**: La descripción de un libro de skill dice qué skill enseña, hasta qué nivel y cuánto falta (`Teaches smithing up to level 5. You're at 3.`); la de un arma de plata, `Silver: deals more damage to the undead.`; la de una ballesta, `Slow to reload.`; la de una herramienta, sus cualidades con nivel (`Butcher 2`).
- **MATI-2**: La pantalla de crafteo agrupa la categoría de herrería en `Metalwork` (lingotes) y `Arms & armor`.

### Criterios de aceptación

- El manual de oficial dice hasta qué nivel enseña y en qué nivel está el jugador.

### Fuera de alcance

Un campo de material y armas que cambian de material, calidad de lo crafteado, encantar o mejorar armas, armas de fuego, armaduras para monturas, ropa en capas, aleaciones más allá del bronce y el acero, joyería y gemas, y que el oricalco tenga efectos mágicos propios más allá de los modificadores.

### Lo que cambió al implementarla

- **Los arcos**: con los números de ARMA-2, los tres nuevos eran peores que el arco corto de hoy (3 a 7). Quedaron en 4 a 8 (largo), 5 a 9 (compuesto) y 6 a 11 (mithril).
- **CUAL-3**: un nivel de más divide el tiempo por 1,25, así que carnear con el cuchillo de desollar es un 25 % más rápido (tarda un 20 % menos). Con varias herramientas, manda la más lenta.
- **La ballesta**: una receta tiene una sola skill, así que pide herrería 3 y no carpintería.
- **`municionComp`** (`{ daño }`): el campo con lo que suma la munición, que la spec no nombra.
- **Recetas iniciales**: además de la aguja, la carbonera, el curtidero, el carbón, el cuero curtido y las tablas, que no tienen skill que las enseñe.
- **Las vetas de mithril, oricalco y adamantino** están definidas, pero no se generan hasta el subsuelo profundo (63). TALL-3 (los enemigos) es del 61.

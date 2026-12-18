# Especificación: locaciones por nivel

Punto 62 de la hoja de ruta (`hoja-de-ruta.md`). Hoy hay 14 tipos de locación, casi todos pensados para los primeros niveles: la granja, la ermita, la cueva, el dungeon, el cementerio, la mina, el campamento, la torre, las ruinas, la aldea, el círculo de piedras, las ruinas sumergidas, el pantano maldito y la bóveda. Pasado el nivel 5 no hay nada nuevo que buscar. Esta spec agrega **12 locaciones** repartidas desde el principio hasta el final de la partida. Cada una tiene:

- Una **razón para ir**: un recurso, un taller, un libro, un jefe o la entrada al subsuelo profundo.
- Una **barrera** que pide uno de los sistemas: luz, llave, nadar, sello, fuerza o sigilo.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Niveles 1 y 2: la cabaña del cazador, el molino y el puesto de caminos | Pendiente | — |
| 2 | Niveles 3 y 4: el fortín, la aldea saqueada, la guarida del trol y el pueblo | Pendiente | — |
| 3 | Niveles 5 y 6: la fortaleza goblin, el túmulo real y la torre del hechicero | Pendiente | — |
| 4 | Niveles 7 y 8: el salón enano, el nido de guivernos y la ciudadela | Pendiente | — |
| 5 | Interfaz y escenarios | Pendiente | 1 a 4 |

Depende de:

- Los niveles del mundo (57): las locaciones piden encuentros y tablas de botín, sin números en el código.
- Las criaturas (61) y el equipo (60).
- La agricultura (55): el molino.
- Los encargos (59): el pueblo.
- El subsuelo profundo (63): el salón enano es su entrada. El salón se puede construir antes, con la escalera tapada.

### Decisiones de diseño (diciembre 2026)

- **Cada locación es datos más una fábrica**, como las de hoy: el tipo en `locaciones.json` (biomas, peso, distancia, `faccion`, `botin`, símbolo y color del mapa, variantes) y una fábrica en `src/mapa/<locacion>/` que arma el plano con `Plano` y pide sus enemigos con `Plano.encuentro` y su botín con `Plano.botin` (57). La distancia mínima de cada una la pone en su nivel: `CHUNKS_POR_NIVEL` × (nivel − 1).
- **Una barrera por locación, como mínimo**, de las que ya existen: la oscuridad (16), la llave o la tranca (20), el agua profunda o el pasaje inundado (36, 37), el sello o la roca viva (37), el muro de mampostería y las trampas (56), la emboscada (51). Las más altas combinan varias. Ninguna barrera es solo mágica sin una salida sin magia, salvo la cámara del salón enano y la de la ciudadela.
- **Una razón para ir**: lo que hay en cada una lo dice su sección, y lo dice también su rumor (`Any news?`).
- **Los jefes**: la fortaleza goblin, el fortín de los desertores, el túmulo real, la guarida del trol, la cámara de la reina araña (en el subsuelo, 63) y el nido de guivernos tienen un jefe (61) en el lugar más protegido, con su botín.
- **El pueblo** es una aldea grande: la misma rutina, el comercio y los maestros, con más aldeanos, una biblioteca (un mercader de libros que vende los manuales y los libros de recetas hasta el escalón III, 60), un herrero que vende el escalón III y enseña hasta él, un alquimista y una muralla de mampostería con dos puertas que de noche se cierran.
- **Nada nuevo en el guardado**: lo construido es una diferencia más de los chunks, y las regiones construidas ya se guardan.

### Por qué este orden

Por nivel, de abajo hacia arriba: así cada escalón del equipo (60) tiene adónde ir a buscarse, y las de arriba se pueden probar con las de abajo hechas.

---

## 1. Niveles 1 y 2

Archivos: `src/datos/locaciones.json`, `src/mapa/cabana/CabanaFactory.ts` (nuevo), `src/mapa/molino/MolinoFactory.ts` (nuevo), `src/mapa/puesto/PuestoFactory.ts` (nuevo), `src/mapa/locaciones/fabricas.ts`, `src/mapa/locaciones/nombresDeFabricas.ts`, `src/datos/botin.json`.

### Requisitos

- **LPA-1**: **La cabaña del cazador** (`hunters_cabin`; bosque, bosque profundo, tundra; nivel 1+).
  - Qué hay: una cabaña techada con una chimenea, un ahumadero, un lazo y un cofre con trampas de caza, flechas y un cuchillo de desollar.
  - Sin enemigos, pero con una manada de lobos cerca (la fauna del chunk, forzada).
  - Para qué ir: un refugio para la primera semana.
- **LPA-2**: **El molino abandonado** (`abandoned_mill`; pradera, colinas, al lado de agua; nivel 1–3).
  - Qué hay: un molino con su rueda (una feature `millstone` que muele la harina más rápido que el molinillo, 55), un campo de trigo silvestre (cultivos maduros) y un sótano a oscuras con ratas gigantes y un cofre.
  - Barrera: la oscuridad del sótano.
- **LPA-3**: **El puesto de caminos** (`waystation`; pradera, bosque, colinas, costa; nivel 2–3).
  - Qué hay: un puesto saqueado al borde de un camino corto (tierra apisonada, un terreno nuevo `dirt_road`, que cuesta 0,8), con salteadores escondidos (`bandit_ambusher`, emboscada) y una caja fuerte cerrada con llave (la lleva uno de ellos).
  - Barrera: la emboscada y la llave.

### Criterios de aceptación

- Con una semilla, cada una se construye en un bioma que acepta y a la distancia de su nivel; la misma semilla da el mismo plano.
- El sótano del molino está a oscuras; la caja fuerte del puesto se abre con la llave de un salteador.

---

## 2. Niveles 3 y 4

Archivos: `src/datos/locaciones.json`, `src/mapa/fortin/FortinFactory.ts` (nuevo), `src/mapa/saqueada/AldeaSaqueadaFactory.ts` (nuevo), `src/mapa/guaridaDelTrol/GuaridaDelTrolFactory.ts` (nuevo), `src/mapa/pueblo/PuebloFactory.ts` (nuevo), `src/mapa/aldea/AldeaFactory.ts`, `src/datos/actores.json` (el librero, el alquimista).

### Requisitos

- **LPB-1**: **El fortín de los desertores** (`deserter_fort`; colinas, pradera, costa; nivel 3–5).
  - Qué hay: una empalizada con una puerta trabada por dentro (se entra por una brecha derrumbada que se despeja con `CAVAR`, o rompiendo la puerta y haciendo ruido), torres con arqueros y un cuartel con el capitán bandido (jefe) y un cofre de armas de hierro.
  - Barreras: la tranca y el derrumbe.
- **LPB-2**: **La aldea saqueada** (`ravaged_village`; pradera, bosque, colinas; nivel 3–4).
  - Qué hay: una aldea quemada (terrenos de ceniza, casas sin techo) tomada por necrófagos; en la casa del herrero, un yunque y una forja a medio hacer (un taller que se completa con 4 lingotes, más barato que construirlo); en el pozo, agua limpia.
  - Barrera: los no muertos, de día y de noche.
- **LPB-3**: **La guarida del trol** (`troll_den`; pantano; nivel 4–6).
  - Qué hay: una isla en el barro maldito (37) con el trol del pantano (jefe) y huesos con botín.
  - Barreras: el barro maldito, que se cruza con el tónico amargo o purificar; el trol, que pide fuego.
- **LPB-4**: **El pueblo** (`town`; pradera, colinas, costa, bosque; nivel 3+, una por cada `REGIONES_ENTRE_PUEBLOS`, 5).
  - Qué hay: una aldea grande (`PuebloFactory` reusa las casas de `AldeaFactory`) con muralla de mampostería y dos portones que se cierran de noche (los guardias los abren al que se acerca si no es hostil), una biblioteca con el librero (`librarian`: vende los libros hasta el escalón III), un herrero que enseña y vende el escalón III, un alquimista (`alchemist`: vende pociones y enseña alquimia), una posada (una cama que se alquila: 5 monedas la noche) y encargos (59) de más nivel.
  - Para qué ir: los libros, el equipo del escalón III, dormir a salvo.

### Criterios de aceptación

- El fortín tiene al capitán bandido en el cuartel y la puerta trabada por dentro.
- El pueblo tiene la biblioteca con los manuales de oficial a la venta y la muralla cerrada de noche.
- Dormir en la posada pagando no tiene la penalidad de la intemperie y no recibe apariciones (es techado, 56, y aldea, 58).

---

## 3. Niveles 5 y 6

Archivos: `src/datos/locaciones.json`, `src/mapa/fortaleza/FortalezaGoblinFactory.ts` (nuevo), `src/mapa/tumulo/TumuloFactory.ts` (nuevo), `src/mapa/torreDelHechicero/TorreDelHechiceroFactory.ts` (nuevo), `src/datos/actores.json` (el hechicero).

### Requisitos

- **LPC-1**: **La fortaleza goblin** (`goblin_stronghold`; colinas, montaña; nivel 5–6).
  - Qué hay: una cueva grande con dos niveles de subsuelo, fogatas, un corral de lobos de guerra, una armería (un cofre con hierro y acero) y, abajo, el salón del caudillo (jefe) con su botín.
  - Barreras: la oscuridad, rastrillos con palanca y un pasaje alternativo inundado.
- **LPC-2**: **El túmulo real** (`royal_barrow`; pradera, tundra, colinas; nivel 6).
  - Qué hay: un montículo con una puerta sellada (37: romper sello o, sin magia, una entrada lateral derrumbada que se cava con `CAVAR` 2 y abre a un pasillo con pozos de estacas), criptas con guerreros esqueleto y espectros, y la cámara del señor del túmulo (jefe), con la espada de escarcha y un libro del escalón IV.
  - Barreras: el sello o el derrumbe, y los espectros, que piden plata o magia.
- **LPC-3**: **La torre del hechicero** (`sorcerer_tower`; montaña, tundra, pantano; nivel 5–7).
  - Qué hay: una torre habitada por un hechicero neutral (`sorcerer`, de una facción nueva `sorcerers`, que no ataca si no lo atacan) que enseña los hechizos más altos de dos escuelas y vende grimorios, guardada por gólems rúnicos que atacan a quien entre sin permiso al piso de arriba (un sello que el hechicero abre si la reputación con `sorcerers` es 25 o más, o que se rompe con magia).
  - Para qué ir: los maestros de magia que el punto 35 dejó afuera.

### Criterios de aceptación

- La fortaleza tiene al caudillo en el nivel más bajo y la armería con acero.
- En el túmulo, sin romper sello, se llega a la cámara por la entrada derrumbada.
- El hechicero enseña hechizos y no ataca al jugador si no lo atacan.

---

## 4. Niveles 7 y 8

Archivos: `src/datos/locaciones.json`, `src/mapa/salonEnano/SalonEnanoFactory.ts` (nuevo), `src/mapa/nido/NidoDeGuivernosFactory.ts` (nuevo), `src/mapa/ciudadela/CiudadelaFactory.ts` (nuevo).

### Requisitos

- **LPD-1**: **El salón enano abandonado** (`dwarven_hall`; montaña; nivel 7+, a 42 chunks o más).
  - Qué hay: una puerta de piedra en la ladera (roca viva que se abre con moldear piedra o con el pico rúnico, o un respiradero estrecho que se cruza a pie sin carga pesada: más de 75 % de carga no pasa, `You can't squeeze through with that load.`), salones con gólems rúnicos, forjas enanas (una forja que cuenta como la del escalón IV) y **la escalera al subsuelo profundo** (63).
  - Para qué ir: la entrada a los metales mágicos.
- **LPD-2**: **El nido de guivernos** (`wyvern_roost`; montaña; nivel 8).
  - Qué hay: una cumbre (nieve, ventisca frecuente) con guivernos y uno mayor (jefe), y nidos con botín del escalón IV.
  - Barreras: el frío (31) y la pendiente (terrenos que cuestan 3).
- **LPD-3**: **La ciudadela en ruinas** (`ruined_citadel`; colinas, pradera, bosque profundo; nivel 8).
  - Qué hay: la locación más grande: murallas de mampostería, patios con no muertos de todo nivel, caballeros desertores en una torre, un sótano inundado y una **cámara sellada** que combina sello, roca viva y un pasaje inundado a oscuras (como la bóveda, 38, pero más) con lo mejor del botín.
  - Para qué ir: el final de la partida, para quien llega.

### Criterios de aceptación

- El salón enano tiene una escalera que baja al subsuelo 2.
- El nido de guivernos está en un tile de montaña a 48 chunks o más con una semilla que lo tiene.
- La cámara de la ciudadela tiene sello, roca viva y pasaje inundado.

---

## 5. Interfaz y escenarios

Archivos: `src/datos/locaciones.json` (`mapa`, `rumor`), `src/entidades/rumores.ts`, `tests/balance/escenarios.ts`.

### Requisitos

- **LPI-1**: Cada locación nueva tiene su símbolo y color en el mapa (una letra que no depende del color), su descripción y su **rumor**: qué se dice de ella en las aldeas (`They say a troll lairs in the mire to the south. Fire is the only thing it fears.`). El rumor da la pista de la barrera.
- **LPI-2**: Escenarios de la arena (48) para el fortín, la fortaleza y el túmulo, con sus curvas.

### Criterios de aceptación

- `Any news?` sobre la guarida del trol menciona el fuego.
- Los escenarios del fortín y la fortaleza corren en la arena.

### Fuera de alcance

Caminos que unen todas las locaciones, ciudades con muchos distritos, locaciones que cambian con el tiempo o que se pueden reconstruir, fortalezas que el jugador puede ocupar como base, más pisos hacia arriba (las torres tienen uno), y misiones propias de cada locación.

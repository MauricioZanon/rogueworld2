# Especificación: historias por cadena

Punto 74 de la hoja de ruta (`hoja-de-ruta.md`), de la fase 14, «gente y consecuencias». Los encargos (59) dan un motivo para ir a un lugar, pero cada uno empieza y termina solo: nadie vuelve a hablar de los lobos de la semana pasada, y nunca hay que decidir nada más que si se acepta.

Con esto, algunas cosas que pasan **siguen**: cadenas de tres a cinco pasos, armadas con las aldeas, los lugares y los jefes de esa partida, con decisiones que cambian cómo terminan y que dejan algo distinto en el mundo.

- **El heredero perdido**: buscar a alguien, traerlo vivo y decidir quién dice la verdad.
- **La mina que despertó**: averiguar qué pasó abajo y qué se hace con eso.
- **La guerra de los dos jefes**: un caudillo goblin y un capitán de bandidos, y el jugador en el medio.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Los datos y el motor de una historia | Pendiente | — |
| 2 | Los pasos nuevos | Pendiente | 1 |
| 3 | El heredero perdido | Pendiente | 2 |
| 4 | La mina que despertó | Pendiente | 2 |
| 5 | La guerra de los dos jefes | Pendiente | 2 |
| 6 | Interfaz | Pendiente | 1 a 5 |

Depende de los encargos (59), de los seguidores (66: escoltar a alguien), de tratar con los enemigos (73: hablar con los jefes) y de los jefes (61). El final (76) usa su motor.

### Decisiones de diseño (diciembre 2026)

- **Una historia es datos, no código**: un archivo con sus pasos, sus personajes, sus textos y sus finales. El motor no conoce a ninguna. La próxima se escribe sin tocar la lógica.
- **Se arma con lo que hay en esa partida**: cada personaje y cada lugar es un **papel** que se resuelve al empezar (`la mina más cercana de nivel 2 a 5`), y desde ahí no cambia. Si no hay con qué llenar un papel, esa historia no se ofrece.
- **Las decisiones no avisan cuál es la buena.** Se elige con lo que se averiguó. Hay al menos dos finales que alguien podría preferir, y ninguno es un castigo por jugar distinto.
- **Nada se vence solo**, salvo una escolta: una historia espera lo que haga falta. Los encargos tienen plazo; esto, no.
- **Se puede fallar y sigue siendo una historia**: si muere quien había que traer, hay un paso para eso.
- **Una a la vez**, y cada una, una vez por partida. En total se ofrecen hasta tres; con el final (76), cuatro.
- **Lo que cambia, cambia para siempre**: un lugar despejado que ahora trabaja, una reputación, alguien que se queda a vivir. Todo con el estado que ya existe.
- **Nada llega a la puerta del jugador**: los enemigos de una historia están en los lugares de la historia.
- **El azar**: qué aldea ofrece cuál sale de la posición (`CANAL_DE_HISTORIAS`, 25); los nombres, de `RNG.conSecuencia` con la clave de la historia. No consume el `RNG`.
- **El balance no es parte de esta especificación**: los números son un punto de partida. No se miden ni se ajustan acá, y no se agregan tests ni perfiles en `tests/balance/`: el balance se hace más adelante, todo junto. Si algo de este punto rompe una curva que ya existe, se avisa y se sigue.
- **Guardar y cargar conserva** la historia en curso, sus papeles, sus decisiones y las terminadas; campos opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **El motor**, con una historia de prueba en los tests.
2. **Los pasos** que los encargos no tienen.
3. a 5. **Las tres historias**, de la más simple a la que más sistemas junta.
6. **La interfaz**: empieza con la primera y se completa con la última.

---

## 1. Los datos y el motor de una historia

Archivos: `src/datos/historias.json` (nuevo), `src/datos/esquemas/historias.ts` (nuevo), `src/datos/cargarHistorias.ts` (nuevo), `src/datos/index.ts`, `src/entidades/historias/RegistroDeHistorias.ts` (nuevo), `src/entidades/historias/papeles.ts` (nuevo), `src/entidades/historias/motor.ts` (nuevo), `src/entidades/historias/textos.ts` (nuevo), `src/entidades/acciones/Historias.ts` (nuevo), `src/entidades/serializacion.ts`.

### Requisitos

- **HIS-1**: Una historia: `{ id, nombre, resumen, ofrece: { oficio?, reputacion, niveles }, papeles, pasos, finales }`. Cada **papel** es `{ id, tipo: 'lugar' | 'persona' | 'jefe' | 'aldea' | 'item', ... }` con cómo se elige: los tipos de locación, la distancia, el nivel, si tiene que estar sin construir o sin despejar.
- **HIS-2**: Un **paso**: `{ id, tipo, donde?, con?, texto, diario, opciones?, sigue, siFalla? }`. `sigue` es un id de paso o de final. Las `opciones` (`{ texto, si?, sigue, hace? }`) son las decisiones: `si` es una condición (una pista encontrada, una reputación, un item, una skill) y `hace`, lo que cambia.
- **HIS-3**: Lo que puede **hacer** una opción o un final: `reputacion`, `monedas`, `item` (o `botin`), `seguidor`, `rumor`, `marcaLugar` (cambia el estado de una locación: ver HIS-6) y `hecho` (69). Es una lista cerrada, validada al cargar.
- **HIS-4**: Al cargar se comprueba que todo paso es alcanzable, que todo camino termina en un final, que los ids existen y que cada texto usa solo los huecos de sus papeles (`{heir}`, `{mine}`).
- **HIS-5**: `actor.historia` (`{ id, paso, papeles, pistas, elecciones, desde }`) y `actor.historiasHechas` (`{ id, final }`). `papeles` guarda ids y regiones, no nombres. `avanzar(actor, opcion?)` es la única función que cambia de paso; la llaman `Acciones` y los eventos del bus (`muerte`, `recoger`, entrar en un lugar).
- **HIS-6**: `RegionesConstruidas.marca(region)`: un estado con nombre de una locación (`worked`, `sealed`, `burned`), que se guarda con ella. Lo leen los rumores, el mapa, la generación de encargos y la fábrica si todavía no se construyó.
- **HIS-7**: **Quién la ofrece**: `historiaDeLaAldea(region)`, una como mucho por aldea o pueblo, si acepta su nivel y la reputación (10 o más). La primera está siempre a 3 regiones o menos del inicio. Se acepta como un encargo y no ocupa uno de los `MAXIMO_DE_ENCARGOS`.
- **HIS-8**: `abandonarHistoria`: con confirmación, sin castigo. No se vuelve a ofrecer.
- **HIS-9**: Si algo que hace falta deja de existir (el jugador mató al jefe antes, despejó la mina), el paso se da por hecho si tiene sentido (`siYaPaso`) o la historia sigue por `siFalla`. Nunca queda trabada: lo verifica un test que prueba cada paso con su objetivo ya muerto.

### Criterios de aceptación

- Una historia de prueba de tres pasos y dos finales se recorre entera por los dos caminos en un test sin interfaz.
- Un `sigue` a un paso que no existe es un error al cargar, que nombra la historia y el paso.
- La misma semilla ofrece la misma historia en la misma aldea, con los mismos papeles, también después de cargar.
- Matar al jefe antes de empezar no traba la historia.

---

## 2. Los pasos nuevos

Archivos: `src/entidades/historias/pasos/*.ts` (nuevos), `src/entidades/conversacion.ts`, `src/entidades/seguidores.ts`, `src/mapa/locaciones/habitantes.ts`, `src/mapa/locaciones/locaciones.ts`.

### Requisitos

- **PAS-1**: Los de los encargos sirven de paso, sin plazo: `traer`, `cazar`, `despejar`, `llevar`.
- **PAS-2**: `hablar`: con una persona de la historia o un oficio de un lugar. En la conversación aparece su línea primero, con un `!` en el mapa. Un jefe hostil pide parlamentar (73) y acepta seguro si la historia lo pide.
- **PAS-3**: `encontrar`: una **pista** en un lugar: una feature (`old_ledger`, `carved_note`...) o un item, que la historia pone en un sitio alcanzable de esa locación (`fondo`), ya construida o al construirse. Se lee o se levanta. Hay pistas optativas, que no hacen falta para seguir y habilitan opciones.
- **PAS-4**: `matar`: a un jefe o a alguien de la historia.
- **PAS-5**: `escoltar`: alguien sigue al jugador (el vínculo del 66, clase `escoltado`, fuera del cupo, con la orden `seguir` y `esperar` nada más) hasta un lugar. Camina a su velocidad, huye de las peleas y come. Si muere, `siFalla`. Es el único paso con plazo, si el texto lo dice.
- **PAS-6**: `elegir`: una decisión sin objetivo, en una conversación.
- **PAS-7**: Las personas de una historia se crean cuando el paso las pide, con nombre, raza y aspecto propios, y no se pueden contratar ni robar.

### Criterios de aceptación

- Escoltar a alguien 6 chunks con un lobo en el camino: si el jugador lo mata, llega; si no, la historia sigue por la muerte.
- La pista de una mina ya explorada aparece en un tile alcanzable y no encima de un cofre.
- Quitar al escoltado con `Dismiss` no se puede: `You promised to take them home.`

---

## 3. El heredero perdido

`the_lost_heir`: una aldea de nivel 1 a 4. Junta la escolta con a quién creerle.

Archivos: `src/datos/historias.json`, `src/datos/features.json`, `src/datos/items.json`.

### Requisitos

- **HEP-1**: **Pasos**:
  1. *Hablar* con quien la ofrece: la familia de `{heir}` no sabe nada desde el otoño. Se lo vio camino a `{camp}` (un campamento o una cueva de goblins).
  2. *Encontrar* el rastro en `{camp}`. Está vivo y atado, o ya se escapó y espera en un refugio cercano, según la semilla.
  3. *Hablar* con `{heir}`: dice que se fue él, que su tío `{uncle}` quiere las tierras y mandó que lo agarraran. Pide que lo lleven a `{far_village}`, no a su casa.
  4. *Escoltar*, a donde se elija.
  5. *Elegir*, con lo que se sepa: creerle a `{heir}`, creerle a `{uncle}` o no meterse.
- **HEP-2**: **Las pistas**, dos, optativas: una carta en el cofre de `{camp}` (el pago, con la letra del tío) y lo que cuenta el posadero o el mercader. En la mitad de las partidas (la semilla) el que miente es `{heir}`: la carta es suya, y se fue con la plata de la aldea.
- **HEP-3**: **Finales**:
  - `heir_home` (lo devuelven y era verdad): el tío se va del pueblo; +25 con los aldeanos y una recompensa.
  - `heir_away`: vive en `{far_village}`, y desde ahí le hace precio al jugador (es su mercader o le enseña algo). Con la aldea de origen, −5 si no se probó nada.
  - `uncle_won`: 150 monedas × nivel / 2 y nada más. Si era mentira, se termina sabiendo: `Any news?` lo cuenta a los 30 días, y son −15.
  - `heir_dead`: hay que decírselo a la familia, o callarse. Decirlo, +5.
- **HEP-4**: El que miente, descubierto con la carta, devuelve la plata o se escapa: nadie muere por orden de la historia.

### Criterios de aceptación

- Con la semilla que lo hace mentir, la carta es de `{heir}` y los textos no se contradicen en ningún camino.
- Los cuatro finales se alcanzan en un test, con y sin pistas.

---

## 4. La mina que despertó

`the_mine_that_woke`: una aldea o un pueblo a 3 regiones o menos de una mina sin despejar, de nivel 2 a 6. Es de explorar y de decidir qué queda.

Archivos: `src/datos/historias.json`, `src/mapa/mina/MinaFactory.ts`, `src/datos/actores.json`.

### Requisitos

- **MIN-1**: **Pasos**:
  1. *Hablar* con el herrero: la mina cerró de un día para el otro, y los que bajaron no volvieron.
  2. *Encontrar* el libro del capataz (`old_ledger`) en la galería. Cuenta la última semana: cavaron de más y abrieron algo.
  3. *Encontrar* qué es, al fondo: un sello roto. Los mineros muertos no descansan (`haunted_mine` o los zombis de siempre), y con ellos está `{foreman}`, un espectro que todavía habla.
  4. *Elegir* con `{foreman}`: terminar lo que él no pudo (volver a sellarlo, que pide `shape_stone`, un pergamino que se compra o 10 `masonry_wall`), sacar a los muertos (despejar) o dejarlo abierto y llevarse lo que hay detrás.
- **MIN-2**: **Finales**, que cambian la mina (HIS-6):
  - `mine_worked`: despejada y sellada, los mineros vuelven. La mina pasa a `worked`: hay dos vecinos trabajando de día y el herrero vende lingotes un 20 % más baratos y repone el doble. +20.
  - `mine_sealed`: sellada con los muertos adentro. Queda cerrada para siempre, el espectro descansa y da su pico (`foremans_pickaxe`, `CAVAR` 3, el único que no es de acero). +10.
  - `mine_open`: el botín de detrás del sello (`reward` de un nivel más). La mina queda `woken`: no se puede despejar, y la aldea lo sabe. −15.
- **MIN-3**: Se puede hablar con `{foreman}` aunque sea un no muerto: es una persona de la historia, neutral hasta que se elige.

### Criterios de aceptación

- Con `mine_worked`, a la semana hay gente en la mina y los precios del herrero cambiaron; guardar y cargar lo conserva.
- Si el jugador ya había despejado la mina, el paso 3 se cumple solo y el espectro está igual.

---

## 5. La guerra de los dos jefes

`war_of_two_chiefs`: un pueblo de nivel 4 a 7, con una fortaleza goblin y un campamento con capitán a 5 regiones o menos.

Archivos: `src/datos/historias.json`, `src/entidades/historias/papeles.ts`.

### Requisitos

- **GUE-1**: **Pasos**:
  1. *Hablar* con la guardia del pueblo: Rusk Halloway y Skarra Bonegrinder se pelean por el camino, y el pueblo está en el medio. Piden que alguien los oiga.
  2. *Hablar* con uno de los dos (el que se elija primero). Cada uno cuenta su versión, dice dónde es débil el otro y ofrece lo suyo.
  3. *Hablar* con el otro, o volver con lo que se sabe. Optativo.
  4. *Elegir*: matar a uno por encargo del otro, hacer que se maten entre ellos, conseguir una paz, o entregarle los dos al pueblo.
  5. *Matar*, *llevar* o *encontrar*, según lo elegido.
- **GUE-2**: **Finales**:
  - `skarra_rules` y `halloway_rules`: el que gana deja de cobrar peaje al jugador en su territorio (su salvoconducto no vence) y +25 con su facción. Los rivales, como en el 73.
  - `both_fall`: llevarles pruebas falsas a los dos (pide `CUN` 12 o las dos versiones). Los dos lugares quedan con la mitad de la gente y sin jefe. +15 con los aldeanos.
  - `road_peace`: pide 0 o más con las dos facciones. Los caminos a 4 regiones tienen la mitad de los grupos de goblins y bandidos en lo que falta explorar. +10 con los tres.
  - `town_justice`: los dos muertos por el jugador. +30 con los aldeanos y la llave de la ciudad (una cama y un descuento para siempre en ese pueblo).
- **GUE-3**: Un jefe de esta historia es el de siempre: su botín, su vida y su lugar no cambian. Si uno ya estaba muerto, la guerra es con su segundo (un `hobgoblin` o un `bandit_veteran` con nombre).
- **GUE-4**: Ninguno manda gente a atacar el pueblo: la guerra pasa en lo de cada uno.

### Criterios de aceptación

- Los cinco finales se alcanzan en un test, también con uno de los jefes muerto de antes.
- `road_peace` cambia los encuentros de las regiones sin construir y no toca las construidas.

---

## 6. Interfaz

Archivos: `src/vistas/gamescreen/components/VentanaEncargos.tsx`, `src/vistas/gamescreen/components/VentanaHistoria.tsx` (nuevo), `src/vistas/gamescreen/controllers/controlEncargos.ts`, `src/vistas/gamescreen/controllers/conversacion.ts`, `src/vistas/gamescreen/controllers/controlMapa.ts`, `src/vistas/gamescreen/utils/mensajesDeHistorias.ts` (nuevo), `src/vistas/gamescreen/controllers/controlDebug.ts`.

### Requisitos

- **HII-1**: La ventana `Jobs` (`J`) tiene la pestaña `Stories`: el **diario** de la que está en curso (una entrada por paso, con lo que se eligió y las pistas), qué hay que hacer ahora y `Show on map`. Abajo, las terminadas, con su final.
- **HII-2**: Una conversación de historia muestra el texto completo y las opciones numeradas. Una opción que no se puede elegir se ve con el motivo solo si el jugador ya sabe que existe; si no, no aparece.
- **HII-3**: El mapa marca el lugar del paso con `!`, distinto del `*` de los encargos.
- **HII-4**: Quien ofrece una historia saluda distinto (`I've been hoping for someone like you.`) y la conversación tiene `What's troubling you?`.
- **HII-5**: Los textos: cada uno de menos de 400 letras, en inglés, sin contar lo que el jugador siente. Un test los arma con todos los papeles y revisa que no quede un hueco.
- **HII-6**: El menú de debug empieza cualquier historia con papeles válidos y salta de paso.

### Criterios de aceptación

- El diario de una historia terminada se entiende leído entero, meses después.
- Todo se puede elegir con el teclado.

### Fuera de alcance

Historias generadas por texto automático, más de una a la vez, romances, personajes que aparecen a buscar al jugador, voces y retratos, historias que duran toda la partida (es el 76), y un editor.

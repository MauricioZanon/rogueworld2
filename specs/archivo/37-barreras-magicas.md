# Especificación: barreras mágicas

Punto 37 de la hoja de ruta (`hoja-de-ruta.md`), el cuarto de la Fase 6. La magia pasa a ser **una forma más de pasar barreras**. No todo el gating es mágico: la oscuridad ya se pasa con antorchas, faroles, la vista del enano o los hechizos luz y ojos de gato (16, 26, 34); las puertas con llaves, ganzúas, palancas o dando la vuelta (20); el frío con ropa y fuego (31). Esto suma los hechizos de acceso que faltan (respirar bajo el agua, calor interior, romper sello, moldear piedra, y purificar ampliado), las **barreras que solo abre la magia** (sellos y roca viva) y las **barreras naturales con alternativa** (ahogarse bajo el agua, la enfermedad del pantano maldito), y pone las locaciones detrás de ellas: las ruinas antiguas sellan su cámara, la mina tiene una cámara en roca viva, y hay dos locaciones nuevas, las ruinas sumergidas (agua, falta de aire, oscuridad y un sello) y el pantano maldito.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Barreras que solo abre la magia: sellos y roca viva | Hecho | — |
| 2 | Bajo el agua: aguantar la respiración y respirar bajo el agua | Hecho | — |
| 3 | El pantano maldito: una enfermedad que la magia cura y los remedios frenan | Hecho | — |
| 4 | Calor interior, y dónde se aprenden los hechizos nuevos | Hecho | 1, 2, 3 |
| 5 | Las locaciones detrás de las barreras | Hecho | 1 a 4 |
| 6 | Interfaz | Hecho | 1 a 5 |

### Decisiones de diseño (diciembre 2026)

- **Qué barrera tiene alternativa sin magia** (la decisión pendiente de la hoja de ruta):

  | Barrera | Con magia | Sin magia |
  | --- | --- | --- |
  | Oscuridad (ya existía) | luz, ojos de gato | antorcha, farol, la vista del enano |
  | Agua profunda (36) | respirar bajo el agua: se camina por el fondo | nadar (el trait, algunos animales) |
  | Un pasaje inundado, sin aire | respirar bajo el agua | aguantar la respiración: los tramos cortos; la poción de respirar bajo el agua |
  | El frío (31) | calor interior | ropa de abrigo, fuego |
  | Un sello | romper sello (también de un pergamino) | ninguna |
  | La roca viva | moldear piedra | ninguna (una herramienta rara queda para el 38) |
  | El pantano maldito | purificar cura la enfermedad | el tónico amargo la frena; el curandero enseña purificar |

- **Una barrera dice qué le falta**: un terreno intransitable puede tener `paso` **sin condiciones** (`con` es opcional): nadie lo pisa, y el `motivo` lo explica (`A magic seal holds the door shut.`). Mirarlo nombra además los hechizos que lo abren o dejan pasar (`The spell break seal could open it.`), aunque el jugador no los conozca: así sabe qué buscar y que puede volver.
- **Los sellos y la roca viva son terrenos que se transforman**, como las puertas: los abre el `transforma` de un hechizo (romper sello deja la puerta cerrada, o el rastrillo cerrado; moldear piedra deja piso). No se rompen, no se fuerzan, no se cavan, la IA no los atraviesa. No agregan estado: se guardan como cualquier tile modificado.
- **Ahogarse es un peligro del terreno** (36): el pasaje inundado (`agua_sumergida`) le aplica `ahogo`, que se renueva cada turno y daña después de un rato (aguantar la respiración: el tiempo hasta el primer pulso). Al salir del agua se termina solo, a los pocos segundos. Respirar bajo el agua (un efecto) evita el peligro y deja pisar el agua profunda y el pasaje inundado aunque no se sepa nadar.
- **La enfermedad del pantano evoluciona** (19): el barro maldito contagia la fiebre del pantano (6 h, debilita), que se vuelve **podredumbre** (permanente, daña y no deja dormir). Purificar cura las dos; el tónico amargo vuelve la podredumbre a fiebre (frena, no cura). Un peligro es dañino si su efecto, o uno en el que evoluciona, daña: los NPC no entran y el jugador confirma.
- **Confirmar una vez**: entrar a un tile con un peligro dañino pide confirmación solo si el jugador no está ya en un tile con el mismo peligro (cruzar un pasaje inundado no pregunta en cada paso). El fuego pregunta siempre.
- **Las locaciones combinan barreras**: las ruinas antiguas sellan los rastrillos de su cámara (hace falta la magia y la palanca); la mina guarda una cámara en roca viva; las ruinas sumergidas (en los lagos) piden cruzar el agua profunda, un pasaje inundado a oscuras y un sello; el pantano maldito (en los pantanos) esconde su tesoro en el barro que enferma.
- **Guardar y cargar** no agrega estado: los terrenos transformados son diferencias del chunk y los efectos (`ahogo`, `respirar_agua`, la fiebre, la podredumbre, `calor_interior`) ya se guardan. `VERSION_DEL_GUARDADO` no cambia.

### Por qué este orden

1. **Los sellos y la roca viva**: la barrera más simple (un terreno que solo transforma un hechizo) y la regla de que una barrera explique qué falta.
2. **Bajo el agua**: usa los peligros del 36, con un efecto que se renueva.
3. **El pantano**: usa los efectos que evolucionan del 19.
4. **Los hechizos y dónde se aprenden**: lo que abre las barreras de 1 a 3.
5. **Las locaciones**: el contenido que pone todo en el mundo.
6. **Interfaz**: que el jugador sepa qué le falta y lo pueda hacer con el mouse.

---

## 1. Barreras que solo abre la magia: sellos y roca viva

Archivos: `src/datos/esquemas/componentes.ts`, `src/entidades/transitabilidad.ts`, `src/datos/terrenos.json`, `src/datos/hechizos.json`, `src/entidades/magia/barreras.ts` (nuevo), `src/types/types.ts`.

### Requisitos

- **BMS-1**: `paso.con` es opcional (si está, al menos una condición). Un terreno intransitable con `paso` sin `con` no lo pisa nadie: `puedePisar` es falso y el `motivo` explica por qué.
- **BMS-2**: Los terrenos `puerta_sellada` (`sealed door`, `+`, opaca, `A magic seal holds the door shut.`), `rastrillo_sellado` (`sealed portcullis`, `copiaDe: rastrillo_cerrado`, `A magic seal holds the portcullis down.`) y `roca_viva` (`living rock`, opaca, `pisoEquivalente: piso_piedra`, `This rock is too hard for any tool.`): intransitables, con `paso` sin condiciones, sin `abrir`, `romper`, `cerradura`, `recoleccion` ni `desarmar`.
- **BMS-3**: El hechizo `romper_sello` (`break seal`, mente, nivel 1, objetivo `tile`, alcance 1) transforma `puerta_sellada` en `puerta_cerrada` y `rastrillo_sellado` en `rastrillo_cerrado`. El hechizo `moldear_piedra` (`shape stone`, tierra, nivel 2, objetivo `tile`, alcance 1) transforma `roca_viva` y `pared_piedra` en `piso_piedra`.
- **BMS-4**: `hechizosQueAbren(terreno)` (`magia/barreras.ts`): los hechizos cuyo `transforma` cambia ese terreno, en el orden de `hechizos.json`.
- **BMS-5**: La palanca de las ruinas no levanta un rastrillo sellado (su `alterna` es de `rastrillo_cerrado`); con el sello roto, sí.

### Criterios de aceptación

- Un terreno con `paso` sin `con` carga; nadie lo pisa, tampoco con `NADA`.
- Romper sello lanzado sobre una puerta sellada la deja cerrada (y después se abre como siempre); sobre un rastrillo sellado lo deja cerrado. Moldear piedra sobre la roca viva deja piso de piedra.
- Un zombi no rompe una puerta sellada ni la atraviesa (`comoAtravesar` es `null`); un pico no cava la roca viva.
- `hechizosQueAbren(puerta_sellada)` es `[romper_sello]`; `hechizosQueAbren(roca_viva)`, `[moldear_piedra]`.
- Guardar y cargar conserva una puerta cuyo sello se rompió.

---

## 2. Bajo el agua: aguantar la respiración y respirar bajo el agua

Archivos: `src/datos/terrenos.json`, `src/datos/efectos.json`, `src/datos/hechizos.json`, `src/datos/items.json`.

### Requisitos

- **BMA-1**: El efecto `ahogo` (`drowning`, perjudicial, duración 4 s, 8 de daño cada 10 s): aguantar la respiración es el tiempo hasta el primer pulso, que no se reinicia mientras se renueva; al salir del agua vence a los pocos segundos.
- **BMA-2**: El efecto `respirar_agua` (`water breathing`, 10 min).
- **BMA-3**: El terreno `agua_sumergida` (`flooded passage`, `AGUA`, intransitable no opaco, costo 3): `paso` con `NADA` o `respirar_agua` (`You can't swim.`) y el peligro `ahogo`, salvo con `respirar_agua` (`There's no air down there: you'll have to hold your breath.`).
- **BMA-4**: El agua profunda también deja pasar con `respirar_agua` (se camina por el fondo).
- **BMA-5**: El hechizo `respirar_bajo_el_agua` (`water breathing`, vida, propio) aplica `respirar_agua`. La poción `pocion_respirar_agua` (`water-breathing potion`, se bebe) también.

### Criterios de aceptación

- Un nadador en el pasaje inundado recibe el primer daño de `ahogo` a los 10 s de estar bajo el agua, y después cada 10 s; al salir, el efecto se termina sin dañar más y vuelve a aguantar la respiración entero.
- Con `respirar_agua`, un actor que no nada pisa el agua profunda y el pasaje inundado y no se ahoga; sin él ni `NADA`, no los pisa.
- Un nadador muere ahogado si se queda en el pasaje (la causa es `drowning`).
- Un NPC no entra al pasaje inundado (es un peligro dañino); con `respirar_agua`, sí.
- Guardar y cargar conserva al nadador en el pasaje con su `ahogo` y el tiempo que lleva aguantando.

---

## 3. El pantano maldito: una enfermedad que la magia cura y los remedios frenan

Archivos: `src/datos/terrenos.json`, `src/datos/efectos.json`, `src/datos/hechizos.json`, `src/datos/items.json`, `src/entidades/transitabilidad.ts`, `src/entidades/acciones/Usar.ts`.

### Requisitos

- **BMP-1**: Los efectos `fiebre_del_pantano` (`marsh-sick`, perjudicial, 6 h, −1 `CON` y −1 `STR`, `alVencer: podredumbre`) y `podredumbre` (`rotting`, perjudicial, permanente, −2 `CON`, 1 de daño cada 90 s).
- **BMP-2**: El terreno `barro_maldito` (`cursed mire`, `copiaDe: piso_barro`): el peligro `fiebre_del_pantano`, salvo a quien ya tiene la fiebre o la podredumbre (`The cursed mire will make you sick.`).
- **BMP-3**: `esDañino(peligro)`: su efecto, o alguno en el que evoluciona (`alVencer`, sin repetir), tiene daño periódico. El barro maldito es dañino para quien no está enfermo.
- **BMP-4**: Purificar también quita `fiebre_del_pantano` y `podredumbre`.
- **BMP-5**: El tónico amargo (`tonico_amargo`, `bitter tonic`, se bebe): quita la podredumbre y aplica la fiebre del pantano (6 h más antes de volver a pudrirse).
- **BMP-6**: `motivoParaNoUsar`: un item cuyos efectos son todos perjudiciales (un remedio que frena) solo se usa si el objetivo tiene alguno de los efectos que quita o que aplica (`It wouldn't do anything: you aren't rotting or marsh-sick.`). Si aplica alguno que no es perjudicial, se puede usar siempre (como hasta ahora).

### Criterios de aceptación

- Entrar al barro maldito contagia la fiebre; seguir en él no la renueva; a las 6 h la fiebre es podredumbre, que daña y no deja dormir.
- El tónico vuelve la podredumbre a fiebre; sin estar enfermo, no se puede tomar.
- Purificar cura la fiebre y la podredumbre.
- Un NPC sano no entra al barro maldito; el jugador sano lo confirma, y uno ya enfermo no.
- Guardar y cargar conserva la fiebre con el tiempo que le queda.

---

## 4. Calor interior, y dónde se aprenden los hechizos nuevos

Archivos: `src/datos/efectos.json`, `src/datos/hechizos.json`, `src/datos/items.json`, `src/datos/actores.json`, `src/mapa/locaciones/botin.ts`.

### Requisitos

- **BMC-1**: El efecto `calor_interior` (`inner warmth`, 1 h, +10 de `abrigo`) y el hechizo `calor_interior` (`inner warmth`, elementos, propio) que lo aplica.
- **BMC-2**: Un pergamino de cada hechizo nuevo (`pergamino_<id>`).
- **BMC-3**: Los grimorios: el de los elementos enseña también calor interior; el de la mente, romper sello; el de la piedra, moldear piedra. El curandero enseña respirar bajo el agua y vende tónicos amargos; el ermitaño enseña calor interior.
- **BMC-4**: El botín: desde el nivel 2, el pergamino de romper sello, la poción de respirar bajo el agua y el tónico amargo; desde el 3, los pergaminos de respirar bajo el agua y de calor interior; desde el 4, el de moldear piedra.

### Criterios de aceptación

- Calor interior sube 10 °C la sensación térmica durante una hora.
- Todo hechizo nuevo se puede aprender (lo enseña un grimorio, un pergamino o un maestro) y tiene su pergamino.
- El botín de nivel 1 no tiene los pergaminos nuevos; el de nivel 4 puede tener todos.

---

## 5. Las locaciones detrás de las barreras

Archivos: `src/mapa/ruinas/RuinasFactory.ts`, `src/mapa/mina/MinaFactory.ts`, `src/mapa/sumergidas/RuinasSumergidasFactory.ts` (nuevo), `src/mapa/pantano/PantanoMalditoFactory.ts` (nuevo), `src/mapa/locaciones/fabricas.ts`, `src/mapa/locaciones/nombresDeFabricas.ts`, `src/datos/locaciones.json`, `src/mapa/builder/WorldBuilder.ts`.

### Requisitos

- **BML-1**: Las ruinas antiguas: los cuatro rastrillos de la cámara están sellados.
- **BML-2**: La mina: al final de la galería, al este, una cámara de 3 × 3 rodeada de roca viva, con botín de un nivel más.
- **BML-3**: Las ruinas sumergidas (`ruinas_sumergidas`, `sunken ruins`, `S`, en los lagos, desde 10 chunks): en la superficie, una isla de ladrillo con columnas rotas y la escalera; abajo, un cuarto de ladrillo, un pasaje inundado de `16 + 2 × nivel` tiles entre paredes de ladrillo con una bolsa de aire en el medio, y una cámara cerrada por una puerta sellada, con un cofre con botín de un nivel más y `nivel` zombis.
- **BML-4**: El pantano maldito (`pantano_maldito`, `cursed mire`, `X`, en los pantanos, desde 8 chunks): el barro maldito en un círculo de radio 8, un sarcófago con botín de un nivel más en el centro, los huesos de un explorador con un tónico amargo cerca del borde y `nivel` zombis alrededor, fuera del barro.
- **BML-5**: El muestrario del claro tiene los terrenos nuevos, en una segunda fila.

### Criterios de aceptación

- En las ruinas, la palanca no abre la cámara; con los sellos rotos, sí.
- En la mina, la cámara de la roca viva no se alcanza ni despejando el derrumbe; moldeando la roca, sí.
- En las ruinas sumergidas, a la cámara no se llega sin cruzar el pasaje inundado y romper el sello; a la isla no se llega sin pisar el agua profunda.
- En el pantano maldito, el sarcófago está en el barro maldito y los zombis, fuera.
- Las dos locaciones nuevas cumplen lo de toda fábrica: la superficie cambia a 15 tiles o menos, cada actor en un tile transitable, las escaleras bajan a una subida.
- El jugador ve, desde donde empieza, un tile de cada terreno.

---

## 6. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirTile.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/vistas/gamescreen/controllers/accionesDelJugador.ts`, `src/vistas/gamescreen/controllers/menuContextual.ts`.

### Requisitos

- **BMI-1**: `pistasDeMagia(actor, terreno)` (`magia/barreras.ts`): para un terreno con `paso` que el actor no pisa, los hechizos que lo abren (`The spell break seal could open it.`) y los que aplican un efecto de su `paso.con` (`The spell water breathing would get you through.`); para un peligro que el actor sufriría, los que aplican un efecto de su `salvo` (`The spell water breathing would protect you.`). Varios hechizos se unen con `or`. `describirTile` las agrega después del motivo y del aviso.
- **BMI-2**: La acción `lanzarSobre` de `accionesPosibles`: en un tile cuyo terreno transforma un hechizo que el actor tiene disponible (conocido o de un pergamino; el primero), `Cast break seal (55%)`, con el motivo de `motivoParaLanzar` si no se puede. Nunca es la acción por defecto; consume el turno; cuenta para el comando interactuar.
- **BMI-3**: Entrar a un tile con un peligro dañino no pide confirmación si el jugador ya está en un tile con el mismo peligro (el mismo efecto). El fuego pregunta siempre.

### Criterios de aceptación

- Mirar una puerta sellada dice `Sealed door`, `A magic seal holds the door shut.` y `The spell break seal could open it.`; el agua profunda, para quien no nada, `The spell water breathing would get you through.`; el pasaje inundado, `The spell water breathing would protect you.`.
- Con el pergamino de romper sello, el menú contextual de una puerta sellada de al lado ofrece `Cast break seal (N%)`; elegirlo rompe el sello si sale bien. Sin el hechizo, no la ofrece.
- El primer paso al pasaje inundado pide confirmación; el segundo, no.

---

## Fuera de alcance

- Herramientas raras que cavan la roca viva y anillos o amuletos que dan respirar bajo el agua o calor interior (38).
- Que las luces se apaguen bajo el agua, bucear con items pesados y que los items se hundan.
- Volver a sellar, sellos que piden una llave mágica, barreras de energía y teletransporte.
- Que la IA lance hechizos para pasar barreras (38) o se cure la enfermedad del pantano.
- Contagio entre actores y zonas malditas que se extienden.

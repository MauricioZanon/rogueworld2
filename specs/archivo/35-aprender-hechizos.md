# Especificación: aprender hechizos y escuelas

Punto 35 de la hoja de ruta (`hoja-de-ruta.md`), el segundo de la Fase 6. Con el punto 34 la magia existe, pero solo se lanza leyendo pergaminos, que se gastan. Con esto el personaje **conoce hechizos** y los lanza de memoria, sin pergamino, sin leer y sin luz; los **aprende** con el mecanismo de las recetas (punto 22): leyendo **grimorios**, **estudiando** un pergamino (que se deshace), pagándole a un **maestro** (el curandero de la aldea y un ermitaño) y meditando en un **santuario**, que enseña un hechizo que no se aprende en ningún otro lugar. El trasfondo nuevo, el **aprendiz**, empieza sabiendo dos. Las escuelas, que ya eran skills que suben al lanzar, ahora piden nivel para aprender los hechizos difíciles y suben la **potencia** de los que se lanzan.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Conocer hechizos y lanzarlos de memoria | Hecho | — |
| 2 | Leer: grimorios y estudiar pergaminos | Hecho | 1 |
| 3 | Maestros de hechizos | Hecho | 1 |
| 4 | Santuarios | Hecho | 1 |
| 5 | Contenido | Hecho | 2, 3, 4 |
| 6 | Interfaz | Hecho | 1 a 5 |

### Decisiones de diseño (diciembre 2026)

- **Qué conoce un actor** se deduce, como las recetas, de dos fuentes: los `hechizos` de su trasfondo (datos, no se guardan) y los que aprendió (`hechizosAprendidos`, estado de la instancia, en orden: lo único que se guarda). No hay hechizos iniciales en las definiciones (los NPC que lanzan son el punto 38) ni se aprenden con la práctica: la práctica de una escuela sube su nivel, y el nivel es lo que piden los hechizos difíciles.
- **Un hechizo conocido se lanza de memoria**: sin pergamino, sin saber leer y a oscuras; cuesta el maná y tiene la misma chance y el mismo contragolpe. Si el actor lo conoce y además lleva el pergamino, lo lanza de memoria y conserva el pergamino.
- **El nivel para aprender** (`nivel` en el hechizo, opcional: el nivel de su escuela) se pide en toda forma de aprenderlo (grimorio, pergamino, maestro, santuario), no para lanzarlo desde un pergamino. Así un pergamino de un hechizo difícil sirve antes de poder aprenderlo, y la práctica (lanzar pergaminos) y las lecciones de los maestros abren los hechizos más fuertes.
- **La escuela sube la potencia**: el daño y la curación de un hechizo que sale bien se multiplican por `1 + 0,1 × nivel de la escuela` (redondeado). El contragolpe y los efectos no cambian.
- **Leer enseña hechizos**: un grimorio es un item con `lecturaComp.hechizos` (puede tener también recetas). Se lee con la actividad `leer` de siempre (pide saber leer y luz), no se gasta y enseña los hechizos que el lector puede aprender (los demás, cuando tenga el nivel).
- **Estudiar un pergamino** (la misma actividad `leer` sobre un pergamino) enseña su hechizo y lo deshace al terminar: el jugador elige entre lanzarlo una vez o aprenderlo para siempre. Tarda 20 minutos más uno por punto de dificultad (dividido por el `aprendizaje`).
- **Los maestros enseñan hechizos** como recetas: en el acto, un turno, por `20 + 2 × dificultad + 15 × nivel` monedas. El curandero de la aldea enseña los de vida; el ermitaño, que ahora vive en la ermita, algunos de elementos, mente y tierra. Los dos enseñan también su escuela (lecciones de skill, como hasta ahora).
- **Los santuarios** son features (`santuario`: los hechizos que enseñan), uno por escuela. Meditar en uno (la actividad `meditar`, desde su tile o uno de al lado, una hora dividida por el `aprendizaje`) enseña su hechizo; no pide leer ni luz, y el santuario no se gasta. Cada santuario enseña un hechizo nuevo que no tiene pergamino, grimorio ni maestro: hay que encontrarlo. Están en un **círculo de piedras** (una locación nueva) y en la cámara de las **ruinas antiguas** (en lugar del altar).
- **La IA no aprende ni lanza** (punto 38). El ermitaño es un aldeano más: como la ermita se construye cuando el jugador se acerca, `actualizarCercania` duerme después de poblar a los actores que quedaron lejos (una locación recién construida fuera de la zona activa no se simula).
- **Guardar y cargar conserva** los hechizos aprendidos y la lectura o la meditación en curso; los campos nuevos son opcionales: `VERSION_DEL_GUARDADO` no cambia.

### Por qué este orden

1. **Conocer y lanzar de memoria**: lo que todas las formas de aprender alimentan.
2. **Leer**: reusa la actividad del punto 22.
3. **Maestros**: reusan las lecciones del punto 32.
4. **Santuarios**: la única forma nueva.
5. **Contenido**: los hechizos nuevos, los grimorios, los santuarios y dónde están, los maestros y el trasfondo.
6. **Interfaz**: la barra y la ventana con los conocidos, el inventario, las lecciones, los santuarios, el personaje y la consola.

---

## 1. Conocer hechizos y lanzarlos de memoria

Archivos: `src/datos/esquemas/hechizos.ts`, `src/datos/esquemas/trasfondos.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/magia/conocimiento.ts` (nuevo), `src/entidades/magia/hechizos.ts`, `src/entidades/magia/pergaminos.ts`, `src/entidades/acciones/Lanzar.ts`, `src/entidades/Actor.ts`, `src/entidades/Entidad.ts`, `src/entidades/serializacion.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **CONH-1**: Un hechizo puede tener `nivel` (entero de 1 a `NIVEL_MAXIMO_DE_SKILL`): el nivel de su escuela que hace falta para aprenderlo. Un trasfondo puede tener `hechizos` (ids, sin repetir), validados al cargar (`trasfondos.json: aprendiz: hechizos.0: no existe el hechizo: luzz`).
- **CONH-2**: `conoceHechizo(actor, id)`: está en los `hechizos` de su trasfondo o en sus `hechizosAprendidos`. `hechizosConocidos(actor)`: los del trasfondo y después los aprendidos, en ese orden, sin repetir.
- **CONH-3**: `motivoParaAprenderHechizo(actor, hechizo)`: `You already know it.` si lo conoce; `You need elements 2 to learn fireball.` si su nivel de la escuela es menor que `nivel`; si no, `undefined`.
- **CONH-4**: `aprenderHechizos(actor, ids, origen?)` (`origen`: `{ libro?, maestro?, santuario? }`, el item, el actor o el id de la feature): agrega a `hechizosAprendidos`, en ese orden, los que puede aprender (CONH-3), emite `aprenderHechizos` (`actor`, `hechizos`: los nuevos, y el origen) si hay alguno y devuelve los nuevos. Lanza `Hechizo desconocido: <id>` con un id que no existe.
- **CONH-5**: `ComoLanzar` sin pergamino es lanzar de memoria: `motivoParaLanzar` devuelve `You don't know that spell.` si no lo conoce, y no pide saber leer ni luz. Con pergamino, como antes. `comoLanzar(actor, id)`: de memoria si lo conoce; si no, con la primera pila de sus pergaminos.
- **CONH-6**: `hechizosDisponibles(actor)`: primero los conocidos (en el orden de CONH-2, `conocido: true`, con los pergaminos que lleve de ese hechizo en `cantidad`, 0 si ninguno, y sin `pergamino`) y después los de sus pergaminos que no conoce (en el orden del inventario, con la primera pila). Ya no se corta en 9: la barra toma los primeros `MAXIMO_EN_LA_BARRA`.
- **CONH-7**: `potenciaDe(actor, hechizo)`: `1 + POTENCIA_POR_NIVEL (0,1) × nivel de la escuela`. Al salir bien, el daño de cada actor alcanzado es `round(tirada × potencia)` y la curación, `round(curacion × potencia)`.
- **CONH-8**: `serializar` guarda `hechizosAprendidos` si tiene alguno; `deserializar` los restaura y lanza un error que nombra el hechizo si ya no existe.

### Criterios de aceptación

- Un trasfondo con un hechizo que no existe no carga, y el error nombra el archivo, el id y el campo.
- El aprendiz conoce luz y chispa; el vagabundo, ninguno. `aprenderHechizos` le enseña uno y emite el evento una vez; volver a enseñárselo no emite nada; uno con `nivel` 2 sin la escuela no se aprende y `motivoParaAprenderHechizo` lo dice.
- Un hechizo conocido se lanza sin pergamino, sin saber leer y a oscuras; uno desconocido sin pergamino, no (`You don't know that spell.`). Conocerlo y llevar el pergamino lo lanza de memoria y el pergamino queda.
- `hechizosDisponibles` da los conocidos primero y después los pergaminos de los que no conoce.
- Con la escuela en 2, el dardo de fuego con una tirada de 5 hace 6 de daño; curar heridas cura 10.
- Guardar y cargar conserva los hechizos aprendidos; uno que ya no existe da un error que lo nombra.

---

## 2. Leer: grimorios y estudiar pergaminos

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/lectura.ts`, `src/entidades/actividades/leer.ts`.

### Requisitos

- **LEH-1**: `lecturaComp` tiene `recetas` y `hechizos` opcionales (ids sin repetir), al menos uno de los dos. Los hechizos se validan al cargar (`items.json: grimorio_elementos: lecturaComp.hechizos.1: no existe el hechizo: ...`).
- **LEH-2**: Un pergamino también se lee: estudiarlo enseña su hechizo. `hechizosPorAprender(actor, item)`: los hechizos del grimorio o del pergamino que el actor puede aprender ahora (CONH-3).
- **LEH-3**: `motivoParaNoLeer(actor, item)`, en este orden: sin `lecturaComp` ni `pergaminoComp`, `There's nothing to learn from it.`; si pide leer y no sabe, `You can't read.`; si no hay ninguna receta ni ningún hechizo por aprender: si algún hechizo no lo conoce pero le falta el nivel, el motivo de CONH-3 del primero; si no, `You already know everything in it.`; a oscuras, `It's too dark to read.`.
- **LEH-4**: `duracionDeLectura`: el `tiempo` del `lecturaComp` o, de un pergamino, `TIEMPO_DE_ESTUDIO` (20 min) más `TIEMPO_DE_ESTUDIO_POR_DIFICULTAD` (1 min) por punto de dificultad; en los dos casos, × 100 / `aprendizaje`.
- **LEH-5**: Al terminar, la actividad `leer` enseña las recetas y los hechizos (`aprenderHechizos` con el `libro`) y, si es un pergamino, gasta una unidad. Sus nombres, para un pergamino: `study the scroll of light` y `Studying the scroll of light`.

### Criterios de aceptación

- Con el grimorio de los elementos, luz y sin práctica, leerlo enseña luz, chispa y dardo de fuego, no la ráfaga de escarcha (nivel 1), y el grimorio queda. Releerlo dice `You need elements 1 to learn frost blast.`; con la escuela en 1, la enseña.
- Estudiar un pergamino de luz dura 20 minutos con `INT` 10, enseña luz y gasta el pergamino (de una pila de 2 queda 1); si ya conoce luz, `You already know everything in it.`
- A oscuras o sin saber leer, no se puede.
- Guardar y cargar con el estudio de un pergamino a la mitad y retomarlo da lo mismo que no haber guardado.

---

## 3. Maestros de hechizos

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/maestros.ts`, `src/entidades/acciones/Ensenar.ts`, `src/entidades/acciones/Acciones.ts`.

### Requisitos

- **MAEH-1**: `maestro` acepta `hechizos` (ids sin repetir, validados al cargar); un maestro enseña al menos recetas, skills o hechizos.
- **MAEH-2**: `leccionesDe` agrega, después de las skills, una lección `{ tipo: 'hechizo', hechizo, precio, motivo? }` por hechizo: `precioDeHechizo` = `20 + 2 × dificultad + 15 × nivel`; el motivo es el de CONH-3, el general o el de las monedas.
- **MAEH-3**: `Acciones.aprenderHechizo(alumno, maestro, id)`: paga y lo aprende (`aprenderHechizos` con el `maestro`); consume el turno. Con motivo, `false` sin hacer nada.

### Criterios de aceptación

- El curandero enseña curar heridas a 40 monedas; comprarla la enseña, pasa las monedas y emite `aprenderHechizos` con el maestro; volver a pedirla dice `You already know it.`
- Sin monedas suficientes o sin el nivel de la escuela, no se puede y dice por qué.

---

## 4. Santuarios

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/magia/santuarios.ts` (nuevo), `src/entidades/actividades/meditar.ts` (nuevo), `src/entidades/actividades/Actividades.ts`, `src/entidades/acciones/accionesPosibles.ts`.

### Requisitos

- **SAN-1**: Una feature puede tener `santuario` (`{ hechizos }`: ids sin repetir, al menos uno, validados al cargar).
- **SAN-2**: `motivoParaMeditar(actor, tile)`, en este orden: sin santuario, `There's no shrine there.`; lejos (ni el tile propio ni uno de al lado), `You need to be next to the shrine.`; nada por aprender: el motivo de CONH-3 del primero que no conoce o, si los conoce todos, `The shrine has nothing more to teach you.`. No pide leer ni luz.
- **SAN-3**: La actividad `meditar` (`origen`: el tile del santuario; `recurso`: el id de la feature) dura `TIEMPO_EN_EL_SANTUARIO` (1 h) × 100 / `aprendizaje`; se pausa con el motivo de SAN-2 o, si el tile ya no tiene esa feature, `The shrine is gone.`; al terminar enseña los hechizos (`aprenderHechizos` con el `santuario`). Sus nombres: `meditate at the shrine of flame` y `Meditating at the shrine of flame`. Es `silenciosaAlTerminar`.
- **SAN-4**: En `accionesPosibles`, `meditar` (`Meditate at the shrine of flame`, con su motivo) en un santuario del tile propio o de al lado; no consume el turno y nunca es la acción por defecto.

### Criterios de aceptación

- Junto al santuario de las llamas con elementos 2, meditar dura una hora con `INT` 10 y enseña la bola de fuego; con elementos 1, no se puede (`You need elements 2 to learn fireball.`); a dos tiles, tampoco.
- Ya aprendido, `The shrine has nothing more to teach you.`
- `accionesPosibles` ofrece meditar en el santuario de al lado y no es la acción por defecto.

---

## 5. Contenido

Archivos: `src/datos/hechizos.json`, `src/datos/items.json`, `src/datos/features.json`, `src/datos/actores.json`, `src/datos/trasfondos.json`, `src/datos/locaciones.json`, `src/mapa/locaciones/nombresDeFabricas.ts`, `src/mapa/locaciones/fabricas.ts`, `src/mapa/circulo/CirculoFactory.ts` (nuevo), `src/mapa/ruinas/RuinasFactory.ts`, `src/mapa/torre/TorreFactory.ts`, `src/mapa/ermita/ErmitaFactory.ts`, `src/mapa/locaciones/botin.ts`.

### Requisitos

- **CNH-1**: Nivel para aprender: ráfaga de escarcha y temblor, 1. Cinco hechizos nuevos, sin pergamino, cada uno en su santuario:

  | escuela | hechizo | objetivo | costo | dificultad | nivel | hace | contragolpe |
  |---|---|---|---|---|---|---|---|
  | elementos | `bola_de_fuego` (fireball) | área 2, 7 | 12 | 40 | 2 | 5–10 de daño, prende fuego | 3–6 y `quemado` |
  | vida | `renovacion` (renewal) | propio | 8 | 25 | 1 | cura 12, `regeneracion`, quita `sangrado` y `herida` | `aturdido` |
  | mente | `onda_mental` (mind blast) | área 1, 6 | 8 | 30 | 1 | 1–3 de daño y `aturdido` | `aturdido` |
  | tierra | `terremoto` (earthquake) | área 2, 6 | 12 | 40 | 2 | 3–7 de daño y `aturdido` | 3–6 de daño |
  | sombra | `plaga` (blight) | área 1, 6 | 9 | 30 | 1 | `veneno` y `debilitado` | `veneno` |

- **CNH-2**: Los santuarios (plantilla `santuario`, `Ω`, no bloquean el paso ni la vista): `santuario_elementos` (shrine of flame), `santuario_vida` (shrine of life), `santuario_mente` (shrine of thought), `santuario_tierra` (shrine of stone) y `santuario_sombra` (shrine of shadow), cada uno con su hechizo de CNH-1.
- **CNH-3**: Los grimorios (libros: piden leer; 2 h): `grimorio_elementos` (tome of the elements: luz, chispa, dardo de fuego, ráfaga de escarcha), `grimorio_mente` (book of the mind: ojos de gato, aturdir), `grimorio_tierra` (book of stone: piel de piedra, moldear la tierra, temblor) y `grimorio_sombra` (black grimoire: debilitar, toque marchito).
- **CNH-4**: Dónde: el **círculo de piedras** (`circulo_de_piedras`, `O`, fábrica `circulo`: ocho piedras en un anillo de radio 4 alrededor de un santuario de una escuela al azar; peso 1, a 6 chunks o más —más cerca del inicio solo hay granjas y ermitas—, en todo bioma menos el lago), la cámara de las **ruinas** (un santuario al azar en lugar del altar), la cámara de la **torre** (un grimorio al azar junto al cofre) y el **botín** desde el nivel 3 (los grimorios).
- **CNH-5**: El **curandero** enseña curar heridas y purificar y la escuela de vida hasta 2. El **ermitaño** (`ermitano`, hermit, de la facción `aldeanos`, con la rutina entre la cama y el altar de la ermita, que ahora vive ahí) enseña luz, ojos de gato, aturdir, piel de piedra y moldear la tierra, y mente y tierra hasta 2; vende algunos pergaminos.
- **CNH-6**: El trasfondo **aprendiz** (`aprendiz`, apprentice): conoce luz y chispa, empieza con elementos 1 y lleva dos pergaminos de dardo de fuego.

### Criterios de aceptación

- Toda escuela tiene un santuario con un hechizo que no enseña ningún pergamino, grimorio ni maestro.
- Todo hechizo se puede aprender: lo enseña un grimorio, un pergamino, un maestro o un santuario.
- El círculo de piedras tiene un santuario en el centro; la cámara de las ruinas, un santuario; la de la torre, un grimorio; la ermita, el ermitaño.

---

## 6. Interfaz

Archivos: `src/vistas/gamescreen/controllers/lanzar.ts`, `components/BarraDeHechizos.tsx`, `components/VentanaHechizos.tsx`, `controllers/controlInventario.ts`, `components/VentanaInventario.tsx`, `controllers/conversacion.ts`, `controllers/menuContextual.ts`, `utils/describirHechizo.ts`, `utils/describirItem.ts`, `utils/describirTile.ts`, `utils/describirPersonaje.ts`, `utils/describirTrasfondo.ts`, `utils/mensajesDeAprendizaje.ts`, `store/store.ts`.

### Requisitos

- **APHI-1**: La barra de hechizos muestra los primeros 9 de `hechizosDisponibles`: un conocido sin el `×N` (`1 Light · 3 mp`); la ventana `Cast a spell`, todos (letras de la `a` en adelante, teclas solo los 9 primeros), los conocidos en el grupo `Known` y los pergaminos en `Scrolls`. `SIN_HECHIZOS`: `You have no spells to cast. Learn them from books, teachers and shrines, or find spell scrolls.`.
- **APHI-2**: `describirHechizo` muestra el daño y la curación con la potencia del lanzador (`Damage 5–11 (+20% from elements 2).`), el nivel para aprenderlo (`To learn it: elements 2.`) y, si se lanza de memoria, no dice que el pergamino se deshace.
- **APHI-3**: En el inventario, un pergamino tiene la acción `Study` (con el motivo de la actividad `leer`; las teclas de usar son de `Cast`); un grimorio, `Read`, como los libros. `describirItem` de un grimorio dice `Teaches spells: light (known), frost blast (needs elements 1).`; de un pergamino, `Study it to learn the spell for good: it takes 25 min and the scroll crumbles.` o `You know this spell: casting it from memory keeps the scroll.`
- **APHI-4**: Las lecciones de un maestro tienen el grupo `Spells` (`Spell: mend wounds (40 c)`, con el detalle del hechizo); elegir una la aprende en el acto (un turno, la ventana sigue abierta).
- **APHI-5**: `describirTile` de un santuario dice qué enseña (`It teaches fireball (needs elements 2).`, `(known)`); el menú contextual ofrece `Meditate at the shrine of flame` y el comando interactuar lo cuenta como algo para hacer.
- **APHI-6**: La pantalla del personaje tiene el grupo `Spells` (los conocidos, con su descripción al lado); `describirTrasfondo` dice `Spells: light, kindle.`
- **APHI-7**: La consola: `You learn the spell light.`, `You learn the spells light, kindle and fire dart.`; de un pergamino, además `The scroll crumbles to dust.`; de un maestro, `The healer teaches you the spell mend wounds.`; de un santuario, `At the shrine of flame, you come to understand the spell fireball.`

### Criterios de aceptación

- Con luz aprendida y sin pergaminos, la barra muestra `Light` sin `×` y `1` lo lanza; la ventana lo pone en `Known`.
- El inventario ofrece `Study` en un pergamino y lo empieza a estudiar; `describirItem` de un grimorio marca lo conocido y lo que pide nivel.
- Las lecciones del curandero listan sus hechizos con el precio; aprender uno escribe en la consola `The healer teaches you the spell mend wounds.`
- El menú contextual de un santuario de al lado ofrece meditar.
- La pantalla del personaje lista los hechizos conocidos.

### Fuera de alcance

Hechizos que se aprenden con la práctica; olvidar hechizos o un límite de hechizos conocidos; que la escuela cambie el alcance, el costo o la duración de los efectos; maestros de hechizos en torres habitadas; NPC que lanzan hechizos y enseñan lanzando (38); barreras mágicas y sellos (36, 37); crear pergaminos y grimorios; que los santuarios pidan ofrendas o se agoten; la IA que aprende.

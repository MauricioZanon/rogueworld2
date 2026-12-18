# Especificación: aprender recetas

Punto 22 de la hoja de ruta (`hoja-de-ruta.md`). Hasta ahora el jugador conocía todas las recetas (`archivo/21-recetas-y-crafteo.md`). Con esto, el personaje **conoce un conjunto de recetas** y aprende otras de dos formas: **leyendo** libros y patrones (una actividad larga, con luz; los libros piden saber leer) y **practicando** una skill de crafteo (al llegar a un nivel, se le ocurre una receta nueva). Aprender de un maestro espera a las aldeas (32), y el mismo mecanismo sirve después para los hechizos (35).

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: recetas iniciales, práctica y lectura | Hecho | — |
| 2 | Conocer y aprender | Hecho | 1 |
| 3 | Leer | Hecho | 2 |
| 4 | Contenido | Hecho | 1 |
| 5 | Interfaz | Hecho | 2, 3 |

### Decisiones de diseño (diciembre 2026)

- **Qué conoce un actor** se deduce de tres fuentes: las recetas iniciales de su definición (`recetasIniciales`: el jugador, las básicas), las que aprendió (`recetasAprendidas`, estado de la instancia, lo único que se guarda) y las que se aprenden con la práctica de una skill que ya alcanzó (`conPractica` en la receta). Así un cambio en los datos (una receta inicial nueva, otro nivel de práctica) vale también para las partidas guardadas, y las recetas no se olvidan.
- **Practicar enseña**: una receta con `conPractica: N` se conoce al llegar al nivel N de su skill. El nivel mínimo para hacerla (`nivel`) sigue aparte: no puede ser mayor que `conPractica` (se aprendería sin poder hacerla), pero un libro puede enseñarla antes de tener el nivel. Al subir de nivel se avisa qué recetas se aprendieron.
- **Leer enseña**: un item con `lecturaComp` (un libro, un patrón) enseña sus recetas. Leerlo es una actividad (`leer`) que dura su `tiempo` dividido por el stat `aprendizaje` (la `INT` ya lo sube: leer y practicar son aprender) y, al terminar, enseña todas las recetas del item que no conocía. El item no se gasta: se puede prestar, vender o dejar. Se lee desde el inventario.
- **Saber leer** es el flag `LEE` (el jugador). Un libro lo pide; un patrón (`soloDibujos`) no. Los traits (27) lo convertirán en un rasgo del personaje (analfabeto).
- **Leer pide luz**: el tile del lector tiene que estar iluminado (`estaIluminado`: la luz natural, una fogata o la antorcha que lleva). A oscuras, `It's too dark to read.`, y si se hace de noche, la lectura se pausa.
- **Para craftear hay que conocer la receta**: el motivo es `You don't know how to make that.`. La pantalla de crafteo muestra solo las que conoce.
- **El mecanismo, para los hechizos**: `lecturaComp` enseña recetas; con los hechizos (35) enseñará también hechizos (`lecturaComp.hechizos`), con la misma actividad, el mismo `LEE` y la misma luz.
- **La IA no lee ni aprende** (los NPC no craftean). Los demás actores pueden tener `recetasIniciales`, pero hoy no las usan.
- **Guardar y cargar conserva** las recetas aprendidas (leyendo o de cualquier otra fuente) y la lectura en curso o pausada, con su progreso.

### Por qué este orden

1. **Los datos**: lo que dice qué se conoce y cómo se aprende, validado al cargar.
2. **Conocer y aprender**: la lógica, la práctica, el crafteo que lo pide y el guardado.
3. **Leer**: la actividad.
4. **El contenido**: qué sabe el jugador al empezar y dónde están los libros.
5. **La interfaz**: la pantalla de crafteo, el inventario, la descripción, la consola y el personaje.

---

## 1. Datos: recetas iniciales, práctica y lectura

Archivos: `src/datos/esquemas/definiciones.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/recetas.ts`, `src/datos/cargarRecetas.ts`, `src/datos/cargarDefiniciones.ts`, `src/types/types.ts`.

### Requisitos

- **APD-1**: Un actor puede tener `recetasIniciales` (ids de recetas, sin repetir): las que conoce desde que se crea.
- **APD-2**: Una receta puede tener `conPractica` (entero ≥ 1): se conoce al llegar a ese nivel de su skill. Pide `skill` y no puede ser menor que `nivel`.
- **APD-3**: Un item puede tener `lecturaComp`: `recetas` (ids, al menos uno, sin repetir), `tiempo` (segundos de juego, > 0) y `soloDibujos` (opcional, `true`: se entiende sin saber leer). Un item no tiene `lecturaComp` y `usoComp` a la vez (los dos se eligen con la tecla de usar).
- **APD-4**: Al cargar, los ids de `recetasIniciales` y de `lecturaComp.recetas` tienen que ser recetas, con el archivo, el id y el campo en el error (`actores.json: jugador: recetasIniciales.2: no existe la receta: sopa`).
- **APD-5**: El flag `LEE`: el actor sabe leer.

### Criterios de aceptación

- Los datos cargan. Un actor con una receta inicial que no existe, un item que enseña una receta que no existe, una receta con `conPractica` sin `skill` o menor que su `nivel`, y un item con `lecturaComp` y `usoComp` no cargan, y el error nombra el archivo, la definición o receta y el campo.

---

## 2. Conocer y aprender

Archivos: `src/entidades/crafteo/conocimiento.ts` (nuevo), `src/entidades/skills/Skills.ts`, `src/entidades/crafteo/crafteo.ts`, `src/entidades/Actor.ts`, `src/entidades/serializacion.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **CON-1**: `conoceReceta(actor, receta)`: si está en sus `recetasIniciales`, en sus `recetasAprendidas` o, con `conPractica`, si su nivel de la skill llega a él. `recetasConocidas(actor)`: las que conoce, en el orden de los datos.
- **CON-2**: `aprenderRecetas(actor, ids, libro?)`: agrega a `recetasAprendidas` las que no conocía, en ese orden, emite `aprenderRecetas` (`actor`, `recetas`: las nuevas, y `libro` si las aprendió leyendo) si hay alguna y devuelve las nuevas.
- **CON-3**: Cuando `Skills.practicar` sube una skill, emite (después de `skillSubio`) `aprenderRecetas` con `skill` y las recetas de esa skill con `conPractica` entre el nivel anterior (excluido) y el nuevo (incluido) que no conocía por otra fuente. No las agrega a `recetasAprendidas`: se deducen del nivel.
- **CON-4**: `motivoParaNoCraftear` devuelve `You don't know how to make that.` si el actor no conoce la receta, antes que lo que falte; la actividad `craftear` también (al empezar, al retomar y en cada paso).
- **CON-5**: `serializar` guarda `recetasAprendidas` si tiene alguna; `deserializar` las restaura y lanza un error que nombra la receta si ya no existe.

### Criterios de aceptación

- El jugador recién creado conoce sus recetas iniciales y no las demás; `aprenderRecetas` le enseña una y emite el evento una vez; volver a enseñársela no emite nada.
- Con `carpinteria` en 0, el jugador no conoce las flechas; practicar hasta el nivel 1 se las enseña y emite `aprenderRecetas` con `skill`; el arco (`conPractica` 2) todavía no.
- Craftear una receta que no conoce, aunque tenga todo, dice `You don't know how to make that.`; empezar la actividad tampoco se puede.
- Guardar y cargar conserva las recetas aprendidas.

---

## 3. Leer

Archivos: `src/entidades/lectura.ts`, `src/entidades/actividades/leer.ts` (nuevos), `src/entidades/actividades/Actividades.ts`.

### Requisitos

- **LEE-1**: `motivoParaNoLeer(actor, item)`, en este orden: sin `lecturaComp`, `There's nothing to learn from it.`; si pide leer y el actor no tiene `LEE`, `You can't read.`; si ya conoce todas sus recetas, `You already know everything in it.`; si su tile no está iluminado, `It's too dark to read.`.
- **LEE-2**: `duracionDeLectura(actor, item)`: `tiempo × 100 / aprendizaje`, en ms.
- **LEE-3**: La actividad `leer` (`Actividades.empezar(actor, 'leer', { item, recurso })`: el `idInstancia` del item, que tiene que estar en el inventario, y el id de su definición, para nombrarla): dura lo de LEE-2, su motivo para empezar, retomar o seguir es `You aren't carrying it.` o el de LEE-1, y en cada paso se pausa con él (se hizo de noche, soltó el libro). Sus nombres: `read the fletcher's handbook` y `Reading the fletcher's handbook`. Al terminar enseña las recetas del item (`aprenderRecetas` con el `libro`). Es `silenciosaAlTerminar` (avisa lo aprendido).

### Criterios de aceptación

- Con el manual del flechero en el inventario y luz, leer dura su `tiempo` (con `INT` 10); con `INT` 14, menos. Al terminar, el jugador conoce las flechas y el arco, el libro sigue en el inventario y se emitió `aprenderRecetas` con el libro.
- A oscuras, no se puede empezar (`It's too dark to read.`); si se apaga la luz a mitad, se pausa con ese motivo, y retomarla con luz sigue con el progreso.
- Un actor sin `LEE` no puede leer un libro, pero sí estudiar el patrón de la armadura de cuero.
- Si ya conoce todo lo que enseña, `You already know everything in it.`.
- Guardar y cargar con una lectura pausada a la mitad y retomarla da lo mismo que no haber guardado.

---

## 4. Contenido

Archivos: `src/datos/actores.json`, `src/datos/recetas.json`, `src/datos/items.json`, `src/mapa/dungeon/DungeonFactory.ts`, `src/mapa/cementerio/CementerioFactory.ts`, `src/mapa/cueva/CuevaFactory.ts`.

### Requisitos

- **APC-1**: El jugador sabe leer (`LEE`) y conoce el cuchillo y el hacha de piedra, la antorcha, la fogata, la carne asada y la venda.
- **APC-2**: Se aprenden con la práctica las flechas (`carpinteria` 1), el arco corto (`carpinteria` 2) y la armadura de cuero (`sastreria` 1). La cataplasma de milenrama, solo leyendo.
- **APC-3**: Items: el manual del flechero (`fletcher's handbook`, un libro: flechas y arco corto, 1 h), el herbario (`herbal`, un libro: la cataplasma, 30 min) y el patrón de la armadura de cuero (`leather armor pattern`, solo dibujos: la armadura de cuero, 20 min).
- **APC-4**: Dónde están, sin usar el `RNG`: el manual, en la habitación del dungeon más alejada de la entrada (por el árbol de puertas; a igual distancia, la última), en su piso libre más cercano al centro; el herbario, sobre el altar del osario de la cripta, con la espada; el patrón, detrás del derrumbe de la cueva, con la pata de cabra.

### Criterios de aceptación

- Toda receta se puede aprender: es inicial del jugador, tiene `conPractica` o la enseña un item.
- En el mundo inicial, el manual está en el dungeon, el herbario sobre el altar y el patrón junto a la pata de cabra.

---

## 5. Interfaz

Archivos: `src/vistas/gamescreen/controllers/controlCrafteo.ts`, `components/VentanaCrafteo.tsx`, `controllers/controlInventario.ts`, `components/VentanaInventario.tsx`, `utils/describirItem.ts`, `utils/describirPersonaje.ts`, `utils/mensajesDeAprendizaje.ts` (nuevo), `store/store.ts`, `GameScreenVC.tsx`.

### Requisitos

- **API-1**: La pantalla de crafteo lista solo las recetas que conoce el jugador, y sus pestañas son las categorías que tienen alguna. Debajo de la lista dice cómo se aprenden otras: `Learn new recipes by reading books and by practicing crafting skills.`.
- **API-2**: En el inventario, un item con `lecturaComp` tiene la acción `Read` (con las teclas de usar y, si no se puede, deshabilitada con el motivo). El modo usar (`a`) también muestra lo que se lee, y elegirlo lo lee. Si no se puede, la consola dice por qué; si se puede, cierra la ventana y empieza la actividad.
- **API-3**: La descripción de un item que se lee (`describirItem`) dice qué enseña, marcando lo que ya conoce (`Teaches: arrows (known), short bow.`), si pide saber leer (`You need to know how to read it.`; un patrón: `Only pictures: anyone can follow it.`) y cuánto tarda (`Reading it takes 1 h.`).
- **API-4**: La consola avisa lo aprendido: leyendo, `You learn to make arrows and a short bow.`; con la práctica, `With practice, you figure out how to make arrows.`. Lo de los demás actores, no.
- **API-5**: En la pantalla del personaje, el detalle de una skill de crafteo dice qué recetas enseña con la práctica y en qué nivel, marcando las conocidas: `Practice teaches: arrows (level 1, known), short bow (level 2).`.

### Criterios de aceptación

- Con las recetas iniciales, la pantalla de crafteo no lista el arco; después de leer el manual, sí.
- En el inventario, el manual tiene `Read`; a oscuras, deshabilitada con `It's too dark to read.`. Elegirla cierra la ventana y el jugador empieza a leer; al terminar, la consola dice `You learn to make arrows and a short bow.`.
- Subir `carpinteria` a 1 escribe en la consola el aviso de la skill y después `With practice, you figure out how to make arrows.`.

### Fuera de alcance

Aprender de un maestro (32); el trait analfabeto y otros rasgos que cambian cómo se aprende (27); que el trasfondo dé recetas (28); los hechizos (35); libros que enseñan skills o dan práctica; libros que se gastan, se rompen o se escriben; olvidar recetas; que la IA lea o craftee.

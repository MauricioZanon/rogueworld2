# Especificación: herramientas y recolección

Punto 17 de la hoja de ruta (`hoja-de-ruta.md`). Hasta ahora el mundo solo se miraba: los items se encontraban hechos y el terreno no daba nada. Con esto, los items tienen **cualidades** de herramienta (cortar, talar, cavar) y el mundo tiene **recursos**: árboles que se talan, arbustos con bayas, ramas y piedras sueltas, pasto que se corta y paredes que se minan. Recolectar es una actividad (como descansar): lleva su tiempo, se interrumpe y se retoma, y practica una skill nueva. Es lo que después transforma el crafteo (21).

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: cualidades y recursos | Hecho | — |
| 2 | Recolectar | Hecho | 1 |
| 3 | Generación y contenido | Hecho | 1 |
| 4 | Interfaz | Hecho | 2 |

### Decisiones de diseño (diciembre 2026)

- **Cualidades, no items concretos**: un recurso pide una cualidad con un nivel mínimo (`TALAR` 1), no "un hacha". Sirve cualquier item que el actor lleve (en el inventario o puesto) con esa cualidad a ese nivel o más. Las cualidades son `CORTAR`, `TALAR` y `CAVAR`; `MARTILLAR` llega con la construcción (23) y encender sigue siendo el flag `ENCENDEDOR` (16) hasta que las recetas (21) necesiten pedirlo como cualidad.
- **Un recurso por tile**: el recurso está en la definición del terreno o de la feature (`recoleccion`). Un tile ofrece uno solo: el de su feature si tiene; si no, el de su terreno (con un arbusto de bayas sobre el pasto, primero se juntan las bayas; el arbusto que queda no da nada, así que después se puede cortar el pasto).
- **El recurso se transforma** al terminar, con el patrón de las puertas (`abrir` / `cerrar`): `queda` es el id en que se convierte (un terreno, si el recurso es del terreno; una feature, si es de una feature). Un terreno sin `queda` queda en su `pisoEquivalente` (minar una pared es lo mismo que hace el `Excavador` al generar una cueva); una feature sin `queda` desaparece. No vuelve a crecer (las estaciones, 31).
- **Recolectar es una actividad** (`recolectar`, de `entidades/actividades/`): dura el `tiempo` del recurso, dividido por cuánto supera la herramienta el nivel pedido (un hacha de `TALAR` 2 tala en la mitad del tiempo que una de nivel 1) y por el stat derivado nuevo `ritmoDeRecoleccion` (100 %, más 10 % por nivel de la skill `recoleccion`). Se interrumpe como las demás (un enemigo a la vista, perder vida, una necesidad que empeora) y se pausa sola si el recurso cambia o el actor deja de tener la herramienta. Lo que da sale al terminar.
- **Lo que da va al inventario**, lo que entra (por peso); el resto queda en el suelo del tile del actor. Las cantidades se tiran con el `RNG` al terminar.
- **La skill `recoleccion`** se practica al terminar, con un punto por minuto de `tiempo` del recurso (al menos uno): talar un árbol enseña más que juntar ramas, y una herramienta mejor no enseña menos.
- **Los árboles son terrenos**: bloquean el paso (`INTRANSITABLE`) pero no la vista, como la reja; así el bosque no cambia el FOV. Los arbustos, las ramas y las piedras sueltas son features: no bloquean nada.
- **Generación sin azar de la secuencia**: los árboles, los arbustos, las ramas, las piedras y las vetas se ponen al generar el chunk con `RNG.getAleatorioDePosicion` (con un canal propio, para no repetir el patrón de la variación del fondo), así que dependen solo de la semilla y la posición y el guardado los compara como cualquier contenido natural.
- **La IA no recolecta** todavía.
- **Guardar y cargar conserva** la actividad de recolectar (en curso o pausada, con su recurso y su progreso), los recursos ya transformados (un árbol talado sigue talado: es una diferencia del chunk) y la experiencia de la skill.

### Por qué este orden

1. **Los datos**: las cualidades de los items y los recursos de los terrenos y las features, validados al cargar.
2. **Recolectar**: la acción, la actividad, lo que da y la skill.
3. **Generación y contenido**: dónde hay recursos en el mundo y las herramientas para sacarlos.
4. **La interfaz**: el comando, el menú contextual, la barra, las descripciones y la consola.

---

## 1. Datos: cualidades y recursos

### Problema

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/cualidades.ts` (nuevo, sin dependencias), `src/datos/*.json`.

No hay forma de decir que un item sirve para talar ni que un árbol da troncos.

### Requisitos

- **RECD-1**: `CUALIDADES` (`entidades/cualidades.ts`): `CORTAR`, `TALAR`, `CAVAR`, cada una con el verbo para el jugador (`cut`, `chop`, `dig`). Un item puede tener `cualidades`: un objeto con algunas de ellas y su nivel (entero ≥ 1). Una cualidad desconocida es un error.
- **RECD-2**: Un terreno o una feature puede tener `recoleccion`: `accion` (el texto, `Chop down the tree`), `gerundio` (`Chopping down the tree`), `herramienta` (opcional: `{ cualidad, nivel }`), `tiempo` (segundos, > 0), `da` (los items: `{ id, cantidad? }`, con `cantidad` un entero o `{ min, max }`, 1 por defecto; puede estar vacío) y `queda` (opcional).
- **RECD-3**: Al cargar se valida que los ids de `da` sean items (apilables si pueden salir más de uno), que `queda` sea un terreno (en un terreno) o una feature (en una feature) existente, y que un terreno con `recoleccion` sin `queda` tenga `pisoEquivalente`. Los errores nombran archivo, id y campo.
- **RECD-4**: El stat derivado `ritmoDeRecoleccion` (base 100, en %, mínimo 10) y la skill `recoleccion` (`aplica: siempre`, `+10` a `ritmoDeRecoleccion` por nivel), en `IDS_SKILLS`.

### Criterios de aceptación

- El hacha tiene `TALAR` 2 y `CORTAR` 1; el pico, `CAVAR` 2; la pala, `CAVAR` 1; la daga y las espadas, `CORTAR` 1.
- Un item con una cualidad `SERRAR`, o con nivel 0, no carga.
- Un recurso que da un item que no existe, o más de uno de un item no apilable, no carga; tampoco una feature con un `queda` que es un terreno, ni un terreno con `recoleccion` sin `queda` ni `pisoEquivalente`.
- `Stats.valor(jugador, 'ritmoDeRecoleccion')` es 100; con la skill en el nivel 2, 120.

---

## 2. Recolectar

### Problema

Archivos: `src/entidades/herramientas.ts` y `src/entidades/recoleccion.ts` (nuevos), `src/entidades/actividades/recolectar.ts` (nueva), `src/entidades/actividades/Actividades.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **REC-1**: `nivelDeCualidad(actor, cualidad)` es el mayor nivel de esa cualidad entre los items que lleva (inventario y equipo; 0 sin ninguno). `herramientaPara(actor, cualidad, nivel)` es el item de mayor nivel que alcanza, o `null`.
- **REC-2**: `recursoDe(tile)` es el recurso del tile: `{ parte: 'feature' | 'terreno', definicion, recoleccion }` (la feature primero) o `null`. `motivoParaNoRecolectar(actor, tile)` dice por qué no: `It's too far away.` (más de un tile), `There's nothing to gather there.`, `The goblin is in the way.` (otro actor en el tile), `You need something to chop with, like an axe.` (sin la cualidad; el ejemplo es el primer item de los datos que la tiene a ese nivel) o `You need a better tool to dig, like a pickaxe.` (con un nivel menor).
- **REC-3**: `duracionDeRecoleccion(actor, recoleccion)` en ms: `tiempo × (nivel pedido / nivel de la herramienta) × 100 / ritmoDeRecoleccion` (sin herramienta pedida, solo el ritmo).
- **REC-4**: La actividad `recolectar` (`Actividades.empezar(actor, 'recolectar', { origen, parte, recurso })`, con `recurso` el id de la definición): su duración es la de REC-3, su motivo para empezar o retomar es el de REC-2 (además de los generales) y cada paso la pausa con ese motivo si el recurso ya no es el mismo (otra definición en esa parte del tile) o si dejó de poder (`You need something to chop with…`). Al terminar, `recolectar` (`recoleccion.ts`) transforma el tile, da los items, practica la skill y emite el evento `recolectar` (`actor`, `tile`, `recoleccion`, `obtenidos`: las pilas que recibió, y `enElSuelo`: las que quedaron en el suelo). Es `silenciosaAlTerminar` (el evento ya avisa).
- **REC-5**: Transformar: el terreno pasa a `queda` o a su `pisoEquivalente`; la feature, a `queda` o a nada. Si cambió la opacidad, recalcula el FOV del jugador (`refrescarVisionDelJugador`).
- **REC-6**: Dar: cada entrada de `da` se tira con el `RNG` (en el orden de los datos) y se crea con `crearItem`; lo que entra por peso (`cantidadQuePuedeCargar`) va al inventario y el resto, al tile del actor.
- **REC-7**: Practicar: `Skills.practicar(actor, 'recoleccion', max(1, round(tiempo / 60)))`, con el `tiempo` de los datos.
- **REC-8**: `accionesPosibles` incluye `recolectar` (con el texto de `accion`) en el tile del actor y en los de al lado que ve, con el motivo de REC-2 si no se puede; en uno más lejano, bloqueada (`It's too far away.`). No consume el turno (`ACCIONES_SIN_TURNO`: empieza la actividad) y nunca es la acción por defecto (un clic en una pared no se pone a minarla).

### Criterios de aceptación

- Con un hacha (`TALAR` 2), talar un árbol (600 s, `TALAR` 1) dura 300 s; con la skill en el nivel 5, 200 s. Sin hacha, el motivo es `You need something to chop with, like an axe.`; con la pala, minar piedra dice `You need a better tool to dig, like a pickaxe.`.
- Al terminar de talar, el tile es pasto, el jugador tiene los troncos y las ramas que le entran (el resto, en su tile), practicó `recoleccion` y se emitió `recolectar`.
- Juntar las bayas de un arbusto deja un arbusto sin bayas; juntar las ramas caídas quita la feature; con un arbusto sobre el pasto, el recurso del tile es el arbusto.
- Minar una pared de piedra la deja en piso de piedra y el jugador ve a través de ella.
- Ver un goblin pausa la recolección; retomarla sigue con el progreso. Si el árbol ya no está, retomarla no se puede y el motivo lo dice.
- `recolectar` aparece en `accionesPosibles` para el árbol de al lado y no es la acción por defecto.
- Guardar y cargar con una recolección pausada a la mitad y retomarla da lo mismo que no haber guardado; un árbol talado sigue talado después de cargar.

---

## 3. Generación y contenido

### Requisitos

- **RECG-1**: `RNG.getAleatorioDePosicion(x, y, z, canal = 0)`: con el canal 0 da lo mismo que antes; otro canal da valores independientes.
- **RECG-2**: `contenidoNatural` pone, en la superficie, en el pasto: un árbol (`arbol`) en el 6 % de los tiles, un arbusto de bayas en el 1 % y ramas caídas en el 1 %; en la tierra, piedras sueltas en el 3 %. Bajo tierra, son vetas de hierro el 5 % de la pared de piedra (que es poca: el ruido la pone en menos del 1 % de los tiles) y el 0,5 % de la de tierra. Todo con `getAleatorioDePosicion` en el canal `CANAL_DE_RECURSOS`.
- **RECG-3**: Contenido nuevo: los terrenos `arbol` (talar: 2–3 troncos y 2–4 ramas, queda pasto) y `veta_hierro` (minar con `CAVAR` 2: 1–2 de mineral de hierro y 1–2 piedras; su piso es el de piedra); las features `arbusto_bayas` (3–6 bayas, queda `arbusto`), `arbusto`, `ramas_caidas` (1–3 ramas) y `piedras_sueltas` (2–4 piedras); los items `tronco`, `rama`, `fibra`, `mineral_hierro` (apilables), `pico` y `pala` (armas a dos manos, `contundentes`). El pasto se corta con `CORTAR` 1 (1–2 de fibra, queda tierra); la pared de tierra se cava con `CAVAR` 1 (no da nada) y la de piedra, con `CAVAR` 2 (1–3 piedras).
- **RECG-4**: El claro inicial tiene un hacha y un pico en el suelo, y un arbusto de bayas, ramas caídas y piedras sueltas; el muestrario incluye el árbol y la veta. El dungeon puede tener un pico o una pala entre sus items.

### Criterios de aceptación

- Generar un chunk no consume números del `RNG` y da los mismos recursos en el mismo lugar, se genere cuando se genere.
- Con una semilla fija, la superficie tiene árboles, arbustos, ramas y piedras sueltas en proporciones cercanas a las de RECG-2, y el subsuelo, vetas.
- La cueva, el dungeon y la cripta excavan las vetas como cualquier pared (quedan en piso de piedra).
- El claro inicial tiene el hacha, el pico y los tres recursos sueltos; el jugador empieza en un tile libre.

---

## 4. Interfaz

### Requisitos

- **RECI-1**: Comando `recolectar` (`G`, `Gather`, en la barra): recolecta el único recurso que se puede del tile del jugador y los de al lado; con varios, pide la dirección (`accionPendiente`; la tecla de esperar elige el propio tile); sin ninguno, el motivo del primero que no se puede o `There's nothing to gather here.`; deshabilitado en la barra con ese motivo.
- **RECI-2**: El menú contextual muestra la recolección del tile (`Chop down the tree`, con la tecla `G`) o su motivo.
- **RECI-3**: El panel de la actividad dice qué se recolecta (`Chopping down the tree`) en vez del nombre general, y la consola avisa al dejar de hacerlo (`You stop chopping down the tree: you see a goblin.`).
- **RECI-4**: La consola avisa al terminar: `You chop down the tree: 3 logs and 2 branches.`; si algo quedó en el suelo, `You can't carry 1 log: it's on the ground.`; sin nada, `You dig through the dirt wall.`.
- **RECI-5**: `describirItem` dice las cualidades de una herramienta (`Tool: chop 2, cut 1.`). La pantalla del personaje muestra `ritmoDeRecoleccion` (`Gathering speed`) con su explicación, y la skill `recoleccion`.

### Criterios de aceptación

- `G` al lado de un único árbol, con un hacha, empieza a talar; con un árbol y un arbusto al lado, pide la dirección; sin recursos, la consola dice `There's nothing to gather here.` y el botón está deshabilitado con ese motivo.
- El menú contextual de un árbol tiene `Chop down the tree` con la tecla `G`.
- Terminar de talar escribe `You chop down the tree: …` en la consola.
- `describirItem(hacha)` incluye `Tool: chop 2, cut 1.`.

### Fuera de alcance

Que los recursos vuelvan a crecer (31); los cadáveres y carnear (18); hacer herramientas (21); las cualidades `MARTILLAR` (23), `HACER_PALANCA` y `GANZUA` (20) y pasar encender a cualidad; que la herramienta se gaste o se rompa; la IA que recolecta; árboles que tapan la vista (los biomas, 29, pueden agregar bosques densos); elegir qué recurso de un tile con dos; recolectar desde más lejos que al lado.

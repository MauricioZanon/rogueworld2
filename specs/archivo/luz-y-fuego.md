# Especificación: luz, oscuridad y fuego

Punto 16 de la hoja de ruta (`hoja-de-ruta.md`). Hasta ahora la luz natural solo cambiaba el color al dibujar: el subsuelo se veía como de día y la noche, apenas más oscura. Con esto, la noche y el subsuelo son oscuros de verdad: se ve lo que ilumina el sol, una antorcha, un farol o un fuego, y lo que está al lado. Las antorchas y los faroles ocupan la mano secundaria y se gastan. El fuego quema, se propaga por el pasto y la madera, y deja ceniza.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos de la luz y del fuego | Hecho | — |
| 2 | Luz y visión | Hecho | 1 |
| 3 | Antorchas y faroles | Hecho | 2 |
| 4 | Fuego | Hecho | 2 |
| 5 | Interfaz y contenido | Hecho | 3, 4 |

### Decisiones de diseño (diciembre 2026)

- **Un tile está iluminado o no**: lo ilumina la luz natural (en la superficie, con la luz natural en `UMBRAL_DE_LUZ` —0,2— o más: de día, de 5:30 a 20:30 aproximadamente) o una fuente de luz que lo alcanza (a su `radio` o menos, en distancia euclídea, y con línea de visión desde la fuente). El subsuelo no tiene luz natural. No hay luna: de noche, la superficie es tan oscura como una cueva (la luna y las nubes llegan con el clima, 31).
- **Ver pide luz**: el jugador ve los tiles de su campo visual (el FOV de siempre, por las paredes y el rango) que están iluminados o a `visionEnLaOscuridad` tiles o menos (un stat derivado de `visionComp.enLaOscuridad`, 1 por defecto: el jugador distingue lo que tiene al lado). Lo que está en su campo visual pero a oscuras no se ve ni se recuerda.
- **La visión deja de ser simétrica**: un NPC ve a otro actor si está en su rango y en línea de visión (como antes) y además el tile del otro está iluminado o a su `visionEnLaOscuridad`. Los goblins (5) y los no muertos (esqueletos 4, zombis 3) ven en la oscuridad; el jugador no. Un jugador con una antorcha se ve desde lejos; un goblin a oscuras lo ve sin ser visto. La regla anterior (un NPC nunca ve al jugador sin que el jugador lo vea) vale de día y con todo iluminado.
- **Brillo para dibujar**: además de iluminado o no, cada tile visible tiene un brillo entre 0 y 1 (el de la luz natural o, si es mayor, el de las fuentes: 1 al lado de la fuente y 0,4 en el borde de su radio; lo que se ve solo por estar al lado, `BRILLO_EN_LA_OSCURIDAD`, 0,3). Solo cambia el dibujo.
- **Fuentes de luz**: un item con `luzComp` encendido y equipado (va en la mano secundaria, así que no se usa con un escudo ni con un arma a dos manos, como el arco) y una feature con `luzComp` (la fogata, el brasero y el fuego, siempre encendidos). Un item encendido solo puede estar equipado: al quitárselo (o al morir su portador), se apaga. No hay items encendidos en el suelo.
- **Se gastan**: un item de luz tiene combustible (`restante`, en ms de juego, estado de la instancia) que baja con el reloj de su portador mientras está encendido, como los efectos. La antorcha se consume al terminarse; el farol se apaga vacío y se recarga con aceite (`luzComp.recarga`: un item que se gasta).
- **Encender** un item de luz o un fuego pide algo con qué: un yesquero (flag `ENCENDEDOR`) en el inventario, otra luz encendida que prende fuego (`luzComp.prendeFuego`: la antorcha) o una feature que quema en el tile del actor o al lado (la fogata). Encender un item del inventario lo equipa (con el costo de la ranura) y lo enciende en la misma acción.
- **El fuego es una feature** (`fuego`, con luz y el flag `QUEMA`) en un tile sin feature cuyo terreno es inflamable (`inflamable` en los datos del terreno: cuánto dura, la chance de propagarse a él y el terreno en que queda: el pasto en tierra, la madera en ceniza). Lo que dura cada fuego es estado (`Fuego`, global, se guarda). El fuego avanza con el reloj en pulsos de 1 s (`PULSO_DEL_FUEGO`), solo en los chunks activos de la simulación por cercanía: en cada pulso, cada tile inflamable adyacente se prende con la chance de su terreno (`RNG`), y al terminarse se apaga y deja el terreno quemado. Los items no se queman.
- **Quemarse**: un actor que entra a un tile con una feature que `QUEMA` (el fuego, la fogata, el brasero), o que está en uno en un pulso del fuego, recibe el efecto `quemado` (2 de daño por segundo durante 3 s). Los NPC nunca entran a un tile que quema; el jugador, con confirmación (`Walk into the fire?`), y sus caminos con clic lo evitan salvo que sea el destino.
- **Prender fuego**: el jugador prende fuego a un tile adyacente inflamable sin feature (`Set fire to the grass floor`), con la misma condición que encender una antorcha. Cuesta un turno. La IA no prende fuego.
- **Guardar y cargar conserva** si cada luz está encendida y su combustible, los fuegos con lo que le queda a cada uno y el tiempo hasta el próximo pulso (cargar y seguir da exactamente lo mismo).

### Por qué este orden

1. **Los datos**: las fuentes de luz, lo inflamable y los flags nuevos, validados al cargar.
2. **La luz y la visión**: qué tiles están iluminados y qué ve cada uno. Con solo las features de luz ya se puede probar todo.
3. **Las antorchas y los faroles**: las luces que se llevan, se encienden y se gastan.
4. **El fuego**: se prende, se propaga, quema y se apaga.
5. **La interfaz y el contenido**: el dibujo con la luz, los comandos, la confirmación, la consola y dónde están las luces en el mundo.

---

## 1. Datos de la luz y del fuego

### Problema

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/types/types.ts`, `src/datos/*.json`.

No hay forma de decir que algo da luz, que se gasta o que se quema.

### Requisitos

- **LUZD-1**: Un item puede tener `luzComp`: `radio` (entero ≥ 1), `duracion` (segundos de combustible, > 0), `recarga` (opcional: el id de un item que la vuelve a llenar) y `prendeFuego` (opcional: con ella encendida se encienden otras luces y se prende fuego). Un item con `luzComp` no puede ser apilable ni tener `armaComp` o `armaduraComp`; va en la mano secundaria (`ranuraDe`).
- **LUZD-2**: Una feature puede tener `luzComp`: solo `radio` (siempre encendida).
- **LUZD-3**: Un terreno puede tener `inflamable`: `duracion` (segundos que arde, > 0), `propagacion` (chance por segundo, de 0 a 1, de prenderse si un tile adyacente arde) y `alQuemarse` (opcional: el id del terreno en que queda; sin él, queda igual).
- **LUZD-4**: Flags nuevos: `QUEMA` (una feature que quema a quien está en su tile) y `ENCENDEDOR` (un item con el que se encienden luces y fuegos).
- **LUZD-5**: Un actor puede tener `visionComp.enLaOscuridad` (entero ≥ 0, tiles); el stat derivado `visionEnLaOscuridad` lo lee (sin el campo, 1).
- **LUZD-6**: Al cargar se valida que `luzComp.recarga` sea un item y `inflamable.alQuemarse` un terreno existentes. Los errores nombran archivo, id y campo.

### Criterios de aceptación

- `antorcha`, `farol`, `aceite`, `yesquero`, `fogata`, `brasero`, `fuego` y `piso_ceniza` cargan.
- Un item con `luzComp` y `apilable`, o con `luzComp` y `armaComp`, no carga; tampoco uno con una `recarga` que no existe, ni un terreno con un `alQuemarse` que no existe.
- `ranuraDe(antorcha)` es `manoSecundaria`; ponerse la antorcha con un arco puesto quita el arco.
- `Stats.valor(goblin, 'visionEnLaOscuridad')` es 5; el del jugador, 1.

---

## 2. Luz y visión

### Requisitos

- **LUZ-1**: `Luz.luzNatural(z)`: en la superficie, la de `Tiempo`; bajo tierra, 0. `Luz.estaIluminado(tile)`: la luz natural del nivel llega a `UMBRAL_DE_LUZ` o alguna fuente activa lo alcanza (`radio` en distancia euclídea, redondeada a medio tile, y `hayLineaDeVision` desde la fuente; una pared se ilumina si la luz llega a ella).
- **LUZ-2**: Las fuentes son las features con `luzComp` (registradas por chunk al ponerlas o quitarlas de un tile: `mapa/fuentesDeLuz.ts`) y los actores activos (`EventManager.obtenerCola()`) con un item de luz encendido y equipado.
- **LUZ-3**: `calcularFOV` guarda el campo visual (`visionComp.campoVisual`, el `Set` geométrico de siempre) y en `tilesVisibles` solo los iluminados o a `visionEnLaOscuridad` o menos; `visionComp.brillo` (un `Map<Tile, number>`) tiene el brillo de cada visible. La memoria solo recuerda lo visible. Un tile opaco que alcanza una fuente cuenta como iluminado solo si también lo está un tile transparente de al lado que el observador ve: la luz de una habitación no ilumina su pared vista desde la de al lado (corregido después de cerrar la spec).
- **LUZ-4**: `puedeVer(observador, objetivo)` pide, además del rango y la línea de visión (el campo visual del jugador cuando uno de los dos es el jugador), que el tile del objetivo esté iluminado o a la `visionEnLaOscuridad` del observador. `veElTile` hace lo mismo con el tile.
- **LUZ-5**: El FOV del jugador se recalcula solo cuando cambia la luz: cambia una feature de luz en un tile, se enciende, apaga, gasta, equipa o desequipa una luz, se mueve un actor que lleva una encendida, o cambia la luz natural estando el jugador en la superficie (`refrescarVisionSiCambioLaLuz`, que el `EventManager` llama después de cada acción y de cada avance del reloj).

### Criterios de aceptación

- Bajo tierra, sin luces, el jugador ve solo su tile y los ocho de al lado; con una fogata a 6 tiles en línea recta, ve la fogata y los tiles a su radio que la fogata ve.
- En la superficie a mediodía ve como antes; a medianoche, solo lo de al lado.
- Un goblin a 4 tiles en la oscuridad ve al jugador (`puedeVer`), y el jugador no lo ve a él; con el jugador iluminado, un goblin a 8 lo ve; un esqueleto a 5 en la oscuridad no ve al jugador sin luz.
- Poner una fogata en un tile que el jugador ve cambia su `tilesVisibles` al terminar la acción.
- Lo que el jugador no ve por la oscuridad no entra en su memoria.

---

## 3. Antorchas y faroles

### Requisitos

- **ANT-1**: Un item de luz tiene estado: `encendida` y `restante` (ms; empieza en `duracion`). `serializar` guarda los dos (`encendida` solo si está encendida, `restante` si no está lleno) y `deserializar` los restaura.
- **ANT-2**: `Acciones.encender(actor, item)`: un item de luz del inventario o equipado, apagado y con combustible (o un farol vacío con su `recarga` en el inventario, que la gasta para llenarlo); pide algo con qué encenderlo (un item `ENCENDEDOR` en el inventario, otra luz encendida con `prendeFuego` o una feature `QUEMA` en el tile o al lado). Si no está equipado, lo equipa (con su costo). Emite `encender`. `motivoParaNoEncender` dice por qué no: `You have nothing to light it with.`, `The torch is burnt out.`, `The lantern is empty.`.
- **ANT-3**: `Acciones.apagar(actor, item)` apaga una luz equipada y encendida (un turno) y emite `apagar`. Quitarse una luz encendida (`sacarEquipo`, también al morir o al cambiarla por otra cosa) la apaga sin evento de acción.
- **ANT-4**: `Acciones.recargar(actor, item)`: un item con `recarga` que no está lleno gasta una unidad de la recarga del inventario y queda lleno (un turno). Emite `recargar`. Motivos: `It's already full.`, `You have no lamp oil.`.
- **ANT-5**: `Luces.avanzar(actor, ms)` (al reprogramar, después de las necesidades, y al poner al día a un dormido) gasta el combustible de las luces encendidas que lleva puestas. Al terminarse: la que no tiene `recarga` (la antorcha) desaparece del equipo; la otra queda apagada y vacía. Emite `luzAgotada` (`consumida`).

### Criterios de aceptación

- Con un yesquero, encender una antorcha del inventario la equipa en la mano secundaria (quitando el escudo) y la deja encendida; sin yesquero ni fuego al lado, no se puede y el motivo lo dice.
- Con una antorcha encendida, se enciende otra luz; con un farol encendido (sin `prendeFuego`), no.
- Después de 1 h de juego la antorcha ya no está y se emitió `luzAgotada`; un farol vacío se recarga con aceite y vuelve a durar 4 h.
- Ponerse el arco con la antorcha encendida la deja apagada en el inventario.
- Guardar y cargar conserva la antorcha encendida con su combustible.

---

## 4. Fuego

### Requisitos

- **FUE-1**: `Fuego.prender(tile)` pone la feature `fuego` en un tile sin feature con terreno inflamable y lo registra con la `duracion` del terreno; `Fuego.puedeArder(tile)` lo dice. `Fuego.avanzar(ms, estaActivo)` lo llama el `EventManager` al avanzar el reloj: en cada pulso completo, para cada fuego de un chunk activo (en el orden en que se prendieron), resta el pulso, aplica `quemado` a los actores en tiles que queman, y prende cada tile adyacente que puede arder con la chance de su terreno; al terminarse, quita la feature y cambia el terreno por `alQuemarse`. Emite `fuegoPrendido` y `fuegoApagado`.
- **FUE-2**: `Acciones.avanzar` aplica `quemado` al que entra a un tile que quema y no deja entrar a uno que no sea el jugador. Los estados de la IA que eligen tiles libres (y la persecución con A*) los evitan.
- **FUE-3**: `accionesPosibles` incluye `incendiar` (`Set fire to the grass floor`) en un tile adyacente que puede arder, con el motivo de encender si no tiene con qué. `Acciones.incendiar(actor, tile)` lo prende (un turno) y emite `incendiar`.
- **FUE-4**: Los caminos del jugador con clic evitan los tiles que queman (salvo el destino), y `PlayerAI` descarta el camino si el próximo paso, que no es el destino, empezó a quemar.
- **FUE-5**: `capturarPartida` guarda los fuegos (posición y restante) y el tiempo hasta el próximo pulso; `restaurarPartida` los restaura. `reiniciarEstadoDePartida` los borra.

### Criterios de aceptación

- Un fuego en el pasto se apaga a los 15 s y deja tierra; uno en una puerta, ceniza.
- Con la semilla fija, un fuego en un campo de pasto se propaga y en algún momento se apaga del todo.
- Un fuego en un chunk lejano no avanza.
- Un goblin no entra a un tile con fuego; el jugador sí, y queda `quemado`; en un pulso, el que está en el fuego lo renueva; uno que muere quemado emite `muerte` con la causa `burning`.
- Prender fuego al pasto de al lado con una antorcha encendida lo prende; sin nada para encender, el motivo lo dice.
- Guardar y cargar con fuegos y seguir da lo mismo que no haber guardado.

---

## 5. Interfaz y contenido

### Requisitos

- **LUZI-1**: El mapa dibuja cada tile visible con su brillo (`visionComp.brillo`); lo recordado, en gris. Se quita la luz única de la pantalla (`calcularLuzBase`).
- **LUZI-2**: Comando `luz` (`L`, `Light / put out`, en la barra): apaga la luz encendida que tiene puesta; si no, enciende la que tiene puesta o, si no, la primera del inventario que pueda (la equipa). Sin ninguna, `You have no light source.`; deshabilitado en la barra con el motivo.
- **LUZI-3**: Comando `incendiar` (`F`, `Set fire`): prende fuego al tile adyacente que puede arder; con varios, pide la dirección (como cerrar); sin ninguno, `There's nothing to burn next to you.`. El menú contextual ofrece `Set fire to …`.
- **LUZI-4**: Moverse con el teclado a un tile que quema pide confirmación (`Walk into the fire?`); el clic, también si el destino quema.
- **LUZI-5**: En el inventario, un item de luz ofrece `Light` y, si se recarga, `Refill` (con sus motivos). Los nombres de las luces dicen su estado (`torch (lit, 52 min)`, `lantern (empty)`), y `describirItem`, el radio, el combustible y con qué se recarga.
- **LUZI-6**: El sidebar muestra la luz del jugador: `Light: torch (52 min)`, `Light: daylight`, `Light: lit` (otra fuente lo alcanza) o `Light: dark` (con el `title` que explica que a oscuras solo se ve lo de al lado).
- **LUZI-7**: La consola avisa al encender, apagar, recargar, cuando una luz del jugador se agota (`Your torch burns out.`), cuando le quedan 5 min y al prender fuego.
- **LUZI-8**: Contenido: el jugador empieza con dos antorchas y un yesquero; la cueva de los goblins tiene fogatas (sin `RNG`, en tiles libres por su orden), el dungeon tiene braseros (en el centro de algunas habitaciones, sin `RNG`) y antorchas, aceite y un farol entre sus items; la cripta queda a oscuras. El muestrario del claro inicial incluye el piso de ceniza.

### Criterios de aceptación

- `L` con una antorcha en el inventario y un yesquero la enciende; otra vez, la apaga; sin luces, el motivo en la consola y en la barra.
- `F` al lado del pasto con la antorcha encendida lo prende fuego y la consola lo dice.
- Moverse al fuego abre la confirmación; aceptar entra y deja al jugador quemado; cancelar no consume el turno.
- El sidebar dice `Light: dark` bajo tierra sin antorcha y `Light: torch (1 h)` con ella encendida.
- El jugador nuevo lleva dos antorchas y un yesquero; la cueva tiene fogatas y el dungeon braseros.

### Fuera de alcance

Items encendidos en el suelo (soltar una antorcha encendida) y items que se queman; features inflamables (árboles, arbustos: 17); humo; la luna, las nubes y la lluvia que apaga el fuego (31); que los NPC lleven luces o prendan fuego; el color de la luz; razas que ven en la oscuridad (26) y el hechizo Luz (37); construir fogatas (23); cocinar en el fuego (21).

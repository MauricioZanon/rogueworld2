# Especificación: menú de debug

Una herramienta de desarrollo, fuera de la hoja de ruta (como `mejoras-tecnicas.md`). Hoy, para probar algo del juego (una receta, un hechizo, una locación lejana, un umbral de hambre, una pelea contra un monstruo en particular) hay que jugar hasta llegar ahí o escribir un test. Con esto, en `npm run dev`, una **ventana de debug** cambia al momento el estado de la partida: el jugador (vida, atributos, skills, necesidades, maná, efectos, traits), lo que tiene y lo que sabe (items, recetas, hechizos), el mundo (dónde está, qué se ve, la hora y el clima) y los demás actores (crearlos, matarlos, cambiar su IA, la reputación).

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance. Implementada en diciembre de 2026: el sistema está descrito en `docs/menu-de-debug.md`, y los tests, en `tests/entidades/debug/` y `tests/vistas/menuDeDebug.test.tsx`.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Acceso y la ventana de debug | Hecho | — |
| 2 | El jugador | Hecho | 1 |
| 3 | Items y conocimiento | Hecho | 1 |
| 4 | El mundo y el tiempo | Hecho | 1 |
| 5 | Los actores | Hecho | 1, 4 |

### Decisiones de diseño (diciembre 2026)

- **Solo en desarrollo**: el menú existe si `process.env.NODE_ENV === 'development'` (webpack lo define según el `--mode`; `npm run dev` compila en desarrollo y `npm run empaquetar`, en producción). En el build empaquetado el comando no está disponible (`comandoDisponible`), no tiene tecla, no aparece en la ayuda ni en el menú contextual, y la ventana no se puede abrir. El código puede quedar en el bundle: sacarlo está fuera de alcance.
- **Sin rastro en la partida**: lo que cambia el debug es estado común (la vida, las skills, los items, la posición, el reloj) y se guarda como siempre, sin marcar la partida ni cambiar `VERSION_DEL_GUARDADO`. Las dos excepciones son **interruptores** que no son estado de la partida: la invulnerabilidad y el clima forzado (y "ver todo", que es de la vista). No se guardan y se apagan al empezar o cargar una partida (`reiniciarEstadoDePartida`).
- **No consume turnos ni pasa por `Acciones`**: los cambios del debug son instantáneos, se hacen con el juego en pausa (la ventana abierta) y ningún actor los usa, así que no son acciones (no devuelven si consumieron el turno ni los reprograma el `EventManager`). Viven en `src/entidades/debug/` (la lógica, sin store, testeable) y en `src/vistas/gamescreen/controllers/controlDebug.ts` y `components/VentanaDebug.tsx` (la vista). La lógica usa las APIs de cada sistema (`Skills`, `Necesidades`, `Mana`, `Efectos`, `Stats`, `EntidadFactory`, `Mapa`, `EventManager`), no escribe los campos a mano salvo donde la API no existe, y en ese caso la agrega al sistema (no al debug).
- **Se salta las reglas, no los avisos**: el debug ignora los motivos (dar un trait que la raza no permite, aprender un hechizo de nivel alto, cargar de más), pero los sistemas avisan como siempre (`skillSubio`, `efectoAplicado`, `muerte`), así que la consola y los mensajes funcionan igual que en el juego. Además, cada cambio deja en la consola una línea propia, `[debug] ...`, en un color aparte.
- **Los textos de la ventana van en inglés**, como el resto de la interfaz; los errores para el desarrollador, en español.
- **Nada usa el `RNG`** salvo lo que ya lo usa (crear un actor varía su color de fondo, crear un item no): abrir la ventana y mirar no cambia la secuencia.

### Por qué este orden

1. **La ventana**: el comando, la tecla, las secciones y los componentes que usan los demás puntos (la lista con filtro y el selector de números).
2. **El jugador**: lo que más se usa al probar, y no depende del mapa.
3. **Items y conocimiento**: dar items, recetas y hechizos para probar el crafteo y la magia.
4. **El mundo**: teletransportarse, revelar, el reloj y el clima. El cursor para elegir un tile del mapa lo usa el punto 5.
5. **Los actores**: crear y elegir un actor del mapa, con el cursor del punto 4.

---

## 1. Acceso y la ventana de debug

Archivos: `src/utils/desarrollo.ts` (nuevo), `src/vistas/gamescreen/controllers/teclas.ts`, `controllers/comandos.ts`, `controllers/ayuda.ts`, `src/store/store.ts`, `components/CapaDeVentanas.tsx`, `components/VentanaDebug.tsx` (nuevo), `controllers/controlDebug.ts` (nuevo), `src/vistas/componentes/` (`ListaFiltrable.tsx` y `SelectorDeNumero.tsx`, nuevos), `utils/MensajeConsola.ts`, `src/utils/partida/reiniciarPartida.ts`.

### Requisitos

- **DBG-1**: `esDesarrollo()` (`utils/desarrollo.ts`) devuelve si el build es de desarrollo. Es lo único que lee `process.env.NODE_ENV` en `src/`, y los tests lo pueden fijar (`usarDesarrollo(true | false | null)`).
- **DBG-2**: El comando `debug` (`Debug menu`, grupo propio `Debug`) abre la ventana `debug`. Está siempre en el registro (`IDS_COMANDOS`, `COMANDOS`, `TECLAS_POR_DEFECTO`, para que los tipos no dependan del build), pero `comandoDisponible(id)` (`teclas.ts`) lo esconde fuera de desarrollo: `comandoDeTecla` lo salta, `comandosDelGrupo` (la ayuda y las opciones) no lo devuelve y `abrirDebug` no hace nada. Su tecla por defecto es `F9` y es reasignable como las demás. No va en la barra de acciones. Funciona también con la partida terminada (para revivir o seguir probando en el modo normal).
- **DBG-3**: La ventana (`VentanaDebug`) es una `ListaDeOpciones` agrupada en secciones: `Player`, `Items & knowledge`, `World & time` y `Actors`, con una opción por herramienta. Elegir una abre su paso (una lista, un selector o el cursor del mapa); Escape vuelve a la lista principal y, en ella, cierra la ventana. Con la ventana abierta, el juego está en pausa como con cualquier otra.
- **DBG-4**: `ListaFiltrable` (en `vistas/componentes/`): una `ListaDeOpciones` con un campo de texto arriba que filtra por nombre (sin mayúsculas ni tildes) mientras se escribe; las flechas y Enter siguen moviendo y eligiendo. Sirve para las listas largas (items, actores, efectos, recetas).
- **DBG-5**: `SelectorDeNumero` (en `vistas/componentes/`): como el `SelectorDeCantidad`, pero con un mínimo que puede ser negativo, un valor inicial y un paso grande (`PageUp` / `PageDown`, ×10), y se puede escribir el número.
- **DBG-6**: `MensajeConsola.debug(texto)` arma un mensaje `[debug] texto` con su propio color. Cada herramienta que cambia algo deja uno.
- **DBG-7**: Los interruptores del debug no se guardan: la invulnerabilidad (`usarInvulnerabilidad` en `entidades/debug/interruptores.ts`) y el clima forzado (`forzarTiempo`) se apagan en `reiniciarEstadoDePartida`, y `verTodo` (del store), en `reiniciarVista`.

### Criterios de aceptación

- Con `usarDesarrollo(false)`, `comandoDisponible('debug')` es `false`, ninguna tecla lo abre y la ayuda no lo nombra.
- Con `usarDesarrollo(true)`, `F9` abre la ventana `debug`; con la partida terminada, también.
- `TECLAS_POR_DEFECTO` sigue sin teclas repetidas con el comando `debug` incluido.
- `ListaFiltrable` con "espada" muestra solo las opciones cuyo nombre la contiene, también "Espadá" y "ESPADA" (la normalización).
- `SelectorDeNumero` con mínimo −100 y máximo 100 baja a −100 y no más; `PageUp` suma 10.
- Empezar una partida nueva apaga la invulnerabilidad y el clima forzado.
- *(manual)* En el juego empaquetado (`npm run empaquetar`), `F9` no hace nada y el menú no aparece.

---

## 2. El jugador

Archivos: `src/entidades/debug/jugador.ts` y `interruptores.ts` (nuevos), `src/entidades/necesidades/Necesidades.ts`, `acciones/golpear.ts`, `acciones/Lanzar.ts`, `efectos/Efectos.ts`, `skills/Skills.ts`, `Actor.ts`, `src/utils/partida/Partida.ts`, `controllers/controlDebug.ts`, `components/VentanaDebug.tsx`.

### Requisitos

- **DBGJ-1** (`Full heal`): la vida al máximo (`saludMaxima` efectiva), el maná lleno (`Mana.llenar`), las carencias en 0 (`Necesidades.fijar`) y le quita todos los efectos activos (lo que concede el equipo no es un efecto activo: sigue). Con la partida terminada no revive: para eso está `Revive`.
- **DBGJ-2** (`Revive`, solo con la partida terminada en el modo de la partida que sea): vuelve a poner al jugador en el tile donde murió (o el libre más cercano, si quedó ocupado), con `Full heal`, de vuelta en la cola de turnos, y la partida deja de estar terminada (`reanudarPartida` del `EventManager` y `Partida.alRevivir`, nuevos, para que la próxima muerte se atienda otra vez). En el modo normal, la partida guardada ya se borró al morir: revivir no la recupera, pero el próximo guardado la vuelve a escribir.
- **DBGJ-3** (`Invulnerable`, interruptor): mientras está prendido, el jugador no muere: cada lugar que resta vida (`golpear`, `Lanzar` y `Efectos.pulsar`) llama a `salvarAlInvulnerable`, que lo deja en 1 de vida antes de que se emita `muerte`; y las carencias no crecen (`Necesidades.avanzar` no hace nada). El daño sí llega (para ver los mensajes y las heridas).
- **DBGJ-4** (`Set health`): la vida actual, de 1 a la máxima, con el `SelectorDeNumero`.
- **DBGJ-5** (`Attributes`): un atributo (`STR`, `DEX`, `INT`, `CUN`, `WIS`, `CON`) con el valor **base** que se elige (de 1 a 30): cambia `actor.atributos` (`Actor.cambiarAtributos`, nuevo) para que la base de la definición más lo elegido dé ese valor, así que los modificadores (raza, traits, equipo, efectos) se siguen sumando encima. La lista muestra el valor base y el efectivo.
- **DBGJ-6** (`Skills`): una skill con el nivel que se elige, de 0 a `NIVEL_MAXIMO_DE_SKILL`, también para bajarla: la experiencia pasa a ser la del inicio de ese nivel (`Skills.fijarNivel`, nuevo; al subir, avisa como `subirHasta`, con `skillSubio` y lo que enseña la práctica).
- **DBGJ-7** (`Needs`): una necesidad con las carencias que se eligen, en minutos, con atajos a 0 y a cada umbral (`desde` de cada uno). El efecto del umbral se aplica o se quita en el acto (`Necesidades.fijar`, nueva, con la misma lógica de umbrales que `avanzar` y `aliviar`).
- **DBGJ-8** (`Mana`): llenar o vaciar el maná, o un valor entre 0 y el máximo.
- **DBGJ-9** (`Effects`): aplicar cualquier efecto de `efectos.json` (`Efectos.aplicar`) o quitar uno de los activos (`Efectos.quitar`). La lista de activos muestra su duración restante.
- **DBGJ-10** (`Traits`): agregar o quitar cualquier trait, sin las reglas de la elección (puntos, exclusiones, raza). Los flags del actor se recalculan (`Actor.cambiarTraits`, nuevo, ordena los traits y vacía el cache de los flags).

### Criterios de aceptación

- Con 3 de vida, 40 minutos de hambre, sangrando y con la mitad del maná, `Full heal` lo deja con la vida y el maná al máximo, sin carencias y sin efectos; uno concedido por el equipo sigue.
- `Revive` después de morir: el jugador está en el mapa, en la cola, con la vida al máximo, `EventManager.partidaTerminada()` es `false` y `avanzar` vuelve a hacer actuar a los demás.
- Con `Invulnerable`, un golpe que lo mataría lo deja en 1 de vida y no emite `muerte`; pasar 10 horas no cambia sus carencias. Apagado, el mismo golpe lo mata.
- `Attributes` con `STR` 15 en un humano sin modificadores: `Stats.valor(jugador, 'STR')` es 15; con un modificador de +2 de un efecto, 17.
- `Skills` con espadas en 3 y después en 1: el nivel es 1 y la experiencia, `experienciaParaNivel(1)`; subir a 3 emite `skillSubio` una vez.
- `Needs` con la sed en el `desde` del segundo umbral: tiene el efecto de ese umbral y no el del primero; en 0, ninguno.
- `Traits` con uno que agrega un flag (`NADA`): el jugador tiene el flag; quitarlo, ya no.
- Guardar y cargar conserva la vida, los atributos, las skills, las carencias, el maná, los efectos y los traits cambiados con el debug; no conserva la invulnerabilidad.

---

## 3. Items y conocimiento

Archivos: `src/entidades/debug/items.ts` (nuevo), `controllers/controlDebug.ts`, `components/VentanaDebug.tsx`.

### Requisitos

- **DBGI-1** (`Spawn item`): una `ListaFiltrable` con todos los items de `items.json` (nombre, símbolo y peso) y, si se apila, la cantidad (`SelectorDeNumero`, de 1 a 999). Después se elige dónde (`In the inventory` / `On the floor`). Se crea con `EntidadFactory.crearItem` y va al inventario del jugador, juntándose con su pila como al recoger, **aunque pase del peso máximo**, o al suelo de su tile. Uno que no se apila se crea tantas veces como la cantidad.
- **DBGI-2** (`Remove item`): saca un item (o la pila entera) del inventario, también lo equipado (lo desequipa sin costo de turno y quita sus modificadores).
- **DBGI-3** (`Learn recipe`): una receta de la lista (las que no conoce), o `Learn all recipes`, sin libro ni maestro (`aprenderRecetas`), con sus avisos.
- **DBGI-4** (`Learn spell`): un hechizo, o `Learn all spells`, sin motivo por el nivel: el debug lo agrega a los conocidos (`hechizosAprendidos`) y emite `aprenderHechizos`, así que avisa como en el juego.

### Criterios de aceptación

- `Spawn item` de 20 flechas con 5 en el inventario deja una pila de 25.
- `Spawn item` de una armadura de placas con el jugador cargado al máximo la agrega igual.
- `Remove item` de la espada equipada: no está en el inventario ni en la ranura, y el ataque vuelve a ser el sin arma.
- `Learn all recipes` y `Learn all spells`: `recetasConocidas` y `hechizosConocidos` son todas las de los datos.
- Guardar y cargar conserva los items, las recetas y los hechizos dados con el debug.

---

## 4. El mundo y el tiempo

Archivos: `src/entidades/debug/mundo.ts` (nuevo), `src/mapa/meteorologia/meteorologia.ts`, `controllers/controlDebug.ts`, `controllers/PlayerViewController.ts` (el modo `cursorDebug`), `src/store/store.ts`, `components/SideBarVC.tsx`, `utils/DetectorDeCambios.ts`, `components/VentanaDebug.tsx`, `utils/queSeVe.ts`, `GameScreenVC.tsx`.

### Requisitos

- **DBGM-1** (`Pick a tile`): un **cursor de debug** en el mapa, como el modo apuntar pero sobre cualquier tile (también los que nunca vio y los ocupados): las teclas de movimiento y el mouse lo mueven, Enter o el clic izquierdo eligen y Escape o el clic derecho cancelan. Mientras está activo, la ventana se cierra (para ver el mapa) y el juego sigue en pausa; al elegir, se hace lo que lo pidió (teletransportarse, crear un actor, elegir un actor). El sidebar dice qué se está eligiendo.
- **DBGM-2** (`Teleport…`): lleva al jugador a un tile:
  - con el cursor;
  - a una locación (`To a location…`): la lista de las de las regiones a `RADIO_DE_DEBUG` (10) regiones o menos (`locacionDeLaRegion`), con su tipo, su nivel y a cuántos chunks está; al elegir una, se construye si hace falta (`construirRegion`) y el destino es su centro;
  - un nivel arriba o abajo en la misma `cx, cy` (`Level up` / `Level down`). Bajo tierra casi todo es roca: si no hay un tile libre cerca, se excava el de destino (su `pisoEquivalente` o `piso_tierra`).

  `teletransportar(actor, destino)` (en `entidades/debug/mundo.ts`) genera el chunk si no existe, busca el tile libre y transitable para el jugador más cercano (`Mapa.buscarTileLibreCercano`), lo mueve (vaciando el tile de origen), descarta su camino y su actividad, llama a `EventManager.actualizarCercania()` (despierta a los de la zona nueva, construye las locaciones cercanas y puebla la fauna) y recalcula su FOV (`actualizarVision`). Si no hay un tile libre en el radio, no lo mueve y la consola lo dice.
- **DBGM-3** (`Reveal map`): agrega a la memoria del jugador todos los tiles de los chunks a `RADIO_DE_REVELAR` (2) chunks o menos de su nivel, como si los hubiera visto (el mismo símbolo que pondría `calcularFOV`), generándolos si hace falta. El mapa del mundo los muestra explorados. El dibujado se rehace entero.
- **DBGM-4** (`See everything`, interruptor de la vista): `queSeVe` trata todos los tiles como visibles, con actores, y a plena luz. No cambia la memoria ni el FOV del jugador ni lo que ven los NPC: solo lo que se dibuja (el tooltip y el modo mirar siguen usando lo que ve el jugador). `DetectorDeCambios` lo compara, así que prenderlo o apagarlo redibuja todo.
- **DBGM-5** (`Advance time`): adelanta el reloj una cantidad de horas (1 a 240) o hasta la próxima hora elegida (`Set time of day`, 0 a 23). Es un salto: solo cambia `Tiempo` (la luz, la fecha, la estación, el clima y la temperatura), no hace correr las necesidades, los efectos, la regeneración ni los fuegos, ni pone al día a los actores. El `proximoTurno` de la cola no cambia.
- **DBGM-6** (`Weather`): fuerza el tiempo que hace en la superficie (`despejado`, `nublado`, `niebla`, `lluvia`, `tormenta`, `nieve`, `ventisca` o `Natural`, que lo devuelve a la semilla), con `forzarTiempo` (nuevo en `meteorologia.ts`; `usarTiempo`, el de los tests, va antes). Es un interruptor (DBG-7): no se guarda.
- **DBGM-7** (`Where am I`): la consola dice la posición (`cx, cy, cz` y la local), la región, la locación, el bioma, el tiempo que hace (su nombre en inglés), la temperatura del aire y la semilla.

### Criterios de aceptación

- `teletransportar` a un tile de un chunk que no existe: el chunk se genera, el jugador está en el tile (o el libre más cercano), el tile de origen queda vacío, `EventManager.estaDormido` es `false` para un actor de la zona nueva y `true` para uno de la vieja.
- `teletransportar` a una pared: queda en el tile libre más cercano.
- `teletransportar` con un camino y una actividad en curso: los dos se descartan.
- `To a location…` a una cripta que no se construyó: la región queda construida y el jugador, en su centro.
- `Level down` en la superficie: el jugador está en `cz` 1, en la misma `cx, cy`, en un tile transitable.
- `Reveal map`: `chunksExplorados` incluye los 25 chunks alrededor del jugador.
- `Advance time` 5 horas: `Tiempo.obtenerTranscurrido()` aumenta 5 horas y las carencias del jugador no cambian.
- `Weather` en `tormenta`: `tiempoEn` de un tile de la superficie es `tormenta`; con `Natural`, el de la semilla. Cargar una partida lo devuelve a la semilla.
- Guardar y cargar conserva la posición después de teletransportarse, la memoria revelada y la hora adelantada.

---

## 5. Los actores

Archivos: `src/entidades/debug/actores.ts` (nuevo), `controllers/controlDebug.ts`, `components/VentanaDebug.tsx`.

### Requisitos

- **DBGA-1** (`Spawn actor`): una `ListaFiltrable` con los actores de los datos (nombre, símbolo, facción, peligrosidad), y después el tile con el cursor (DBGM-1). Se crea con `EntidadFactory.crearEntidad` (entra a la cola si tiene IA) en ese tile o en el libre más cercano, transitable para él. Si el tile está fuera de la zona activa, queda dormido como cualquier otro (`actualizarCercania`).
- **DBGA-2** (`Select actor`): con el cursor, se elige un actor del mapa (sin el jugador; un tile sin actor no se puede elegir). Se abre su **inspector**: definición, `idInstancia`, posición, vida, facción y si es enemigo del jugador, estado de la IA (`aiComp`), su `proximoTurno`, si está dormido (simulación por cercanía), su camino, su actividad y sus efectos. Y sus herramientas:
  - `Kill`: muere como en el juego (`Morir`, con la causa `debug`): deja su cadáver y su inventario, y emite `muerte`.
  - `Remove`: lo saca del mapa y de la cola sin dejar nada.
  - `Full heal` y `Set health`, como en el jugador.
  - `AI state`: cambia el estado de su IA a uno de `ESTADOS_DE_DEBUG` (`idle`, `combat`, `searching`, `flee`). `combat` le pone al jugador como última posición vista e `idle` le borra los agresores.
  - `Effects`: aplicar o quitar un efecto, como en el jugador.
  - `Teleport here`: mueve al jugador al lado del actor.
- **DBGA-3** (`Kill visible enemies`): mata (`Kill`) a todos los enemigos del jugador que él ve.
- **DBGA-4** (`Reputation`): la lista de las facciones (`Facciones.todas`, nuevo) con la reputación del jugador con cada una, y un valor nuevo de −100 a 100 (`cambiarReputacion` con la diferencia, así que avisa si se vuelve hostil).

### Criterios de aceptación

- `Spawn actor` de un goblin junto al jugador: está en el tile, en la cola (no dormido) y actúa en el próximo `avanzar`.
- `Spawn actor` en un tile ocupado: queda en el libre más cercano.
- `Kill` a un goblin con una daga en el inventario: en su tile quedan el cadáver y la daga, y se emitió `muerte`. `Remove`: el tile queda vacío y no está en la cola.
- `AI state` en `flee` a un goblin en combate: su estado es `flee`.
- `Kill visible enemies` con un goblin a la vista, otro detrás de una pared y un aldeano neutral a la vista: muere solo el primero.
- `Reputation` con la aldea en −40: `hostilPorReputacion` es `true` con un aldeano; en 0, `false`.
- Guardar y cargar conserva los actores creados con el debug, los que se quitaron y la reputación cambiada.

---

## Fuera de alcance

- Sacar el código del debug del build de producción (alcanza con que no se pueda abrir).
- Una consola de comandos de texto (escribir `give sword 3`): todo es por menús, como el resto del juego.
- Editar el terreno o las features tile por tile (un editor de mapas), y cambiar la semilla de una partida empezada.
- Guardar, cargar o duplicar partidas desde el menú (hay una sola guardada).
- Registrar en la partida que se usó el debug.
- Que el debug sirva en los tests: los tests siguen armando el estado con sus helpers (`tests/CLAUDE.md`).

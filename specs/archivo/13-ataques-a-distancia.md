# Especificación: ataques a distancia y arrojar

Punto 13 de la hoja de ruta (`../hoja-de-ruta.md`). Armas que disparan munición (el arco, la honda), arrojar cualquier item y apuntar con el teclado (un cursor, como el modo mirar, con una tecla para pasar de un enemigo al siguiente) o con el mouse (clic sobre el objetivo), viendo la trayectoria y la chance de acertar antes de confirmar.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: armas a distancia, munición y arrojadizos | Hecho | — |
| 2 | Disparar y arrojar | Hecho | 1 |
| 3 | Acciones posibles y apuntar | Hecho | 2 |
| 4 | La interfaz | Hecho | 3 |

### Decisiones de diseño (diciembre 2026)

- **Un arma a distancia es un arma**: `armaComp.disparo` (`daño`, `alcance` y los ids de su `municion`) en un item con `armaComp`. Se equipa en la mano principal como cualquier arma, y su `armaComp.daño` es el de golpear con ella cuerpo a cuerpo (con un arco, poco). Su skill (`armaComp.skill`) es la misma para golpear y para disparar: un arco golpea mal y su skill casi no se practica así.
- **La munición es una pila del inventario**: disparar gasta una unidad de la primera pila que lleva de un id de `disparo.municion` (en el orden de la lista). No hace falta equiparla.
- **Arrojar cualquier item**: una unidad de cualquier item del inventario (no lo que tiene puesto). El daño es el de `arrojadizoComp.daño` (la piedra, la daga, la lanza) o, sin él, `DAÑO_ARROJADO_POR_DEFECTO` (1 a 2), más la bonificación de fuerza. No se puede arrojar algo que pese más de `STR / 4` kg (2.5 kg con `STR` 10: la lanza sí, el escudo no), y el alcance es `⌊STR / 2⌋ − ⌊peso⌋` tiles (como mínimo 1): 5 con `STR` 10 para una piedra, 3 para la lanza.
- **El combate es el mismo**: las fórmulas del punto 9 (puntería contra esquiva, crítico, armadura) con dos cambios. La chance de acertar pierde `PENALIZACION_POR_DISTANCIA` (3 %) por cada tile de distancia después del primero (Chebyshev, como todo el juego), entre los mismos topes de 5 % y 95 %. El daño de un disparo es la tirada del disparo **sin** la bonificación de fuerza (la fuerza es del arco); el de arrojar sí la suma. Consume del `RNG` lo mismo que un golpe: la tirada de acierto y, si acierta, la del daño y la del crítico.
- **Skills**: `arcos` (el arco) y `arrojar` (arrojar y la honda), las dos de `aplica: ataque`, con `+1` a la puntería y al crítico por nivel, como las de armas. Disparar practica la skill del arma; arrojar, `arrojar`. Para que la puntería al arrojar tenga la bonificación de `arrojar` (y no la del arma que tiene en la mano), las cuentas de un ataque arrojado se hacen sobre una vista del actor (`vistaDelAtaque(actor, 'arrojar')`, como `simularEquipo`) en la que `skillDelAtaque` es `arrojar`.
- **La trayectoria**: la línea de Bresenham que ya usa `hayLineaDeVision`, del atacante al objetivo (sin el tile del atacante); si en un sentido la corta un tile opaco y en el otro no, se usa la del otro sentido. Un proyectil no pasa por tiles opacos (paredes, puertas cerradas) y sí por los que solo son intransitables (el agua profunda, las rejas). Si hay un actor en el camino antes del objetivo, no se puede tirar: así no hay disparos a los aliados ni azar sobre a quién le pega.
- **Solo a lo que se ve**: se dispara a un actor que el jugador ve (el tile visible); se arroja a cualquier tile visible, con o sin actor (arrojar a un tile vacío deja el item ahí). Nunca al propio tile.
- **El proyectil queda en el tile del objetivo**, acierte o no, arriba de la pila: las flechas se recogen (no se rompen todavía).
- **Un actor atacado de lejos sabe de dónde vino**: si sobrevive y tiene IA, guarda la posición del atacante en `aiComp.ultimaPosicionVista` y, si no estaba en `combat`, pasa a `combat`: va a buscarlo aunque no lo vea (el esqueleto ve a 7 tiles y el arco tira a 8). La IA no dispara ni arroja todavía (punto 14).
- **Apuntar**: el modo apuntar es como el modo mirar, con el cursor en el objetivo. Empieza en el último objetivo del jugador si lo sigue viendo y, si no, en el enemigo visible más cercano (o en el jugador, si no ve ninguno). Las teclas de movimiento mueven el cursor, Tab pasa al siguiente enemigo visible (de más cerca a más lejos, y vuelve a empezar), Enter o la tecla del comando confirman y Escape cancela. Con el mouse, el cursor sigue al puntero, el clic izquierdo confirma en ese tile y el derecho cancela. Mientras se apunta, el mapa dibuja la trayectoria y el sidebar dice el objetivo, la chance y, si no se puede, por qué; confirmar algo que no se puede lo dice en la consola y sigue apuntando.
- **Con el mouse, sin modos**: con un arma a distancia lista, disparar es la acción por defecto sobre un enemigo lejano (clic izquierdo), y el tooltip lo anticipa (`Left click: shoot (62% to hit).`) mientras el mapa dibuja la trayectoria. El menú contextual tiene `Shoot the goblin (62%)` y `Throw something at the goblin…`, que abre el inventario para elegir qué; el inventario tiene la acción Throw, que entra en el modo apuntar con ese item.
- **Comandos**: `disparar` (`f`, Fire) y `arrojar` (`t`, Throw: abre el inventario en el modo arrojar), los dos en la barra. Tab y Enter, como Escape, no son de ningún comando: son las teclas de un modo.
- **Guardar y cargar conserva** las flechas en el suelo (diferencias del chunk) y en el inventario, y el estado de la IA que fue a buscar a quien le disparó (`ultimaPosicionVista`, que ya se guarda). No hay estado nuevo para guardar; el último objetivo del jugador es de la vista y no se guarda.

### Por qué este orden

1. **Los datos**: qué dispara qué, el daño arrojado y las skills, validados al cargar.
2. **El modelo**: la trayectoria, la chance con la distancia y las acciones, sin interfaz.
3. **Lo que la lógica sabe que se puede hacer** (`accionesPosibles`) y el modo apuntar, que lo usan.
4. **La interfaz**: el dibujo, el sidebar, la consola, el inventario y la barra.

---

## 1. Datos: armas a distancia, munición y arrojadizos

### Problema

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/datos/items.json`, `src/datos/skills.json`, `src/entidades/skills/RegistroDeSkills.ts`, `src/entidades/Item.ts`, `src/mapa/dungeon/DungeonFactory.ts`.

Las armas solo se usan cuerpo a cuerpo, las flechas no sirven para nada y la skill de los arcos quedó para este punto.

### Requisitos

- **DSD-1**: `armaComp.disparo` (opcional): `daño` (una tirada, como `armaComp.daño`), `alcance` (entero, al menos 2) y `municion` (al menos un id). Cada id de `municion` tiene que ser un item apilable; si no, es un error de carga con el archivo, el id y el campo (`items.json: arco_corto: armaComp.disparo.municion.0: ...`).
- **DSD-2**: `arrojadizoComp` (opcional, en los items): `daño` (una tirada). Sin él, el item se arroja con `DAÑO_ARROJADO_POR_DEFECTO`.
- **DSD-3**: Skills nuevas: `arcos` (`bows`) y `arrojar` (`throwing`), de `aplica: ataque`, con `+1` a `punteria` y `+1` a `critico` por nivel. `IDS_SKILLS` agrega `arrojar` (la usa el código).
- **DSD-4**: Contenido. El arco corto (`arco_corto`, `short bow`: golpe 1–2, `arcos`, a dos manos, disparo 3–7 a 8 tiles con `flecha`, 1 kg) y la honda (`honda`, `sling`: golpe 1–1, `arrojar`, disparo 2–5 a 6 tiles con `piedra`, 0.2 kg). `arrojadizoComp`: la piedra 1–3, la daga oxidada 1–4 y la lanza 2–7. El arco y la honda aparecen en las habitaciones del dungeon (con las flechas que ya había).
- **DSD-5**: `Item` lee `arrojadizoComp` con un getter, como los otros componentes. `npm run esquemas` regenera `items.schema.json`.

### Criterios de aceptación

- Un `disparo` sin `alcance`, con un alcance de 1, sin munición, con una munición que no existe o que no es apilable, o con un campo desconocido, es un error de carga con su campo.
- Un `arrojadizoComp` sin `daño` o con un campo desconocido es un error de carga.
- Los datos del juego cargan: el arco dispara flechas, la honda piedras, y `arcos` y `arrojar` son skills de ataque.

---

## 2. Disparar y arrojar

### Problema

Archivos: `src/entidades/combate.ts`, `src/entidades/distancia.ts` (nuevo), `src/entidades/acciones/Disparar.ts` y `Arrojar.ts` (nuevos), `src/entidades/acciones/Atacar.ts`, `src/entidades/skills/bonificaciones.ts`, `src/utils/FOV/FOV.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **DIS-1**: `trayectoria(desde, hasta)` (`FOV.ts`, junto a `hayLineaDeVision`): los tiles de la línea de Bresenham del primero al segundo, sin el primero y con el último; si en ese sentido un tile opaco (sin contar los extremos) la corta y en el otro sentido no, la del otro sentido (en el orden de `desde` a `hasta`). `null` si están en distintos niveles o son la misma posición.
- **DIS-2**: `chanceDeAcertar(atacante, defensor, distancia = 1)` resta `PENALIZACION_POR_DISTANCIA × (distancia − 1)`, entre los topes de siempre. `resolverAtaque(atacante, defensor, dados?, opciones?)` recibe el ataque (por defecto `ataqueDe(atacante)`, el cuerpo a cuerpo) y la distancia; un `Ataque` dice su `tipo` (`cuerpoACuerpo`, `disparo` o `arrojar`) y si suma la fuerza. `ataqueADistancia(actor)` es el disparo del arma de la mano principal (o `null`), y `ataqueArrojando(item)`, el de arrojar el item. `rangoDeDaño` y `dañoEsperado` aceptan el mismo ataque.
- **DIS-3**: `vistaDelAtaque(actor, tipo)`: para `arrojar`, una vista de lectura del actor en la que `skillDelAtaque` es `arrojar` (así `Stats` le da esa bonificación); para los otros tipos, el mismo actor. Las cuentas de arrojar (chance, daño, crítico) usan la vista.
- **DIS-4**: `motivoParaNoDisparar(actor, tile?)` (`entidades/distancia.ts`), en una frase para el jugador, o `undefined`: sin un arma de disparo en la mano principal, `You aren't holding a ranged weapon.`; sin munición, `You have no arrows.` (el plural de la primera munición del arma); con un tile: el propio, `You can't shoot yourself.`; uno que no ve, `You can't see there.`; sin actor, `There's nobody there.`; más lejos que el alcance, `It's out of range (8 tiles).`; un actor que no es su enemigo, el motivo de atacar (`It's not your enemy.`); con la trayectoria cortada, `Something is in the way.`; con un actor en el camino, `The goblin is in the way.`
- **DIS-5**: `motivoParaNoArrojar(actor, item, tile?)`, igual: un item que no está en su inventario (lo puesto tampoco), `You aren't carrying it.`; más pesado que `STR / 4` kg, `It's too heavy to throw.`; con un tile, el propio (`You can't throw it at your feet.`), uno que no ve, fuera del alcance de arrojar (`alcanceDeArrojar(actor, item)`), cortado o con un actor en el camino, como al disparar; en un tile con un actor que no es su enemigo, el motivo de atacar. A un tile vacío se puede. `algoParaArrojar(actor)`: si lleva algo que puede arrojar.
- **DIS-6**: `Acciones.disparar(actor, tile, dados?)`: si hay un motivo, devuelve `false` y no hace nada. Si no, saca una unidad de la munición del inventario (`municionPara(actor)`: la pila), resuelve el ataque con la distancia, le resta el daño al objetivo, emite `ataque` (con `tipo: 'disparo'` y el `proyectil`), practica (el atacante la skill del arma; el defensor, si sobrevive, como en `Atacar`), mata si corresponde (`muerte`) y deja la unidad arriba de la pila del tile del objetivo. Cuesta un turno normal.
- **DIS-7**: `Acciones.arrojar(actor, item, tile, dados?)`: lo mismo con una unidad del item y `tipo: 'arrojar'` (practica `arrojar`); en un tile sin actor, la unidad cae ahí sin tirar dados. Siempre emite `arrojar` (`actor`, `item`: la pila del tile en que quedó, `tile` y, si había, `objetivo`). Cuesta un turno normal.
- **DIS-8**: El evento `ataque` trae `tipo` (`cuerpoACuerpo` en los golpes) y, en los ataques a distancia, `proyectil` (la unidad disparada o arrojada).
- **DIS-9**: Un actor con IA que recibe un ataque a distancia y sobrevive guarda la posición del atacante en `aiComp.ultimaPosicionVista` y, si no estaba en `combat`, pasa a `combat` (sin actuar en ese momento: actúa en su turno).

### Criterios de aceptación

- `trayectoria` de (0,0) a (3,1) son tres tiles, el último el destino; con una pared en el camino de ida y no en el de vuelta, la de vuelta; en distintos niveles, `null`.
- Con la misma puntería y esquiva, la chance es 75 % a distancia 1, 72 % a 2 y 54 % a 8; nunca menos de 5 %.
- El jugador con el arco y 10 flechas le dispara a un goblin a 4 tiles: le quedan 9, la flecha queda en el tile del goblin, `ataque` trae `tipo: 'disparo'` y el daño sale del disparo sin la fuerza (con `STR` 14, una tirada de 5 hace 5). Practica `arcos`, no `desarmado`. Con dados fijos, el `RNG` queda igual que después de un golpe.
- Sin flechas, sin arco, a 9 tiles, a un tile que no ve, con una pared o un goblin en el camino, o a un neutral: no dispara, no gasta nada y el motivo es el de DIS-4.
- Arrojar una piedra de una pila de 5 a un goblin: quedan 4, la piedra queda en su tile, el daño suma la fuerza y se practica `arrojar`; con `arrojar` en nivel 3 y una daga en la mano, la puntería del ataque arrojado tiene `+3 (throwing 3)` y no la de `armas_cortas`.
- Arrojar el pan a un tile vacío lo deja ahí, emite `arrojar` sin objetivo y no usa el `RNG`. La cota de malla es muy pesada; lo que tiene puesto no se arroja; a 6 tiles una piedra está fuera de alcance con `STR` 10.
- Un esqueleto en `quieto` al que le disparan desde fuera de su visión pasa a `combat` con `ultimaPosicionVista` en el jugador, y en su turno da un paso hacia él.
- Guardar y cargar con flechas disparadas en el suelo las conserva.

---

## 3. Acciones posibles y apuntar

### Problema

Archivos: `src/entidades/acciones/accionesPosibles.ts`, `src/vistas/gamescreen/controllers/apuntar.ts` (nuevo), `PlayerViewController.ts`, `comandos.ts`, `teclas.ts`, `menuContextual.ts`, `src/store/store.ts`.

### Requisitos

- **APU-1**: `accionesPosibles` agrega, en un tile visible con otro actor (a cualquier distancia): `disparar` (`Shoot the goblin (62%)`, con la chance redondeada, o el motivo de DIS-4), solo si el actor tiene un arma de disparo en la mano principal; y `arrojar` (`Throw something at the goblin…`, con el motivo si no lleva nada para arrojar). Van después de atacar y antes de abrir y caminar: con el arco y un enemigo lejano, disparar es la acción por defecto (el clic). `ejecutarAccion` hace `disparar`; `arrojar`, como `mirar`, lo resuelve la vista (abre el inventario). `buscarAccion` sin la acción da `You aren't holding a ranged weapon.` o `There's nobody there.`
- **APU-2**: Comandos `disparar` (`f`, `Fire`) y `arrojar` (`t`, `Throw`), en el grupo Actions y en la barra. `disparar` entra en el modo apuntar o, si no puede disparar (`motivoParaNoDisparar` sin tile), lo dice en la consola. `arrojar` abre el inventario en el modo `arrojar` (o dice `You have nothing to throw.`).
- **APU-3**: El modo apuntar (`apuntado` en el store): el tipo (`disparar` o `arrojar`, con el índice del item en el inventario), la posición del cursor, la trayectoria hasta él (las posiciones que dibuja el mapa), el título (`Shooting: short bow (9 arrows)`, `Throwing: stone`), las líneas del objetivo (`describirTile`), la chance (`62% to hit`) o el motivo, y el alcance (`Range 8`). El cursor empieza en el último objetivo del jugador si sigue vivo y a la vista, si no en el enemigo visible más cercano y, si no hay, en el jugador.
- **APU-4**: Apuntando, `PlayerViewController` se queda con todas las teclas: las de movimiento mueven el cursor, Tab pasa al siguiente enemigo visible (por distancia, con vuelta al primero), Enter o una tecla del comando confirman, y Escape sale. Confirmar con un motivo lo dice en la consola y sigue apuntando; sin motivo sale del modo, recuerda el objetivo (el actor del tile) y hace la acción por `EventManager.accionDelJugador`. Fuera del turno del jugador no hace nada.
- **APU-5**: Apuntando, el mouse: el cursor sigue al puntero (al cambiar de celda), el clic izquierdo pone el cursor y confirma, el clic derecho sale del modo (no abre el menú). Un botón de la barra sale del modo y hace su comando, como con el modo mirar.
- **APU-6**: El menú contextual muestra `disparar` con la tecla de `disparar` y `arrojar` con la de `arrojar`; elegir `arrojar` abre el inventario en el modo `arrojar` con ese tile como objetivo, y elegir un item lo arroja ahí (o dice por qué no).

### Criterios de aceptación

- Con el arco y flechas, un goblin a 5 tiles tiene `Shoot the goblin (66%)` (o la chance que corresponda) como acción por defecto; sin el arco, la acción por defecto sigue siendo caminar y no hay `disparar`; adyacente, la por defecto es atacar y disparar está después.
- `f` con el arco y dos goblins a la vista pone el cursor en el más cercano; Tab lo pasa al otro y después vuelve; `f` dispara al que tiene el cursor y sale del modo. La próxima vez, el cursor empieza en ese goblin.
- `f` sin arco no entra en el modo y la consola dice `You aren't holding a ranged weapon.`
- Apuntando a una pared o fuera de alcance, Enter dice el motivo y sigue en el modo; Escape sale sin gastar el turno.
- `t`, elegir las piedras y confirmar con Enter sobre un goblin: le arroja una piedra.
- Clic derecho en un goblin, `Throw something at the goblin…`, elegir la piedra: se la arroja.

---

## 4. La interfaz

### Problema

Archivos: `GameScreenVC.tsx`, `SideBarVC.tsx`, `VentanaInventario.tsx`, `controlInventario.ts`, `barraDeAcciones.ts`, `utils/tooltip.ts`, `utils/mensajesDeCombate.ts`, `utils/mensajesDeItems.ts`, `utils/describirItem.ts`, `utils/describirEquipo.ts`.

### Requisitos

- **DII-1**: Apuntando, el mapa dibuja la trayectoria (una marca en cada tile) y el cursor en el objetivo, en rojo si no se puede. Sin apuntar, si la acción por defecto del tile bajo el mouse es disparar, dibuja su trayectoria y el tooltip agrega `Left click: shoot (62% to hit).`
- **DII-2**: El sidebar, apuntando, muestra el título, las líneas del objetivo, la chance o el motivo, el alcance y las teclas del modo (`directions: move · Tab: next target · Enter / f: shoot · Esc: cancel`).
- **DII-3**: La consola: `You shoot the goblin: 4 damage.`, `You shoot at the goblin and miss.`, `You throw a stone at the goblin: 2 damage.`, `You throw a stone at the goblin and miss.`, y de otros actores `The goblin shoots you: 3 damage.`, `The goblin shoots at you and misses.`, `The goblin throws a stone at you...` (con `Critical!` delante, como siempre). Arrojar a un tile vacío: `You throw the bread.`
- **DII-4**: El inventario tiene el modo `arrojar` (`Throw what?`, o `Throw what at the goblin?` con un objetivo): todos los items que lleva, con el motivo de DIS-5 en los que no se pueden arrojar (con el objetivo, también el alcance). Viendo, cada item tiene la acción Throw (tecla de `arrojar`), deshabilitada con el motivo, que cierra la ventana y entra en el modo apuntar con ese item.
- **DII-5**: `describirItem`: un arma de disparo, `Ranged: damage 3–7, range 8, shoots arrows.`; un item con `arrojadizoComp`, `Thrown: damage 1–3.`
- **DII-6**: El sidebar muestra, debajo del ataque, el disparo del arma si tiene una: `Ranged 3–7 (9 arrows)` o `Ranged 3–7 (no arrows)`.
- **DII-7**: La barra: Fire y Throw deshabilitados con su motivo (sin arma o sin munición; sin nada para arrojar).

### Criterios de aceptación

- Apuntando a un goblin a 4 tiles, el store tiene las 4 posiciones de la trayectoria y el sidebar muestra `Shooting: short bow (10 arrows)`, el goblin y la chance.
- Con el arco, el tooltip sobre un goblin lejano dice `Left click: shoot (…% to hit).`, y sin el arco no.
- Los mensajes de DII-3 salen tal cual para disparos y arrojados del jugador y de otros, aciertos y fallos.
- El inventario en el modo `arrojar` muestra la cota de malla deshabilitada con `It's too heavy to throw.`; Throw en el modo ver entra en el modo apuntar con ese item.
- Al resaltar el arco se ve `Ranged: damage 3–7, range 8, shoots arrows.`; la piedra, `Thrown: damage 1–3.`
- El sidebar con el arco y 10 flechas dice `Ranged 3–7 (10 arrows)`.
- Sin arco, el botón Fire está deshabilitado con `You aren't holding a ranged weapon.`

### Fuera de alcance

Que la IA dispare o arroje (14: el arquero goblin); que las flechas se rompan o se pierdan, y que un disparo fallado siga de largo; carcajes y munición equipada; recargar (ballestas); efectos al romperse un item arrojado (pociones que salpican); disparar sobre un aliado o a ciegas; cubrirse detrás de algo (cobertura parcial); el tamaño de los objetivos; armas arrojadizas que vuelven a la mano; disparar mientras se camina; que la skill del arco no se practique al golpear con él.

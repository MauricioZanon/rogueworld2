# Especificación: contenedores

Punto 24 de la hoja de ruta (`hoja-de-ruta.md`). Hasta ahora los items estaban en el suelo o en el inventario, y de un tile con varios solo se podía recoger la pila de arriba (`archivo/05-pilas-de-items.md` lo dejó para este punto). Con esto llegan los **contenedores**: cofres, barriles y sarcófagos que guardan items (algunos cerrados con llave), **mochilas** que dejan cargar más, y una **pantalla de dos columnas** (el inventario y lo que hay cerca: un contenedor o el suelo) para pasar items de un lado al otro con un clic.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: contenedores, cerraduras de cofres y mochilas | Hecho | — |
| 2 | Contenedores | Hecho | 1 |
| 3 | Cofres cerrados con llave | Hecho | 1, 2 |
| 4 | Mochilas | Hecho | 1 |
| 5 | Contenido | Hecho | 1 |
| 6 | Interfaz: la pantalla de dos columnas | Hecho | 2, 3 |

### Decisiones de diseño (diciembre 2026)

- **Un contenedor es una feature** con `contenedor` (`capacidad`, en kg): los items de su tile están **adentro**. Las features son definiciones compartidas (flyweight) y los items del tile ya son estado que se guarda (las diferencias del chunk), así que un cofre no agrega estado nuevo: guardar y cargar conserva lo que tiene adentro sin código nuevo. Es como los muebles contenedores de CDDA.
- **Lo de adentro no se ve**: el mapa dibuja el cofre, no el item de arriba; la memoria del jugador recuerda el cofre; mirar, el tooltip y el sidebar no nombran lo de adentro. Se ve al abrirlo.
- **La capacidad limita lo que se guarda a propósito** (el jugador, con la pantalla o soltando). Lo que cae en el tile de un contenedor (lo que deja quien muere encima, una flecha, lo que no entra en el inventario al recolectar o craftear) cae adentro aunque pase la capacidad: tirarlo a un tile de al lado complicaría todo para un caso raro.
- **Alcance**: el propio tile y los de al lado, como craftear. Recoger y soltar aceptan un tile de al lado (y un contenedor); un tile con otro actor, intransitable o que el actor no ve, no.
- **Cada pasada es un turno**, como recoger y soltar. La pantalla queda abierta: después de cada pasada los demás actúan hasta el siguiente turno del jugador; si aparece un enemigo o el jugador pierde vida, la pantalla se cierra y la consola dice por qué (como el camino del clic). Pasar todo de una vez son varios turnos seguidos, con la misma vigilancia.
- **Craftear usa lo que hay en los contenedores de alrededor**, como el suelo: un banco de trabajo junto a un cofre con los materiales es un taller. Lo de un contenedor cerrado con llave no cuenta.
- **Cofres cerrados con llave** (lo que `archivo/20-cerraduras-y-barreras.md` dejó para este punto): un contenedor con `cerradura` no se abre hasta abrirle la cerradura con su llave o forzarla (ganzúa o pata de cabra), con las mismas reglas, acciones y actividades que una puerta; queda en un cofre común (o roto). `cerradura.llave` pasa a ser opcional: una cerradura sin llave (perdida hace siglos) solo se fuerza.
- **Las mochilas no guardan items**: el inventario es solo peso, así que una bolsa adentro del inventario no cambia nada. Una mochila es un item de la ranura `espalda` con un modificador de `pesoMaximo` (la de cuero, `+15` kg), con lo que ya hace el equipo. No se puede quitar (ni cambiar por otra con menos) si el jugador quedaría cargando más de lo que puede: llevar de más todavía no tiene consecuencias y sería una trampa.
- **La IA no usa contenedores**: ni guarda, ni saca, ni abre cofres.
- **Guardar y cargar conserva** lo que hay en cada contenedor (y en el suelo), los cofres abiertos o forzados, y la mochila puesta con su peso máximo.

### Por qué este orden

1. **Los datos**: el componente `contenedor`, la cerradura en las features y la llave opcional.
2. **Contenedores**: qué hay adentro, cuánto entra, recoger y soltar de un tile de al lado o de un contenedor.
3. **Cofres cerrados con llave**: las cerraduras de las features.
4. **Mochilas**: el peso máximo y no poder quitarse una cargando de más.
5. **El contenido**: los cofres, barriles y sarcófagos, las mochilas y sus recetas, y dónde aparecen.
6. **La interfaz**: la pantalla de dos columnas, el comando, abrir un cofre con el clic y los avisos.

---

## 1. Datos: contenedores, cerraduras de cofres y mochilas

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/Entidad.ts`.

### Requisitos

- **CTD-1**: Una feature puede tener `contenedor`: `{ capacidad }` (kg, > 0).
- **CTD-2**: Una feature puede tener `cerradura` (el mismo esquema que la de los terrenos), solo si es un contenedor. Al cargar: `queda` y `rota` son features contenedoras sin `cerradura`.
- **CTD-3**: `cerradura.llave` es opcional, en los terrenos y en las features: sin ella, la cerradura solo se fuerza.

### Criterios de aceptación

- Los datos cargan. Un `contenedor` con capacidad 0, una feature con `cerradura` que no es un contenedor y una cerradura de feature cuyo `queda` no es un contenedor no cargan, y el error nombra el archivo, el id y el campo.

---

## 2. Contenedores

Archivos: `src/entidades/contenedores.ts` (nuevo), `src/mapa/Tile.ts`, `src/utils/FOV/FOV.ts`, `src/entidades/acciones/Recoger.ts`, `src/entidades/acciones/Soltar.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/entidades/crafteo/crafteo.ts`, `src/entidades/recoleccion.ts`.

### Requisitos

- **CTN-1**: `contenedorDe(tile)`: la feature contenedora del tile, o `null`. `Tile.itemsVisibles` (y `itemVisible`, el de arriba): los items del tile, o ninguno si es un contenedor. El símbolo del tile y la memoria del jugador usan el item visible.
- **CTN-2**: `itemsAccesibles(tile)`: los items del tile, o ninguno si su contenedor está cerrado con llave. `pesoGuardado(tile)`, `capacidadLibre(tile)` (`Infinity` en el suelo) y `cantidadQueEntra(tile, item)` (cuántas unidades de la pila entran por peso).
- **CTN-3**: `motivoParaNoAlcanzar(actor, tile)`: por qué no puede tocar los items del tile: lejos (`It's too far away.`; sirve el propio o uno al lado), otro actor (`The goblin is in the way.`), un terreno intransitable (`You can't reach there.`) o cerrado con llave (`The wooden chest is locked.`).
- **CTN-4**: `Acciones.recoger(actor, item, cantidad?, tile?)`: el tile, por defecto el del actor, puede ser uno de al lado; no recoge si `motivoParaNoAlcanzar` o si no le entra.
- **CTN-5**: `Acciones.soltar(actor, item, cantidad?, tile?)`: igual; en un contenedor, solo si entra (`motivoParaNoGuardar(actor, tile, item, cantidad)`: `The wooden chest is full.`, o el de CTN-3).
- **CTN-6**: `lugaresCercanos(actor)`: los tiles cuyos items puede tocar el actor, en orden: el propio y los de al lado (en el orden de `Direcciones.TODAS`) que tienen un contenedor (también cerrado con llave, con su motivo) o items visibles.
- **CTN-7**: `accionesPosibles` ofrece `abrirContenedor` (`Open the wooden chest`) en el propio tile y en uno de al lado que se vea, con el motivo de CTN-3. Va antes de caminar, así que es la acción por defecto del clic en un cofre de al lado; en el propio tile reemplaza a recoger (lo de adentro no se recoge sin verlo). No la ejecuta la lógica: la vista abre la pantalla (como mirar).
- **CTN-8**: Craftear (`itemsCercanos`, `nivelDeCualidadCerca`) y carnear (`recursoDe`) usan los items accesibles de los tiles; carnear, solo los visibles (no se carnea adentro de un cofre).

### Criterios de aceptación

- En un cofre con pan, el tile se dibuja como cofre y el jugador recuerda el cofre; mirar no nombra el pan.
- El jugador saca el pan de un cofre de al lado (un turno) y guarda una espada; un cofre con 2 kg libres no acepta 3 kg (`The wooden chest is full.`) y sí 2 kg de una pila de 3.
- No se toca lo de un tile a 2 de distancia, con otro actor o detrás de una pared.
- Con troncos en un cofre de al lado, se puede craftear lo que los pide; si el cofre está cerrado con llave, no.
- Guardar y cargar conserva lo que hay en un cofre.

---

## 3. Cofres cerrados con llave

Archivos: `src/entidades/acciones/Cerraduras.ts`, `src/entidades/acciones/puertas.ts`, `src/entidades/actividades/forzar.ts`, `src/entidades/acciones/accionesPosibles.ts`.

### Requisitos

- **CTC-1**: `cerraduraDe(tile)`: la cerradura de la feature o, si no tiene, la del terreno, con la parte y su definición. Abrir con la llave, forzar con una ganzúa o una pata de cabra y la chance la usan: una feature con cerradura queda en `cerradura.queda` (o `rota`). Una cerradura sin llave: `It's locked and has no key: you need something to force it open, like a lockpick or a crowbar.`.
- **CTC-2**: `accionesPosibles` ofrece en un contenedor cerrado con llave, en el propio tile o al lado: `Unlock the wooden chest`, `Pick the lock` y `Pry the wooden chest open`, con sus motivos.
- **CTC-3**: Las actividades y los mensajes nombran lo que se abre: `Prying the wooden chest open`, `You unlock the wooden chest with the iron key.`, `You pry the wooden chest open, breaking the lock.`.

### Criterios de aceptación

- Un cofre cerrado con llave no se abre (`The wooden chest is locked.`); con la ganzúa, al lograrlo, es un cofre común y lo de adentro se puede sacar; con la pata de cabra queda roto (sin cerradura).
- Un cofre sin llave dice que no tiene llave y cómo se fuerza.
- Guardar y cargar con un cofre forzado lo conserva forzado.

---

## 4. Mochilas

Archivos: `src/entidades/equipo.ts`, `src/entidades/acciones/Desequipar.ts`, `src/entidades/acciones/Equipar.ts`.

### Requisitos

- **MOC-1**: Una mochila es un item con `armaduraComp` en la ranura `espalda` y un modificador de `pesoMaximo`: puesta, el jugador carga más.
- **MOC-2**: `motivoParaNoQuitar(actor, ranura)` (desequipar) y el de equipar algo que quita lo de esa ranura: si sin eso el jugador cargaría más de lo que puede, `You'd be carrying too much without the leather backpack: 41/30 kg.`.

### Criterios de aceptación

- Con la mochila de cuero puesta, el peso máximo sube 15 kg y se puede recoger lo que antes no entraba.
- Cargando más de lo que se podría sin ella, quitársela no se puede y lo dice; soltando algo, sí.
- Guardar y cargar con la mochila puesta conserva el peso máximo.

---

## 5. Contenido

Archivos: `src/datos/features.json`, `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/actores.json`, `src/mapa/dungeon/DungeonFactory.ts`, `src/mapa/cueva/CuevaFactory.ts`, `src/mapa/cementerio/CementerioFactory.ts`, `src/mapa/builder/WorldBuilder.ts`.

### Requisitos

- **CTX-1**: Features: el cofre (`cofre`, `wooden chest`, 60 kg; se construye y se desarma), el cofre cerrado con llave (`cofre_cerrado`, también `wooden chest`, de otro color: la descripción dice `It's locked.`; sin llave, dificultad 20; queda en el cofre o, forzado con la pata de cabra, en el cofre roto), el cofre roto (`cofre_roto`, `broken chest`), el barril (`barril`, `barrel`, 40 kg) y el sarcófago, que pasa a ser un contenedor (50 kg).
- **CTX-2**: Items: la bolsa de fibra (`bolsa_fibra`, `fiber sack`, `espalda`, `+6` kg) y la mochila de cuero (`mochila_cuero`, `leather backpack`, `espalda`, `+15` kg).
- **CTX-3**: Recetas: el cofre (`muebles`, troncos y algo para martillar, `carpinteria`; se conoce al empezar), la bolsa de fibra (`ropa`, fibra, algo para cortar, `sastreria`; al empezar) y la mochila de cuero (`ropa`, cuero y fibra, `sastreria` 1, con la práctica).
- **CTX-4**: El dungeon: el item de una de cada dos habitaciones con item va adentro de un cofre (sin azar), y la habitación más alejada de la entrada tiene un cofre cerrado con llave con la mochila de cuero, una poción de curación y monedas.
- **CTX-5**: La cueva de los goblins tiene barriles (`CANTIDAD_BARRILES`) con pan, bayas y flechas, repartidos como las fogatas (por su orden, sin azar).
- **CTX-6**: Algunos sarcófagos de la cripta (uno de cada tres nichos, sin azar) guardan monedas o un hueso.
- **CTX-7**: El claro inicial tiene un cofre (`COFRE_INICIAL` en `WorldBuilder.ts`) con la fibra para la bolsa.

### Criterios de aceptación

- Los datos cargan, toda receta nueva se puede aprender y el claro inicial alcanza para hacer la bolsa de fibra.
- El dungeon tiene un cofre cerrado con llave en la habitación más alejada, con la mochila de cuero adentro; la cueva tiene barriles con algo adentro.
- La generación sigue siendo determinista con la semilla.

---

## 6. Interfaz: la pantalla de dos columnas

Archivos: `src/vistas/gamescreen/controllers/controlContenedores.ts` (nuevo), `components/VentanaContenedores.tsx` (nuevo), `components/CapaDeVentanas.tsx`, `controllers/teclas.ts`, `controllers/comandos.ts`, `controllers/barraDeAcciones.ts`, `controllers/accionesDelJugador.ts`, `controllers/menuContextual.ts`, `utils/mensajesDeItems.ts`, `utils/mensajesDeBarreras.ts`, `utils/describirTile.ts`, `utils/sincronizarSidebar.ts`, `store/store.ts`.

### Requisitos

- **CTI-1**: Comando `transferir` (`Move items`, teclas `v` y `/`, en la barra): abre la pantalla en el primer lugar de `lugaresCercanos` (el propio tile). Abrir un cofre (`abrirContenedor`: el clic, el menú contextual, `g` parado sobre un cofre) la abre en ese lugar; el clic en un cofre de al lado que no se abre dice por qué, en vez de caminar hasta él. El menú contextual del propio tile con varios items ofrece `Choose what to pick up…`, que también la abre.
- **CTI-2**: La pantalla (`contenedores` en el store: los lugares, el elegido y el inventario, armados por `controlContenedores.ts`) tiene dos columnas: el inventario (`You`, con el peso y el máximo) y el lugar elegido (`Wooden chest (north)` con lo guardado y la capacidad, o `Ground here`), cada una con sus items. Arriba, una pestaña por lugar (un clic o Tab); un lugar cerrado con llave muestra su motivo en vez de los items.
- **CTI-3**: Las flechas arriba y abajo mueven el resaltado en la columna activa; izquierda y derecha cambian de columna (también un clic en la columna). Enter o un clic en un item lo pasa al otro lado: una pila de más de una unidad pregunta cuántas (el selector, que empieza en todas las que entran). Lo que no entra está deshabilitado con el motivo (`You can't carry more: 29/30 kg.`, `The wooden chest is full.`). La tecla de recoger (`g`) o el botón `Take all` pasan todo lo que entra del lugar al inventario, de a una pila por turno; si algo no entra, la consola lo dice una vez (`The rest doesn't fit: 29.7/30 kg.`). Al resaltar un item se ve su descripción.
- **CTI-4**: Cada pasada es un turno del jugador: después, los demás actúan hasta su turno siguiente, sin cerrar la pantalla. Si apareció un enemigo a la vista o el jugador perdió vida, la pantalla se cierra y la consola lo dice (`You stop: you see a goblin.`, `You stop: you've been hurt.`); si muere, se cierra.
- **CTI-5**: La consola dice lo que pasa entre el inventario y un contenedor (`You take from the wooden chest: bread.`, `You put in the wooden chest: 5 arrows.`); con el suelo, como siempre (`You pick up: …`, `You drop: …`). Los mensajes de las cerraduras nombran el cofre.
- **CTI-6**: La descripción de un contenedor (mirar, tooltip) dice `wooden chest` y, cerrado con llave, `It's locked.`; no nombra lo de adentro. Los items del tile del jugador en el sidebar no incluyen lo de adentro de un cofre.

### Criterios de aceptación

- `v` abre la pantalla con el suelo del jugador; Tab pasa al cofre de al lado; Enter sobre el pan del cofre lo pasa al inventario, la pantalla sigue abierta y pasó un turno; la consola dice `You take from the wooden chest: bread.`.
- Pasar 20 flechas pregunta cuántas; elegir 5 deja 15.
- `g` con la pantalla abierta pasa todo lo que entra; lo que no entra queda y la consola no se llena de errores.
- Un goblin que aparece mientras se pasan items cierra la pantalla con su aviso.
- El clic en un cofre de al lado abre la pantalla en ese cofre; en un cofre cerrado con llave, la consola dice `The wooden chest is locked.`.
- La ayuda muestra el comando en `Actions`.

### Fuera de alcance

Items que guardan items (bolsas con contenido, carcajs, odres: el inventario es solo peso), volumen además del peso, contenedores que se cargan (un carro), que la IA guarde o saque cosas o abra cofres, trampas en los cofres, volver a cerrar un cofre con llave, cofres que se queman o se rompen a golpes, ordenar y filtrar las columnas, pasar entre dos lugares sin pasar por el inventario, y que llevar de más tenga consecuencias (más lento, más cansancio).

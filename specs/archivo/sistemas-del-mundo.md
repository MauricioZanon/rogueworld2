# Especificación: sistemas del mundo

Los sistemas que necesitan las locaciones nuevas (aldea, castillo, pantano, campamento de bandidos, mina...). Cada uno se implementa por separado, en el orden de la tabla. Mismo formato y flujo que `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests de jest antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Puertas | Hecho | — |
| 2 | Agua como terreno | Hecho | — |
| 3 | Facciones | Hecho | — |
| 4 | Items e inventario | Hecho | 1 (no se cierra una puerta con items) |

### Por qué este orden

1. **Puertas**: el cambio más chico, y el que más locaciones destraba (aldea, castillo, posada, prisión). Introduce el patrón de terrenos que se transforman en otros, que el agua no necesita pero los items sí respetan.
2. **Agua**: introduce el costo de movimiento por terreno, que cambia el `EventManager` y el A*. Va antes que las facciones para que el A* ya tenga sus opciones nuevas cuando la IA empiece a perseguir a otros actores.
3. **Facciones**: cambia la percepción y el combate de toda la IA. Es el cambio de comportamiento más grande.
4. **Items**: el sistema más grande, y el único que agrega estado nuevo a los actores (el inventario, que se serializa) y una pantalla nueva.

---

## 1. Puertas

### Problema

- Las habitaciones del dungeon se comunican por un hueco en la pared, y el mausoleo del cementerio tiene un hueco como puerta. No hay forma de separar espacios que se puedan abrir y cerrar: es lo que necesitan las casas de una aldea, un castillo o una prisión.

### Requisitos

- **PUERTA-1**: Una puerta es un terreno. Una puerta cerrada tiene el campo `abrir` (el id del terreno en que se convierte al abrirla) y una abierta, el campo `cerrar`. Así lo hace CDDA, y así `estaLibre`, el FOV y el A* siguen mirando solo el terreno.
- **PUERTA-2**: Al cargar los datos, `abrir` y `cerrar` tienen que ser terrenos existentes y no abstractos.
- **PUERTA-3**: La puerta cerrada es intransitable y opaca; la abierta, transitable y transparente.
- **PUERTA-4**: `Acciones.abrir(actor, tile)` convierte la puerta cerrada en abierta y consume el turno. `Acciones.cerrar(actor, tile)` hace lo contrario, salvo que haya un actor en el tile; si no puede, no consume el turno.
- **PUERTA-5**: Solo abren puertas los actores con el flag `ABRE_PUERTAS` (el jugador y los goblins; los no muertos no). `bump` contra una puerta cerrada la abre si el actor puede.
- **PUERTA-6**: Al abrir o cerrar una puerta que el jugador ve, se recalcula su FOV.
- **PUERTA-7**: El A* acepta la opción `abrePuertas`: con ella, las puertas cerradas son transitables, con un paso extra de costo (el de abrirlas). La IA de combate y los caminos del jugador la usan según el flag.
- **PUERTA-8**: Siguiendo un camino, el jugador abre la puerta cerrada que tiene adelante (un turno) y sigue.
- **PUERTA-9**: Tecla `c`: cierra la única puerta abierta adyacente; si hay varias, pide la dirección (numpad; Escape cancela); si no hay ninguna, lo avisa en la consola.
- **PUERTA-10**: El dungeon pone puertas en las entradas entre habitaciones, y el mausoleo tiene una puerta.

### Criterios de aceptación

- Los datos con `abrir: "no_existe"` o con `cerrar` apuntando a una feature no cargan, con un error que nombra el campo.
- Un goblin hace `bump` contra una puerta cerrada: queda abierta, el goblin no se movió y consumió el turno. Un zombi hace lo mismo: la puerta sigue cerrada y no consumió el turno.
- `cerrar` con un actor en la puerta devuelve `false` y la puerta sigue abierta.
- El jugador ve una puerta cerrada a 3 tiles con un pasillo detrás: no ve el pasillo. La abre otro actor: el jugador ve el pasillo sin moverse.
- A* de un lado al otro de una pared con una puerta cerrada: `null` sin `abrePuertas`; con `abrePuertas`, pasa por la puerta.
- Un goblin en combate con el jugador detrás de una puerta cerrada la abre y después avanza.
- El jugador sigue un camino que cruza una puerta cerrada: un turno la abre (sigue en su lugar), el siguiente entra en ella.
- `c` con una puerta abierta al lado la cierra; con dos, espera la dirección; con ninguna, agrega un mensaje a la consola y no consume el turno.
- En el dungeon generado, cada entrada entre habitaciones es una puerta, y se puede llegar a todas las habitaciones abriendo puertas.

### Diseño propuesto

- Terrenos `puerta_cerrada` (`+`, intransitable y opaca, `abrir: puerta_abierta`) y `puerta_abierta` (`'`, `cerrar: puerta_cerrada`) en `terrenos.json`. Las referencias se validan en `referenciasInvalidas`, junto a `pisoEquivalente`.
- `utils/FOV/FOV.ts`: `refrescarVisionDelJugador(tile)` recalcula el FOV del jugador si ve ese tile.
- `aStar(origen, destino, opciones)`, con `opciones = { maxNodos, puedePasar, abrePuertas }`.
- La dirección pendiente de `c` está en el store (`accionPendiente`) para que el sidebar la muestre.
- El dungeon convierte las entradas en puertas; al validar el área de una habitación nueva, una puerta cuenta como piso (no se puede tapar).

### Fuera de alcance

- Puertas con llave o trabadas (necesitan items de llave y la acción de forzar): punto 20 de la hoja de ruta.
- Romper puertas (los zombis, por ahora, no pasan): punto 20 de la hoja de ruta.
- Que la IA cierre las puertas detrás de sí.

---

## 2. Agua como terreno

### Problema

- Todos los terrenos transitables cuestan lo mismo, y todo terreno intransitable bloquea también la vista. Un pantano, un río o un lago necesitan agua que ralentice o que no se pueda cruzar pero sí ver a través de ella.

### Requisitos

- **AGUA-1**: Un terreno puede tener `costoMovimiento` (número, 1 o más; sin el campo, 1): cuánto más tarda el próximo turno de un actor que entra en él.
- **AGUA-2**: Terrenos `agua_poco_profunda` (transitable, `costoMovimiento: 2`) y `agua_profunda` (intransitable y no opaca: se ve a través de ella; nadar queda para después).
- **AGUA-3**: Al avanzar a un tile, el actor queda con el multiplicador del terreno de destino, y el `EventManager` lo aplica al reprogramarlo y lo vuelve a 1. Una acción que no es moverse no cambia el costo.
- **AGUA-4**: El A* suma el costo del terreno de cada paso: prefiere rodear el agua poco profunda si el desvío es más corto en tiempo. La heurística sigue siendo admisible porque ningún costo es menor que 1.
- **AGUA-5**: Las dos aguas aparecen en el muestrario de la zona inicial.

### Criterios de aceptación

- `costoMovimiento: 0.5` o `"2"` en los datos es un error.
- Un actor avanza a agua poco profunda: su próximo turno llega el doble de tarde que si avanzara a pasto (con la misma semilla). Después de un paso por pasto vuelve a costar lo normal.
- Atacar desde el agua cuesta lo normal.
- A* con un charco de agua poco profunda en línea recta y un desvío de un paso: rodea el charco. Con un desvío de muchos pasos: cruza el agua.
- El jugador ve a través del agua profunda pero no puede entrar.
- El jugador empieza viendo un tile de cada terreno, incluidas las aguas y las puertas.

### Diseño propuesto

- `costoMovimiento` en `esquemaTerreno`.
- `AIComp.multiplicadorDeCosto` (estado de la instancia, no se serializa: se consume en el mismo turno). Lo fija `Avanzar` y lo consume `EventManager.reprogramar`.
- El A* usa un costo por paso (`costoMovimiento`, más 1 si es una puerta que hay que abrir).

### Fuera de alcance

- Nadar, ahogarse, mojarse, beber o pescar.
- Generar lagos, ríos o pantanos: van con las locaciones.
- Terrenos más rápidos que lo normal (caminos): romperían la heurística del A*.

---

## 3. Facciones

### Problema

- Los NPC solo persiguen al jugador y no se pelean entre ellos; un goblin que camina al azar y choca con otro lo ataca. Una aldea necesita aldeanos que no ataquen al jugador, y un campamento de bandidos, bandidos que peleen con los goblins.

### Requisitos

- **FACC-1**: Las facciones se definen en `src/datos/facciones.json`: `id`, `nombre`, `actitudPorDefecto` (`aliado`, `neutral` u `hostil`; sin el campo, `neutral`) y `relaciones` (la actitud hacia otras facciones, por id).
- **FACC-2**: Un actor puede tener `faccion` en los datos. Al cargar, tiene que ser una facción existente, y las `relaciones` tienen que nombrar facciones existentes.
- **FACC-3**: La relación entre dos facciones es simétrica: la más hostil entre la actitud de cada una hacia la otra. Así basta con que los no muertos sean hostiles con todos. Dos actores de la misma facción son aliados; un actor sin facción usa la actitud por defecto de la otra (o es neutral).
- **FACC-4**: `bump` contra un actor ataca solo si son hostiles; si no, no hace nada y no consume el turno.
- **FACC-5**: La IA persigue y ataca al enemigo visible más cercano, no solo al jugador. Un NPC ve a otro NPC si está dentro de su rango y hay línea de visión entre los dos (simétrica). Al jugador lo sigue viendo con el FOV del jugador, así que un NPC nunca ve al jugador sin que el jugador lo vea.
- **FACC-6**: Si un enemigo le bloquea el camino a otro enemigo, lo ataca; si es un aliado o un neutral, espera.
- **FACC-7**: Siguiendo un camino, al jugador solo lo interrumpen los enemigos que aparecen, no los neutrales ni los aliados.
- **FACC-8**: Facciones de los datos: `jugador`, `goblins` (hostiles con el jugador y los no muertos), `no_muertos` (hostiles con todos) y `aldeanos` (neutrales, para la aldea).

### Criterios de aceptación

- Un actor con `faccion: "no_existe"` no carga; una relación con una facción inexistente tampoco.
- `relacion('goblins', 'no_muertos')` es `hostil`, y `relacion('aldeanos', 'jugador')`, `neutral`. `relacion('aldeanos', 'no_muertos')` es `hostil` (lo decide la de los no muertos).
- Un goblin que hace `bump` contra otro goblin no lo ataca y no consume el turno.
- Un goblin y un zombi a la vista uno del otro, sin el jugador: el goblin pasa a combate y se acerca al zombi; adyacentes, lo ataca.
- Un goblin con un zombi a 2 tiles y el jugador a 5: persigue al zombi.
- Un NPC no ve a otro detrás de una pared.
- Un aldeano a la vista del jugador no interrumpe el camino del jugador; un goblin, sí.
- El jugador hace `bump` contra un aldeano: no lo ataca y no consume el turno.

### Diseño propuesto

- `facciones.json` se registra en `ARCHIVOS_DE_DATOS` como los demás, pero no es un tipo de definición: `cargarDefiniciones` lo valida aparte (`datos/cargarFacciones.ts`) y devuelve las facciones junto a las definiciones. `Definiciones` las guarda, y `entidades/Facciones.ts` calcula las relaciones.
- `percepcion.ts`: `enemigoALaVista(entidad)` recorre la cola de turnos (todos los actores con IA) y devuelve el enemigo visible más cercano. `jugadorALaVista` se reemplaza.
- `FOV.ts`: `puedeVer` usa el FOV del objetivo o del observador si lo tienen (el jugador) y, si no, `hayLineaDeVision` (Bresenham en los dos sentidos).
- `aiComp.ultimaPosicionVista` pasa a ser la del último enemigo visto.

### Fuera de alcance

- Que la relación cambie durante la partida (reputación, ofensas: atacar a un neutral lo vuelve hostil). Por ahora no se puede atacar a un neutral.
- Huir, pedir ayuda o seguir a un aliado.
- NPC aldeanos (van con la aldea).

---

## 4. Items e inventario

### Problema

- No hay objetos en el mundo: no hay botín, ni recursos que recolectar, ni nada sobre lo que construir el crafteo, el equipo o los consumibles.

### Requisitos

- **ITEM-1**: Los items se definen en `src/datos/items.json` (tipo `ITEM`), con su `peso` en kg (número, 0 o más).
- **ITEM-2**: Un item es una instancia (`Item`, como `Actor`): el id de su definición, un `idInstancia` del mismo contador que los actores y nada más. Se crea con `EntidadFactory.crearItem(id)`; `crearEntidad` con un item lanza un error que remite a `crearItem`.
- **ITEM-3**: Un tile tiene una pila de items (`items`, el último es el de arriba). Se dibuja el actor, si no el item de arriba, si no la feature, si no el terreno. La memoria del FOV recuerda el item de arriba.
- **ITEM-4**: Un actor puede tener `inventarioComp` en los datos: `pesoMaximo` e `inicial` (ids de items con los que se crea). Las referencias de `inicial` tienen que ser items existentes.
- **ITEM-5**: `Acciones.recoger(actor, item)` pasa el item del tile del actor a su inventario si no supera el peso máximo; `Acciones.soltar(actor, item)`, del inventario al tile. Consumen el turno; si no pueden, no.
- **ITEM-6**: Al morir, un actor suelta todo su inventario en su tile.
- **ITEM-7**: No se puede cerrar una puerta con items.
- **ITEM-8**: `serializar` guarda el inventario (definición e `idInstancia` de cada item) y `deserializar` lo reconstruye y reserva los ids.
- **ITEM-9**: Teclas: `g` recoge el item de arriba del tile del jugador; `i` muestra el inventario en el sidebar (con el peso); `d` pide qué item soltar (una letra) y Escape cancela. Los fallos (nada para recoger, demasiado peso) se avisan en la consola, y lo que el jugador recoge y suelta también.
- **ITEM-10**: El modo mirar nombra los items del tile (los tres de arriba y cuántos más hay).
- **ITEM-11**: Contenido: los goblins llevan una daga oxidada, los esqueletos un hueso, el jugador empieza con pan; el altar del osario tiene una espada corta y en algunas habitaciones del dungeon hay items.

### Criterios de aceptación

- Un item sin `peso`, con `peso: -1` o con un componente de actor no carga. Un `inicial` con un id que no es un item no carga.
- `crearItem` da instancias distintas con `idInstancia` distintos; leen los datos de la definición sin copiarlos.
- Un tile con un item muestra su símbolo; con un actor encima, el del actor; al quitar el item, el de la feature.
- El jugador recoge un item: pasa a su inventario, el tile queda vacío y consumió el turno. Con un item más pesado que lo que le queda: no lo recoge y no consume el turno.
- Muere un goblin: su daga queda en el tile donde murió.
- Serializar y deserializar al jugador conserva los items de su inventario (definición e id).
- `cerrar` con un item en la puerta devuelve `false`.
- En el mundo inicial, el altar del osario tiene una espada corta y el jugador empieza con pan.

### Diseño propuesto

- `esquemaItem` en `definiciones.ts`, `items` en `TIPOS_DE_DATOS` y en `generarEsquemasJson.ts`, y su asociación en `.vscode/settings.json`.
- `entidades/Item.ts` con getters a la definición, como `Actor`. `Actor.inventarioComp` mezcla los datos (`pesoMaximo`) con el estado (`items`).
- Eventos `recoger` y `soltar`; `vistas/gamescreen/utils/mensajesDeItems.ts` publica en la consola los del jugador.
- El store tiene `inventario` (modo y lo que se muestra), que copia `sincronizarSidebar`.

### Fuera de alcance

- Pilas (`cantidad`): cada item es una instancia.
- Equipar, usar o comer: el equipo y los consumibles son especificaciones aparte.
- Que la IA recoja items.
- Guardar los items del mapa (todavía no se guarda el mundo).

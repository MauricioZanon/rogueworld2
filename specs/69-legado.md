# Especificación: legado

Punto 69 de la hoja de ruta (`hoja-de-ruta.md`), de la fase 15, «lo desconocido y el final». Hoy, en el modo normal, morir borra la partida y no queda nada: ni qué se hizo, ni hasta dónde se llegó. La partida siguiente empieza como si la anterior no hubiera existido.

Con esto, una vida deja rastro:

- Una **crónica** de lo que hizo el personaje, al morir o al ganar (76).
- Un **salón de los caídos**, en el menú, con los personajes anteriores.
- En la partida siguiente, la **tumba** del anterior, con algo suyo, o su **espectro**.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Los hechos de la partida | Pendiente | — |
| 2 | La crónica y dónde se guarda | Pendiente | 1 |
| 3 | El caído en la partida siguiente | Pendiente | 2 |
| 4 | Interfaz | Pendiente | 1 a 3 |

Depende del guardado (08), de las locaciones (30) y los niveles del mundo (57), y de los jefes (61). No depende de otro punto nuevo: los seguidores (66), las historias (74) y el final (76) suman sus hechos cuando existan.

### Decisiones de diseño (diciembre 2026)

- **El legado es del jugador, no de la partida**: va en un archivo aparte (`legado.json.gz`, al lado de la partida), que sobrevive a la muerte y a empezar de nuevo. Tiene su propia versión.
- **Se recuerda, no se hereda**: nada del personaje anterior hace más fácil el comienzo. Lo que dejó está en un lugar del mismo nivel del mundo que aquel en que murió, así que para alcanzarlo hay que poder llegar ahí.
- **Un caído por partida**, como mucho: el más reciente que nadie encontró todavía. Encontrado, descansa: queda en el salón, pero no vuelve a aparecer.
- **El mundo nuevo es otro** (otra semilla). No se reconstruye el mapa viejo ni se busca el lugar exacto: la tumba se pone en un lugar que se le parece.
- **El caído que va a aparecer se copia a la partida al empezarla**. Desde ahí la partida no lee el archivo del legado, así que cargar da siempre lo mismo, y borrar el salón no cambia una partida empezada.
- **El azar**: el lugar sale de `getAleatorioDePosicion` con `CANAL_DEL_LEGADO` (21); no consume el `RNG`.
- **El modo explorador no deja legado** al morir (se vuelve a cargar), y tampoco una partida en la que se abrió el menú de debug.
- **Se puede apagar**: una partida nueva pregunta si el mundo recuerda a los caídos, prendido por defecto si hay alguno.
- **El balance no es parte de esta especificación**: los números son un punto de partida. No se miden ni se ajustan acá, y no se agregan tests ni perfiles en `tests/balance/`: el balance se hace más adelante, todo junto. Si algo de este punto rompe una curva que ya existe, se avisa y se sigue.
- **Guardar y cargar conserva** los hechos de la partida y el caído que le tocó; campos opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **Los hechos**: sin ellos la crónica no dice nada.
2. **La crónica y el archivo**: lo que queda.
3. **El caído**: lo que vuelve.
4. **La interfaz**.

---

## 1. Los hechos de la partida

Archivos: `src/entidades/legado/hechos.ts` (nuevo), `src/entidades/legado/anotarHechos.ts` (nuevo), `src/entidades/serializacion.ts`, `src/utils/partida/nuevaPartida.ts`.

### Requisitos

- **LHE-1**: `actor.hechos`: una lista de `{ dia, tipo, datos }`, solo del jugador. Se anotan escuchando el bus de eventos (ningún sistema conoce al legado):

| Tipo | Cuándo | Cómo se cuenta |
|---|---|---|
| `jefe` | mata a un jefe con nombre | `Killed Skarra Bonegrinder.` |
| `locacion` | la primera de cada tipo que visita; las que despeja | `Cleared a bandit camp.` |
| `profundidad` | cada nivel del subsuelo, la primera vez | `Went down to depth 4.` |
| `skill` | una skill llega a 5 o a 10 | `Became a master of long blades.` |
| `invierno` | sobrevive a un invierno | `Lived through the first winter.` |
| `encargos` | 10, 25 y 50 encargos cumplidos | `Did 10 jobs for the villages.` |
| `perdida` | muere su montura (o un seguidor, 66) | `Lost a horse.` |
| `base` | construye la primera habitación cerrada con chimenea | `Built a home.` |

- **LHE-2**: `MAXIMO_DE_HECHOS` (60): al pasarse, se descartan los menos importantes (un orden fijo por tipo), nunca un jefe ni un invierno.
- **LHE-3**: Además, un conteo (`actor.cuentas`): criaturas matadas por especie, días, chunks explorados y objetos fabricados. Sale de los mismos eventos.

### Criterios de aceptación

- Matar a un goblin suma uno a la cuenta y no agrega un hecho; matar a Skarra Bonegrinder agrega uno.
- Bajar dos veces al nivel 2 anota un solo hecho.
- Guardar y cargar conserva los hechos y las cuentas.

---

## 2. La crónica y dónde se guarda

Archivos: `src/entidades/legado/cronica.ts` (nuevo), `src/utils/partida/almacen.ts`, `src/utils/partida/legado.ts` (nuevo), `src/utils/partida/Partida.ts`, `electron/archivoDePartida.ts`, `electron/main.ts`, `electron/preload.ts`.

### Requisitos

- **CRO-1**: `cronicaDe(jugador, final)`: `{ id, nombre, raza, trasfondo, dias, final: { tipo: 'muerte' | 'desenlace', causa, atacante?, lugar, bioma, nivel, cz }, skills, hechos, cuentas, pertenencias, encontradoPor? }`. `pertenencias` son hasta `PERTENENCIAS_DEL_CAIDO` (3) items: lo puesto y lo llevado de más valor, serializados, sin monedas, sin comida ni lo de un encargo.
- **CRO-2**: `obtenerAlmacenDelLegado()`, con la misma forma que el de la partida (Electron, `localStorage` o memoria en los tests). `window.rogueworld.legado` en el `preload`. El archivo se escribe a un temporal y se renombra, como la partida.
- **CRO-3**: `Legado.agregar(cronica)`: a lo sumo `MAXIMO_DE_CAIDOS` (20); al pasarse, se va el más viejo que ya fue encontrado y, si no hay, el más viejo. `leer`, `marcarEncontrado(id, por)`, `olvidar(id)`, `borrarTodo`.
- **CRO-4**: `Partida.alTerminar` arma la crónica antes de borrar la partida. Primero se escribe el legado y después se borra: si la app se cierra en el medio, no se pierde ninguna de las dos cosas. Una crónica con el mismo `id` no se agrega dos veces.
- **CRO-5**: Un archivo de legado roto o de una versión que no se conoce no impide jugar: se avisa en el menú (`The hall of the fallen can't be read.`), se renombra a `legado.dañado.json.gz` y se empieza uno vacío.
- **CRO-6**: Sin crónica: el modo explorador, una partida en la que se usó el debug (`actor.usoElDebug`, que se guarda) y una de menos de `DIAS_PARA_LA_CRONICA` (1) día.

### Criterios de aceptación

- Morir en el modo normal borra la partida y deja una crónica con la causa, el lugar y los días.
- Volver a llamar a `alTerminar` no agrega otra.
- En el modo explorador, morir no agrega ninguna.
- Un archivo con basura no rompe el menú, y una partida nueva empieza bien.

---

## 3. El caído en la partida siguiente

Archivos: `src/utils/partida/nuevaPartida.ts`, `src/utils/partida/guardado.ts`, `src/entidades/legado/caido.ts` (nuevo), `src/mapa/legado/TumbaFactory.ts` (nuevo), `src/mapa/locaciones/locaciones.ts`, `src/datos/actores.json`, `src/datos/features.json`, `src/entidades/rumores.ts`, `src/entidades/desgaste.ts`.

### Requisitos

- **CAI-1**: `comenzarNuevaPartida(modo, personaje, { caido })`: la partida guarda la copia de la crónica elegida (`legado: { caido, donde, encontrado }`). La elige `Partida.empezarNueva`: la más reciente sin encontrar, si la opción está prendida.
- **CAI-2**: **Dónde**: una región sin locación de la superficie, de nivel de distancia igual al del lugar en que murió (de 1 a 7), del mismo bioma si se puede, que sale de `CANAL_DEL_LEGADO`. Se construye como las demás (`construirCerca`), una sola vez, y no ocupa el lugar de otra.
- **CAI-3**: **Qué hay**, según cómo murió:

| Murió por | Queda |
|---|---|
| un enemigo que habla, o en un pueblo | una **tumba** (`marked_grave`) con una lápida; las pertenencias, adentro: hay que cavar |
| el hambre, la sed, el frío, una herida, un animal | un **campamento**: una fogata apagada, un esqueleto (`remains`) y sus cosas alrededor |
| un no muerto, un nigromante, la magia o bajo tierra | una tumba abierta y su **espectro**, el `fallen_hero`, que lleva sus pertenencias |

- **CAI-4**: `fallen_hero`: un no muerto con el nombre, las skills de combate y las armas del caído. Sus atributos son los de su nivel del mundo, no los que tenía, para que sea una pelea de ese lugar, como cualquier otra criatura. `soloLoDaña` no: se le puede pegar. No ronda: espera en su tumba. Vencido, `Your predecessor can rest now.`
- **CAI-5**: Las pertenencias están gastadas (`gastarBotin`) y nunca son de un escalón más alto que el del nivel del lugar: una de más se cambia por su equivalente. Un item que ya no existe en los datos se descarta.
- **CAI-6**: Leer la lápida, revisar los restos o vencer al espectro lo marca encontrado en la partida y en el salón (`marcarEncontrado`, con el nombre de quien lo encontró). Es un hecho de la partida nueva (`Found the grave of Oda.`).
- **CAI-7**: **El rumor**: en las aldeas a 3 regiones o menos, `Any news?` puede dar el suyo: `They say a traveler named Oda fell to the wolves, up in the hills to the north.` Lo marca en el mapa.
- **CAI-8**: Desenterrar las pertenencias no es un robo (72) ni baja la reputación. Se las puede dejar y hacerle un entierro (`Bury the remains`, con `CAVAR`): +5 de reputación con los aldeanos, una vez.

### Criterios de aceptación

- Morir de frío a 20 chunks del inicio y empezar otra partida pone el campamento a una distancia de nivel 4, con hasta 3 pertenencias gastadas.
- La misma semilla y el mismo caído lo ponen en el mismo lugar; cargar la partida no lo cambia aunque el salón se borre.
- Con el legado apagado, o con todos encontrados, el mundo es el mismo que sin este punto.
- Un caído que murió en el nivel 8 con una espada de mithril no la deja en un lugar de nivel menor que 7.

---

## 4. Interfaz

Archivos: `src/vistas/menuprincipal/MainScreen.tsx`, `src/vistas/menuprincipal/SalonDeLosCaidos.tsx` (nuevo), `src/vistas/gamescreen/components/VentanaCronica.tsx` (nuevo), `src/vistas/gamescreen/components/SideBarVC.tsx`, `src/vistas/gamescreen/utils/describirCronica.ts` (nuevo), `src/vistas/gamescreen/utils/describirPersonaje.ts`, `src/vistas/menuprincipal/controlCreacion.ts`.

### Requisitos

- **LEI-1**: Al morir, `The chronicle of Oda` se abre después del último mensaje (una tecla la cierra y se puede volver a abrir): quién era, cuántos días vivió, cómo murió, los hechos por día y las cuentas (`Killed 41 creatures, most of them goblins.`). `Copy as text` la copia al portapapeles.
- **LEI-2**: El menú principal tiene `Hall of the fallen` si hay alguno: la lista (nombre, raza, días, cómo terminó y, si corresponde, `Found by Bren.`) y al lado su crónica. `Forget` borra uno y `Forget everyone` todos, con confirmación.
- **LEI-3**: La ventana de una partida nueva tiene `The world remembers the fallen: on/off`, con el nombre del que podría aparecer.
- **LEI-4**: La pantalla del personaje muestra los hechos de la partida en curso, en `Your story so far`.
- **LEI-5**: Mirar la lápida: `Here lies Oda, a dwarf smith. 43 days. Killed by a dire wolf.`

### Criterios de aceptación

- La crónica de una partida de 40 días entra en la ventana con su desplazamiento y no repite hechos.
- Con el salón vacío, el menú es el de hoy.

### Fuera de alcance

Desbloquear razas, trasfondos o ventajas por jugar, puntajes y tablas de posiciones, compartir crónicas en línea, encontrar más de un caído por partida, volver al mundo anterior con otro personaje y que los descendientes hereden la casa o las cosas.

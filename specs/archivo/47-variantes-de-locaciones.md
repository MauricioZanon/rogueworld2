# Especificación: variantes de locaciones y formas de habitaciones

Punto 47 de la hoja de ruta (`hoja-de-ruta.md`). Hoy toda cueva es una cueva de goblins: cambian los planos, pero se juegan igual. Y el dungeon es siempre una colección de rectángulos. Con esto, una locación puede ser una **variante** de su tipo (una cueva de goblins, una cueva inundada, un dungeon derrumbado, una mina embrujada), con otro terreno y otros habitantes, y las habitaciones del dungeon tienen **distintas formas**. Además, el agua profunda deja de ser una pared para quien no nada: se cruza **conteniendo la respiración**.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
| --- | --- | --- | --- |
| 1 | Formas de las habitaciones del dungeon | Hecho | — |
| 2 | Cruzar el agua profunda conteniendo la respiración | Hecho | — |
| 3 | Datos: la cueva y las variantes en `locaciones.json` | Hecho | — |
| 4 | Qué variante tiene cada locación | Hecho | 3 |
| 5 | Los cambios de una variante | Hecho | 2, 4 |
| 6 | Contenido: animales de cueva y doce variantes | Hecho | 5 |
| 7 | Interfaz y debug | Hecho | 4 |

Implementada en diciembre de 2026; el sistema está descrito en `docs/locaciones.md` (las variantes), `docs/transitabilidad.md` (el agua) y `src/mapa/CLAUDE.md` (las formas). Tres cosas quedaron distintas de lo que dice abajo:

-   **`cortar` (VARE-6)** tapa también gargantas de 2 a 5 tiles, solo si no hay ningún paso de uno: muchas cuevas no tienen ninguno y la cueva derrumbada quedaba sin cortes.
    
-   **`inundar` (VARE-7)**, si deja menos de la parte libre, no deja de crecer: abre un vado de agua poco profunda. Si no, algunas cuevas quedaban casi secas.
    
-   **Los habitantes extra** aparecen a más de 6 tiles de la subida, y nunca en lo que la fábrica dejó encerrado.
    

### Decisiones de diseño (diciembre 2026)

Decididas con el usuario:

-   **Tienen variantes las cuatro locaciones subterráneas**: la cueva, el dungeon, la mina y el cementerio (su cripta). El sistema sirve para cualquiera, pero el contenido de las demás queda para después.
    
-   **Una variante cambia el terreno y los habitantes**: cada una se juega distinto, no solo se ve distinta.
    
-   **Las recompensas no cambian**: una variante no agrega ni quita cofres ni items, y cortar el camino no da un premio. Lo que hay para encontrar es lo de siempre en ese tipo de locación, aunque quede del otro lado.
    
-   **Una variante puede cortar el camino principal, a cualquier distancia del inicio**: un derrumbe o un zarzal pueden dejar el fondo de la locación del otro lado, y hay que volver preparado. El agua profunda no lo cierra, pero cuesta vida.
    
-   **Las locaciones del inicio también se sortean, con las mismas reglas**: la primera cueva puede estar inundada o ser una guarida de lobos, y la primera cripta, tener un nigromante. Cada partida empieza distinta.
    
-   **La cueva es simplemente una cueva** (`cave`), con los animales típicos de una cueva de RPG: murciélagos, ratas gigantes y arañas gigantes. Los goblins son una de sus variantes (`goblin_cave`), la más común, pero pasan a ser raros: cerca del 11 % de las cuevas, también la del inicio. Más adelante van a aparecer en otras locaciones.
    
-   **El agua profunda la cruza cualquiera**: quien no nada contiene la respiración, 10 segundos gratis y después 8 de vida cada 10. Nadar (`swimmer`) o respirar bajo el agua es hacerlo sin daño. Los pasajes inundados también los cruza cualquiera.
    
-   **Una de cada cuatro locaciones de esos tipos es una variante** (`CHANCE_DE_VARIANTE`, 0,25); las demás son normales.
    
-   **La variante se descubre**: el jugador la sabe si ya entró, o si se la contó alguien. Un rumor no siempre la dice: la sabe la mitad de los NPC. Hasta entonces, es una `cave` más.
    
-   **Las formas de las habitaciones son datos**: cada una se dibuja en un JSON, como un texto. Agregar una no toca el código, y el dibujo es lo que se ve en el juego.

Propuestas:

-   **La variante se aplica después de construir, no adentro de cada fábrica**: la fábrica arma la locación de siempre y devuelve su **estructura** (la subida, los pisos, el fondo); después, unos pocos **cambios** genéricos (inundar, cortar, esparcir) trabajan sobre ella. Así "inundar" se escribe una vez y sirve para la cueva, el dungeon y la mina, y una variante nueva de un tipo que ya las admite es solo un JSON.
    
-   **Una variante por locación**: no se combinan (no hay una cueva inundada y derrumbada). Si hace falta, se agrega como una variante más con los dos cambios.
    
-   **Qué variante tiene sale de la semilla, sin consumir el** `RNG`, con dos números nuevos por región. El mapa de locaciones de una semilla no cambia: las mismas, en los mismos lugares.
    
-   **Lo construido recuerda su variante**: `RegionesConstruidas` guarda con cuál se construyó cada región. Sin eso, en una partida guardada antes de este punto, una cueva de goblins ya visitada podría pasar a llamarse `flooded cave` sin una gota de agua. El campo es opcional y no cambia `VERSION_DEL_GUARDADO`.
    
-   **Cortar el camino tiene reglas**, para que una barrera sea un motivo para volver y no un error de la generación: la escalera y una parte de la locación siempre están del lado de acá; lo que corta se puede pasar con algo que existe.
    
-   **Ningún tramo de agua profunda es mortal por sí solo**: al inundar, siempre hay un lugar con aire a 3 tiles o menos, así que cada tramo cuesta 8 de vida como máximo (de 50, al empezar) y se puede descansar entre uno y otro. Volver cuesta lo mismo que ir: nadie queda encerrado del otro lado.
    
-   **Lo que sabe el jugador de las variantes es una sola lista** (`variantesConocidas`), que crece al entrar y con los rumores. Es más simple y barato que deducirlo de los tiles que recuerda cada vez que se dibuja el sidebar.
    
-   **Los animales de cueva son solo datos**: usan la facción de los depredadores y los estados de IA que ya existen.
    
-   **Una pared es todo lo que toca un piso, también en diagonal**: con esa única regla, cualquier forma queda cerrada (los actores se mueven en 8 direcciones) y el dibujo de una habitación no necesita sus paredes.

### Por qué este orden

1.  **Las formas**: no dependen de nada, se ven en el primer dungeon y dejan la habitación con una API (pisos, paredes, centro) que usan los cambios.
    
2.  **El agua profunda**: tampoco depende de nada, y decide cuánto cuesta una zona inundada.
    
3.  **Los datos**: la cueva como tipo base, y el esquema y la validación de las variantes.
    
4.  **Cuál toca**: el sorteo y el guardado, sin construir nada distinto todavía.
    
5.  **Los cambios**: inundar, cortar y esparcir, con las reglas de las barreras.
    
6.  **El contenido**: los animales de cueva y las doce variantes.
    
7.  **La interfaz**: los nombres, cuándo se conocen y la herramienta de debug para probarlas.

* * *

## 1\. Formas de las habitaciones del dungeon

Archivos: `src/datos/habitaciones.json` (nuevo), `src/datos/esquemas/habitaciones.ts` (nuevo), `src/datos/cargarHabitaciones.ts` (nuevo), `src/datos/cargarDefiniciones.ts`, `src/datos/index.ts`, `src/datos/esquemas/generarEsquemasJson.ts`, `.vscode/settings.json`, `src/entidades/Definiciones.ts`, `src/mapa/dungeon/RegistroDeHabitaciones.ts` (nuevo), `src/mapa/dungeon/planta.ts` (nuevo), `src/mapa/dungeon/HabitacionDungeon.ts`, `src/mapa/dungeon/DungeonFactory.ts`, `src/mapa/locaciones/fabricas.ts`.

### Requisitos

-   **FOR-1**: `habitaciones.json` es una lista de formas de habitación, cada una con su `id`, su `peso` y **una** de estas dos:
    
    -   `planta`: el dibujo del interior, una línea por fila. `.` es piso, `#` una columna o un bloque macizo, y un espacio, lo que queda afuera de la habitación. No lleva las paredes.
        
    -   `lados` (`{ min, max }`): un rectángulo de ese tamaño interior, al azar en cada eje. Es el de siempre.
        
    
    ```json
    { "id": "rectangle", "peso": 4, "lados": { "min": 3, "max": 8 } },
    { "id": "small_cross", "peso": 1, "planta": [
      "  ...  ",
      "  ...  ",
      ".......",
      ".......",
      ".......",
      "  ...  ",
      "  ...  "
    ] }
    ```
    
-   **FOR-1b**: Se validan al cargar, y el error nombra el archivo, el id y el problema: solo esos tres caracteres (una fila más corta se completa con espacios), hasta 11 × 11, los pisos conectados en 4 direcciones y lugar para una puerta en cada uno de los cuatro lados. Los ids van en inglés; no tienen nombre visible, así que no entran en el test que los compara con él.
    
-   **FOR-1c**: Cada planta se usa en una de sus 8 orientaciones (rotada y espejada), al azar: una L dibujada una vez da las ocho.
    
-   **FOR-1d**: Las iniciales son el rectángulo y trece plantas (los tamaños son interiores):
    
    | Forma | Plantas | Peso de cada una | Qué es |
    | --- | --- | --- | --- |
    | Rectángulo | de 3 × 3 a 8 × 8 | 4 | la de siempre |
    | Redonda | 5 × 5, 7 × 7, 9 × 7 | 1 | una elipse |
    | Cruz | 7 × 7, 9 × 9 | 1 | dos rectángulos cruzados |
    | L | 6 × 6, 9 × 7 | 1 | con los dos brazos anchos |
    | T | 7 × 6, 9 × 7 | 0,5 | la barra y el pie |
    | Con columnas | 5 × 5, 9 × 6 | 1 | un rectángulo con columnas simétricas, separadas de la pared |
    | Anillo | 7 × 7, 9 × 7 | 0,5 | un pasillo de 2 tiles alrededor de un bloque macizo |
    
    Así quedan en el mapa, ya con sus paredes:
    
    ```
    redonda          cruz             ele              te               columnas         anillo
      #######           #####         #######          ###########      ###########      ###########
     ##.....##          #...#         #.....#          #.........#      #.........#      #.........#
    ##.......##      ####...####      #.....#          #.........#      #.#..#..#.#      #.........#
    #.........#      #.........#      #.....#####      #.........#      #.........#      #..#####..#
    #.........#      #.........#      #.........#      #.........#      #.........#      #..#####..#
    #.........#      #.........#      #.........#      ####...####      #.#..#..#.#      #..#####..#
    ##.......##      ####...####      #.........#         #...#         #.........#      #.........#
     ##.....##          #...#         #.........#         #...#         ###########      #.........#
      #######           #####         ###########         #####                          ###########
    ```
    
-   **FOR-2**: `plantaDe(forma, orientacion)` devuelve los pisos, los macizos (`#`) y las **paredes exteriores**: todo tile de afuera que toca un piso en 8 direcciones. Los macizos también son pared en el mapa, pero nunca llevan una puerta. El resto queda afuera: la habitación no lo toca.
    
-   **FOR-3**: Qué forma tiene cada habitación sale por peso, con el `RNG` en curso (la secuencia de la región).
    
-   **FOR-4**: Dónde va una habitación nueva: se elige una pared exterior de una ya hecha que da a un solo piso (como hoy) y se la hace coincidir con una pared exterior de la planta nueva que da a un solo piso **hacia el lado contrario**. Reemplaza a `encontrarPos00DeNuevaHabitacion`, que supone un rectángulo.
    
-   **FOR-5**: La habitación entra si ninguno de sus tiles (pisos y paredes) pisa un piso o una puerta de otra, y ninguno de sus **pisos** pisa una pared de otra: dos habitaciones pueden compartir paredes, nunca comunicarse sin una puerta. Se miran solo los tiles de la planta, no los de todo el rectángulo.
    
-   **FOR-6**: La habitación de entrada también tiene forma; la escalera de subida va en uno de sus pisos.
    
-   **FOR-7**: `HabitacionDungeon` recibe la planta y tiene `pisos` (sin las paredes, que hoy incluye), `paredes` (las exteriores) y `centro`: el piso más cercano al centro de su rectángulo. Lo usan el brasero, el manual, el cofre y los pergaminos en lugar de `centroDe`, que hoy no encuentra nada si el centro no es piso (un anillo).
    
-   **FOR-8**: Las puertas, los atajos trabados, los items, el manual, el cofre, los pergaminos y los esqueletos siguen con sus reglas. Los topes de intentos, también.

### Criterios de aceptación

-   Los datos cargan; cada forma, en sus 8 orientaciones: sus pisos son un solo grupo conectado en 4 direcciones, ningún piso toca, ni en diagonal, un tile que no sea piso o pared, y hay lugar para una puerta en cada lado. (Comprobado con un prototipo para las siete formas.)
    
-   No cargan, y el error lo nombra: una planta con otro carácter, con dos grupos de pisos separados, vacía, de 12 tiles de lado, sin lugar para una puerta de un lado, y una forma con `planta` y `lados` o sin ninguno.
    
-   Una forma nueva agregada solo al JSON aparece en los dungeons.
    
-   Con 30 semillas: hay al menos 3 formas distintas en cada dungeon y, entre todos, aparecen todas; hay entre 12 y 20 habitaciones; cada una tiene su puerta y se llega a todas abriendo puertas, en 4 direcciones; con las puertas cerradas, no se pasa de una a otra ni en diagonal.
    
-   Con 30 semillas: la subida está en un piso de la habitación de entrada, que no es una pared.
    
-   Cada habitación de índice impar tiene un brasero, también si es un anillo; el manual y el cofre cerrado están en la más alejada.
    
-   Los criterios de antes de los atajos trabados (BARI-5) siguen valiendo.
    
-   Al menos el 90 % de los pisos del dungeon están dentro del `radio` de `old_dungeon` (30): si no, se agranda el radio en los datos.

* * *

## 2\. Cruzar el agua profunda conteniendo la respiración

Archivos: `src/datos/terrenos.json`, `src/datos/traits.json`, `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/transitabilidad.ts`, `src/entidades/peligros.ts`, `src/entidades/magia/barreras.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/entidades/mapaDelMundo/caminoDelViaje.ts`, `src/entidades/actividades/viajar.ts`, `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/controllers/accionesDelJugador.ts`.

Hoy `deep_water` y `flooded_passage` solo los pisa quien tiene `NADA` o `water_breathing`: para los demás son una pared (`You can't swim.`). El efecto `drowning` ya hace lo que hace falta: nada los primeros 10 segundos, y después 8 de daño cada 10, hasta unos segundos después de salir.

### Requisitos

-   **AGU-1**: El jugador pisa siempre el agua profunda y el pasaje inundado: el `paso` de los dos suma la condición `{ flag: 'JUGADOR' }`. Siguen siendo `INTRANSITABLE`: la generación, las locaciones y la fauna no ponen nada ahí, y los NPC que no nadan siguen sin entrar.
    
-   **AGU-2**: `deep_water` ahoga (`drowning`) a quien no tiene `NADA` ni `water_breathing`, además de mojar a todos. El aviso: `You can't swim: you'll have to hold your breath.`
    
-   **AGU-3**: Para eso, el `peligro` de un terreno puede ser también una lista. `peligrosPara(actor, tile)` devuelve los que le tocan y `sufrirPeligro` los aplica todos; para confirmar y avisar cuenta primero el dañino.
    
-   **AGU-4**: `flooded_passage` no cambia de peligro: ahí no hay superficie, así que también un nadador contiene la respiración. Es la diferencia entre los dos.
    
-   **AGU-5**: Entrar pide la confirmación de siempre (`Step in anyway?`), una vez por tramo y no en cada paso. El camino del clic y el viaje no pasan por un peligro dañino del **terreno**, tampoco por uno que el jugador recuerda y no está viendo: hoy solo miran los visibles, y con esto cruzarían un lago recordado. El destino del clic sí puede ser un tile de agua.
    
-   **AGU-6**: El trait `swimmer` sigue valiendo lo que cuesta: cruza sin daño. Su descripción pasa a ser `You learned to swim as a child: you can cross deep water without holding your breath, slowly, and come out soaked.`

### Criterios de aceptación

-   Un jugador sin `swimmer` entra al agua profunda después de confirmar, no pierde vida en los tres primeros tiles, pierde 8 en el cuarto y otros 8 en el séptimo; al salir y esperar 4 turnos deja de ahogarse y vuelve a tener los 10 segundos enteros. Si se queda, muere ahogado.
    
-   Con `swimmer`, con la poción o con el hechizo, cruza sin daño y sin que pregunte; los tres salen mojados.
    
-   En el pasaje inundado, uno con `swimmer` y uno sin él pierden lo mismo.
    
-   Un goblin y un conejo no entran al agua profunda; un lobo y un pez, sí.
    
-   Para un jugador que no nada, el clic del otro lado de un lago y un viaje lo rodean, también si lo recuerda sin verlo; para uno con `swimmer`, lo cruzan.
    
-   Guardar y cargar en medio del agua conserva cuánto lleva conteniendo la respiración.

Esto cambia también dos locaciones que ya existen: a la isla de las `sunken_ruins` llega cualquiera sin perder vida (son 3 tiles de agua), y sus pasajes y los de la `arcane_vault` se pueden cruzar pagando vida. Las dos siguen cerradas por un sello, que solo abre la magia.

* * *

## 3\. Datos: la cueva y las variantes en `locaciones.json`

Archivos: `src/datos/esquemas/locaciones.ts`, `src/datos/cargarLocaciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/mapa/locaciones/nombresDeFabricas.ts`, `src/mapa/locaciones/RegistroDeLocaciones.ts`, `src/datos/esquemas/locaciones.schema.json` (generado), `tests/datos/idsEnIngles.test.ts`.

### Requisitos

-   **VARD-0**: El tipo `goblin_cave` pasa a ser `cave` (`cave`, `A natural cave. Something moves in the dark.`), con la misma fábrica, letra, biomas y peso. La fábrica `cueva` deja de poner goblins, fogatas y barriles: excava, pone las escaleras y el derrumbe con la pata de cabra y el patrón. Quién vive ahí sale de los datos: los animales, del tipo `cave`; los goblins y lo suyo, de la variante `goblin_cave`.
    
-   **VARD-0b**: Un tipo cuya fábrica admite variantes puede tener también `cambios` y `habitantes`, con el mismo formato que los de una variante: son los de la locación **normal**. Una variante los reemplaza por los suyos, no los suma.
    
-   **VARD-1**: Un tipo de locación tiene, opcional, `variantes` (al menos una). Cada una:
    
    ```json
    {
      "id": "flooded_cave",
      "nombre": "flooded cave",
      "descripcion": "Water has filled the low tunnels. Whoever was inside is still there.",
      "peso": 2,
      "cambios": [
        { "tipo": "inundar", "parte": 0.4 },
        { "tipo": "esparcir", "feature": "waterweed", "cantidad": 8, "en": "agua" }
      ],
      "habitantes": { "extra": [{ "id": "zombie", "cantidad": 2, "porNivel": 1 }] }
    }
    ```
    
    -   `id`, `nombre`, `descripcion` y `peso`, como los de la locación; el peso es frente a las otras variantes del mismo tipo. El id es el nombre en `snake_case` y no se repite entre las variantes ni con los tipos.
        
    -   `cambios` (opcional, en orden), uno de:
        
        -   `inundar`: `parte` (mayor que 0 y hasta 0,6): qué parte de los pisos queda bajo el agua;
            
        -   `cortar`: `terreno` (`rubble` o `brambles`) y `cortes` (entero ≥ 1): cuántos pasos tapa, como máximo;
            
        -   `esparcir`: `feature`, `cantidad` (entero ≥ 1), `en` (`piso`, por defecto, o `agua`) e `items` (opcional, `[{ id, cantidad? }]`, solo si la feature es un contenedor: lo que hay en cada uno).
            
    -   `habitantes` (opcional): `factor` (≥ 0, por defecto 1: multiplica los enemigos que pone la fábrica, redondeado hacia arriba; 0, ninguno) y `extra` (`[{ id, cantidad, porNivel?, donde? }]`: `cantidad + porNivel × (nivel − 1)` actores de esa definición; `donde` es `cualquiera`, por defecto, o `fondo`).
        
-   **VARD-2**: `cargarLocaciones` valida además las referencias (la feature, los actores y los items existen; el terreno de `cortar` es intransitable y tiene `recoleccion` con `queda`) y que la fábrica admita variantes: `FABRICAS_CON_VARIANTES` (`nombresDeFabricas.ts`: `cueva`, `dungeon`, `cementerio`, `mina`). Los errores nombran el archivo, el id del tipo, el de la variante y el campo.
    
-   **VARD-3**: `RegistroDeLocaciones.nombreDe(id)` resuelve el nombre de un tipo o de una variante.
    
-   **VARD-4**: El test de los ids en inglés revisa también los de las variantes.

### Criterios de aceptación

-   Los datos cargan, y una locación sin `variantes` es válida.
    
-   No cargan, y el error lo nombra: una lista de variantes vacía, un id repetido (en el mismo tipo, en otro o igual al de un tipo), un cambio desconocido, una `parte` de 0 o de 0,7, un `terreno` de `cortar` transitable o que no se puede despejar (`brick_wall`), una feature, un actor o un item que no existen, un `factor` negativo, `items` en una feature que no es un contenedor, y variantes en una locación cuya fábrica no las admite (`abandoned_farm`).

* * *

## 4\. Qué variante tiene cada locación

Archivos: `src/mapa/locaciones/locaciones.ts`, `src/mapa/regionesConstruidas.ts`, `src/utils/partida/guardado.ts`, `tests/CLAUDE.md`.

### Requisitos

-   **VAR-1**: `Locacion` tiene `variante: DatosVariante | null`. Si su tipo tiene variantes, con chance `CHANCE_DE_VARIANTE` (0,25) le toca una, por peso; si no, es normal (`null`). Salen de dos tiradas nuevas de la región (`Tirada.HAY_VARIANTE` y `Tirada.VARIANTE`, la 6 y la 7: entran en las 8 por región que reserva `tirada`), así que las seis de antes dan lo mismo. No consume el `RNG`.
    
-   **VAR-2**: Las del inicio se sortean igual (la aldea no tiene variantes). Su tipo, su centro y su nivel siguen fijos.
    
-   **VAR-3**: `RegionesConstruidas.marcar(region, variante?)` guarda el id de la variante con que se construyó, y `locacionDeLaRegion` de una región construida devuelve **esa** y no la sorteada: ninguna si se construyó sin variante o si ya no existe en los datos. La caché lo tiene en cuenta: preguntar antes y después de construir da lo mismo, salvo que se haya construido con otra.
    
-   **VAR-4**: El guardado: `locaciones` pasa a ser `[{ rx, ry, variante? }]`, y las partidas nuevas escriben siempre `variante` (un id, o `null` si es normal). `VERSION_DEL_GUARDADO` no cambia: una región construida **sin** el campo es de un guardado anterior, así que es lo que se construía entonces: `goblin_cave` si es una cueva y normal si es otra cosa. Las que faltan construir se sortean.
    
-   **VAR-5**: `construirRegion(region, variante?)`: con `variante` (un id, o `null` para la normal) construye esa en lugar de la sorteada (la usan el debug y los tests). Un id que no es del tipo de la región lanza un error.
    
-   **VAR-6**: `usarVariantes({ cave: 'goblin_cave' })` fija la variante de cada tipo (los que no nombra, normales) y `usarVariantes(null)` vuelve al sorteo, como `usarTiempo` y `usarLuzNatural`. Es solo para los tests: ese ejemplo es el mundo de antes de este punto.

### Criterios de aceptación

-   Pedir la locación dos veces da la misma variante y no consume el `RNG`. Con 20 semillas, las locaciones (tipo, centro, nivel) son las mismas con y sin variantes.
    
-   Sobre muchas regiones, la fracción con variante entre los tipos que las tienen está cerca de 0,25, aparecen todas y las de más peso salen más; los tipos sin variantes tienen siempre `null`.
    
-   Con varias semillas, la cueva del inicio sale normal en unas, de goblins en otras y con otra variante en otras.
    
-   Guardar y cargar conserva la variante de cada región construida, también si se construyó con otra que la sorteada.
    
-   Cargar un guardado sin el campo: la cueva construida es una `goblin cave` y las demás regiones construidas son normales, aunque la semilla diga otra cosa.
    
-   `construirRegion` con una variante de otro tipo lanza un error que la nombra, y la región no queda marcada.

* * *

## 5\. Los cambios de una variante

Archivos: `src/mapa/locaciones/contexto.ts`, `src/mapa/locaciones/fabricas.ts`, `src/mapa/locaciones/estructura.ts` (nuevo), `src/mapa/locaciones/aplicarContenido.ts` (nuevo), `src/mapa/locaciones/cambios/` (nuevo: `inundar.ts`, `cortar.ts`, `esparcir.ts`), `src/mapa/cueva/CuevaFactory.ts`, `src/mapa/mina/MinaFactory.ts`, `src/mapa/cementerio/CementerioFactory.ts`, `src/mapa/dungeon/DungeonFactory.ts`.

### La estructura

-   **VARE-1**: Las fábricas de `FABRICAS_CON_VARIANTES` devuelven una `Estructura`: `{ subida, pisos, puertas, fondo }`.
    
    -   `subida`: el tile de la escalera, abajo.
        
    -   `pisos`: los de la locación, en el orden en que se excavaron. En la mina, sin la cámara de roca viva.
        
    -   `puertas`: las que se abren sin nada. No los atajos trabados.
        
    -   `fondo`: el tile del objetivo: en el dungeon, el del manual; en el cementerio, el osario. En la cueva y la mina, o si falta, el piso más alejado de la subida caminando.
        
    
    Las demás fábricas siguen sin devolver nada.
    
-   **VARE-2**: `alcanzablesDesde(estructura, bloqueados)`: los pisos y las puertas a los que se llega desde la subida en 8 direcciones, pasando por las puertas y los rastrillos (que tienen su palanca), y no por derrumbes, zarzas, agua profunda ni atajos trabados. Es la medida de todas las reglas de abajo.
    
-   **VARE-3**: `construirRegion` llama a la fábrica y, si devuelve una estructura, a `aplicarContenido(estructura, contenido, nivel)`, dentro de la misma secuencia de azar: los cambios en orden y los habitantes extra. `contenido` es el de la variante o, si es normal, el del tipo (VARD-0b). Sin variante, una mina y un cementerio son iguales que antes de este punto; la cueva tiene animales en lugar de goblins, y el dungeon cambia por sus formas.
    
-   **VARE-4**: `ContextoDeFabrica` tiene `factor` (por defecto 1), que multiplica los enemigos que pone la fábrica: los esqueletos del dungeon, los zombis de la mina y los del cementerio (y la chance de un esqueleto en un nicho). La cueva no pone ninguno.

### Los cambios

-   **VARE-5**: Un **paso** es un piso o una puerta sin feature, items ni actor, a más de `DISTANCIA_LIBRE` (6) tiles de la subida, que al taparse deja entre el 5 % y el 40 % de los pisos del otro lado. `pasosQueCortan(estructura)` los devuelve.
    
-   **VARE-6**: `cortar` elige hasta `cortes` pasos al azar, de a uno (tapar uno cambia los que quedan) y sin que dos corten la misma parte, y les pone el `terreno`. En el dungeon puede ser una puerta: queda el derrumbe en su lugar. Si no hay ningún paso (una cueva con muchos circuitos), no corta.
    
-   **VARE-7**: `inundar` elige un paso al azar (sin ninguno, el `fondo`) y crece desde ahí por los pisos vecinos hasta la `parte` pedida. El borde, a un tile de lo seco, queda en `shallow_water`, y lo de adentro en `deep_water`, con manchas de `shallow_water` donde haga falta para que ningún tile profundo quede a más de `MAXIMO_SIN_AIRE` (3) pasos de uno con aire: cada tramo tiene 6 tiles profundos como máximo. Un tile con una feature, un item o un actor queda en agua poco profunda o seco, nunca profunda, y las puertas no cambian. Deja de crecer si se pasaría de lo que permite VARB-1.
    
-   **VARE-8**: `esparcir` pone la feature en `cantidad` tiles al azar libres, sin feature ni items, a más de 2 de la subida: pisos secos o, con `en: agua`, agua poco profunda. Una feature que quema (`QUEMA`) no va donde taparía el paso. Con `items`, cada una los tiene adentro.
    
-   **VARE-9**: Ningún cambio toca la escalera, los tiles con feature (palancas, cofres, sarcófagos), las puertas con llave o trabadas, los rastrillos, ni la superficie.

### Las barreras

-   **VARB-1**: Después de todos los cambios, desde la subida se llega a al menos `PARTE_LIBRE` (40 %) de los pisos sin pasar por nada que puso la variante, y no hay barreras a `DISTANCIA_LIBRE` o menos de la subida. El resto, también el `fondo`, puede quedar del otro lado.
    
-   **VARB-2**: Lo que corta se pasa con algo que existe desde el principio: los derrumbes con un pico o una pala y las zarzas con un hacha (hay un pico y un hacha al lado del jugador al empezar). El agua profunda la cruza cualquiera, pagando vida si no nada (punto 2): para estas reglas cuenta como barrera, porque no es gratis.
    
-   **VARB-3**: Ningún cambio agrega, quita ni mueve una recompensa: los items, los cofres y los sarcófagos son los que puso la fábrica, estén de un lado o del otro.
    
### Criterios de aceptación

-   Con 30 semillas por cada fábrica y cada cambio:
    
    -   se llega a al menos el 40 % de los pisos desde la subida sin pasar barreras, y no hay ninguna a 6 tiles o menos;
        
    -   quitando las barreras de la variante, se llega a lo mismo que sin la variante;
        
    -   en al menos el 80 % de las semillas hay un corte;
        
    -   cada actor está en un tile que puede pisar, y ninguno está en agua profunda;
        
    -   las palancas, las llaves, los cofres (con lo que tienen) y las escaleras son los mismos, en el mismo lugar, que sin los cambios.
        
-   `inundar` con `parte` 0,4: los tiles con agua son entre el 25 % y el 40 % de los pisos, todos conectados entre sí; entre lo seco y el agua profunda siempre hay agua poco profunda, y ningún tile profundo está a más de 3 pasos de uno con aire.
    
-   Un personaje con pico despeja un derrumbe de una variante y pasa. Uno con 50 de vida, sin `swimmer` ni poción, llega al otro lado del agua descansando entre tramos, y pierde 8 de vida como máximo en cada uno.
    
-   Una región con variante es igual si antes se construyó otra o se consumió el `RNG`, y construirla no consume la secuencia principal.
    
-   Una mina y un cementerio sin variante son idénticos, tile por tile, a los de antes de este punto con la misma semilla. Una cueva sin variante tiene los mismos pisos y ningún goblin, fogata ni barril.

* * *

## 6\. Contenido: animales de cueva y doce variantes

Archivos: `src/datos/locaciones.json`, `src/datos/actores.json`, `src/datos/items.json`.

### Requisitos

-   **VARN-0**: Tres animales nuevos (plantilla `animal`, facción `predators`: hostiles, y en paz entre ellos, con los lobos y con los osos), con `meleeCombat` en combate y buena vista en la oscuridad:
    
    | id | Símbolo | Vida | Daño | Cómo es |
    | --- | --- | --- | --- | --- |
    | `giant_bat` | `v` | 5 | 1–2 | rápido de reflejos (`DEX` 15): cuesta acertarle. Cruza el agua (`NADA`). 15 % de `bleeding` al golpear |
    | `giant_rat` | `R` | 10 | 1–3 | en grupo: avisa a las demás (`radioDeAviso` 8). 15 % de `wounded` al golpear |
    | `giant_spider` | `x` | 15 | 2–4 | acecha quieta (`quieto`). 30 % de `poisoned` al golpear |
    
    Cada uno deja su cadáver (`giant_bat_corpse`, `giant_rat_corpse`, `giant_spider_corpse`); solo el de la rata se carnea (una carne cruda y un hueso).
    
-   **VARN-0b**: La cueva normal tiene 4 + n murciélagos, 3 + n ratas y 1 + n arañas, y 6 `glowcap_cluster`. Con nivel 1 son 8 animales débiles contra los 20 goblins de la variante: es la locación para empezar. No aparecen en la superficie.

-   **VARN-1**: Las variantes, con nombres en inglés. `n` es el nivel menos 1.
    
    | Tipo | id | Peso | Cambios | Habitantes |
    | --- | --- | --- | --- | --- |
    | `cave` | `goblin_cave` | 4 | 6 `campfire`; 2 `barrel` con pan y bayas y 2 con flechas | 14 + 3n goblins, 4 + n arqueros y 2 chamanes: los de hoy, 20 + 4n |
    | `cave` | `flooded_cave` | 2 | inunda 0,4; 8 `waterweed` en el agua | 2 + n zombis, los ahogados |
    | `cave` | `collapsed_cave` | 2 | 3 cortes de `rubble`; 20 `loose_stones` | 3 + n esqueletos |
    | `cave` | `beast_den` | 1 | 10 `pile_of_bones`; 8 `glowcap_cluster` | 3 + n lobos, y un oso en el fondo |
    | `old_dungeon` | `flooded_dungeon` | 2 | inunda 0,35; 6 `waterweed` en el agua | los de siempre; 2 + n zombis |
    | `old_dungeon` | `collapsed_dungeon` | 2 | 4 cortes de `rubble`; 25 `loose_stones` | los de siempre |
    | `old_dungeon` | `overrun_dungeon` | 1 | 4 `campfire` | ningún esqueleto; 5 + 2n goblins, 2 + n arqueros y un chamán en el fondo |
    | `graveyard` | `overgrown_graveyard` | 2 | 3 cortes de `brambles`; 8 `bush`; 8 `glowcap_cluster` | la mitad de los no muertos |
    | `graveyard` | `desecrated_graveyard` | 1 | 12 `pile_of_bones` | los de siempre; 2 + n esqueletos, y un nigromante en el fondo |
    | `abandoned_mine` | `flooded_mine` | 2 | inunda 0,35 | la mitad de los zombis |
    | `abandoned_mine` | `collapsed_mine` | 2 | 3 cortes de `rubble`; 15 `loose_stones` | los de siempre |
    | `abandoned_mine` | `haunted_mine` | 1 | 8 `pile_of_bones` | los de siempre; 3 + n esqueletos |
    
-   **VARN-2**: Las descripciones dicen qué pasó y sugieren qué hace falta, sin decir la mecánica (`collapsed_dungeon`: `Half the ceilings have come down. Bring something to dig with.`).
    
-   **VARN-3**: Con los números de arriba, un personaje del inicio puede con las de nivel 1 yendo de a un enemigo. Las que no cortan el paso (`beast_den`, `overrun_dungeon`, `desecrated_graveyard`, `haunted_mine`) son las más peligrosas, y por eso pesan la mitad. El nigromante y el oso están en el fondo: se los puede evitar.

### Criterios de aceptación

-   Los datos cargan, y cada variante se construye con 10 semillas en los niveles 1, 3 y 5 sin errores, cumpliendo los criterios del punto 5.
    
-   Una cueva normal de nivel 1 tiene 4 murciélagos, 3 ratas y una araña; de nivel 3, 6, 5 y 3. No se atacan entre ellos.
    
-   `goblin_cave` tiene 20 goblins en el nivel 1 y 28 en el 3, con 6 fogatas y 4 barriles; `beast_den` de nivel 1, 3 lobos y un oso, sin goblins; `overrun_dungeon` de nivel 3, 9 goblins, 4 arqueros y un chamán; `desecrated_graveyard`, un nigromante en el osario.
    
-   El jugador le gana el duelo a cada uno de los tres animales nuevos al menos el 90 % de las veces, y a un lobo y a un goblin como en los duelos que ya se prueban. Una araña puede envenenarlo, y el antídoto lo cura.

* * *

## 7\. Interfaz y debug

Archivos: `src/mapa/locaciones/locaciones.ts`, `src/vistas/gamescreen/utils/describirZona.ts`, `src/vistas/gamescreen/controllers/controlMapa.ts`, `src/vistas/gamescreen/controllers/conversacion.ts`, `src/entidades/rumores.ts`, `src/entidades/mapaDelMundo/viaje.ts`, `src/entidades/actividades/viajar.ts`, `src/entidades/mapaDelMundo/conocimiento.ts`, `src/entidades/Actor.ts`, `src/entidades/serializacion.ts`, `src/utils/partida/guardado.ts`, `src/entidades/debug/mundo.ts`, `src/vistas/gamescreen/components/VentanaDebug.tsx`.

### Requisitos

-   **VARI-1**: `actor.variantesConocidas` (regiones): de qué locaciones sabe el actor la variante. `conoceLaVariante(actor, locacion)` la consulta y `aprenderLaVariante(actor, region)` la anota. Se guarda; el campo es opcional, así que `VERSION_DEL_GUARDADO` no cambia.
    
-   **VARI-1b**: **Entrar**: cuando el jugador está bajo tierra en una locación, la aprende. Lo hace el poblador (`poblarMundo`, que el `EventManager` ya llama al cambiar de nivel), así que vale también al teletransportarse con el debug. Al cargar, el poblador no corre: `restaurarPartida` lo hace aparte, para un guardado anterior con el jugador ya adentro. Ver la entrada desde afuera no alcanza.
    
-   **VARI-1c**: **Rumores**: cada NPC sabe o no la variante de cada locación, con chance `CHANCE_DE_SABER_LA_VARIANTE` (0,5). Sale de `getAleatorioDePosicion` con su `idInstancia` y la región: no consume el `RNG`, y el mismo NPC dice siempre lo mismo. El que la sabe la nombra (`They say there's a flooded cave to the north`) y el oyente la aprende; el que no, nombra el tipo (`a cave`), sea normal o no. Preguntarle a otro puede completar lo que falta: entonces también avisa `You mark the flooded cave on your map.`
    
-   **VARI-1d**: `presentacionDe(locacion, actor)` (`{ nombre, descripcion }`): los de la variante si tiene y el actor la conoce; si no, los del tipo. La usan todos los lugares que hoy leen `locacion.tipo.nombre` o `tipo.descripcion` para mostrarlos: el sidebar, el aviso de la conversación, la descripción del chunk en el mapa y viajar (`Traveling to the flooded cave`; `recurso` es el id de la variante si la conoce o el del tipo). El debug muestra siempre la variante.
    
-   **VARI-2**: En el mapa, una variante conserva la letra y el color de su tipo, y la leyenda muestra el nombre del tipo: con doce nombres más no entraría. El panel del cursor dice el de la variante si el jugador la conoce. Nada en el mapa distingue una cueva normal de una que todavía no se sabe qué es.
    
-   **VARI-3**: En el menú de debug, la lista de locaciones muestra el nombre de la variante, e ir a una que no se construyó y admite variantes pregunta antes cuál construir (`As rolled`, `Normal` o una de las suyas). `Where am I` también la nombra.

### Criterios de aceptación

-   Al lado de la entrada de una cueva inundada, el sidebar dice `Cave`; al bajar, `Flooded cave` con su descripción, y al volver a subir, también.
    
-   De muchos NPC, cerca de la mitad nombra la variante; el mismo dice siempre lo mismo, y preguntar no consume el `RNG`. Uno que no la sabe dice `a cave` y el jugador no la aprende; otro que sí la sabe se la enseña, y el mapa pasa a decir `Flooded cave (heard of)`. Con un dungeon invadido usa el artículo correcto (`an overrun dungeon`).
    
-   Un rumor sobre una cueva normal dice `a cave`, lo cuente quien lo cuente.
    
-   Guardar y cargar conserva las variantes conocidas; cargar un guardado sin el campo, adentro de la cueva de los goblins, la muestra como `Goblin cave`.
    
-   La leyenda del mapa con una cueva normal y una inundada tiene una sola entrada `C`, y el panel de cada una dice su nombre si el jugador ya entró.
    
-   Viajar a una variante conocida dice su nombre y a una desconocida, el del tipo; cargar una partida con ese viaje a medias, también.
    
-   Desde el debug se puede construir cada variante, y guardar y cargar la conserva.

* * *

## Tests que cambian

-   Los que cuentan lo que hay en las locaciones del inicio (20 goblins, los no muertos alcanzables) llaman a `usarVariantes({ cave: 'goblin_cave' })`: `GeneracionMundo`, `contenedores`, `contenido` (de magia) y los que fallen al implementarlo. `GeneracionMundo` suma un caso con el sorteo: con 30 semillas, el mundo inicial se arma, el jugador empieza donde siempre y las cuatro entradas llevan a su subida.
    
-   Los que nombran el tipo `goblin_cave` pasan a `cave`: `locaciones` (de datos y de mapa), `datos` (del mapa del mundo) y `locacionesEnLaInterfaz`.
    
-   Los que esperan que el jugador no pueda entrar al agua profunda (`transitabilidad`, `barrerasMagicas`, `Agua` y los dos de la interfaz) pasan a esperar que se ahogue; que un NPC no entre sigue igual.

Al terminar: `docs/fauna-y-caza.md` (los animales de cueva), `docs/aldeas.md` (los rumores), `docs/locaciones.md` (la cueva, las variantes, la estructura y los cambios), `docs/transitabilidad.md` y `docs/barreras-magicas.md` (el agua), `docs/menu-de-debug.md`, `docs/mapa-del-mundo.md`, `src/datos/CLAUDE.md` (`habitaciones.json`), `src/mapa/CLAUDE.md` (las formas del dungeon y las locaciones del inicio) y `tests/CLAUDE.md` (`usarVariantes`).

## Fuera de alcance

Variantes de las locaciones de superficie y de la aldea; que se vean desde afuera (charcos o piedras alrededor de la entrada); combinar dos variantes; variantes que cambian con el tiempo (una cueva que se inunda cuando llueve) o que dependen del bioma (una cueva helada, que necesita temperatura por locación); formas para la cripta, la mina, la bóveda y las ruinas; habitaciones temáticas del dungeon (una biblioteca, una prisión); pasillos entre habitaciones; poner features, items o enemigos en el dibujo de una habitación; que los no muertos caminen por el fondo del agua; que los murciélagos vuelen de verdad y las arañas tejan telas; animales de cueva en la mina o en el dungeon; goblins en otras locaciones (además de `overrun_dungeon`).

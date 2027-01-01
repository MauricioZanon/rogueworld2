# Seguidores

Alguien puede acompañar al jugador (spec `specs/archivo/66-seguidores.md`): un escudero o un mercenario, que cobran por día; un sabueso, que se queda con quien le da carne; un cautivo rescatado, que sigue por gratitud. Un seguidor es un **actor común con un vínculo** (`actor.seguidor`): tiene sus stats, su equipo y sus heridas, y su muerte es para siempre.

## El vínculo

- `entidades/seguidores.ts` (sin dependencias de `Acciones` ni del `EventManager`): `actor.seguidor` es `{ de, orden, lugar?, objetivo?, anterior?, lealtad, desde, dia, pagadoHasta?, comidoHasta, suyos, malherido? }`. `vincular` y `desvincular` lo ponen y lo sacan; `ordenar` cambia la orden; `cambiarLealtad` lo hace irse en 0.
- `entidades/registroDeSeguidores.ts` (sin dependencias): quién sigue a quién (`jefeDe`, `seguidoresDe`, `sonDelMismoGrupo`, `representante`). Se deduce de `actor.seguidor`: se llena al unirse y al cargar (`rearmarRegistroDeSeguidores`) y lo vacía `reiniciarEstadoDePartida`.
- **De qué lado está**: `Facciones.valorEntre` y `sonEnemigos` comparan al jefe en lugar del seguidor, y los de un grupo son aliados. Lo que provocó el jefe también es cosa de los suyos. `motivoParaNoAtacar` da `That's your companion.`
- **Datos**: un actor con `contrato` (`{ precio, salario, clase, lealtad }`; `clase`, `persona` o `animal`) puede unirse.
- **Cupo**: los stats `cupoDePersonas` y `cupoDeAnimales` empiezan en 1 y suben 0,25 por nivel de `speechcraft` y de `animal_handling`: dos desde el nivel 4 y tres desde el 8. Si un cupo baja, nadie se va. `speechcraft` se practica comerciando (una vez por día con cada persona, `practicarElTrato`), cobrando encargos, contratando y con cada día bueno; `animal_handling`, ganándose un animal y con cada día en que comió.
- **Acciones** (`acciones/Seguidores.ts`): `unirse`, `despedir`, `contratar`, `alimentar` y las de liberar a un cautivo. Dar una orden no es una acción: no gasta el turno.

- **El ganado manso** usa este mismo vínculo, con las órdenes `seguir` y `esperar`, pero no es un compañero: `seguidoresDe` no lo trae (`ganadoDe`, sí). Ver Domar y criar.

## Las órdenes y la IA

`AI-states/SeguidorAI.ts` reemplaza al `idle` de los datos mientras dura el vínculo, y `ConCorreaAI` envuelve a sus estados de combate y búsqueda: el arquero dispara y el mago lanza, sin alejarse de más. Lo que decide con lo que ve está en `AI-states/grupo.ts` (`correaDe`, `leToca`, `estaLejos`).

| Orden | Qué hace |
|---|---|
| `seguir` | A 2 tiles del jefe o menos. Enfrenta a los que están a `RADIO_DE_COMBATE` (8) de él y abandona a 2 más |
| `esperar` | Se queda en `lugar` y se defiende a `RADIO_DE_DEFENSA` (4) |
| `proteger` | No se aleja más de `RADIO_DE_PROTECCION` (3); primero, el que está al lado del jefe |
| `atacar` | Va por su `objetivo` mientras sepa dónde está; después vuelve a la orden `anterior` |

- Una orden se oye a `ALCANCE_DE_UNA_ORDEN` (20) tiles (`motivoParaNoOrdenar`, `losQueOyen`).
- Al lado de un jefe que duerme o descansa se comporta como en `esperar`. **No monta guardia**: al jugador lo despierta lo mismo que cuando está solo.
- Huye con un cuarto de la vida (la mitad, con la lealtad baja), hacia su jefe si puede.
- Para rodear (ver IA táctica), su jefe cuenta como un aliado que pelea si tiene a un enemigo al lado: el jugador no tiene un estado de combate, y sin esto el seguidor esperaría detrás de él.
- No pisa el paso de un arquero de su grupo si hay otro camino (`tilesEnLaMira`).
- **Sigilo** (`sigiloDelGrupo.ts`): cada uno que va con el jefe le resta `sigilo` (−8 una persona, −3 un animal), y no lo descubren antes que a él. Con el jefe sigiloso, no empieza peleas.

## Moverse en grupo

- **Cambiar de lugar** (`acciones/CambiarDeLugar.ts`): `bump` contra un seguidor propio cambia los dos tiles, con cualquier orden y en medio de una pelea; el seguidor no pierde su turno. Los caminos del clic y del viaje pasan por encima de él. Entre seguidores también, si el otro no pelea, y un par no se cambia dos veces en el mismo turno del jefe.
- **Escaleras** (`acciones/llevarAlGrupo.ts`): pasan los que siguen o protegen a 3 tiles o menos sin un enemigo al lado. Los demás esperan ahí.
- **Rezagados** (`rezagados.ts`): el camino y el viaje se cortan si uno quedó a más de 8 tiles; retomar sigue igual.
- **Dormido**, pasa a `esperar`. Al volver se pone al día.

**En la balsa** (ver Pesca y botes): uno que está al lado y sigue al jugador sube con él (`actor.pasajero`): no está en el mapa ni en la cola. Los días a bordo los cobra y los come al bajar.

## Sueldo, comida y lealtad

`sustento.ts`, una vez por día a las 8: toma el `salario` de las monedas del jefe y come 600 minutos de hambre (dos panes), primero de lo suyo y después de lo que lleva el jefe a 3 tiles o menos.

| Qué pasó | Lealtad |
|---|---|
| No cobró | −20 (la deuda no se acumula) |
| No comió | −10, y `hungry` |
| Un golpe del jefe | −15 |
| Un día pago y comido | +1 |
| Vencer juntos a un jefe con nombre | +10 |

- En 0 se va. Por los días en que durmió lejos cobra cada uno, pero el enojo por no haber comido es uno solo.
- **Pasarse cosas**: es un lugar más de la ventana de contenedores (ver Contenedores). No da lo que tenía al llegar (`suyos`) ni su sueldo: `That's theirs.`
- **Se equipa solo** (`equiparseSolo.ts`) con lo que es mejor que lo puesto.
- **Volver a la aldea** (`volverALaAldea.ts`): el despedido, el que se va y el cautivo que elige `Go home` caminan a la más cercana. Al dormirse se anota cuándo llega, y `mapa/locaciones/llegadas.ts` (`pasarLaHoraEnLasAldeas`, una vez por hora de juego) lo pone ahí. El cautivo da 10 de reputación al llegar.

## De dónde salen

`mapa/locaciones/compañia.ts`: si hay alguien, su raza y su nombre salen del centro de la locación y de `CANAL_DE_SEGUIDORES` (18), sin consumir el `RNG`.

| Actor | Dónde | Cómo se une |
|---|---|---|
| `squire` | una aldea de cada dos | 20 y 4 por día |
| `mercenary` | la posada de un pueblo | 60 y 10 por día |
| `veteran_mercenary` | la de un pueblo de nivel 5 o más | 200 y 25 por día |
| `hound` | la cabaña del cazador | `Feed the hound`, con carne cruda |
| `captive` | un campamento o una fortaleza goblin de cada dos | `liberar`, 10 s sin enemigos a la vista, y `Come with me` |

- Por qué no se puede contratar, alimentar o liberar está en `reclutar.ts`. Con la reputación de las aldeas por debajo de 0 nadie se contrata.
- Contratado, muerto o ido el que estaba, a los 30 días se ofrece otro (`Actor.recluta` del vecino encargado).
- Un cautivo atado (`actor.atado`) no actúa ni es enemigo de nadie.

## Interfaz

- `O` (`ordenes`): `VentanaOrdenes.tsx` y `controlOrdenes.ts`, con las órdenes en `1` a `4` y `Everyone, follow me`. `Attack` pasa al modo apuntar.
- Menú contextual (`accionesPosibles`): `Talk`, `Trade items`, `Wait here`, `Follow me`, `Dismiss` y, sobre un enemigo, `Order: attack`, para todos los que oyen. El clic sobre un seguidor cambia de lugar.
- El sidebar tiene `Companions` (`describirSeguidor.ts`), el mapa dibuja un borde alrededor de cada uno (`bordesDeSeguidores.ts`), el del mundo marca con `&` dónde espera uno, y `mensajesDeSeguidores.ts` avisa en la consola. `revisarSuVida` emite `seguidorMalherido` una vez, con un cuarto de la vida, y se rearma por encima de la mitad.
- El menú de debug une a cualquier actor y fija su lealtad (`entidades/debug/seguidores.ts`).

## Guardado

El vínculo, `atado`, la vuelta a la aldea y `recluta` van en `entidades/serializacion.ts`, opcionales: no cambió `VERSION_DEL_GUARDADO`.

## Pendiente

Los números (precios, atributos, equipo) son los de la spec, sin balancear: se ven con todo lo demás al final del desarrollo.

## Tests

`tests/entidades/seguidores/` (`vinculo`, `ordenes`, `grupo`, `lealtad`, `reclutar`; los helpers, en `grupoDePrueba.ts`) y `tests/vistas/seguidoresEnLaInterfaz.test.tsx`.

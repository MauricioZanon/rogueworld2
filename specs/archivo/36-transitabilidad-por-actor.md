# Especificación: transitabilidad por actor

Punto 36 de la hoja de ruta (`hoja-de-ruta.md`), el tercero de la Fase 6. Hasta ahora un terreno es transitable o no para todos (`INTRANSITABLE`). Con esto **depende también del actor**: un terreno intransitable puede dejar pasar a quien cumple una **condición** (un flag o un efecto: el que nada cruza el agua profunda), un actor puede estar **limitado** a ciertos terrenos (un pez, solo en el agua) y un terreno puede tener un **peligro**: un efecto que le aplica a quien entra o termina su turno ahí, salvo que cumpla una condición. `estaLibre`, el A\*, `Avanzar` y la IA usan la misma regla. El contenido es el mínimo que la usa: nadar (un flag, un trait y algunos animales), el pez y el agua que moja. El punto 37 (barreras mágicas) la usa para respirar bajo el agua, levitar y los terrenos malditos.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | La regla: condiciones y terrenos por actor | Hecho | — |
| 2 | Peligros del terreno | Hecho | 1 |
| 3 | La IA, los caminos y la fauna | Hecho | 1, 2 |
| 4 | Contenido: nadar, el pez y el agua que moja | Hecho | 1, 2, 3 |
| 5 | Interfaz | Hecho | 1 a 4 |

### Decisiones de diseño (diciembre 2026)

- **`INTRANSITABLE` sigue siendo lo que es para todos**: la generación del mundo, las locaciones y lo que no depende de un actor (construir, alcanzar un contenedor) lo siguen mirando igual. Un terreno intransitable con `paso` deja pasar a quien cumple alguna de sus condiciones; la regla por actor es `puedePisar(actor, terreno)`, y `Tile.estaLibre(actor?)` la usa con un actor (sin él, como hasta ahora).
- **Una condición es un flag o un efecto** (`{ flag }` o `{ efecto }`): el flag de la definición, de la raza o de los traits (`actor.flags`), o un efecto activo. Así un trait, una raza, un animal o un hechizo (37) abren el mismo camino.
- **Un actor puede estar limitado** (`movimientoComp.soloPor`: flags de terreno): solo pisa terrenos con alguno de ellos. El pez, solo el agua.
- **Un peligro es un efecto**, como el fuego (`QUEMA`) pero del terreno: se aplica al entrar y al terminar cada turno ahí (renovándolo), salvo a quien cumple alguna condición de `salvo`. Los NPC evitan los peligros **dañinos** (un efecto con daño periódico, como el fuego); el jugador entra, con una confirmación. Mojarse no es dañino: los animales nadan igual.
- **Nadar** es el flag `NADA`: cruza el agua profunda, que cuesta 3 y moja. Lo tienen el ciervo, el jabalí, el lobo y el oso (no el conejo), y el jugador con el trait **nadador** (`swimmer`, 1 punto; el enano no puede elegirlo). Ahogarse, bucear y respirar bajo el agua son del 37.
- **El agua moja**: el agua poco profunda y la profunda tienen el peligro `mojado` (el del clima: −5 de abrigo, 30 minutos). Vadear un río en invierno enfría.
- **El pez** vive en el agua (`soloPor: ['AGUA']`, `NADA`): en los lagos (que no tenían fauna) y en la costa. Es una presa asustadiza; su cadáver se limpia y da carne.
- **Guardar y cargar** no agrega estado: los flags y los peligros son datos, y el efecto `mojado` ya se guarda. `VERSION_DEL_GUARDADO` no cambia.

### Por qué este orden

1. **La regla**: lo que todo lo demás consulta.
2. **Peligros**: el otro lado del terreno por actor ("para no sufrir daño").
3. **La IA y los caminos**: que todos usen la misma regla.
4. **Contenido**: lo mínimo que la usa.
5. **Interfaz**: que el jugador sepa por qué no pasa y qué le pasa si entra.

---

## 1. La regla: condiciones y terrenos por actor

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/types/types.ts`, `src/entidades/Entidad.ts`, `src/entidades/transitabilidad.ts` (nuevo), `src/mapa/Tile.ts`, `src/mapa/Mapa.ts`, `src/entidades/acciones/Avanzar.ts`, `src/entidades/acciones/Ascender.ts`, `src/entidades/acciones/Descender.ts`, `src/utils/path-finding/AStar.ts`.

### Requisitos

- **TRA-1**: Una condición (`esquemaCondicion`) es `{ flag }` (uno de `FLAGS`) o `{ efecto }` (un id de `efectos.json`, validado al cargar). `cumpleCondicion(actor, condicion)`: tiene el flag (`actor.flags`, con los de la raza y los traits) o el efecto activo.
- **TRA-2**: Un terreno puede tener `paso` (`{ con: Condicion[], motivo }`: al menos una condición; `motivo`, la frase para el jugador que no puede, `You can't swim.`). Solo un terreno `INTRANSITABLE` puede tener `paso` (si no, es un error al cargar).
- **TRA-3**: `movimientoComp.soloPor` (flags, al menos uno): el actor solo pisa terrenos con alguno de ellos.
- **TRA-4**: `puedePisar(actor, terreno)`: hay terreno; si el actor tiene `soloPor`, el terreno tiene alguno; y el terreno no es `INTRANSITABLE` o el actor cumple alguna condición de su `paso`.
- **TRA-5**: `Tile.estaLibre(actor?)`: sin actor en el tile y, con `actor`, `puedePisar(actor, terreno)`; sin `actor`, el terreno no es `INTRANSITABLE` (como hasta ahora). `Mapa.buscarTileLibreCercano` acepta el actor para el que busca.
- **TRA-6**: `Avanzar` (y las escaleras, del otro lado) usan `estaLibre(actor)`.
- **TRA-7**: El A\* acepta `actor`: con él, un tile se pisa si `puedePisar(actor, terreno)` (y si no, como siempre, `abrePuertas` y `atravesar`).

### Criterios de aceptación

- Un terreno con `paso` sin `INTRANSITABLE`, o con un efecto que no existe en una condición, no carga, y el error nombra el archivo, el id y el campo.
- Sin `NADA`, un actor no pisa el agua profunda; con el flag (de su definición o de un trait), sí. Con una condición de efecto, solo mientras lo tiene.
- Un actor con `soloPor: ['AGUA']` pisa el agua poco profunda y no la tierra.
- `estaLibre()` sin actor sigue diciendo que el agua profunda no está libre; `estaLibre(nadador)`, que sí.
- El A\* con un nadador cruza el agua profunda; sin el actor, la rodea.

---

## 2. Peligros del terreno

Archivos: `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/transitabilidad.ts`, `src/entidades/peligros.ts` (nuevo), `src/entidades/acciones/Avanzar.ts`, `src/utils/event-manager/eventManager.ts`.

### Requisitos

- **PELT-1**: Un terreno puede tener `peligro` (`{ efecto, salvo?, aviso }`: el id de un efecto, validado al cargar; condiciones que lo evitan; la frase para el jugador, `You'll get soaked.`).
- **PELT-2**: `peligroPara(actor, tile)`: el peligro del terreno, salvo que el actor cumpla alguna condición de `salvo`. `esDañino(peligro)`: su efecto tiene daño periódico. `esPeligroso(actor, tile)`: el tile quema (`QUEMA`) o tiene un peligro dañino para el actor.
- **PELT-3**: `sufrirPeligro(actor)`: si el tile del actor tiene un peligro para él, le aplica (o le renueva) el efecto; no a un actor inactivo. Lo llaman `Avanzar` al entrar y `reprogramar` al terminar el turno, junto a la quemadura.
- **PELT-4**: `Avanzar` no deja entrar a un NPC a un tile peligroso para él (como al fuego); al jugador, sí.

### Criterios de aceptación

- Entrar a un terreno con peligro aplica el efecto; terminar el turno ahí lo renueva; quien cumple `salvo`, no lo sufre.
- Un NPC no entra a un tile con un peligro dañino, y sí a uno con un peligro que no daña (el agua que moja); el jugador entra a los dos.

---

## 3. La IA, los caminos y la fauna

Archivos: `src/entidades/AI-states/*.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/entidades/actividades/viajar.ts`, `src/entidades/mapaDelMundo/viaje.ts`, `src/entidades/mapaDelMundo/caminoDelViaje.ts`, `src/mapa/fauna/Fauna.ts`.

### Requisitos

- **TRAI-1**: `HuirAI`, `BuscandoAI`, `RutinaAI` y `ADistanciaAI` eligen tiles con `estaLibre(actor)` y sin `esPeligroso(actor, tile)` (antes, sin `quema()`).
- **TRAI-2**: `siguientePaso` (la persecución) usa el A\* con el actor y evita los tiles peligrosos para él, salvo el destino.
- **TRAI-3**: El camino del clic (`caminoConocido`), `PlayerAI` y el viaje del mapa del mundo usan `puedePisar` con el jugador: un nadador camina y viaja por el agua profunda.
- **TRAI-4**: La fauna se pone en el tile libre para su especie más cercano al centro de su grupo (`estaLibre` con la definición) que no es peligroso para ella: un pez, en el agua.

### Criterios de aceptación

- Un lobo persigue a un nadador por el agua profunda; un goblin, no.
- Un ciervo que huye, con el agua profunda como única salida, se mete; un conejo, no.
- El camino del clic de un nadador cruza el agua profunda; el de un jugador sin el trait, no existe, y caminar al agua dice `You can't swim.`.
- Los peces de un chunk de lago quedan en el agua.

---

## 4. Contenido: nadar, el pez y el agua que moja

Archivos: `src/types/types.ts`, `src/datos/terrenos.json`, `src/datos/traits.json`, `src/datos/actores.json`, `src/datos/items.json`, `src/datos/biomas.json`.

### Requisitos

- **TRAC-1**: El flag `NADA`. El agua profunda: `paso` con `NADA` (`You can't swim.`), `costoMovimiento` 3 y el peligro `mojado` (`You'll get soaked.`). El agua poco profunda: el peligro `mojado` (`You'll get wet.`).
- **TRAC-2**: El trait `nadador` (`swimmer`, costo 1, agrega `NADA`; `excluyeRazas`: `enano`).
- **TRAC-3**: El ciervo, el jabalí, el lobo y el oso tienen `NADA`.
- **TRAC-4**: El pez (`pez`, `fish`, plantilla `animal`, `NADA`, `soloPor: ['AGUA']`, `distanciaDeHuida` 3) deja `cadaver_pez`, que se limpia con `CORTAR` 1 y da carne cruda. Vive en el lago (fauna nueva) y en la costa.

### Criterios de aceptación

- El nadador cruza el agua profunda, y cada paso le cuesta el triple; sale mojado.
- Un enano no puede elegir el trait nadador.
- Guardar y cargar conserva al nadador en el agua profunda, mojado, y al pez en el agua.

---

## 5. Interfaz

Archivos: `src/entidades/acciones/accionesPosibles.ts`, `src/vistas/gamescreen/controllers/accionesDelJugador.ts`, `src/vistas/gamescreen/components/CapaDeVentanas.tsx`, `src/vistas/gamescreen/utils/describirTile.ts`.

### Requisitos

- **TRAU-1**: Caminar a un terreno con `paso` que el jugador no puede pisar tiene su `motivo` (el menú contextual y el clic lo dicen); moverse contra él lo dice en la consola.
- **TRAU-2**: `describirTile` agrega, para el jugador, el `motivo` del `paso` si no puede pisarlo y el `aviso` del peligro que sufriría.
- **TRAU-3**: Entrar a un tile peligroso para el jugador (el fuego o un peligro dañino) pide confirmación, con la pregunta del fuego o la del peligro (`<aviso> Step in anyway?`).

### Criterios de aceptación

- El clic en el agua profunda más allá de la orilla sin nadar dice `You can't swim.` (en la de la orilla, la acción por defecto es beber); moverse contra ella, también.
- Mirar el agua profunda dice `Deep water`, `You can't swim.` y `You'll get soaked.`; un nadador no ve el motivo.
- Un paso a un tile con un peligro dañino pide confirmación; al agua que moja, no.

---

## Fuera de alcance

- Ahogarse, aguantar la respiración, bucear y terrenos sumergidos (37).
- Levitar, resistir el frío y otros flags y efectos de acceso (37: los agrega quien los usa).
- Qué pasa con quien queda en un terreno que ya no puede pisar (un efecto que se termina en el agua): sale como de cualquier tile.
- Que los items se hundan o floten, y pescar con caña.
- Que los NPC se sequen o sientan el frío del agua.

# Especificación: sigilo

Punto 39 de la hoja de ruta (`hoja-de-ruta.md`). Hoy un enemigo tranquilo que ve al jugador lo descubre en el acto (`enemigoALaVista` → `combat`), y la única forma de pelear es de frente. Con esto, un NPC lo **va notando**: un **medidor de alerta** (la sospecha) se llena mientras lo ve, más rápido cuanto más cerca está, si está iluminado y si no anda con cuidado, y cuando se llena lo descubre. El jugador puede **andar sigiloso** (más lento y sin hacer ruido); los pasos y las peleas hacen un **ruido leve** que hace venir a **investigar**, y atacar a quien todavía no lo descubrió es un **golpe a traición**. Acercarse a una presa sin que huya pasa a ser parte de la caza.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: `sigilo`, `percepcion` y la skill | Hecho | — |
| 2 | Andar sigiloso | Hecho | 1 |
| 3 | La sospecha: notar al jugador | Hecho | 1, 2 |
| 4 | Ruido leve e investigar | Hecho | 3 |
| 5 | Golpe a traición | Hecho | 3 |
| 6 | Contenido | Hecho | 1 |
| 7 | Interfaz | Hecho | 2, 3, 4, 5 |

### Decisiones de diseño (diciembre 2026)

- **Solo se esconde el jugador**: la sospecha es la de cada NPC **hacia el jugador** (un número de 0 a 100 en su `aiComp`). Entre NPC todo sigue como hoy: se ven y se descubren en el acto. Que los seguidores (40) o los NPC se escondan queda fuera de alcance.
- **La sospecha solo se llena en un NPC tranquilo**: en `idle` o `searching`, despierto, que tiene al jugador por enemigo o que es una presa asustadiza (`distanciaDeHuida`). Un NPC en `combat` o `flee` ya sabe dónde está el jugador y lo ve como siempre (`puedeVer`). Un aldeano que no es hostil no lo vigila.
- **Descubrir es llegar a 100**: mientras no llega, el NPC no lo trata como enemigo a la vista (`enemigoALaVista` no lo devuelve, ni `amenazasALaVista` a una presa). Al llegar, entra en combate como hoy (`entrarEnCombate`, que avisa a los suyos), o la presa huye.
- **Cuánto se llena en cada turno del NPC que lo ve**: `NOTAR_BASE` (30) + `percepcion` del NPC − `sigilo` del jugador − `NOTAR_POR_TILE` (2) por cada tile de distancia después del primero, como mínimo 0; por `FACTOR_AL_ANDAR` (3) si el jugador **no** anda sigiloso; por `FACTOR_EN_LA_SOMBRA` (0,5) si el tile del jugador no está iluminado (el NPC lo ve con su `visionEnLaOscuridad`); por `FACTOR_ALERTA` (2) si el NPC está en `searching`. Hacia abajo. Y una excepción, para que andar sin cuidado no regale el primer golpe: **sin andar sigiloso, iluminado y a `DISTANCIA_DE_DESCUBRIR` (2) tiles o menos, lo descubre en el acto**. Con los stats de base (10 y 10): andando, a 8 tiles se llena en 3 turnos; sigiloso con luz, al lado, en 4; sigiloso a oscuras a 5 tiles (lo que ve un goblin), en 10.
- **La sospecha se olvida de a poco**: en el turno de un NPC tranquilo que no ve al jugador, baja `OLVIDO_POR_TURNO` (5). Volver a `idle` desde una búsqueda la deja en 0 (se dio por vencido), y pasar de `combat` a `searching` la deja en `UMBRAL_DE_SOSPECHA` (50): un enemigo que perdió de vista al jugador lo vuelve a descubrir más rápido (está alerta), pero no en el acto, así que se puede escapar escondiéndose.
- **Con 50 o más, va a investigar**: el NPC tranquilo anota una **pista** (dónde vio u oyó al jugador por última vez) y camina hasta ella; al llegar, la busca (`searching` alrededor de la pista). Las presas no investigan: con sospecha se quedan atentas (no se acercan) y, al descubrirlo, huyen.
- **Andar sigiloso es un modo del jugador** (`S`, el botón `Sneak`): moverse cuesta `COSTO_SIGILOSO` (1,5) veces más y los pasos no hacen ruido. Cambiar de modo no consume el turno. El modo sigue al caminar con el clic, al viajar y en las actividades.
- **El ruido leve trae curiosos, el fuerte trae a todos**: el ruido de hoy (forzar con palanca, romper una puerta) sigue haciendo pasar a `combat` a los que lo oyen. El ruido **leve** (los pasos sin andar sigiloso, `RUIDO_DE_PASOS`: 2 tiles; cada ataque del jugador, `RUIDO_DE_PELEA`: 5 tiles) le suma `SOSPECHA_POR_RUIDO` (30) a los NPC tranquilos que lo oyen y no ven al jugador, con la pista en el tile del ruido. Solo el ruido que hace el jugador suma sospecha.
- **Golpe a traición**: atacar a un NPC **desprevenido** (tranquilo y que no descubrió al jugador, o dormido) hace que no esquive (su `esquiva` cuenta 0 para la chance de acertar) y, cuerpo a cuerpo, el golpe es siempre crítico (el doble de daño, antes de la armadura). Un disparo o un arrojado a un desprevenido solo ignora la esquiva. Después del golpe, el NPC lo descubre (100) y reacciona como siempre (lo provoca, avisa). No hay "espalda": los actores no tienen hacia dónde miran, así que la traición es contra quien no lo vio venir. La magia no cambia (no tira para acertar).
- **Dos stats derivados nuevos**: `sigilo` = `CUN` (cuánto cuesta notar al jugador) y `percepcion` = `WIS` (cuánto nota un NPC). Los cambian, con modificadores, la skill, la armadura, la raza, los traits y los efectos, como cualquier stat. La skill `sigilo` (`stealth`) da +2 de `sigilo` por nivel, siempre, y se practica andando sigiloso cerca de enemigos que no lo descubren y con los golpes a traición.
- **Nada usa el `RNG`**: notar, olvidar e investigar son cuentas, así que con la misma partida pasa lo mismo y los tests no necesitan dados.
- **Guardar y cargar conserva** el modo sigiloso del jugador y la sospecha y la pista de cada NPC. Los campos son opcionales (sin ellos: caminando, 0, sin pista), así que no cambia `VERSION_DEL_GUARDADO`. Un NPC que despierta de la simulación por cercanía (`ponerAlDia`) empieza en 0 y sin pista.

### Cambios al implementarla

- **Mientras investiga, la sospecha no baja de 50**: con el olvido de 5 por turno, un goblin con 55 se daba vuelta a los dos pasos y no llegaba nunca a la pista.
- **El lobo y el oso investigan**: usan `deambular` como las presas, pero no tienen `distanciaDeHuida`.
- **Los NPC que lanzan hechizos conservan su `WIS`** (SIGC-4): también es su maná.
- **El comando va en el menú de acciones** (SIGI-1): la barra de botones ya no existe. En lugar de un botón apretado, la opción se llama `Stop sneaking`.
- **El que busca (`searching`) lleva `!` y dice `suspicious`** aunque su sospecha sea menos de 50 (SIGI-3, SIGI-4).

### Por qué este orden

1. **Los datos**: los dos stats y la skill, que usan todos los demás puntos.
2. **Andar sigiloso**: el modo del jugador, que cambia cuánto se llena la sospecha.
3. **La sospecha**: el medidor, y que `enemigoALaVista` lo respete.
4. **Ruido e investigar**: lo que hace el NPC con una sospecha a medias.
5. **El golpe a traición**: la recompensa por acercarse sin que lo descubran.
6. **El contenido**: lo que cambia el sigilo y la percepción en los datos.
7. **La interfaz**: el modo, el `?` sobre los NPC, las descripciones y la consola.

---

## 1. Datos: `sigilo`, `percepcion` y la skill

Archivos: `src/entidades/stats/derivados.ts`, `src/entidades/stats/tipos.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/skills.json`, `src/entidades/skills/RegistroDeSkills.ts`, `src/vistas/gamescreen/utils/describirPersonaje.ts`.

### Requisitos

- **SIGD-1**: Los stats derivados `sigilo` (base `CUN`, mínimo 0) y `percepcion` (base `WIS`, mínimo 0), en `DERIVADOS`, con su descripción (`CUN 12`). Los modificadores de los datos (equipo, razas, traits, efectos) los aceptan (`npm run esquemas`).
- **SIGD-2**: La skill `sigilo` (`stealth`, `aplica: 'siempre'`, `porNivel`: `sigilo` +2), en `IDS_SKILLS` (la usa el código).
- **SIGD-3**: La pantalla del personaje muestra los dos stats (grupo de los de combate o uno nuevo, `Stealth`), con lo que hacen (`How hard it is for enemies to notice you.`, `How quickly you notice someone sneaking around.`), y `CUN` dice que también ayuda a pasar desapercibido.

### Criterios de aceptación

- Con `CUN` 12, `sigilo` es 12; con la skill `sigilo` en nivel 2, 16; con un modificador de −4, 12.
- `percepcion` es la `WIS`.
- Un modificador de `sigilo` en los datos de un item carga; uno de un stat que no existe, no.

---

## 2. Andar sigiloso

Archivos: `src/entidades/sigilo.ts` (nuevo), `src/entidades/Actor.ts`, `src/entidades/acciones/Avanzar.ts`, `src/entidades/serializacion.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **SIGA-1**: `actor.sigiloso` (booleano, estado; se serializa solo si es `true`). `cambiarSigilo(actor, sigiloso)` lo cambia y emite `sigilo` (`actor`, `sigiloso`). No consume el turno.
- **SIGA-2**: `Avanzar` de un actor sigiloso multiplica el costo de la acción por `COSTO_SIGILOSO` (1,5), además del costo del terreno. Lo mismo el camino del clic, el viaje y cualquier paso que pase por `Avanzar`.
- **SIGA-3**: `motivoParaNoAndarSigiloso(actor)`: hoy ninguno (se puede siempre); existe para que la interfaz y las futuras monturas (43) lo usen.

### Criterios de aceptación

- Andando sigiloso, un paso por pasto cuesta 1,5 veces lo que cuesta sin el modo; por agua poco profunda, 3 veces lo de un paso por pasto.
- Cambiar de modo no avanza el reloj ni consume el turno.
- Guardar y cargar conserva el modo sigiloso.

---

## 3. La sospecha: notar al jugador

Archivos: `src/entidades/sigilo.ts`, `src/entidades/componentes/AIComp.ts`, `src/entidades/AI-states/percepcion.ts`, `src/utils/event-manager/eventManager.ts`, `src/entidades/serializacion.ts`, `src/entidades/skills/Skills.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **SIGN-1**: `aiComp.sospecha` (0 a `SOSPECHA_MAXIMA`, 100; estado, se serializa si no es 0). `vigilaAlJugador(npc, jugador)`: tiene IA, está tranquilo (`idle` o `searching`), no duerme (`duermeElNPC`) y el jugador es su enemigo (`sonEnemigos`) o el NPC tiene `distanciaDeHuida`.
- **SIGN-2**: `cuantoNota(npc, jugador)`: la fórmula de las decisiones (`NOTAR_BASE`, `NOTAR_POR_TILE`, `FACTOR_AL_ANDAR`, `FACTOR_EN_LA_SOMBRA`, `FACTOR_ALERTA`, hacia abajo, mínimo 0), o `SOSPECHA_MAXIMA` con la excepción de `DISTANCIA_DE_DESCUBRIR`. Es pura (no cambia nada) y la usa la interfaz.
- **SIGN-3**: `actualizarSospecha(npc)`: la llama el `EventManager` al empezar el turno de cada NPC (antes de `actuar`). Si no vigila al jugador, no hace nada. Si lo ve (`puedeVer`), suma `cuantoNota` (hasta 100) y anota la pista en la posición del jugador; si no, resta `OLVIDO_POR_TURNO` (hasta 0). Al llegar a 100 emite `descubierto` (`npc`, `jugador`); al pasar `UMBRAL_DE_SOSPECHA` hacia arriba, `sospecha` (`npc`, `pista`).
- **SIGN-4**: `loDescubrio(npc, jugador)` = no vigila al jugador (está en combate, huye, no es su enemigo) o su sospecha es 100. `enemigoALaVista`, `enemigosALaVista` y `amenazasALaVista` solo devuelven al jugador si el NPC lo descubrió; con los demás actores no cambian.
- **SIGN-5**: `cambiarEstado` a `idle` deja la sospecha en 0 y borra la pista; de `combat` a `searching`, en `UMBRAL_DE_SOSPECHA` si era mayor.
- **SIGN-6**: Práctica: en cada turno del jugador en que anda sigiloso y algún NPC que vigila al jugador lo ve sin haberlo descubierto, el jugador practica `sigilo` 1 punto (una vez por turno, aunque sean varios).
- **SIGN-7**: Un actor que despierta de la simulación por cercanía empieza con sospecha 0 y sin pista. No consume el `RNG`.

### Criterios de aceptación

- Un goblin en `randomWalk` que ve al jugador a 8 tiles, iluminado y sin andar sigiloso, no lo ataca en el primer turno; lo descubre en el tercero, emite `descubierto` y pasa a `combat`.
- El mismo goblin a 2 tiles lo descubre en el acto.
- Sigiloso, a oscuras y a 5 tiles, el goblin tarda 10 turnos; con la skill `sigilo` en 3, más.
- Si el jugador sale de su vista, la sospecha baja 5 por turno.
- Un goblin en combate que pierde de vista al jugador y lo vuelve a ver en `searching` no lo descubre en el acto (salvo a 2 tiles o menos, andando).
- Un ciervo no huye del jugador sigiloso que se acerca a 6 tiles mientras no lo descubre; al descubrirlo, huye.
- Un aldeano que no es hostil no acumula sospecha.
- Andar sigiloso cerca de un goblin que no lo descubre practica `sigilo`; con dos goblins, un punto por turno.
- Guardar y cargar conserva la sospecha y la pista.

---

## 4. Ruido leve e investigar

Archivos: `src/entidades/ruido.ts`, `src/entidades/sigilo.ts`, `src/entidades/acciones/Avanzar.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/AI-states/investigar.ts` (nuevo), `src/entidades/AI-states/RandomWalkAI.ts`, `src/entidades/AI-states/QuietoAI.ts`, `src/entidades/AI-states/BuscandoAI.ts`, `src/entidades/AI-states/RutinaAI.ts`, `src/entidades/componentes/AIComp.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **SIGR-1**: `hacerRuidoLeve(tile, radio, actor)`: si `actor` es el jugador, a cada NPC de la cola en ese nivel a `radio` o menos que vigila al jugador, no es una presa y no lo ve, le suma `SOSPECHA_POR_RUIDO` (30, hasta 99: un ruido nunca lo descubre) y, si llega a `UMBRAL_DE_SOSPECHA`, le anota la pista en el tile del ruido. Emite `ruido` con `leve: true`. No despierta al jugador. Con otro actor, no hace nada.
- **SIGR-2**: `Avanzar` del jugador sin andar sigiloso hace un ruido leve de `RUIDO_DE_PASOS` (2) en el tile de destino. `golpear` hace uno de `RUIDO_DE_PELEA` (5) en el tile del atacante cuando ataca el jugador (acierte o no, también al disparar y al arrojar).
- **SIGR-3**: `aiComp.pista` (una posición; estado, se serializa). `investigar(npc)`: si está en `idle`, tiene pista y su sospecha es `UMBRAL_DE_SOSPECHA` o más, da un paso hacia la pista (`siguientePaso`, abriendo puertas como siempre) y devuelve `true`; al llegar (o si no hay camino), borra la pista y pasa a `searching` con la búsqueda en ese lugar. Los estados tranquilos que no son de presas (`randomWalk`, `quieto`, `rutina`) la llaman antes de su paso normal; `searching`, si tiene una pista nueva, recentra la búsqueda en ella.
- **SIGR-4**: El ruido fuerte (`hacerRuido`) no cambia: pasa a `combat` a los que lo oyen.

### Criterios de aceptación

- Un goblin del otro lado de una pared, a 2 tiles, oye los pasos del jugador que no anda sigiloso: suma 30; con un paso más (55, después de olvidar 5 en su turno), va a investigar hasta el último tile donde los oyó y lo busca ahí.
- Andando sigiloso, los pasos no suman sospecha.
- Un ataque del jugador hace que un goblin tranquilo a 5 tiles, que no ve la pelea, sume 30.
- Un goblin que investiga y ve al jugador sigue llenando la sospecha (no lo descubre por haber oído algo).
- Un ruido leve nunca deja la sospecha en 100.
- Guardar y cargar conserva la pista: el goblin sigue yendo al mismo lugar.

---

## 5. Golpe a traición

Archivos: `src/entidades/sigilo.ts`, `src/entidades/combate.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/acciones/Atacar.ts`, `src/entidades/acciones/Disparar.ts`, `src/entidades/acciones/Arrojar.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **SIGT-1**: `estaDesprevenido(defensor, atacante)`: el atacante es el jugador y el defensor vigila al jugador sin haberlo descubierto, o duerme (`duermeElNPC`).
- **SIGT-2**: `chanceDeAcertar` (y `resolverAtaque`) reciben si el defensor está desprevenido: su `esquiva` cuenta 0. Cuerpo a cuerpo, el golpe a un desprevenido es crítico sin tirar la chance de crítico (no consume ese número del `RNG`).
- **SIGT-3**: El evento `ataque` lleva `aTraicion: true`. Después de golpear, el defensor queda con sospecha 100 (lo descubrió) y sigue lo de siempre (provocar, avisar, la reputación).
- **SIGT-4**: Un golpe a traición hace practicar `sigilo` `PRACTICA_POR_TRAICION` (5) al atacante, además de la skill de su arma.

### Criterios de aceptación

- Con dados fijos, un golpe a un goblin desprevenido acierta con la chance de una esquiva 0 (95 % con la puntería de base) y hace el doble de daño, antes de la armadura; el mismo golpe a un goblin en combate, no.
- Un disparo a un goblin desprevenido ignora su esquiva pero no es crítico seguro.
- Después del golpe, el goblin (si vive) está en combate y avisó a los suyos.
- Atacar a un aldeano dormido es un golpe a traición (y sigue bajando la reputación).
- `peligrosidad` no cambia.

---

## 6. Contenido

Archivos: `src/datos/items.json`, `src/datos/razas.json`, `src/datos/traits.json`, `src/datos/trasfondos.json`, `src/datos/actores.json`, `src/datos/efectos.json`, `src/datos/hechizos.json`.

### Requisitos

- **SIGC-1**: La cota de malla, `sigilo` −4 (la descripción lo dice: `Noisy: easier to notice.`).
- **SIGC-2**: El elfo, `sigilo` +2. El trait `pies_ligeros` (`light-footed`, costo 1, `sigilo` +3, excluye `torpe`; `You move quietly and are hard to notice.`).
- **SIGC-3**: El trasfondo cazador empieza con `sigilo` 1 (y con él, el personaje armado cazador).
- **SIGC-4**: Percepción de los NPC (provisorio, se ajusta con los tests de la sección 3): el conejo y el ciervo, `WIS` 14 (asustadizos); el lobo, 12; el zombi y el esqueleto, 6 (torpes); los demás, 10.
- **SIGC-5**: El efecto `velado` (`veiled`, `sigilo` +6, 10 minutos) y el hechizo de sombra `velo_de_sombras` (`shadow veil`: objetivo propio, dificultad baja), que se aprende en el grimorio de sombra y aparece en pergaminos del botín.

### Criterios de aceptación

- Los datos cargan; el elfo con `pies_ligeros` y `CUN` 10 tiene `sigilo` 15; con la cota de malla puesta, 11.
- Un cazador nuevo tiene `sigilo` 1.
- Lanzar velo de sombras aplica `velado` y sube el `sigilo` 6 mientras dura.

---

## 7. Interfaz

Archivos: `src/vistas/gamescreen/controllers/teclas.ts`, `src/vistas/gamescreen/controllers/comandos.ts`, `src/vistas/gamescreen/controllers/barraDeAcciones.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/vistas/gamescreen/GameScreenVC.tsx`, `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/tooltip.ts`, `src/vistas/gamescreen/utils/sincronizarSidebar.ts`, `src/vistas/gamescreen/components/SideBarVC.tsx`, `src/vistas/gamescreen/utils/mensajesDeSigilo.ts` (nuevo), `src/store/store.ts`.

### Requisitos

- **SIGI-1**: El comando `sigilo` (`S`, grupo de las acciones, `Sneak` / `Stop sneaking`), en la barra de acciones (el botón se ve apretado mientras anda sigiloso) y en el menú contextual del tile del jugador. Aparece solo en la ayuda.
- **SIGI-2**: El sidebar muestra una línea `Stealth:` con el modo y si está a la vista: `Sneaking, in shadow` / `Walking, lit`, con la explicación del stat `sigilo` en el `title` (`Stealth 15: CUN 10, +2 (elf), +3 (light-footed)`).
- **SIGI-3**: Sobre cada NPC que el jugador ve y que vigila al jugador con sospecha mayor que 0, el mapa dibuja una marca chica en la esquina de su celda: `?` de 1 a 49 (lo está notando) y `!` con 50 o más (sospecha o investiga). Son dos símbolos distintos, no solo dos colores, y el texto de mirar dice el nivel. Un NPC que ya lo descubrió no lleva marca.
- **SIGI-4**: `describirTile` agrega el estado de un NPC que vigila al jugador: `unaware` (0), `noticing you` (1 a 49), `suspicious` (50 o más, o investigando) y, si duerme, `asleep` como hoy. El tooltip de un enemigo desprevenido agrega `Unaware of you: a sneak attack ignores their dodging and, in melee, hits twice as hard.`
- **SIGI-5**: En el menú contextual, el ataque a un desprevenido se llama `Sneak attack the goblin`; el disparo muestra la chance con la esquiva en 0.
- **SIGI-6**: La consola avisa (solo de lo que el jugador ve): `The goblin notices you!` (descubierto), `The goblin looks around suspiciously.` (pasa a sospechar), `You sneak attack the goblin: 8 damage.` (un golpe a traición) y `You start sneaking.` / `You stop sneaking.`.

### Criterios de aceptación

- `S` y el botón cambian el modo, y el sidebar lo muestra; con una ventana abierta, el botón está deshabilitado como los demás.
- Mirar a un goblin que no notó al jugador dice `unaware`; después de unos turnos a la vista, `noticing you`; el mapa dibuja la marca sobre él.
- El menú contextual sobre un goblin desprevenido de al lado ofrece `Sneak attack the goblin`, y es la acción por defecto (el clic).
- Al descubrir al jugador, la consola dice `The goblin notices you!`.

### Fuera de alcance

Que los NPC y los seguidores se escondan, o que el jugador los note a ellos con su percepción (emboscadas); hacia dónde mira cada actor y atacar por la espalda de verdad; esconderse en terrenos (pasto alto, arbustos) que tapan la vista; distraer con un ruido arrojando algo; robar (bolsillos, cofres ajenos) y testigos; que el peso o el terreno cambien el ruido de los pasos; que la sospecha se comparta entre los NPC sin avisar; asesinatos silenciosos que no hacen ruido de pelea; que la oscuridad del clima (niebla, lluvia) cambie la sospecha más allá de lo que ya acorta la vista.

# Especificación: IA ampliada

Punto 14 de la hoja de ruta (`../hoja-de-ruta.md`). Monstruos que huyen cuando les queda poca vida, que se curan con lo que llevan, que pelean de lejos y que avisan a sus aliados. Los arquetipos (el que pelea cuerpo a cuerpo, el arquero, el curandero, la presa) se arman en los datos combinando estados y dos parámetros. Contenido: el arquero goblin y el chamán goblin, que cura a sus aliados con hierbas.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: huida, aviso y arquetipos | Hecho | — |
| 2 | Huir y curarse | Hecho | 1 |
| 3 | Pelear de lejos y curar a los aliados | Hecho | 2 |
| 4 | Avisar a los aliados | Hecho | 1 |
| 5 | La interfaz | Hecho | 2, 3, 4 |

### Decisiones de diseño (diciembre 2026)

- **Un estado más: `flee`**. Además de `idle`, `combat` y `searching`, todo `aiComp` tiene el estado `flee` (implementado siempre por `huir`, no se elige en los datos): al que entra un actor con poca vida. La huida por vida se activa con `aiComp.huyeConVida` (una fracción de la vida máxima, entre 0 y 1): con la vida en ese valor o menos, en combate, huye. Sin el campo, nunca huye por la vida (los no muertos).
- **Las presas huyen siempre**: `huir` también se puede usar como estado de combate (`"combat": "huir"`): ven a un enemigo y huyen. Hoy no hay presas (llegan con la fauna, punto 18), pero los tests lo cubren con un actor armado a mano.
- **Huir**: dar un paso al tile libre adyacente que más lo aleja de los enemigos que ve (el que hace mayor la distancia al más cercano de ellos; a igual distancia, el primero en el orden de las direcciones, sin azar). Solo se mueve si el paso lo aleja; si no (está acorralado), ataca al enemigo adyacente si hay uno y, si no, espera. Si no ve a ningún enemigo: con la vida todavía en el umbral, se queda quieto (se esconde y regenera); si no, vuelve a `idle`. Un actor que huye y recibe un ataque a distancia sigue huyendo.
- **Curarse antes que huir**: en combate (y huyendo), un actor con la vida en `UMBRAL_PARA_CURARSE` (50 %) o menos usa el item de su inventario que más lo cura; uno con un efecto perjudicial que un item le quita (el veneno y el antídoto) lo usa sin importar la vida. Cuánto le sirve un item (`valorCurativo`) es la vida que le cura (la inmediata más la total de sus efectos periódicos que no tiene ya: la hierba, 1 cada 3 s durante 30 s, 10), sin pasar de la que le falta, más 1 por cada efecto perjudicial que le quita. Así, con la vida llena y envenenado, la hierba no vale nada y el antídoto sí. No usa nada que aplique un efecto perjudicial. Con lo que cura, el umbral para huir (el goblin, 30 %) queda después: un goblin con una poción la bebe antes de escapar.
- **Usar un item en otro** (lo necesita el chamán): `Acciones.usar(actor, item, objetivo?)` cura y aplica los efectos al objetivo, que tiene que estar adyacente. El jugador no lo hace todavía (no tiene aliados): la interfaz no cambia.
- **Pelear de lejos (`aDistancia`)**: con un arma de disparo y munición, dispara al enemigo visible más cercano si puede (a su alcance, con el camino libre). Si el enemigo está adyacente, se aleja un paso (a un tile libre que no esté al lado de ningún enemigo que ve) y, si no puede, lo golpea con lo que tenga. Si lo ve pero no le puede disparar (lejos, una pared o un aliado en el medio), se acerca un paso, como `meleeCombat`. Sin enemigo a la vista, lo busca como `meleeCombat`. Sin munición, se pone el arma cuerpo a cuerpo que lleve en el inventario (si tiene una; cuesta lo que cuesta equipar) y pelea como `meleeCombat`. No arroja items y no recoge las flechas.
- **Curar a los aliados (`curandero`)**: curarse y huir como los demás; después, si ve a un aliado con la vida en el 50 % o menos (o con un efecto perjudicial que le puede quitar) y lleva algo que lo cure, va hasta él y lo usa en él (al más cercano). Si no hay a quién curar, pelea como `aDistancia` (el chamán lleva una honda).
- **Avisar a los aliados**: un actor con `aiComp.radioDeAviso` (en tiles) que entra en combate (vio a un enemigo estando en `idle` o en `searching`, o lo atacaron de lejos) grita: los aliados (misma facción o aliada) activos, en su nivel, a esa distancia o menos (Chebyshev, sin necesidad de verse: es un grito), que están en `idle` o `searching`, guardan la posición del enemigo en `ultimaPosicionVista` y pasan a `combat` sin actuar en ese momento. Los avisados no vuelven a gritar por el aviso (gritan si después ven al enemigo desde `idle`, que ya no es el caso). Los no muertos no avisan. No usa el `RNG`.
- **Los NPC ven tiles sin FOV**: solo el jugador tiene `tilesVisibles`. Para que un NPC pueda disparar, los motivos de disparar y arrojar usan `veElTile(actor, tile)` (`FOV.ts`): con `tilesVisibles`, ese conjunto; con un actor en el tile, `puedeVer`; si no, el rango de visión y la línea de visión.
- **Contenido**: el arquero goblin (`goblin_arquero`, `goblin archer`: el arco corto puesto, 12 flechas y la daga oxidada en el inventario) y el chamán goblin (`goblin_chaman`, `goblin shaman`: la honda puesta, 10 piedras y 3 hierbas curativas). Los goblins huyen con el 30 % de la vida y avisan a 8 tiles; el arquero y el chamán lo heredan. De los 20 goblins de la cueva, uno de cada cinco es arquero y uno de cada diez es chamán, por su orden (sin usar el `RNG`: la cueva se genera igual).
- **Guardar y cargar conserva** el estado `flee` (`estadoActual` ya se guarda), las flechas y las hierbas que quedan, y lo que guardan los avisados (`ultimaPosicionVista`, que ya se guarda). No hay estado nuevo: avisar, curarse y pelear de lejos se deciden en cada turno.

### Por qué este orden

1. **Los datos**: los parámetros y los arquetipos, validados al cargar.
2. **Huir y curarse**: lo que comparten todos los estados de combate.
3. **Los estados nuevos**: el arquero y el curandero, que usan lo anterior.
4. **El aviso**, independiente de los estados.
5. **La interfaz**: que el jugador se entere (la consola y la descripción del actor).

---

## 1. Datos: huida, aviso y arquetipos

### Problema

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/actores.json`, `src/entidades/componentes/AIComp.ts`, `src/entidades/AI-states/AIStateFactory.ts`, `estados.ts`, `src/mapa/cueva/CuevaFactory.ts`, `src/types/types.ts`.

### Requisitos

- **IAD-1**: `aiComp.huyeConVida` (opcional): un número mayor que 0 y menor que 1. `aiComp.radioDeAviso` (opcional): un entero de al menos 1. Un valor fuera de rango o un campo desconocido es un error de carga con su campo (`actores.json: goblin: aiComp.huyeConVida: ...`). `npm run esquemas` regenera `actores.schema.json`.
- **IAD-2**: Los estados `huir`, `aDistancia` y `curandero` existen (`AIStateFactory`, `estados.ts`). Todo `AIComp` tiene `estados.flee`, un `huir`. `Estado` es `idle | combat | searching | flee`.
- **IAD-3**: Contenido. Los goblins: `huyeConVida` 0.3 y `radioDeAviso` 8. `goblin_arquero` (`copiaDe: goblin`, `combat: aDistancia`) y `goblin_chaman` (`copiaDe: goblin`, `combat: curandero`), con el equipo y el inventario de las decisiones. Los dos van en `IDS_ENTIDADES`.
- **IAD-4**: La cueva pone 20 goblins: el que ocupa el lugar `i` (desde 0) es chamán si `i % 10 === 9`, arquero si `i % 5 === 3` y goblin si no (14 goblins, 4 arqueros y 2 chamanes), sin consumir más números del `RNG` que antes.

### Criterios de aceptación

- `huyeConVida` 0, 1 o `"0.3"`, y `radioDeAviso` 0 o 2.5, son errores de carga con su campo.
- Los datos del juego cargan: el goblin huye con 0.3 y avisa a 8; el arquero lleva el arco puesto y 12 flechas; el chamán, la honda y 3 hierbas; los no muertos no tienen ninguno de los dos campos.
- Un actor nuevo tiene `estados.flee`, que es un `huir`.
- La cueva tiene 20 actores de la facción `goblins`: 14 goblins, 4 arqueros y 2 chamanes, cada uno en su tile, y con la misma semilla la misma cueva que antes.

---

## 2. Huir y curarse

### Problema

Archivos: `src/entidades/AI-states/HuirAI.ts` (nuevo), `src/entidades/AI-states/reflejos.ts` (nuevo), `src/entidades/AI-states/consumibles.ts` (nuevo), `src/entidades/AI-states/percepcion.ts`, `MeleeCombatAI.ts`, `src/entidades/acciones/Usar.ts`, `src/entidades/acciones/golpear.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **HUI-1**: `enemigosALaVista(entidad)`: los enemigos que ve, del más cercano al más lejano (a igual distancia, en el orden de la cola). `enemigoALaVista` es el primero.
- **HUI-2**: `debeHuir(entidad)`: tiene `huyeConVida` y su vida es mayor que 0 y no más de `huyeConVida × saludMaxima`.
- **HUI-3**: `huir` (`HuirAI`), en su turno: primero se cura si puede (HUI-6). Si ve enemigos, da el paso de huida de las decisiones (sin abrir puertas) o, acorralado, ataca al enemigo adyacente más cercano o espera. Si no ve ninguno: en el estado `flee` y con `debeHuir`, espera; si no, pasa a `idle` (y actúa con él).
- **HUI-4**: Al empezar su turno, `meleeCombat`, `aDistancia` y `curandero` (`reaccionar(entidad)` en `reflejos.ts`): se curan si pueden (HUI-6); si no, si `debeHuir`, pasan a `flee` (emiten `huida` con el actor) y actúan con él.
- **HUI-5**: `valorCurativo(item, objetivo)` (`consumibles.ts`): 0 si el item no tiene `usoComp` o aplica un efecto perjudicial; si no, la curación inmediata más, por cada efecto que aplica y el objetivo no tiene, su curación periódica total (`curacion × ⌊duracion / cada⌋`), sin pasar de la vida que le falta al objetivo, más 1 por cada efecto perjudicial que tiene y el item le quita. `itemParaCurar(usuario, objetivo)`: el item del inventario del usuario con más valor (a igual valor, el primero), o `null` si ninguno vale más de 0. `necesitaCura(objetivo)`: su vida está en `UMBRAL_PARA_CURARSE` (0.5) de la máxima o menos, o tiene un efecto perjudicial.
- **HUI-6**: Curarse: si `necesitaCura(entidad)` y `itemParaCurar(entidad, entidad)` da un item que puede usar (`motivoParaNoUsar`), lo usa (`Acciones.usar`, un turno).
- **HUI-7**: `Acciones.usar(actor, item, objetivo = actor)` y `motivoParaNoUsar(actor, item, objetivo = actor)`: con otro objetivo, tiene que estar adyacente (`It's too far away.`); la curación y los efectos son para el objetivo, y el motivo de "no haría nada" habla de él (`It wouldn't do anything: the goblin is already at full health.`). El evento `usar` trae `objetivo` cuando no es el actor.
- **HUI-8**: Un actor en `flee` al que atacan de lejos sigue en `flee` (guarda igual la posición del atacante).

### Criterios de aceptación

- Un goblin con 3 de 10 de vida, en combate y sin nada para curarse, pasa a `flee` y se aleja un paso del jugador en el mismo turno; con 4, ataca o se acerca como siempre.
- Huyendo en un pasillo sin salida con el jugador adyacente, lo ataca; sin el jugador adyacente, espera.
- Huyendo, sin ver al jugador y con 3 de vida, espera; con 4 (regeneró), pasa a `idle`.
- Un actor con `combat: 'huir'` (una presa) que ve al jugador se aleja; al dejar de verlo, pasa a `idle`.
- Un goblin con 4 de vida y una poción la bebe en vez de atacar (la vida sube a 10 y la poción se gasta); con 6, ataca. Envenenado y con un antídoto, lo usa aunque tenga la vida llena. Con la hierba ya aplicada (`regeneracion`), no usa otra.
- `valorCurativo`: la poción (cura 20) a un goblin al que le faltan 7 vale 7; la hierba, al jugador al que le faltan 20, vale 10, al que le faltan 6, 6, y si ya tiene `regeneracion`, 0; el antídoto a uno envenenado vale 1 y a uno sano 0.
- `Acciones.usar(chaman, hierba, goblin)` con el goblin adyacente le aplica `regeneracion` al goblin y no al chamán, y gasta una hierba; a dos tiles, no hace nada y el motivo es `It's too far away.`
- Un goblin en `flee` al que le disparan sigue en `flee`.
- Guardar y cargar un goblin en `flee` lo deja en `flee`.

---

## 3. Pelear de lejos y curar a los aliados

### Problema

Archivos: `src/entidades/AI-states/ADistanciaAI.ts` (nuevo), `CuranderoAI.ts` (nuevo), `MeleeCombatAI.ts`, `src/entidades/distancia.ts`, `src/utils/FOV/FOV.ts`.

### Requisitos

- **ADI-1**: `veElTile(actor, tile)` (`FOV.ts`), como en las decisiones. `motivoParaNoDisparar` y `motivoParaNoArrojar` lo usan en lugar de `tilesVisibles`: para el jugador no cambia nada.
- **ADI-2**: `aDistancia` (`ADistanciaAI`), en su turno: `reaccionar`; si tiene un arma de disparo sin munición y una con `armaComp` sin `disparo` en el inventario, se la pone (`Acciones.equipar`). Si no puede disparar (sin arma de disparo o sin munición), actúa como `meleeCombat`. Si ve a un enemigo: adyacente, se aleja (un tile libre sin enemigos visibles al lado; el primero en el orden de las direcciones) o, si no puede, lo golpea (`bump`); a distancia y sin motivo para no dispararle, le dispara (`Acciones.disparar`); si no, actúa como `meleeCombat` (se acerca). Sin enemigo a la vista, como `meleeCombat` (va adonde lo vio y después busca).
- **ADI-3**: `curandero` (`CuranderoAI`), en su turno: `reaccionar`; si no actuó, busca entre los aliados que ve (`puedeVer`, sin contarse) a los que `necesitaCura` y para los que tiene un item (`itemParaCurar`), el más cercano: adyacente, lo usa en él; si no, da un paso hacia él (con el camino de `meleeCombat`; si no hay camino o el paso está ocupado, sigue como `aDistancia`). Si no hay a quién curar, actúa como `aDistancia`.
- **ADI-4**: `MeleeCombatAI` expone el paso de persecución (`perseguir(entidad)`, lo que hoy hace después de ver al enemigo) para que los otros estados lo reusen sin volver a `reaccionar`.

### Criterios de aceptación

- Un arquero en `combat` con el jugador a 5 tiles y el camino libre le dispara (le queda una flecha menos) y no se mueve.
- Con el jugador adyacente y lugar atrás, se aleja a un tile que no es adyacente al jugador; en un pasillo sin salida, lo golpea.
- Con un goblin en el medio, no dispara: se mueve.
- Sin flechas y con la daga en el inventario, se pone la daga (el arco vuelve al inventario); en el turno siguiente pelea cuerpo a cuerpo.
- Sin ver al jugador, va hasta donde lo vio por última vez, como `meleeCombat`.
- Un chamán con un goblin herido (4 de 10) adyacente le aplica la hierba; a 3 tiles, da un paso hacia él; con el goblin sano, le dispara con la honda al jugador.
- `veElTile` de un NPC sin FOV usa `puedeVer` con un actor y la línea de visión con un tile vacío; `motivoParaNoDisparar(arquero, tileDelJugador)` es `undefined` con el jugador a la vista y a su alcance.

---

## 4. Avisar a los aliados

### Problema

Archivos: `src/entidades/AI-states/aviso.ts` (nuevo), `percepcion.ts`, `RandomWalkAI.ts`, `QuietoAI.ts`, `BuscandoAI.ts`, `src/entidades/acciones/golpear.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **AVI-1**: `avisar(actor, enemigo)` (`aviso.ts`, sin dependencias de `Acciones`): si el actor tiene `radioDeAviso`, los actores de la cola (`EventManager.obtenerCola`) que no son él ni el jugador, con IA, aliados suyos (`Facciones.relacion` = `aliado`), en su nivel, a `radioDeAviso` o menos, y en `idle` o `searching`, guardan la posición del enemigo en `ultimaPosicionVista`, dejan la búsqueda y pasan a `combat` (sin actuar). Emite `aviso` (`actor`, `enemigo`, `avisados`). Sin `radioDeAviso`, no hace nada ni emite.
- **AVI-2**: Avisan al entrar en combate: `RandomWalkAI`, `QuietoAI` y `BuscandoAI` al ver a un enemigo (`entrarEnCombate(entidad, enemigo)` en `percepcion.ts`: avisa y cambia de estado), y `golpear` cuando un ataque a distancia pasa a `combat` a un actor que no lo estaba.

### Criterios de aceptación

- Un goblin que ve al jugador avisa a los goblins a 8 tiles o menos que están en `idle`: pasan a `combat` con `ultimaPosicionVista` en el jugador. Uno a 9 tiles, uno en otro nivel, uno que ya está en `combat` y un esqueleto cercano no cambian.
- Los avisados no avisan a su vez: con un goblin a 8 del que avisa y otro a 8 del avisado (a 16 del primero), el tercero no cambia.
- Un esqueleto que ve al jugador no avisa (no emite `aviso`).
- Un goblin al que le disparan de lejos estando en `idle` avisa.
- Avisar no consume números del `RNG`.

---

## 5. La interfaz

### Problema

Archivos: `src/vistas/gamescreen/utils/mensajesDeItems.ts`, `mensajesDeIA.ts` (nuevo), `describirTile.ts`, `GameScreenVC.tsx`.

### Requisitos

- **IAI-1**: La consola cuenta lo que otros usan si el jugador ve al actor: `The goblin drinks a healing potion.`, `The goblin eats a berry.`, `The goblin shaman uses a healing herb on the goblin.` (con otro objetivo, siempre `uses ... on`).
- **IAI-2**: La consola avisa `The goblin flees!` (evento `huida`) y `The goblin shouts for help!` (evento `aviso`) si el jugador ve al actor; si no lo ve pero está a `radioDeAviso` o menos del que grita (en su nivel), `You hear a shout.`
- **IAI-3**: La descripción de un actor que huye (mirar, tooltip) lo dice: `Goblin (badly wounded, fleeing)`; ileso, `Goblin (fleeing)`.

### Criterios de aceptación

- Los textos de IAI-1 e IAI-2 salen tal cual para un actor visible, y nada para uno que el jugador no ve (salvo `You hear a shout.` a la distancia del aviso).
- Mirar a un goblin en `flee` con 3 de 10 dice `Goblin (badly wounded, fleeing)`.

### Fuera de alcance

Que la IA arroje items o recoja la munición; que cambie de equipo salvo al quedarse sin munición (elegir la mejor armadura, recoger un arma mejor); que el jugador use items en otros desde la interfaz; aliados del jugador; huir abriendo puertas o por escaleras; mapas de huida (Dijkstra) para escapar de los callejones; avisos que dependan del oído o de las paredes; que los avisados avisen; que la IA use actividades (descansar para curarse); hechizos del chamán (fase 6); las presas (fauna, punto 18).

# Especificación: cerraduras y barreras

Punto 20 de la hoja de ruta (`hoja-de-ruta.md`). Hasta ahora una puerta estaba abierta o cerrada, y cualquiera con `ABRE_PUERTAS` la abría. Con esto aparecen **barreras que se pasan sin magia**: puertas **cerradas con llave** (que se abren con su llave, se fuerzan con una ganzúa o con una pata de cabra), puertas **trabadas del otro lado** (que obligan a dar la vuelta y dejan atajos), puertas que se **rompen** (a golpes o con un hacha; los zombis también), **derrumbes** y **zarzales** que se despejan con herramientas, y **rastrillos** que abre una **palanca**. Todo lo dice `accionesPosibles`, con el motivo de lo que falta, y la IA usa las mismas reglas.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: cerraduras, trancas, romper, mecanismos y las herramientas nuevas | Hecho | — |
| 2 | Llaves y cerraduras | Hecho | 1 |
| 3 | Trancas | Hecho | 1 |
| 4 | Romper y hacer ruido | Hecho | 1 |
| 5 | Mecanismos, derrumbes y zarzales | Hecho | 1 |
| 6 | IA: atravesar puertas | Hecho | 2, 3, 4 |
| 7 | Interfaz y contenido | Hecho | 2 a 6 |

### Decisiones de diseño (diciembre 2026)

- **Las barreras son terrenos que se transforman**, como las puertas de hoy (`abrir` / `cerrar`): una puerta cerrada con llave es un terreno con `cerradura`, una trabada es un terreno con `tranca`, y abrirlas, forzarlas o romperlas cambia el terreno del tile. No hay estado nuevo en los tiles: lo que cambió se guarda como cualquier tile modificado (las diferencias con lo que genera la semilla).
- **Una llave por tipo de cerradura**: la cerradura dice el id del item que la abre (`llave_mausoleo`). No hay llaves con estado que digan qué puerta abren: si hace falta otra cerradura, es otro terreno (con `copiaDe`, cuesta tres definiciones: la puerta con llave, la cerrada sin llave y la abierta). Basta con llevar la llave en el inventario (o puesta): no se empuña.
- **Con la llave se abre y se vuelve a cerrar**: la puerta con llave se convierte, al abrirle la cerradura, en una puerta cerrada común de su tipo (`cerradura.queda`), que se abre y se cierra como siempre y, con la llave, se vuelve a cerrar con llave (`cerrarConLlave`). Abrir la cerradura y abrir la puerta son dos turnos: moverse contra la puerta con la llave la abre de cerradura, y el paso siguiente la abre.
- **Forzar**: con una ganzúa (cualidad `GANZUA`) la cerradura queda intacta (la puerta queda como si se hubiera abierto con la llave); con una pata de cabra (`HACER_PALANCA`) se rompe: la puerta queda como una común (`cerradura.rota`), que ya no se puede cerrar con llave, y hace ruido. Las dos son actividades que reintentan solas hasta lograrlo: cada intento dura un tiempo fijo y al final tira la chance (de la skill nueva `cerrajeria` y `DEX` con la ganzúa, de `STR` con la pata de cabra, contra la `dificultad` de la cerradura). Un intento fallido con la ganzúa puede romperla (se gasta una).
- **La tranca, un terreno por lado**: una puerta trabada tiene `tranca.lado` (`norte`, `sur`, `este`, `oeste`): desde ese lado (el actor al lado de la puerta y de ese lado, en diagonal también) se destraba con un turno y queda una puerta cerrada común (`tranca.queda`); desde el otro, no se abre (`It's barred from the other side.`). Cuatro definiciones por puerta trabada, con `copiaDe`. No se vuelve a trabar.
- **Romper**: un terreno con `romper` (las puertas de madera, la pared de madera) se rompe a golpes. El jugador lo hace con una actividad que dura `romper.tiempo` segundos con `STR` 10 y sin herramienta, menos con más fuerza o con algo para talar (`tiempo × 10 / (STR + 10 × nivel de TALAR)`: con un hacha, un tercio); al terminar el terreno queda en `romper.queda` (una puerta rota, que se puede pasar) y hace ruido. Los NPC con el flag nuevo `ROMPE_PUERTAS` (los no muertos) golpean la puerta con un turno por golpe y la rompen con una chance por golpe que da, en promedio, el mismo tiempo: así no necesitan una actividad ni guardan cuánto llevan.
- **El ruido** (`hacerRuido`): forzar con la pata de cabra y romper una puerta se oyen. Los NPC activos de ese nivel a `radio` tiles o menos que no son aliados de quien hizo el ruido ni animales, y están en `idle` o `searching`, van a ver qué pasó (como con un aviso: `combat` con `ultimaPosicionVista` en el lugar del ruido); el jugador dormido se despierta, y la consola dice `You hear a loud crash.` si no ve el lugar. No hay sigilo todavía: el ruido no depende de nada más.
- **Derrumbes y zarzales son recursos** (punto 17): un terreno intransitable con `recoleccion` que pide `CAVAR` (el derrumbe: da piedras y queda en tierra) o `CORTAR` (el zarzal: da fibra y ramas y queda en pasto). No necesitan código nuevo, solo datos y dónde ponerlos.
- **Mecanismos sin vínculos guardados**: una palanca es una feature con `mecanismo`: al accionarla, cambia los terrenos de `alterna` (`rastrillo_cerrado` ↔ `rastrillo_abierto`) en todos los tiles de su nivel a `radio` tiles o menos, y ella misma queda en `mecanismo.queda` (la palanca baja). No hay que guardar qué palanca abre qué rastrillo: lo dice la distancia. La regla es que dos mecanismos que alternan lo mismo no estén a menos de su radio. Un rastrillo no baja sobre un actor ni sobre items (como una puerta).
- **La IA usa las mismas reglas** (`comoAtravesar(actor, tile, desde)` en `acciones/puertas.ts`, sin dependencias): abre lo que se abre, abre con la llave si la lleva, destraba si está del lado de la tranca y, si tiene `ROMPE_PUERTAS`, rompe. El A* recibe el costo de cada forma de atravesar (`atravesar`), así que un zombi prefiere dar una vuelta corta a romper una puerta, y un goblin con la llave pasa por la puerta cerrada con llave. El camino del clic del jugador pasa por las puertas que puede abrir, abrir con la llave o destrabar, nunca por las que tendría que romper o forzar.
- **Guardar y cargar conserva** el estado de cada puerta, derrumbe, zarzal, rastrillo y palanca (son terrenos y features: las diferencias de los chunks) y la actividad de forzar o romper con su progreso.

### Por qué este orden

1. **Los datos**: lo que necesitan los demás puntos, validado al cargar.
2. **Llaves y cerraduras**: abrir, cerrar con llave y forzar.
3. **Trancas**: destrabar desde el lado correcto.
4. **Romper y el ruido**: la otra forma de pasar casi cualquier puerta.
5. **Mecanismos, derrumbes y zarzales**: los otros obstáculos.
6. **La IA**: que los NPC pasen por donde pueden.
7. **La interfaz y el contenido**: que el jugador sepa qué falta, y que haya dónde usarlo.

---

## 1. Datos: cerraduras, trancas, romper, mecanismos y las herramientas nuevas

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/cualidades.ts`, `src/types/types.ts`, `src/entidades/stats/`, `src/datos/skills.json`.

### Requisitos

- **BARD-1**: Un terreno acepta:
  - `cerradura`: `{ llave, dificultad, queda, rota? }`: `llave` es el id de un item; `dificultad`, un número de 0 a 100 (resta a la chance de forzarla, en %); `queda`, el terreno en que queda al abrirla con la llave o una ganzúa (tiene que tener `abrir`); `rota`, en el que queda al forzarla con una pata de cabra (sin el campo, `queda`).
  - `cerrarConLlave`: el id de un terreno con `cerradura` (la puerta con llave en que se convierte al cerrarla con la llave de esa cerradura).
  - `tranca`: `{ lado, queda }`: `lado` es `norte`, `sur`, `este` u `oeste`; `queda`, el terreno en que queda al destrabarla.
  - `romper`: `{ tiempo, queda }`: segundos (> 0) que tarda en romperlo un actor con `STR` 10 sin herramienta, y el terreno en que queda.
- **BARD-2**: Un terreno con `cerradura` o `tranca` no puede tener `abrir` (`una puerta con cerradura se abre con la llave: no puede tener abrir`), ni las dos a la vez.
- **BARD-3**: Una feature acepta `mecanismo`: `{ accion, alterna, radio, queda }`: `accion` es el texto de la acción (`Pull the lever`); `alterna`, una lista de `{ de, a }` (ids de terrenos, al menos uno); `radio`, en tiles (entero ≥ 1); `queda`, la feature en que queda.
- **BARD-4**: Las referencias se validan al cargar, con archivo, id y campo: `cerradura.llave` un item; `cerradura.queda` un terreno con `abrir`; `cerradura.rota`, `tranca.queda`, `romper.queda` y `mecanismo.alterna.*` terrenos; `cerrarConLlave` un terreno con `cerradura`; `mecanismo.queda` una feature.
- **BARD-5**: Cualidades nuevas: `GANZUA` (verbo `pick the lock`) y `HACER_PALANCA` (verbo `pry`). Flag nuevo: `ROMPE_PUERTAS`.
- **BARD-6**: Stat derivado nuevo `forzarCerraduras` (en %): `50 + 5 × (DEX − 10)`, mínimo 0. Skill nueva `cerrajeria` (`lockpicking`, `aplica: siempre`, `+10` a `forzarCerraduras` por nivel), en `IDS_SKILLS`.

### Criterios de aceptación

- Un terreno con `cerradura` y `abrir`, con una `cerradura.llave` que no es un item, con una `cerradura.queda` sin `abrir` o con un `tranca.lado` desconocido no carga, y el error nombra archivo, id y campo.
- Una feature con `mecanismo.alterna: []` o con un `mecanismo.queda` que no es una feature no carga.
- Con `DEX` 10, `forzarCerraduras` es 50; con `DEX` 14 y `cerrajeria` 2, 90.
- `terrenos.json` carga con las puertas con llave, trabadas y rotas, el derrumbe, el zarzal y los rastrillos.

---

## 2. Llaves y cerraduras

Archivos: `src/entidades/acciones/puertas.ts`, `src/entidades/acciones/Cerraduras.ts`, `src/entidades/actividades/forzar.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/entidades/acciones/Bump.ts`.

### Requisitos

- **CER-1**: `llaveDe(actor, tile)`: el item que abre la cerradura del tile que lleva el actor (en el inventario o puesto), o `null`.
- **CER-2**: `Acciones.abrirConLlave(actor, tile)`: con `ABRE_PUERTAS`, al lado y con la llave, convierte el terreno en `cerradura.queda`, refresca el FOV del jugador si ve el tile y emite `abrirConLlave` (`actor`, `tile`, `llave`). Cuesta un turno. Si no se puede, devuelve `false`. `motivoParaNoAbrirConLlave`: sin la llave, `It's locked. You need its key, or something to force it open, like a lockpick or a crowbar.` (con los ejemplos de `ejemploDeHerramienta`).
- **CER-3**: `Acciones.cerrarConLlave(actor, tile)`: en una puerta cerrada con `cerrarConLlave`, con la llave de esa cerradura, la convierte en la puerta con llave y emite `cerrarConLlave`. Sin la llave: `You need the mausoleum key.` (con el nombre de la llave).
- **CER-4**: Forzar es la actividad `forzar` (`origen`: la puerta; `metodo`: `ganzua` o `palanca`), en el propio tile o al lado. Cada intento dura `TIEMPO_CON_GANZUA` (30 s) o `TIEMPO_CON_PALANCA` (10 s); al terminar un intento se tira la chance (`RNG`):
  - con la ganzúa, `forzarCerraduras + 10 × (nivel de GANZUA − 1) − dificultad`; con la pata de cabra, `50 + 5 × (STR − 10) + 10 × (nivel de HACER_PALANCA − 1) − dificultad`; las dos entre 5 % y 95 % (`chanceDeForzar`);
  - si acierta, el terreno queda en `cerradura.queda` (ganzúa) o `cerradura.rota` (pata de cabra), se refresca el FOV y la actividad termina;
  - si falla, con la ganzúa, una tirada más (`CHANCE_DE_ROMPER_LA_GANZUA`, 25 %) rompe una (se quita una unidad del inventario); el intento siguiente empieza de 0;
  - cada intento con la ganzúa practica `cerrajeria` (1 punto; 3 si acierta);
  - cada intento con la pata de cabra hace ruido (`RADIO_DEL_RUIDO_DE_PALANCA`, 10);
  - emite `forzar` (`actor`, `tile`, `metodo`, `exito`, `rompioLaGanzua`).
- **CER-5**: `motivoParaNoForzar(actor, tile, metodo)`: lejos, sin cerradura (`There's no lock there.`), un actor en el medio, o sin la herramienta (`motivoSinHerramienta`: `You need something to pick the lock with, like a lockpick.`). La actividad se pausa sola si deja de poder (se quedó sin ganzúas, la puerta ya no está cerrada con llave).
- **CER-6**: `accionesPosibles`, en una puerta con cerradura al lado: `abrirConLlave` (`Unlock the door`, con su motivo), `forzarCerradura` (`Pick the lock`) y `forzarConPalanca` (`Pry the door open`), con sus motivos; en una cerrada que se puede cerrar con llave, `cerrarConLlave` (`Lock the door`). `abrirConLlave` puede ser la acción por defecto; las otras tres, nunca. Forzar no consume el turno al empezar (es una actividad).
- **CER-7**: `bump` contra una puerta con cerradura con la llave la abre de cerradura (un turno).

### Criterios de aceptación

- El jugador con la llave al lado de la puerta del mausoleo: `abrirConLlave` la deja como `puerta_mausoleo_cerrada` y consume el turno; otro `bump` la abre. Sin la llave, no hace nada y el motivo dice qué falta.
- Con la puerta cerrada y la llave, `cerrarConLlave` la vuelve a cerrar con llave; sin la llave, el motivo nombra la llave.
- Forzar con una ganzúa y la tirada a favor deja la puerta sin llave (`puerta_mausoleo_cerrada`) después de 30 s y practica `cerrajeria`; con la tirada en contra y la de romper a favor, gasta una ganzúa y sigue intentando; sin ganzúas, se pausa.
- Forzar con la pata de cabra deja la puerta común (`puerta_cerrada`), que ya no se cierra con llave, y cada intento hace ruido.
- `chanceDeForzar` con `DEX` 10, una ganzúa de nivel 1 y dificultad 20 es 30 %; nunca baja de 5 % ni pasa de 95 %.
- Guardar y cargar a mitad de un intento conserva la actividad con su progreso y termina igual.

---

## 3. Trancas

Archivos: `src/entidades/acciones/puertas.ts`, `src/entidades/acciones/Destrabar.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/entidades/acciones/Bump.ts`.

### Requisitos

- **TRA-1**: `delLadoDeLaTranca(posicion, tile)`: si la posición está del lado de la tranca del tile (con `lado: 'norte'`, una `y` menor; `sur`, mayor; `oeste`, una `x` menor; `este`, mayor), en diagonal también.
- **TRA-2**: `Acciones.destrabar(actor, tile)`: con `ABRE_PUERTAS`, al lado y del lado de la tranca, convierte el terreno en `tranca.queda` y emite `destrabar`. Un turno. `motivoParaNoDestrabar`: del otro lado, `It's barred from the other side.`
- **TRA-3**: `accionesPosibles`, en una puerta trabada al lado: `destrabar` (`Unbar the door`, con su motivo); puede ser la acción por defecto. `bump` contra la puerta del lado de la tranca la destraba.

### Criterios de aceptación

- Con la tranca al norte, el jugador al norte (o al noreste) la destraba y queda una puerta cerrada común; al sur, no puede, no consume el turno y el motivo es `It's barred from the other side.`
- Guardar y cargar conserva la puerta destrabada.

---

## 4. Romper y hacer ruido

Archivos: `src/entidades/romper.ts`, `src/entidades/acciones/GolpearPuerta.ts`, `src/entidades/actividades/romper.ts`, `src/entidades/ruido.ts`, `src/entidades/acciones/accionesPosibles.ts`.

### Requisitos

- **ROM-1**: `duracionDeRomper(actor, romper)`: `tiempo × 1000 × 10 / (STR + 10 × nivel de TALAR)` ms.
- **ROM-2**: El jugador rompe con la actividad `romper` (`origen`), en un tile de al lado con `romper` (sin actor ni items encima; `motivoParaNoRomper`). Al terminar, `completarRomper`: el terreno queda en `romper.queda`, se refresca el FOV, hace ruido (`RADIO_DEL_RUIDO_DE_ROMPER`, 15) y emite `romper` (`actor`, `tile`, `terreno`: el id del que rompió, `rompio: true`). Se pausa si el tile cambió (`The door is gone.`).
- **ROM-3**: `Acciones.golpearPuerta(actor, tile)` (los NPC): un turno; rompe con chance `1000 / duracionDeRomper` (`RNG`), y si rompe, hace lo mismo que `completarRomper`; si no, emite `romper` con `rompio: false`.
- **ROM-4**: `hacerRuido(tile, radio, actor?)` (sin dependencias de `Acciones`): los NPC activos del nivel a `radio` tiles o menos (Chebyshev), en `idle` o `searching`, que no son el actor, ni aliados suyos, ni animales, ni el jugador, pasan a `combat` con `ultimaPosicionVista` en el tile (sin actuar). Al jugador que duerme a esa distancia lo despierta (`a loud noise woke you up`). Emite `ruido` (`tile`, `radio`, `actor`, `oyentes`).
- **ROM-5**: `accionesPosibles`, en un tile con `romper` al lado: `romper` (`Break down the door`, con el nombre del terreno: `Break down the wooden wall`); nunca es la acción por defecto; no consume el turno al empezar.

### Criterios de aceptación

- El jugador con `STR` 10 tarda 60 s en romper una puerta común y 20 s con un hacha; al terminar queda una puerta rota que se puede atravesar.
- Un goblin en `idle` a 10 tiles oye romper la puerta y pasa a `combat` hacia ella; uno a 20 tiles, no; un aliado de quien rompe, no.
- Un zombi que golpea una puerta con la tirada a favor la rompe; con la tirada en contra, no, y consume el turno.
- El jugador dormido a 10 tiles de una puerta que se rompe se despierta.

---

## 5. Mecanismos, derrumbes y zarzales

Archivos: `src/entidades/acciones/Accionar.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/datos/terrenos.json`, `src/datos/features.json`.

### Requisitos

- **MEC-1**: `Acciones.accionar(actor, tile)`: con la feature del tile con `mecanismo`, en el propio tile o al lado: cada tile del nivel a `radio` o menos (Chebyshev) con un terreno de `alterna[].de` pasa a su `a`, salvo si hay un actor o items en él; la feature queda en `queda`. Refresca el FOV del jugador y emite `accionar` (`actor`, `tile`, `accion`: el texto del mecanismo, `cambiados`). Un turno.
- **MEC-2**: `accionesPosibles`: `accionar` con el texto de `mecanismo.accion`, en el propio tile o al lado; puede ser la acción por defecto en un tile de al lado (el clic en la palanca la acciona).
- **MEC-3**: El derrumbe (`derrumbe`, `rubble`: intransitable y opaco) se despeja con `CAVAR` 1 en 300 s, da 2 a 4 piedras y queda en `piso_tierra`. El zarzal (`zarzal`, `brambles`: intransitable, no opaco, inflamable) se corta con `CORTAR` 1 en 60 s, da 1 a 2 fibras y 1 rama y queda en `piso_pasto`.

### Criterios de aceptación

- Accionar la palanca levanta los rastrillos a 30 tiles o menos y la deja baja; accionarla de nuevo los baja. Un rastrillo con un actor debajo no baja.
- Despejar un derrumbe con un pico lo deja en tierra y da piedras; sin herramienta, el motivo es `You need something to dig with, like a pickaxe.`
- Guardar y cargar conserva los rastrillos levantados y la palanca baja.

---

## 6. IA: atravesar puertas

Archivos: `src/entidades/acciones/puertas.ts`, `src/utils/path-finding/AStar.ts`, `src/entidades/AI-states/MeleeCombatAI.ts`, `src/entidades/AI-states/PlayerAI.ts`, `src/entidades/acciones/Bump.ts`, `src/entidades/acciones/accionesPosibles.ts`.

### Requisitos

- **IAB-1**: `comoAtravesar(actor, tile, desde?)`: la forma en que el actor pasa por ese terreno intransitable: `abrir` (una puerta cerrada, con `ABRE_PUERTAS`), `abrirConLlave` (lleva la llave y tiene `ABRE_PUERTAS`), `destrabar` (tiene `ABRE_PUERTAS` y `desde`, o su posición, está del lado de la tranca), `romper` (tiene `ROMPE_PUERTAS` y el terreno tiene `romper`) o `null`.
- **IAB-2**: El A* recibe `atravesar(tile, desde)`: el costo extra de pasar por un tile intransitable, o `null` (reemplaza a `abrePuertas`, que queda como atajo): `abrir`, 1; `abrirConLlave` y `destrabar`, 2; `romper`, los turnos que tarda en promedio (`duracionDeRomper / 1000`).
- **IAB-3**: `bump` contra un terreno intransitable hace lo que dice `comoAtravesar`: abre, abre con la llave, destraba o, si el actor no es el jugador, golpea la puerta.
- **IAB-4**: `siguientePaso` (la persecución) usa `comoAtravesar` para el A*. `PlayerAI` y el camino del clic pasan por lo que el jugador puede abrir, abrir con la llave o destrabar (nunca romper), y `PlayerAI` lo hace al llegar (un turno cada cosa).

### Criterios de aceptación

- Un goblin con la llave persigue al jugador a través de la puerta del mausoleo (la abre de cerradura y después la abre); sin la llave, no la atraviesa.
- Un zombi que persigue al jugador detrás de una puerta cerrada la golpea hasta romperla; con un camino de pocos pasos alrededor, lo prefiere.
- Un goblin del lado de la tranca la destraba para pasar; del otro lado, no.
- El clic del jugador en un tile detrás de una puerta trabada desde su lado arma el camino a través de ella; desde el otro lado, no hay camino.

---

## 7. Interfaz y contenido

Archivos: `src/vistas/gamescreen/utils/mensajesDeBarreras.ts`, `controllers/accionesDelJugador.ts`, `controllers/comandos.ts`, `controllers/teclas.ts`, `controllers/menuContextual.ts`, `components/MenuContextual.tsx`, `src/store/store.ts`, los JSON, `WorldBuilder`, `CementerioFactory`, `DungeonFactory`, `CuevaFactory`, `ChunkFactory`.

### Requisitos

- **BARI-1**: Moverse contra una puerta que no se puede abrir (con llave y sin ella, trabada del otro lado) dice el motivo en la consola. El clic izquierdo en una puerta con llave o trabada hace la acción por defecto (abrir con la llave, destrabar) o dice el motivo.
- **BARI-2**: Comando nuevo `interactuar` (`Interact`, tecla `I`): con un solo tile cerca (el propio o uno de al lado, visible) con algo para hacer en él (abrir, cerrar, abrir o cerrar con llave, destrabar, forzar, romper, accionar), abre el menú contextual de ese tile, centrado (sin `punto`); con varios, pide la dirección (`accionPendiente`; la tecla de esperar elige el propio tile); sin ninguno, `There's nothing to interact with nearby.`. Así todo lo del menú contextual se puede hacer con el teclado.
- **BARI-3**: La consola (`mensajesDeBarreras.ts`) avisa: `You unlock the door with the mausoleum key.`, `You lock the door.`, `You unbar the door.`, `You pick the lock.`, `You fail to pick the lock.`, `Your lockpick breaks.`, `You pry the door open, breaking the lock.`, `You fail to pry the door open.`, `You break down the door.`, `You pull the lever.`; de los demás actores que ve, `The zombie breaks down the door!`; un ruido que no ve, a su distancia, `You hear a loud crash.`
- **BARI-4**: `describirTile` de una puerta trabada que se ve dice de qué lado está la tranca: `The bar is on this side.` o `It's barred from the other side.`
- **BARI-5**: Contenido:
  - terrenos: la plantilla `puerta` (abstracta: la puerta cerrada de madera, con `romper` de 60 s); `puerta_cerrada` la hereda; `puerta_mausoleo_con_llave` (`locked door`, `cerradura` con `llave_mausoleo`, dificultad 20, `romper` de 120 s), `puerta_mausoleo_cerrada` (con `cerrarConLlave`) y `puerta_mausoleo_abierta`; `puerta_trabada_norte`, `_sur`, `_este` y `_oeste` (`barred door`); `puerta_rota` (`broken door`, transitable, inflamable); `pared_madera` con `romper` de 300 s; `derrumbe`, `zarzal`, `rastrillo_cerrado` (`portcullis`, intransitable, no opaco) y `rastrillo_abierto` (`raised portcullis`);
  - features: `palanca_arriba` y `palanca_abajo` (`lever`), que alternan los rastrillos en 30 tiles;
  - items: `llave_mausoleo` (`mausoleum key`), `ganzua` (`lockpick`, apilable, `GANZUA` 1), `pata_de_cabra` (`crowbar`, `HACER_PALANCA` 1, un arma contundente de 2 a 5);
  - los no muertos tienen `ROMPE_PUERTAS`;
  - el mausoleo tiene la puerta con llave, y la llave está sobre una tumba del cementerio;
  - la cripta tiene un rastrillo en cada pasillo que llega al osario y la palanca en la celda sin salida más alejada de la entrada a la que se llega sin pasar por el osario (o en la sala de la escalera); el osario no es vecino de la sala de la escalera, ni en diagonal (las salas se tocarían por la esquina);
  - el dungeon tiene hasta dos puertas trabadas que son atajos entre habitaciones lejanas por el camino (la tranca, del lado de la más alejada de la entrada), en una pared simple o doble (en la doble, el otro tile pasa a ser piso), y ganzúas entre sus items;
  - la cueva tiene un derrumbe que tapa un pasillo sin salida, con la pata de cabra detrás (si no hay un pasillo así libre, excava uno corto en la pared);
  - el pasto tiene zarzales (1 %, `RECURSOS_NATURALES`);
  - el muestrario del claro muestra los terrenos nuevos.

### Criterios de aceptación

- Moverse contra la puerta del mausoleo sin la llave dice `It's locked. ...`; contra una trabada del otro lado, `It's barred from the other side.`
- `I` al lado de una sola puerta con llave abre el menú contextual de esa puerta; con dos, pide la dirección; sin nada, lo dice.
- Abrir con la llave deja `You unlock the door with the mausoleum key.` en la consola; romper una puerta que el jugador no ve, a 10 tiles, `You hear a loud crash.`
- `describirTile` de una puerta trabada desde el lado del jugador dice `The bar is on this side.`
- En el mundo inicial, la puerta del mausoleo está cerrada con llave y la llave está sobre una tumba; la cripta tiene rastrillos y una palanca; el dungeon tiene al menos una puerta trabada (con las semillas de los tests); la cueva tiene un derrumbe y la pata de cabra detrás.

### Fuera de alcance

Llaves con estado (una llave para una puerta concreta) y llaveros; volver a trabar una puerta; cofres con cerradura (esperan a los contenedores, 24); trampas; puertas de piedra o de hierro que no se rompen sin herramientas especiales; resistencia que se guarda en el tile (los golpes de un NPC no se acumulan: es una chance por golpe); sigilo y ruido de los pasos, del combate o de otras acciones (ideas sin orden); que la IA fuerce cerraduras o despeje derrumbes; mecanismos con otros efectos (puentes, compuertas de agua) y palancas en la pared.

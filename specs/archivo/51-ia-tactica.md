# Especificación: IA táctica

Punto 51 de la hoja de ruta (`../hoja-de-ruta.md`). Hoy los enemigos que pelean juntos hacen fila detrás del primero, cada uno decide solo y, cuando pierden de vista al jugador, buscan un rato al azar y se olvidan. Pelear en un pasillo contra un grupo es demasiado fácil, y escaparse también. Con esto los enemigos pelean como grupo y siguen el rastro, como en CDDA:

- **Rodean** al jugador.
- Las **manadas** atacan y se retiran juntas.
- **Rastrean** al jugador por donde lo vieron y por el ruido.
- Algunos **emboscan**, otros son **nocturnos**.
- Todos **se cansan** (49) y lo tienen en cuenta.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Rodear | Hecho | — |
| 2 | Manadas | Hecho | 1 |
| 3 | Rastrear | Hecho | — |
| 4 | Emboscadores | Hecho | — |
| 5 | Nocturnos | Hecho | — |
| 6 | Stamina de la IA | Hecho | — |
| 7 | Interfaz | Hecho | 1 a 6 |

Hecha en diciembre 2026: cómo quedó está en `docs/ia-tactica.md`, y lo que cambió de esta especificación al implementarla, en **Al implementarla**, al final.

Depende de la stamina y la velocidad (49) y de las partes del cuerpo (50). Se mide con la arena (48): un grupo de tres tiene que ser más peligroso que hoy.

### Decisiones de diseño (diciembre 2026)

- **Rodear sin coordinar**: no hay un "general" del grupo. Cada actor en combate que no está al lado de su enemigo elige, en vez del primer paso del A\* hacia él, el **tile libre al lado del enemigo** que esté menos ocupado por sus aliados y más cerca de él (`tileParaRodear`). Si todos están ocupados o no llega, se queda a 2 tiles esperando un hueco (no tapa el pasillo a los demás si puede evitarlo). Con eso, en campo abierto un grupo termina alrededor del jugador, y en un pasillo sigue peleando de a uno: el pasillo sigue siendo la defensa correcta, como en CDDA.
- **Las manadas** son un dato del actor (`aiComp.manada: true`: el lobo, el lobo terrible, el lobo de guerra). Una manada:
  - **Espera** a estar junta: un lobo en combate que ve a menos de la mitad de los suyos cerca (a 4 tiles) no ataca; acecha a `DISTANCIA_DE_ACECHO` (4) tiles del enemigo, moviéndose alrededor.
  - **Ataca junta** cuando están juntos.
  - **Se retira junta**: cuando la mitad de la manada está muerta o malherida, todos pasan a `flee`.

  Así una manada no llega de a uno a la lanza del jugador.
- **Rastrear** reemplaza a buscar al azar: `BuscandoAI` va primero a la **última posición vista** (`aiComp.ultimaPosicionVista`, que ya se guarda) y después sigue el **rastro**:
  - El jugador deja un rastro en los tiles que pisa (el turno en que pasó, en un `Map` de la simulación que no se guarda: es corto y local).
  - Un rastreador (`aiComp.rastrea`: los lobos, los perros, los no muertos guiados por el olor) sigue el tile vecino con el rastro más reciente, hasta `TURNOS_DE_RASTRO` (100) turnos de antigüedad.
  - Los demás, sin rastro, van hacia el último ruido que oyeron.
  - Buscan `TURNOS_DE_BUSQUEDA` turnos antes de rendirse.
  - El agua corta el rastro.
- **Los emboscadores** (`aiComp.emboscada: true`: la araña gigante, el bandido salteador, el acechador de las profundidades) empiezan **ocultos**:
  - No se dibujan ni salen en `enemigosALaVista` del jugador mientras estén quietos y el jugador no supere una tirada de `percepcion` contra su `sigilo`, cada turno a `DISTANCIA_DE_EMBOSCADA` (3) tiles o menos (del `RNG`).
  - Atacan cuando el jugador queda al lado, y ese primer ataque es contra un desprevenido (las reglas del golpe a traición de `39-sigilo.md`, al revés).
  - Descubrirlo lo revela.

  Es el sigilo de los NPC, que `39-sigilo.md` dejó afuera.
- **Los nocturnos** (`aiComp.horario: 'noche'`, o `'dia'` para lo contrario): fuera de su horario, en su estado `idle` van a un tile oscuro y protegido (bajo techo, en una cueva, en el bosque profundo; el más cercano a 15 tiles con luz menor al umbral) y se quedan quietos ahí. Si los atacan, pelean. Lo usan los murciélagos, las bestias nocturnas (61) y la amenaza (58).
- **La IA se cansa**: los NPC gastan stamina como el jugador (49). Un actor en combate agitado (`winded`) que no está al lado de su enemigo **retrocede un paso y recupera** si un aliado está al lado del enemigo (se turnan); sin aliados, sigue. Los no muertos no tienen stamina (`aiComp.incansable: true`): eso los hace peligrosos de otra forma.
- **El azar**: rodear, las manadas, el rastro y los nocturnos no usan azar; la emboscada usa el `RNG` para la tirada de percepción.
- **Guardar y cargar conserva** si un emboscador sigue oculto (`aiComp.oculto`) y el estado de la manada (lo deduce cada uno de lo que ve: no se guarda). El rastro no se guarda: al cargar, los que buscan tienen solo la última posición. Los campos son opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **Rodear**: lo que más cambia una pelea contra un grupo.
2. **Las manadas**: usan rodear.
3. **Rastrear**: lo que hace difícil escaparse.
4. **Los emboscadores** y 5. **los nocturnos**: comportamientos de algunos datos, que usan las criaturas (61) y la amenaza (58).
6. **La stamina de la IA**: un ajuste de lo que hay.
7. **La interfaz**.

---

## 1. Rodear

Archivos: `src/entidades/AI-states/tactica.ts` (nuevo), `src/entidades/AI-states/MeleeCombatAI.ts`, `src/entidades/AI-states/ADistanciaAI.ts`, `src/mapa/Mapa.ts`.

### Requisitos

- **IAR-1**: `tileParaRodear(actor, enemigo)`: de los tiles libres al lado del enemigo que el actor puede pisar, el que tiene menos aliados del actor al lado (sin contar al propio actor) y, a igualdad, el más cercano al actor por el A\* (en el orden de `Direcciones.TODAS` para desempatar). `null` si ninguno es alcanzable en `MAX_NODOS_PERSECUCION`.
- **IAR-2**: `perseguir` (el paso de `MeleeCombatAI`) va hacia `tileParaRodear` en lugar de hacia el enemigo; con `null`, se acerca hasta 2 tiles del enemigo sin ocupar un tile que deje a un aliado sin camino.
- **IAR-3**: No cambia nada para un actor solo: si no tiene aliados en combate a la vista, el paso es el de hoy.

### Criterios de aceptación

- Tres goblins contra el jugador en una sala abierta terminan en tres tiles distintos alrededor de él.
- Los mismos tres en un pasillo de un tile de ancho pelean de a uno y los otros esperan detrás.
- Un goblin solo da el mismo paso que hoy.

---

## 2. Manadas

Archivos: `src/entidades/AI-states/manada.ts` (nuevo), `src/entidades/AI-states/MeleeCombatAI.ts`, `src/entidades/AI-states/HuirAI.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/actores.json`.

### Requisitos

- **IAM-1**: `aiComp.manada` (opcional). `manadaDe(actor)`: los aliados de la misma definición a `RADIO_DE_MANADA` (8) tiles o menos que el actor ve.
- **IAM-2**: En combate, un actor de manada con menos de la mitad de su manada a 4 tiles **acecha**: se mueve a un tile a `DISTANCIA_DE_ACECHO` del enemigo, sin acercarse más, alrededor de él. Cuando la mitad o más está cerca, ataca (rodeando, 1). Un acechador al que atacan, ataca.
- **IAM-3**: Cuando la mitad o más de los que empezaron el combate en la manada están muertos o con la vida a la mitad o menos, toda la manada pasa a `flee` (emite `aviso` con el motivo `manada`).
- **IAM-4**: El lobo tiene `manada`.

### Criterios de aceptación

- Un lobo solo frente al jugador, con su manada a 10 tiles, acecha en lugar de atacar; al llegar los otros, atacan juntos.
- Muertos dos lobos de cuatro, los otros dos huyen.

---

## 3. Rastrear

Archivos: `src/entidades/AI-states/rastro.ts` (nuevo), `src/entidades/AI-states/BuscandoAI.ts`, `src/entidades/acciones/Avanzar.ts`, `src/entidades/ruido.ts`, `src/datos/esquemas/componentes.ts`.

### Requisitos

- **IAS-1**: `Rastro`: un registro de los tiles que pisó el jugador con el turno (`dejarRastro(posicion, turno)`, desde `Avanzar` del jugador), con `TURNOS_DE_RASTRO` de vida; los terrenos con el flag `AGUA` no guardan rastro. No se guarda; se vacía al cambiar de nivel.
- **IAS-2**: `BuscandoAI`: primero va a `aiComp.ultimaPosicionVista`; ahí, si `aiComp.rastrea`, sigue el tile vecino con el rastro más reciente que sea más nuevo que el actual; si no rastrea o no hay rastro, va hacia `aiComp.busqueda` (el último ruido, que ya existe). Solo cuando no tiene adónde ir camina al azar como hoy. `TURNOS_DE_BUSQUEDA` cuenta desde que perdió el rastro.
- **IAS-3**: `aiComp.rastrea` en el lobo, el oso, el zombi y el necrófago (61).

### Criterios de aceptación

- El jugador dobla una esquina y se aleja 10 tiles; el lobo llega a la esquina y lo sigue hasta encontrarlo.
- Cruzando agua poco profunda, el lobo pierde el rastro en la orilla.
- Un goblin (sin `rastrea`) va a la última posición y después al azar.

---

## 4. Emboscadores

Archivos: `src/entidades/AI-states/emboscada.ts` (nuevo), `src/entidades/AI-states/percepcion.ts`, `src/entidades/sigilo.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/actores.json`, `src/vistas/gamescreen/utils/queSeVe.ts`.

### Requisitos

- **IAE-1**: `aiComp.emboscada` (opcional) y `aiComp.oculto` (estado; un emboscador empieza oculto al crearse). Un actor oculto no aparece en lo que ve el jugador (`queSeVe`, `enemigosALaVista` del jugador, el tooltip, la descripción).
- **IAE-2**: Cada turno del jugador, por cada emboscador oculto a `DISTANCIA_DE_EMBOSCADA` o menos que el jugador vería: una tirada del `RNG` con chance `percepcion` del jugador − `sigilo` del emboscador + 50 %, entre 5 y 95 %; si acierta, se revela (`You spot a giant spider lurking!`).
- **IAE-3**: Un emboscador oculto no se mueve; cuando el jugador queda al lado, ataca con `desprevenido` (el golpe a traición de los NPC) y se revela. Recibir daño, la luz de una fuente en su tile o que lo pisen también lo revelan.
- **IAE-4**: `emboscada` en la araña gigante.
- **IAE-5**: Guardar y cargar conserva `oculto`.

### Criterios de aceptación

- Una araña oculta a 2 tiles no se ve; con el dado de percepción fijado a acertar, se revela.
- Pasar al lado de una araña oculta recibe un ataque crítico.
- Guardar y cargar con una araña oculta la mantiene oculta.

---

## 5. Nocturnos

Archivos: `src/entidades/AI-states/horario.ts` (nuevo), `src/entidades/AI-states/DeambularAI.ts`, `src/entidades/AI-states/RandomWalkAI.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/actores.json`.

### Requisitos

- **IAN-1**: `aiComp.horario` (`'noche'` o `'dia'`, opcional). `estaEnSuHorario(actor)`: de noche (la luz natural bajo `UMBRAL_DE_LUZ`) o de día; bajo tierra, siempre.
- **IAN-2**: Fuera de su horario, en `idle`, el actor va al tile más cercano a `RADIO_DE_REFUGIO` (15) tiles o menos con luz natural menor al umbral o con el flag `TECHADO` (56) y espera ahí (`escondido`, que la descripción dice: `hiding`). En combate pelea igual.
- **IAN-3**: El murciélago gigante tiene `horario: 'noche'`.

### Criterios de aceptación

- Un murciélago en la superficie de día va a un tile oscuro y se queda quieto; de noche deambula.

---

## 6. Stamina de la IA

Archivos: `src/entidades/AI-states/MeleeCombatAI.ts`, `src/entidades/AI-states/tactica.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/actores.json`.

### Requisitos

- **IAT-1**: Un actor en combate con `winded` o `spent`, que no está al lado de su enemigo y tiene un aliado que sí lo está, retrocede un paso (alejándose) en lugar de acercarse, hasta salir de `winded`.
- **IAT-2**: `aiComp.incansable` (los no muertos): no gastan stamina.

### Criterios de aceptación

- Dos goblins agitados se turnan: el que no pega retrocede.
- Un zombi no se agita.

---

## 7. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/mensajesDeIA.ts`, `src/vistas/gamescreen/utils/consejos.ts`.

### Requisitos

- **IAU-1**: `describirTile` dice `stalking` (una manada que acecha), `hiding` (un nocturno escondido), `tracking you` (un rastreador que busca) y `winded`.
- **IAU-2**: La consola: `The wolves close in.` (la manada ataca), `The wolves break off and flee.`, `You spot a giant spider lurking!`, `Something is following your trail.` (la primera vez que un rastreador fuera de la vista encuentra el rastro, una vez por actor).
- **IAU-3**: Consejo de primera vez al ver una manada acechando: `Tip: Wolves wait for the pack. Find a narrow spot before they attack together.`

### Criterios de aceptación

- Un lobo que acecha se describe `stalking`.
- La consola avisa cuando la manada ataca.

### Fuera de alcance

Formaciones y órdenes entre NPC de distinta definición, flanquear a propósito para pegar por la espalda, que los NPC usen el terreno (subirse a algo, cerrar puertas para cortar el paso), que pongan trampas, rastreo por el olor con el viento, que la IA cambie de táctica según el arma del jugador y que los aldeanos peleen en grupo.

## Al implementarla

- **La manada a 10 tiles** (criterio de la sección 2): son 10 tiles del jugador y 8 o menos del lobo, que es hasta donde llega la manada (IAM-1). Un lobo que no ve a ninguno de los suyos ataca como antes.
- **Acechar una sola vez**: cuando la manada ataca, o atacan a uno que acecha, no vuelve a acechar en esa pelea. Los malheridos que se retiraron se quedan escondidos hasta reponerse.
- **El agitado retrocede hasta 3 tiles** (IAT-1), no un paso por turno sin límite, y espera ahí.
- **La luz que revela a un emboscador** (IAE-3) es la que está en su mismo tile. Si bastara con la antorcha del jugador, bajo tierra no habría emboscadas.
- **Un emboscador está oculto solo para el jugador**: los demás NPC lo ven. Chocárselo gasta el turno.
- **`TECHADO`** (56) se agregó acá, en `wooden_floor` y `brick_floor`: sin él, de día no habría refugios en la superficie. Sin ninguno cerca, el nocturno se queda quieto.
- **Lo que no se guarda**: el rastro, el estado de la manada y si un actor ya avisó que encontró el rastro.
- **Textos de más**: `Ambush! The giant spider bites you: 8 damage.` y `You stumble into a giant spider!`.
- **Solo las criaturas que existen**: el lobo terrible, el salteador, el necrófago y las demás que nombra la especificación las trae el 61.
- **El balance**: un grupo de tres es más peligroso que antes (tres lobos contra el perfil de nivel 2: el temerario pasó de ganar el 78 % a ganar el 55 %). Que los no muertos no se cansen endureció los duelos sin arma, y bajaron tres topes de `tests/entidades/balance.test.ts` (el semielfo contra el esqueleto y el zombi, y el humano frágil y torpe contra el esqueleto): los ajusta el 64. Los números están en `docs/herramientas-de-balance.md`.

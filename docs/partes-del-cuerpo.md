# Partes del cuerpo, fracturas y dolor

Spec `specs/archivo/50-partes-del-cuerpo.md`. Un golpe pega en una parte del cuerpo: la armadura protege lo que cubre, una parte dañada tiene consecuencias por días, los golpes contundentes fracturan y el dolor debilita. Vale igual para el jugador y los NPC.

## Los datos (`src/datos/cuerpos.json`)

Una lista como `skills.json` (esquema `esquemas/cuerpos.ts`, validada por `datos/cargarCuerpos.ts`, en memoria en `entidades/RegistroDeCuerpos.ts`). Un actor dice cuál tiene con `cuerpo` (lo heredan de su plantilla):

- `humanoid`: cabeza, torso, dos brazos y dos piernas.
- `quadruped`: cabeza, torso, patas delanteras (`forelegs`) y traseras (`hind_legs`). Todos los animales de la plantilla `animal`.
- `simple`: sin partes (murciélagos, peces, arañas y ratas). Un golpe ahí solo baja la vida, y todo lo de este documento, salvo el dolor, no los toca.

Cada parte tiene `tamaño` (el peso en la tirada de dónde pega), `resistencia` (fracción de la `saludMaxima` que aguanta), `vital` con su `muerte` (la causa), `ranuras` que la cubren, `miembro` (las que van de a pares: los brazos, las piernas) y `consecuencias` por estado. Todo cuerpo con partes tiene `head` y `torso`, las dos vitales.

## Dónde está el código

- `entidades/partes.ts`: lo que necesita `Stats` para leer un stat, así que **no puede importar `Stats`**: recibe la `saludMaxima` como parámetro (`...ConVidaMaxima`).
- `entidades/cuerpo.ts`: lo que usa el resto del juego, con la vida máxima ya leída (`estadoDeParte`, `impide`, `armaduraEn`, `lastimarParte`, `curarPartes`, `partesQueTrata`...).
- `entidades/dolor.ts`: el dolor. Tampoco importa `Stats`.

## Dónde pega un golpe, y cuándo mata

`resolverAtaque` tira la parte (`dados.parte`, por tamaño) después del daño, y `golpear` le suma el daño a `actor.partes` (`{ [parte]: daño }`, hasta la resistencia) además de bajar la vida. El evento `ataque` lleva la `parte`.

- **Un golpe en un cuerpo con partes mata solo si destruye la cabeza o el torso**, aunque quede vida (`a crushed skull`, `a caved-in chest`). Si no, le deja al menos 1 de vida.
- **Lo que no pega en una parte** (el veneno, el sangrado, la infección, el hambre, el frío, los hechizos) mata al llegar a 0 de vida, como siempre.
- En un cuerpo sin partes, un golpe mata al llegar a 0 de vida.

`dañoParaMatar(actor)` estima cuánto falta para matarlo a golpes (más que la vida, porque muchos caen en los brazos y las piernas): lo usan `peligrosidad` y `peligrosidadDeGrupo`. El jugador invulnerable del menú de debug queda con la parte en 1 menos que su resistencia.

Los estados, por el daño sobre la resistencia: `sana`, `herida` (25 %, `hurt`), `malherida` (50 %, `badly hurt`) e `inutilizada` (100 %, `disabled`).

## Consecuencias

Se calculan en cada lectura de un stat (`modificadoresDelCuerpo`, fuente `cuerpo:<parte>`) y no se guardan. Es código que corre miles de veces por pelea: qué stats cambia cada cuerpo se calcula una sola vez (`statsQueCambia`).

| Parte | Herida | Malherida | Inutilizada |
|---|---|---|---|
| Pierna o patas | −10 de velocidad | −25, no corre | −50, no corre; las dos, se arrastra (la velocidad mínima) |
| Brazo | −1 `punteria` | −3 | −5, sin armas a dos manos; el izquierdo, sin escudo |
| Cabeza | −2 `percepcion` | −4 y −2 `rangoVision` | muere |
| Torso | −10 % de `staminaMaxima` | −25 % | muere |

`impide(actor, que)` responde por `correr`, `dosManos`, `escudo` y `descansar`. Con un brazo inutilizado, el jugador no equipa ni usa un arma a dos manos (`You can't wield the spear with your arm like this.`); un NPC pelea con su ataque natural, sin soltarla. Un escudo que no puede usar no da esquiva, pero sigue estorbando.

## Armadura por parte

`armaduraComp.armadura` no se suma al stat `armadura`: protege las partes de `cubre` o, sin ese campo, las de su ranura. `armaduraEn(actor, parte)` es el stat (lo natural, los efectos y los hechizos, que protegen todo el cuerpo) más las piezas que cubren la parte; en un cuerpo sin partes, todas las piezas. `dañoEsperado` promedia por tamaño (`armadurasPorTamaño`).

## Efectos de una parte

Un efecto con `porParte` en `efectos.json` (`bleeding`, `wounded`, `infected`, `fractured`, `splinted`, `tended`) se aplica con `Efectos.aplicar(actor, id, { parte })` y es uno distinto por parte: su fuente es `efecto:<id>:<parte>`. El golpe hiere la parte en la que pegó. `inutiliza` deja la parte inutilizada mientras dure.

Lo que los trata trata **una** parte: `Acciones.usar(actor, item, objetivo, { parte })`. Sin decir cuál, la primera en el orden del cuerpo que lo necesite (así lo usa la IA). `partesQueTrata(item, objetivo)` son todas.

**Fracturas** (`fracturar`, en `golpear.ts`): un golpe contundente que deja una parte no vital malherida o peor, o un crítico contundente en una, le aplica `fractured`, sin tirar. Es permanente, inutiliza la parte, no la deja curarse y no baja el dolor de 30. La férula (`splint`) la convierte (`usoComp.convierte: { de, a }`) en `splinted`: 10 días con la parte inutilizada, y después queda sana de la fractura. Otro golpe que fracture una parte entablillada la vuelve a quebrar.

**Tipos de daño**: `corte`, `perforacion` o `contundente` (y `fuego`, `frio` y `magia`: ver Criaturas) (`tipoDeDañoDe(ataque)`): el `tipoDeDaño` del arma, del ataque natural o del arrojadizo; si no lo dice, el de la skill del arma (`TIPO_DE_DAÑO_POR_SKILL`), y sin arma, contundente.

## Dolor

`actor.dolor`, de 0 a 100. Cada punto de daño de un golpe suma 1 (1,5 en la cabeza) y baja 1 por minuto, pero nunca por debajo de la suma de los `dolor` de sus efectos (la fractura, 30; la infección, 15; la férula, 10). Los efectos con `calmante` no lo bajan: se restan de lo que siente (`dolorQueSiente`), y de eso sale el nivel.

| Nivel | Desde | Atributos (`STR`, `DEX`, `INT`, `CUN`, `percepcion`) | Impide |
|---|---|---|---|
| Leve (`mild`) | 20 | −1 | — |
| Fuerte (`severe`) | 40 | −2 | descansar |
| Muy fuerte | 60 | −3 | también dormir y leer |
| Insoportable | 80 | −5 | y un 20 % de las veces pierde el turno |

El turno perdido lo decide el `EventManager` antes de que actúe (`loParalizaElDolor`, `dados.dolor`; evento `paralizado`). Los hechizos no pegan en una parte ni duelen.

**Calmantes**: la corteza de sauce (20, 2 h), el té de sauce (25, 4 h), la tintura de amapola (50, 6 h, con −1 `DEX`) y la cerveza o el vino (15, 2 h, con −1 `DEX` y −1 `percepcion`).

## Curación

`curarPartes(actor, ms, durmiendo)` la llama `regenerar`, también al poner al día a los dormidos: el daño de cada parte baja un 12,5 % de su resistencia por día (`CURACION_DE_PARTES`: una malherida, durmiendo de noche, tarda de 4 a 6 días), el doble durmiendo y 1,1 veces con `well_fed` (`curacionDePartes`, ver Efectos) y 1,5 veces con `tended` (1 día; lo dan la venda y la cataplasma de milenrama). Una fracturada no se cura. Curar la vida (una poción, un hechizo) no cura las partes.

La `regeneracion` del jugador es 0,05 de vida por minuto, el triple durmiendo.

## Contenido

- **Férula**: 2 ramas y 2 fibras, receta de herbolaria sin skill, que el jugador conoce desde el principio. La curandera (`healer`) también vende.
- **Sauce** (`willow`, en el pantano, la costa y el lago): con algo que corte, da corteza (`willow_bark`) y queda pelado (`stripped_willow`), que se puede talar.
- **Amapola** (`poppy_plant`, en la pradera), para la tintura (`poppy_tincture`, en la mesa de alquimia).
- **Brazales** (`leather_bracers`), para la ranura nueva `brazos`.

## Interfaz

- **El sidebar** (`describirCuerpo.ts`, `cuerpoParaElSidebar`): una línea por parte que no está sana (`L. leg: badly hurt, bleeding`, `R. arm: broken, splinted (6 days)`) y el dolor; todo sano, `Body: unhurt`. Los efectos de una parte no se repiten en la línea de los demás efectos.
- **La pantalla del personaje**, sección `Body`: cada parte con su estado y su armadura; el detalle dice el daño, lo que cambia, sus efectos y cuánto falta para curarse.
- **El equipo**: la armadura de cada parte, y la comparación solo de las que cambian. La descripción de una pieza dice `Covers: torso, arms.`
- **Elegir la parte** (`VentanaElegirParte.tsx`, ventana `elegirParte`): se abre al usar algo que sirve en más de una.
- **La consola** nombra la parte con el verbo del ataque natural (`combateComp.verbo`): `The wolf bites your left leg: 4 damage.` Las fracturas tienen su mensaje.
- **Mirar un actor** dice `limping` (una pierna malherida o peor) y `one arm hanging`.
- **Consejos** de primera vez: `fractura` y `dolor`.
- **Menú de debug**: los efectos por parte aparecen una vez por cada una (`bleeding on the left leg`).

## Guardado

`partes`, `dolor` y la `parte` de cada efecto (`entidades/serializacion.ts`), opcionales: no cambió `VERSION_DEL_GUARDADO`. Una parte que ya no existe en los datos se descarta, y de una partida de antes se quita el modificador de armadura de las piezas puestas.

## Tests

`tests/datos/cuerpos.test.ts`, `tests/entidades/cuerpo.test.ts` y `tests/vistas/cuerpoEnLaInterfaz.test.tsx`. `dadosFijos()` pega en el torso salvo que se diga otra `parte`, y `casiMuerto(actor)` (`tests/cuerpoDePrueba.ts`) lo deja a un golpe de morir. Cuánto cambió las peleas está en `docs/herramientas-de-balance.md`.

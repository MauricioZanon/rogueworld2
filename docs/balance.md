# Balance

Specs `specs/archivo/64-balance-del-combate.md` (el combate) y `specs/archivo/65-balance-de-supervivencia.md` (la supervivencia, la economía y el botín). Qué tan difícil tiene que ser cada cosa, contra qué se mide y qué hacer al agregar una criatura o un arma. Las herramientas (la arena, los bots, el reporte) están en `docs/herramientas-de-balance.md`; esto es para qué sirven.

## La idea

- **Jugar a lo loco lleva a la muerte.** Es lo que mide el bot **temerario**: ataca lo que ve, no se cura y no se va.
- **Jugar con cuidado alcanza para progresar.** El **prudente**: arroja lo que lleva, pelea desde un paso estrecho, se cura, y se va a descansar antes de quedarse sin vida o sin aliento.
- **La progresión dura meses** de juego: ver El ritmo.

Una pelea que los dos bots ganan igual no obliga a pensar; una que los dos pierden no se puede jugar. Lo que se busca es la distancia entre los dos.

## Las curvas (`tests/balance/curvas.ts`)

Contra el **enemigo típico** de cada nivel (`ENEMIGO_TIPICO`), para el jugador con el perfil de ese nivel:

| Pelea | Temerario | Prudente | Por qué |
|---|---|---|---|
| uno | gana ≥ 85 %, pierde 30 a 60 % de la vida | gana ≥ 95 %; ninguna parte malherida (mediana) | un duelo se gana, pero no se pueden encadenar tres sin parar |
| dos a la vez | gana 40 a 70 % | gana ≥ 80 % | dos son una moneda al aire, salvo que se elija dónde pelear |
| tres a la vez | gana ≤ 15 % | gana ≥ 50 %, y más de la mitad de las veces queda con una parte malherida | un grupo es para irse, o para pagarlo |
| uno del nivel `N + 1` | — | gana ≥ 60 % | con cuidado se puede ir un poco más lejos que el equipo que se tiene |
| uno del nivel `N + 1`, si estrena un escalón de equipo | gana ≤ 50 % | — | ver abajo |
| uno del nivel `N + 2` (se puede escapar) | gana ≤ 20 % | gana o escapa ≥ 70 % | dos niveles más es otra liga: hay que reconocerlo e irse |
| el jefe (niveles 4, 5, 6 y 8) | gana ≤ 10 % | gana ≥ 40 % | |

- **Dos o tres a la vez** se pelean en una sala con un tabique y un paso de un tile (`TABIQUE`) del lado del jugador. Es el terreno que alguien con cuidado busca: el temerario lo cruza.
- **`N + 1` y el temerario**: la spec le pedía perder más de la mitad en todos los niveles. Dentro de un mismo escalón de equipo, dos niveles seguidos se distinguen por un punto de cada skill, y nada puede ser un duelo cómodo en uno y la muerte en el otro. Se pide solo donde el nivel siguiente estrena escalón (3, 5 y 7).
- **Las demás criaturas** (`CUALQUIER_CRIATURA`), en el primer nivel en que aparecen, no pueden ser más que un duelo: temerario ≥ 85 %, prudente ≥ 95 %. No se les pide un mínimo de vida perdida: las que vienen en grupo o ayudan de lejos cuestan poco de a una.
- **La fauna**: el conejo y el ciervo no matan a nadie; el jabalí y un lobo solo son un duelo del nivel 1; cuatro lobos, «tres a la vez» del nivel 2; el oso, el enemigo típico del 3.
- **Los personajes armados** (`personajes.json`) le ganan a un goblin el 80 % de las veces o más con el prudente. Por eso el acólito empieza con una maza.
- **Tolerancia**: 10 puntos (`TOLERANCIA_DE_LAS_CURVAS`), en los tests (100 peleas) y en el `⚠` del reporte. Una curva que queda siempre en el borde se arregla igual: es la próxima que se rompe.

### Las locaciones (`CURVAS_DE_ESCENARIOS`)

Se cuentan las **muertes**, no las victorias. El prudente puede retirarse, descansar y volver, hasta `MAX_RETIRADAS` veces.

| Locación | Nivel | El temerario muere | El prudente muere |
|---|---|---|---|
| la cripta | 1 | ≥ 50 % | ≤ 15 % |
| el campamento, la cueva de goblins | 2 | ≥ 70 % | ≤ 20 % |
| la manada, de noche | 2 | ≥ 60 % | ≤ 25 % |
| el fortín | 4 | ≥ 80 % | ≤ 25 % |
| la fortaleza | 5 | ≥ 85 % | ≤ 30 % |
| el túmulo | 6 | ≥ 90 % | ≤ 35 % |

**Lo que estas curvas no dicen**: que el prudente despeje el lugar. Solo la cueva la gana seguido (≈ 60 %); en las demás casi siempre se retira hasta darla por perdida, porque no sabe atraer de a uno, usar el sigilo ni abrir los rastrillos de la cripta. Que un lugar con jefe se pueda ganar lo dice la curva del jefe solo.

## La supervivencia (`tests/balance/curvasDeSupervivencia.ts`)

La mide el **simulador de días** (`simularDias`, ver Herramientas de balance): un bot que vive solo, con lo básico, y que no explora locaciones ni comercia. Es un piso: un jugador que piensa hace más que él.

| Curva | Quién | Qué se pide | Por qué |
|---|---|---|---|
| la primera semana | el `previsor`, un soldado en la pradera de primavera | vive 7 días ≥ 90 %; con hambre o sed (`hungry`, `thirsty`) alguna vez > 50 % | se sobrevive, pero no sobra la comida |
| el agua | el mismo, bebiendo del lago sin hervir | ≥ 1 día enfermo por semana, en la mediana | hervir el agua o ir al pozo tiene que valer la pena |
| el invierno sin reservas | el `al_dia`, desde el 1 del invierno | muere o queda famélico (`starving`) antes de la primavera ≥ 80 % | cazar cada día no alcanza |
| el invierno preparado | el `previsor`, desde el último día del verano | lo mismo, ≤ 20 % | un otoño de trabajo alcanza |

- **Las partidas del invierno** empiezan con `VETERANO_DEL_VERANO`: el soldado con lo que tendría después de la primavera y el verano. Con el del primer día, medían las peleas y no el invierno.
- **De qué se guarda**: la carne ahumada (30 días, y cuatro veces más en una despensa con el fresco del otoño) y las cebollas silvestres (21 días). Asada, la carne dura 3 días.
- **Los remedios también se guardan**: las vendas y la milenrama salen de plantas que en invierno no dan. Sin ellas, lo que mata al que se preparó es una herida infectada.
- **Lo que hace duro el invierno** no es la temperatura (con ropa de cuero, un techo y una fogata se pasa) sino la comida: las plantas no dan, y de los grupos de presas queda una parte (`PRESAS_EN_INVIERNO`, en `Fauna.ts`).

## Las heridas

`tests/balance/curacion.test.ts`, avanzando el tiempo y sin el simulador: una parte malherida sana en 4 a 6 días durmiendo de noche; una fractura entablillada, en 10 a 14; una infección sin tratar pone en peligro de muerte a los 2 días. Los números, en Heridas y enfermedades y en Partes del cuerpo.

## La economía (`tests/balance/economia.test.ts`)

- **Los precios** (`valor`): el equipo del escalón II vale ≈ 3 veces el del I; el III, ≈ 3 veces el II; el IV, ≈ 4 veces el III. Un arma del escalón de un nivel cuesta lo que dejan dos o tres locaciones de ese nivel, entre las monedas y lo que se vende.
- **Lo usado vale menos** (`VALOR_POR_DESGASTE`), y lo que llevaba puesto un enemigo casi siempre se rompe con él (`CHANCE_DE_ROMPERSE_AL_MORIR`): matar bandidos no es una fábrica de espadas.
- **El tope de la semana** (`TOPE_SEMANAL_DE_LA_ALDEA` y `TOPE_SEMANAL_DEL_PUEBLO`, en monedas por nivel): lo que reponen los mercaderes de un lugar en siete días. El botín de una locación entra; el de seis, no.
- **Los encargos** son lo estable: los tres de una semana pagan la comida de esa semana y una noche en la posada.

## El botín (`tests/balance/botin.test.ts`)

En promedio, contando los cofres y los enemigos de 100 locaciones de cada nivel, una locación da menos de 3 consumibles que curan, menos de una pieza de equipo de su escalón que sirva y menos de una del escalón siguiente cada cinco locaciones. Lo que se fabrica con facilidad (vendas, flechas, antorchas) aparece poco. Al sumar algo a `botin.json`, correr ese test.

## Los perfiles (`tests/balance/perfiles.json`)

Con qué llega a cada nivel un jugador que juega bien: el equipo del escalón (I en 1 y 2, II en 3 y 4, III en 5 y 6, IV en 7 y 8), completo por parte del cuerpo, las skills de combate alrededor del número del nivel, y lo que lleva alguien prudente (vendas, una férula, pociones desde el 3 y algo para arrojar). La `descripcion` dice cómo se llega. Son la vara: si cambia el equipo o el ritmo, primero se revisan los perfiles y después las criaturas.

## El ritmo de las skills (`tests/balance/ritmo.ts`, `ritmoDeSkills.test.ts`)

El nivel 5 lleva de 40 a 80 días y el 10, más de 300, con `INT` 10. Sale de `experienciaParaNivel(n)` = 16 × n² × (n + 1) y de los puntos por hacer cosas (un golpe, 1; recolectar y craftear, uno cada `SEGUNDOS_POR_PUNTO_DE_PRACTICA`, 180). **Cuánto se practica por día es una estimación** (las constantes de `ritmo.ts`): el bot del simulador de días no entrena, así que no la reemplaza.

## Las constantes que se tocaron, y por qué

| Constante | Antes | Ahora | Por qué |
|---|---|---|---|
| `DOLOR_POR_DAÑO` | 2 | 1 | el primer golpe fuerte decidía la pelea: el dolor hacía errar, y errar traía más golpes |
| `GASTO_POR_ATAQUE`, `GASTO_POR_ESQUIVA` | 2, 1 | 1, 0,5 | contra dos enemigos se perdía por cansancio, no por el enemigo |
| `STAMINA_POR_CON` | 3 | 4 | lo mismo |
| `GASTO_POR_ESTORBO` | 5 % | 3 % | las placas dejaban sin aliento antes de que sirvieran |
| `experienciaParaNivel` | 10 × n × (n + 1) | 16 × n² × (n + 1) | el nivel 10 se alcanzaba en semanas |
| `SEGUNDOS_POR_PUNTO_DE_PRACTICA` | 60, con mínimo 1 | 180, sin redondear | juntar bayas subía más que talar |
| `GRUPOS_DEL_CEMENTERIO`, `CHANCE_DE_GUARDIAN_EN_NICHO` | 6, 0,3 | 3, 0,15 | veinte no muertos en un lugar de nivel 1 |

El nivel de una skill se deduce de su experiencia: en una partida de antes, las skills bajan (un 5 queda en 2).

Las de la supervivencia (spec 65):

| Constante | Antes | Ahora | Por qué |
|---|---|---|---|
| `PRESAS_EN_INVIERNO` | — (1) | 0,4 | cazando cada día se pasaba el invierno sin haber guardado nada |
| `infected`, hasta `septic` | 12 h | 40 h | una infección mataba en un día, antes de poder buscar milenrama |
| `CURACION_DE_PARTES` | 15 % por día | 12,5 % | una parte malherida sanaba en menos de 4 días |
| los lobos de la pradera | en manada desde el principio | ninguno en el nivel 1, uno en el 2, manada desde el 3 | la primera semana se moría por los lobos, no por la escasez |
| ahumar y secar | de a una pieza | además, de a tandas de 8 | guardar para 30 días pedía más horas de las que tiene el otoño |
| `septic` | 1 de vida cada 2 min | cada 10 min, y deja descansar | no daba tiempo a buscar la cura, ni dejaba esperar a que se descongelara |
| `perecedero` de `sprig_of_yarrow` | 5 días | 30 (seca) | en invierno no crece y no había con qué curar una infección: se junta en el otoño, como la comida |
| `STR` de `cave_bear` | 18 | 17 | dos a la vez en el nivel 6 daba 33 % de victorias (pide de 40 a 70): estaba al borde desde el 64 |
| `MONEDAS_POR_NIVEL` de los encargos | 20 | 23 | los tres de la semana no llegaban a la comida y la posada |

## Agregar una criatura

1. Elegir **el nivel** en que aparece primero y ponerlo en su grupo de `encuentros.json` o en la fauna de `biomas.json`. Ahí tiene que ser un duelo.
2. Partir de la típica de ese nivel y cambiarle lo que la hace distinta. Lo que más mueve cada cosa:
   - `CON`: cuánto dura. Es lo más sensible: un punto cambia mucho la pelea contra dos.
   - `DEX`: cuánto pega y cuánto se le pega. Separa los niveles mejor que la vida.
   - `armaduraNatural`: anula las armas de los escalones de abajo y casi no se nota con las del suyo. Es lo que hace que dos niveles más sea otra liga.
   - `huyeConVida`: acorta la pelea de quien los toma de a uno, y casi no ayuda al que está rodeado.
   - `velocidad`: si se puede escapar de ella.
3. Mirarla: `npm run balance -- --nivel 4 --enemigo mi_criatura --peleas 200`. Después, `npx jest --config jest.balance.config.js curvasDeCriaturas -t mi_criatura`: el test la toma sola de los datos.
4. Si no entra en su curva, cambiarla **de nivel** antes que deformarla.
5. Un grupo se mira en su locación, con un escenario: más de cuatro o cinco a la vez ya no son una pelea. Los arqueros cuentan doble, porque no hacen cola en la puerta.

## Agregar un arma o una armadura

- **El daño** de cada escalón es, contra la armadura típica de su nivel, de un 25 a un 35 % más que el del anterior de la misma skill, y las mejores de cada skill están a menos de un 15 % unas de otras, contando el cansancio y la velocidad. `tests/balance/equipo.test.ts` lo comprueba para todas.
- **La durabilidad**: un arma de uso diario se gasta en una o dos semanas (400 el bronce, 480 el hierro, 600 el acero; mithril y adamantino, más).
- **El estorbo** tiene que doler contra muchos golpes débiles y convenir contra pocos fuertes: las placas y la brigandina dan lo mismo contra un grupo.
- Lo demás, en `docs/materiales-y-equipo.md`.

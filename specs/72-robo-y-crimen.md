# Especificación: robo y crimen

Punto 72 de la hoja de ruta (`hoja-de-ruta.md`). Abre la fase 14, «gente y consecuencias». Hoy, en una aldea, los cofres de las casas no son de nadie: se vacían delante del dueño y nadie dice nada. Y lo único malo que se puede hacer es atacar, que de un golpe deja a toda la facción hostil. El sigilo y las ganzúas no sirven para nada entre la gente.

Con esto:

- Las cosas de una aldea **tienen dueño**, y llevárselas es **robar**.
- Se puede **meter la mano en el bolsillo** de alguien.
- Un delito cuenta **solo si alguien lo ve**.
- Lo que sigue es una **multa**, la **cárcel** o irse corriendo.
- Lo robado no se vende en cualquier lado: hace falta un **reducidor**.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | De quién son las cosas y quién mira | Pendiente | — |
| 2 | Robar | Pendiente | 1 |
| 3 | Los delitos y la guardia | Pendiente | 1, 2 |
| 4 | La cárcel | Pendiente | 3 |
| 5 | El reducidor | Pendiente | 2 |
| 6 | Interfaz y balance | Pendiente | 1 a 5 |

Depende del sigilo (39), de las cerraduras (20), de los contenedores (24), de las aldeas y el pueblo (32, 62) y de la reputación. Con los seguidores (66), un cómplice cuenta; sin ellos, no cambia nada.

### Decisiones de diseño (diciembre 2026)

- **Un delito que nadie vio no pasó.** No hay investigaciones ni gente que se da cuenta después de que falta un pan.
- **El delito es de un lugar, no del mundo**: la deuda es con esa aldea o ese pueblo. En la de al lado no la conocen, salvo que sea grave.
- **La reputación y la deuda son dos cosas.** La reputación es lo que la facción piensa del jugador; la deuda, lo que la guardia de un lugar le va a cobrar. Robar baja un poco la primera y sube la segunda, y la segunda se paga. Así un ladrón descubierto no queda enemistado para siempre.
- **La guardia primero habla**: pagar, ir preso o resistirse. Solo lo último es una pelea, y es la que hoy ya existe.
- **La cárcel cuesta días**, que en este juego es lo caro: el calendario corre, la comida guardada se pudre y el mundo sin explorar se vuelve más peligroso.
- **Matar a un aldeano no se arregla con plata.** Sigue valiendo lo de hoy (−50 de reputación y la facción hostil), y suma una deuda que no se paga con una multa.
- **Solo hay ley en la aldea y en el pueblo**. En un campamento, una torre o una ruina, lo que se encuentra es de quien lo encuentra.
- **El azar**: las tiradas del robo y de quién mira usan el `RNG` (son del turno del jugador). Nada más.
- **Robar no reemplaza a trabajar**: todo lo que se puede robar en un lugar está contado contra el tope semanal de sus mercaderes (punto 6).
- **Guardar y cargar conserva** de quién es cada item, los delitos de cada lugar, la condena en curso y lo confiscado; campos opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **El dueño y los testigos**: qué es un delito.
2. **Robar**: cómo se comete.
3. **La guardia**: qué pasa después.
4. **La cárcel**: una de las salidas.
5. **El reducidor**: para qué sirve lo robado.
6. **La interfaz y el balance**.

---

## 1. De quién son las cosas y quién mira

Archivos: `src/entidades/Item.ts`, `src/entidades/crimen/propiedad.ts` (nuevo), `src/entidades/crimen/testigos.ts` (nuevo), `src/mapa/locaciones/locaciones.ts`, `src/mapa/aldea/AldeaFactory.ts`, `src/mapa/pueblo/PuebloFactory.ts`, `src/entidades/sigilo.ts`, `src/entidades/serializacion.ts`, `src/utils/partida/guardado.ts`.

### Requisitos

- **DUE-1**: `item.propiedad`: la clave de la región del lugar del que es (el `dueño` de una montura es otra cosa). Lo ponen las fábricas de `FABRICAS_CON_LEY` (`aldea`, `pueblo`) en todo item que dejan en el suelo o en un contenedor, y en lo que llevan sus vecinos. Comprarlo, cobrarlo como recompensa o recibirlo se lo quita.
- **DUE-2**: Al llevárselo sin pagar, el item pasa a ser `robado` (el mismo campo, en el inventario del jugador): se apila solo con lo robado del mismo lugar. Dejarlo donde estaba, sin que nadie lo haya visto, vuelve a ser un item con dueño.
- **DUE-3**: También tienen dueño las camas ajenas (dormir en una sin pagar es una falta) y las puertas con llave (forzarlas). Los cultivos y los animales de un corral de la aldea, no: no existen hoy.
- **DUE-4**: `testigos(actor, tile)`: los vecinos del lugar que están activos, despiertos y a la vista (`puedeVer`) del tile o del jugador. Cada uno tira `chanceDeNotar`:
  - sin andar sigiloso, 100 % a 5 tiles o menos y 60 % más lejos;
  - sigiloso, 40 + 5 × (`percepcion` − `sigilo`) − 4 por tile, la mitad si el tile no está iluminado, entre 5 y 95 %.
- **DUE-5**: Un guardia nota el doble. Un seguidor del jugador nunca es testigo. Un vecino que ve al jugador sigiloso adentro de una casa ajena de noche lo toma por una falta: `Hey! What are you doing in here?`

### Criterios de aceptación

- Un pan del cofre de una casa tiene dueño, y uno comprado al mercader, no.
- De noche, con todos durmiendo, vaciar un cofre no tiene testigos.
- De día, a 3 tiles del guardia y sin sigilo, siempre lo ve.
- Los cofres de un campamento de bandidos no tienen dueño.

---

## 2. Robar

Archivos: `src/entidades/acciones/Robar.ts` (nuevo), `src/entidades/acciones/Recoger.ts`, `src/entidades/acciones/Cerraduras.ts`, `src/entidades/acciones/Acciones.ts`, `src/entidades/crimen/robo.ts` (nuevo), `src/entidades/acciones/accionesPosibles.ts`.

### Requisitos

- **ROB-1**: Recoger o sacar de un contenedor un item con dueño es un robo: la acción de siempre, que además mira los testigos. `recoger` lo dice antes (`Steal the bread`) y nunca es la acción por defecto; `Take all` en un cofre ajeno pide confirmar una vez.
- **ROB-2**: **El bolsillo**: `Acciones.robarA(actor, npc, item)`, al lado, un turno. Se puede con un vecino que habla, no con un guardia en servicio ni con quien ya sospecha. Lo puesto no se roba. Se ven 3 de sus cosas (`LO_QUE_ASOMA`) por intento, elegidas por la posición y la hora, y hasta 10 monedas.
- **ROB-3**: `chanceDeRobar`: 45 + 4 × (`sigilo` − `percepcion` del otro) − 15 por kg, +35 si duerme. Entre 5 y 90 %. Practica `stealth`.
- **ROB-4**: Si sale mal, no se lleva nada, el otro lo nota (es un testigo seguro) y grita. Con menos de `MARGEN_PARA_DISIMULAR` (15) puntos de diferencia, solo desconfía: `The merchant pats their pocket and eyes you.`, y ese día no se le puede volver a intentar.
- **ROB-5**: Forzar una puerta o un cofre con dueño es un delito propio, visto o no por la misma tirada, una por intento. El ruido de la palanca atrae a quien duerme.
- **ROB-6**: Lo que un vecino tenía no vuelve hasta la reposición semanal, que cubre solo lo del mercader (53). Los cofres de las casas no se vuelven a llenar.

### Criterios de aceptación

- Con `stealth` 5 y a un mercader dormido, robarle una venda sale 9 de cada 10 veces; despierto y sin skill, menos de la mitad.
- Un robo visto no devuelve la cosa: queda en el inventario, robada.
- A un guardia de servicio no se le puede meter la mano: el motivo lo dice.

---

## 3. Los delitos y la guardia

Archivos: `src/entidades/crimen/delitos.ts` (nuevo), `src/entidades/acciones/golpear.ts`, `src/entidades/acciones/Crimen.ts` (nuevo), `src/entidades/AI-states/RutinaAI.ts`, `src/entidades/AI-states/estados.ts`, `src/entidades/AI-states/DetenerAI.ts` (nuevo), `src/entidades/reputacion.ts`, `src/entidades/comercio.ts`, `src/entidades/conversacion.ts`.

### Requisitos

- **DEL-1**: `actor.delitos`: por lugar, `{ deuda, graves, buscadoDesde, hechos }`. `anotarDelito(actor, lugar, tipo, valor)`, solo con un testigo:

| Delito | Deuda | Reputación |
|---|---|---|
| entrar de noche a una casa, dormir en una cama ajena | 5 | −1 |
| forzar una cerradura | 15 | −3 |
| robar | el doble del valor, 10 como mínimo | −5 |
| golpear a un vecino | 50 | la de hoy |
| matar a un vecino | un `grave` | la de hoy |

- **DEL-2**: Un testigo que no es guardia grita (`avisar`), y el guardia más cercano que lo oye pasa a `detener`: camina hasta el jugador y le habla. No lo ataca. Si el jugador se aleja a más de 12 tiles o sale del lugar, vuelve a lo suyo.
- **DEL-3**: Con una deuda de `DEUDA_PARA_BUSCARLO` (10) o más, cualquier guardia que lo ve va a `detener`, también otro día. El mercader no comercia y nadie da encargos: `Settle things with the guard first.`
- **DEL-4**: **Lo que ofrece la guardia** (la ventana `arresto`, que se abre al llegar a su lado):
  - `Pay the fine (45 c)`: la deuda entera. Se llevan lo robado de ese lugar que tenga encima.
  - `Go to jail (3 days)`: ver 4.
  - `Resist`: la facción pasa a hostil (−50) y es una pelea. Cerrar la ventana es lo mismo que alejarse.
  - `Talk your way out`, una vez por deuda, con 25 o menos: 30 + 5 × (`CUN` − 10) %. Si sale bien, queda en nada.
- **DEL-5**: Con un `grave`, solo hay cárcel o pelea, y la noticia llega a los lugares a 3 regiones o menos.
- **DEL-6**: Una deuda menor que 30 prescribe a los 60 días. Las demás, no. Un encargo cumplido en ese lugar baja la deuda en 10.
- **DEL-7**: La plata de la multa sale del juego. Se puede pagar en monedas o, a la mitad de su valor, con cosas.

### Criterios de aceptación

- Robar una espada de 110 monedas delante del guardia deja una deuda de 220 y 5 menos de reputación; pagarla la borra, devuelve la espada y se puede volver a comerciar.
- Robar sin testigos no cambia ni la deuda ni la reputación.
- Irse del pueblo con una deuda y volver al mes: el guardia del portón lo detiene.
- Resistirse deja a los guardias hostiles, como atacar a uno.

---

## 4. La cárcel

Archivos: `src/mapa/pueblo/PuebloFactory.ts`, `src/mapa/aldea/AldeaFactory.ts`, `src/datos/actores.json`, `src/datos/features.json`, `src/datos/terrenos.json`, `src/entidades/actividades/cumplirCondena.ts` (nuevo), `src/entidades/acciones/Crimen.ts`.

### Requisitos

- **CEL-1**: El pueblo tiene un calabozo en el cuartel: dos celdas con rejas (`iron_fence` y una puerta con cerradura, `locked_cell_door`), una cama de paja y el `jailer`, siempre en su puesto. En la aldea, la condena se cumple en el cuarto trabado del cuartel.
- **CEL-2**: **La condena**: un día por cada 15 de deuda, de 1 a 10; un `grave`, 20. Entrar pone las armas, las herramientas, la plata y lo robado en el cofre del carcelero (`confiscated_chest`, cerrado). Se conserva la ropa.
- **CEL-3**: La actividad `cumplirCondena` (larga, con pasos grandes): pasan los días, el carcelero trae pan y agua (el hambre y la sed no pasan del primer umbral), se duerme y se curan las heridas. Al terminar, la deuda es 0, se devuelve todo menos lo robado y `You are free to go.`
- **CEL-4**: **Fugarse**: la condena se puede cortar. Quien entró con ganzúas las pierde, salvo una, con la chance de `chanceDeRobar` contra el carcelero (`You kept a lockpick up your sleeve.`). Abrir la celda de noche, sin que lo vean, y llevarse el cofre es lo que hay para hacer. Fugarse duplica la deuda que quedaba y lo hace un `grave`.
- **CEL-5**: Un seguidor (66) espera afuera, y cobra. Un animal del corral (68) come lo que haya.
- **CEL-6**: Lo que pasa mientras tanto en el mundo es lo de siempre: los encargos vencen, las colmenas trabajan y el invierno llega.

### Criterios de aceptación

- Una deuda de 45 son 3 días; al salir, el reloj avanzó 3 días y el equipo está de vuelta.
- Dormir en la celda y no hacer nada nunca mata a nadie de hambre.
- Fugarse con una ganzúa deja el lugar con la deuda duplicada y a los guardias buscándolo.

---

## 5. El reducidor

Archivos: `src/datos/actores.json`, `src/mapa/pueblo/PuebloFactory.ts`, `src/entidades/comercio.ts`, `src/entidades/conversacion.ts`, `src/datos/items.json`.

### Requisitos

- **RED-1**: Un mercader del lugar donde se robó no compra lo robado: `That looks stolen.` Los de otra región, sí, a la mitad de lo que pagarían, salvo que haya un `grave`.
- **RED-2**: `fence_dealer`: vive en el sótano de la posada del pueblo. De día es un parroquiano más, que no habla de negocios. Con `stealth` o `lockpicking` 2, o con un delito encima, le ofrece tratar: compra lo robado de cualquier lado (`compra` 0,25) y vende ganzúas, `weapon_poison` (71) y un `forged_pardon`.
- **RED-3**: `forged_pardon`: borra la deuda de un lugar, sin pasar por la guardia, por 1,5 veces lo que costaría la multa. No borra un `grave`.
- **RED-4**: No es de la facción de los aldeanos (`bandits` no: neutral, sin facción) y no lo denuncia nadie. Si el jugador lo ataca, desaparece del pueblo a los 7 días y vuelve otro.
- **RED-5**: Tiene su tope semanal de monedas, dentro del `TOPE_SEMANAL_DEL_PUEBLO`.

### Criterios de aceptación

- Una espada robada se vende al reducidor por un cuarto de su valor y no al mercader de la plaza.
- Sin skill ni delitos, el reducidor habla del tiempo.

---

## 6. Interfaz y balance

Archivos: `src/vistas/gamescreen/components/VentanaArresto.tsx` (nuevo), `src/vistas/gamescreen/components/VentanaRobar.tsx` (nuevo), `src/vistas/gamescreen/components/VentanaContenedores.tsx`, `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/mensajesDeCrimen.ts` (nuevo), `src/vistas/gamescreen/utils/describirPersonaje.ts`, `src/vistas/gamescreen/utils/consejos.ts`, `tests/balance/economia.test.ts`.

### Requisitos

- **CRM-1**: Un item ajeno se nombra en otro color y dice `(not yours)`; uno robado, `(stolen)`. Una puerta, una cama o un cofre ajenos lo dicen al mirarlos.
- **CRM-2**: Antes de robar, la interfaz dice quién mira: `Nobody is watching.` o `The guard can see you.`, y la chance en el bolsillo. Son los que el jugador ve: no revela a nadie que no vea.
- **CRM-3**: `Pick the merchant's pocket` está solo en el menú contextual: nunca es la acción por defecto ni la del clic, y no aparece en la conversación.
- **CRM-4**: La pantalla del personaje, junto a la reputación, lista dónde lo buscan y cuánto debe; el mapa del mundo lo dice en ese lugar.
- **CRM-5**: La consola: `You steal a loaf of bread.`, `The healer saw you!`, `You owe the village 45 coins.` Consejo `robo`, al mirar por primera vez una cosa ajena.
- **CRM-6**: **Balance**: vaciar todas las casas de una aldea sin que nadie lo vea, vendido al reducidor, da menos que los tres encargos de una semana de su nivel, y una sola vez. Los bolsillos, menos que `TOPE_SEMANAL_DE_LA_ALDEA` por semana.

### Criterios de aceptación

- El test de economía suma lo robable de 20 aldeas y 5 pueblos y cumple las dos cuentas.
- Ninguna tecla de siempre roba sin que el texto de la acción lo diga antes.

### Fuera de alcance

Disfraces, coartadas, juicios, cazarrecompensas que persiguen por el mapa, gremios de ladrones con misiones propias, robar a otras facciones, robos al jugador, chantaje, y que los vecinos noten después lo que falta.

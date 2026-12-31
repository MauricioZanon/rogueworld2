# Especificación: seguidores

Punto 66 de la hoja de ruta (`hoja-de-ruta.md`). Abre la fase 12, «compañía». Hoy el jugador está siempre solo: los aldeanos comercian, enseñan y dan encargos, pero nadie sale de la aldea con él, y la plata sobra cuando el equipo del escalón ya está comprado. Tampoco hay a quién rescatar en un campamento.

Con esto, alguien puede acompañar al jugador:

- Un **mercenario** o un **escudero**, que cobran por día.
- Un **sabueso**, que se queda con quien le da de comer.
- Un **cautivo** rescatado de un campamento, que sigue por gratitud.

Obedece órdenes simples, pelea con su propio cuerpo y su propio equipo, come, se hiere, puede irse y puede morir para siempre.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos, vínculo y de qué lado está | Pendiente | — |
| 2 | La IA y las órdenes | Pendiente | 1 |
| 3 | Moverse en grupo | Pendiente | 2 |
| 4 | Lealtad, sueldo, comida y equipo | Pendiente | 1 |
| 5 | De dónde salen | Pendiente | 1, 4 |
| 6 | Interfaz | Pendiente | 1 a 5 |
| 7 | Balance | Pendiente | 1 a 5 |

Depende de las facciones y la reputación (32), del pueblo y la posada (62), de la simulación por cercanía (07) y de las herramientas de balance (48). Sobre esto se apoyan domar y criar (68), las historias por cadena (74) y la magia con riesgo (75).

### Decisiones de diseño (diciembre 2026)

- **Un seguidor es un actor común con un vínculo**: `actor.seguidor` (`{ de, orden, lealtad, ... }`), donde `de` es el `idInstancia` de su jefe. No hay una clase nueva. Tiene stats, inventario, equipo, partes del cuerpo y stamina como cualquiera.
  - El `dueño` de las monturas (43) no cambia: una montura no recibe órdenes ni pelea.
- **Cupo**: cuántos se pueden llevar depende del personaje, y se cuenta aparte (SEG-8 y SEG-9). Las **personas**, del carisma (`CHA`, un atributo nuevo). Los **animales**, de una skill nueva, `animal_handling`. Un personaje común lleva una persona y un animal; uno dedicado, hasta tres de cada uno. Las monturas no cuentan. El grupo grande se paga con puntos de creación, meses de práctica, sueldos y comida.
- **Está del lado de su jefe**: para las relaciones, un seguidor cuenta como su jefe (`Facciones.entre` y `sonEnemigos` usan a quien representa). Quien es enemigo del jugador lo es de su seguidor, y al revés. Su facción de origen no importa mientras siga.
- **Órdenes**, cuatro: `seguir` (por defecto), `esperar`, `proteger` y `atacar`. Dar una no consume el turno del jugador: es gritar dos palabras. Sin micromanejo: el seguidor elige sus golpes, se cura con lo que lleva y huye si no da más, con la IA que ya existe.
- **Nadie monta guardia**: dormir o descansar con seguidores tiene el mismo riesgo que hacerlo solo. El refugio (56) sigue valiendo lo que vale.
- **Nunca traban el paso**: el jugador cambia de lugar con cualquier seguidor suyo, y los seguidores, entre ellos (SEM-1).
- **El azar**: quién se ofrece en cada pueblo y dónde hay un cautivo salen de `getAleatorioDePosicion` con `CANAL_DE_SEGUIDORES` (18): no consumen el `RNG`. En la pelea usa el `RNG`, como cualquier actor.
- **La lealtad** va de 0 a 100. Baja si no cobra, si no come o si el jugador le pega; sube despacio con los días buenos. En 0 se va. No hay más ánimo que ese número.
- **Come como la mitad del jugador** (`COMIDA_POR_DIA`, 600 minutos de hambre: dos panes) y no tiene sed ni cansancio propios. Darle las necesidades completas obligaría a cuidar dos personajes con la misma pantalla.
- **La muerte es para siempre.** Deja su cadáver y lo que llevaba, como todos. No hay resurrección (el 75 levanta cuerpos, no personas).
- **El seguidor no carnea, no craftea, no construye ni abre cofres.** Lo que hace es pelear y cargar.
- **No alcanza con contratarlo para ganar**: el objetivo es que un seguidor de su nivel valga como bajar un nivel del mundo, no más (ver punto 7).
- **Guardar y cargar conserva** el vínculo, la orden, el lugar o el objetivo de la orden, la lealtad, lo pagado y lo comido, y si un cautivo sigue atado; campos opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **El vínculo**: sin él la IA no sabe de qué lado está.
2. **La IA y las órdenes**: lo que hace.
3. **Moverse en grupo**: escaleras, pasillos y viajes, donde un acompañante suele fallar.
4. **La lealtad y el costo**: lo que lo hace una decisión.
5. **De dónde salen**: contenido, con las reglas ya listas.
6. **La interfaz**.
7. **El balance**, con todo lo anterior en su lugar.

---

## 1. Datos, vínculo y de qué lado está

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/actores.json`, `src/datos/skills.json`, `src/datos/traits.json`, `src/datos/items.json`, `src/entidades/stats/tipos.ts`, `src/entidades/stats/derivados.ts`, `src/entidades/creacion/puntos.ts`, `src/vistas/gamescreen/utils/describirPersonaje.ts`, `src/entidades/seguidores.ts` (nuevo), `src/entidades/registroDeSeguidores.ts` (nuevo), `src/entidades/Facciones.ts`, `src/entidades/acciones/Seguidores.ts` (nuevo), `src/entidades/acciones/Acciones.ts`, `src/entidades/acciones/motivoParaNoAtacar.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **SEG-1**: Un actor acepta `contrato` `{ precio, salario, clase, lealtad }`: lo que cuesta al empezar, lo que cobra por día (0: no cobra), `clase` (`persona` o `animal`: de qué cupo ocupa un lugar) y la lealtad con que empieza. `precio` o `salario` mayores que 0 piden `inventarioComp`. Se valida al cargar.
- **SEG-2**: `actor.seguidor`: `{ de, orden, lugar?, objetivo?, lealtad, desde, pagadoHasta?, comidoHasta }`. `orden` es `seguir`, `esperar`, `proteger` o `atacar`; `lugar`, la posición de `esperar`; `objetivo`, el `idInstancia` de `atacar`.
- **SEG-3**: `registroDeSeguidores.ts`, sin dependencias: el jefe de cada seguidor y los seguidores de cada jefe (`jefeDe`, `seguidoresDe`), por `idInstancia`. Se llena al unirse y al cargar, y lo vacía `reiniciarEstadoDePartida`. Lo usan `Facciones` y la percepción, que no pueden importar el `EventManager`.
- **SEG-4**: `Facciones.entre` y `sonEnemigos` reemplazan a un seguidor por su jefe antes de comparar. El jefe y sus seguidores, y dos seguidores del mismo jefe, son aliados. `agresores` sigue valiendo por encima, como hoy.
- **SEG-5**: `Acciones.unirse(actor, jefe)` y `Acciones.despedir(jefe, actor)`: un turno. Unirse pide lugar en el cupo de su `clase` (`You can't lead any more people.`, `You can't handle any more animals.`), que el otro no siga a nadie y no sea enemigo. Despedido, vuelve a su facción y a la IA de sus datos, sin `hogar` si no lo tenía: vuelve a la aldea más cercana (SEG-11).
- **SEG-6**: `motivoParaNoAtacar` da `That's your companion.` para un seguidor propio. No hay confirmación que lo permita: para separarse está `Dismiss`. Un golpe sin querer (un arma de área) baja la lealtad (SEL-3) y no lo hace un agresor.
- **SEG-7**: `Morir` de un seguidor quita el vínculo y emite `seguidorMurio`. La muerte del jefe no termina nada más: la partida ya terminó.
- **SEG-8**: **El carisma y las personas**. `CHA` (`Charisma`) es un atributo más: está en `ATRIBUTOS`, se reparte en la creación con los mismos puntos y costos, y lo aceptan las razas, los traits y los efectos. Un actor cuyos datos no lo dicen tiene 10. El stat derivado `cupoDePersonas` sale de él:

| `CHA` | Personas |
|---|---|
| 7 o menos | 0 |
| 8 a 12 | 1 |
| 13 a 15 | 2 |
| 16 o más | 3 |

  En la creación se llega a 14 como mucho: para los tres hace falta algo más. Lo dan el trait `charismatic` (+2, con su contrario, `gruff`, −2) y un item, `silver_brooch` (+1), en el botín del nivel 4 en adelante.

- **SEG-9**: **La skill y los animales**. `animal_handling` (`aplica: 'siempre'`) suma 0,25 por nivel al stat derivado `cupoDeAnimales`, que empieza en 1 y se redondea hacia abajo: 1 animal hasta el nivel 3, 2 desde el 4 y 3 desde el 8. Se practica cuidándolos: `PRACTICA_POR_ANIMAL` (20) por día por cada animal que siguió y comió, y `PRACTICA_POR_GANARSE_UN_ANIMAL` (40) al unir uno. El trasfondo `hunter` no cambia.
- **SEG-10**: Si un cupo baja con el grupo completo (se quitó un item, terminó un efecto), nadie se va: no se puede sumar a otro hasta volver a tener lugar.
- **SEG-11**: **Volver a la aldea** (el despedido, el que se va y el cautivo liberado): camina hacia ella mientras está activo. Los actores lejanos se duermen y no se mueven, así que al dormirse se anota cuándo llega (la distancia, a su paso) y pasada esa fecha se lo da por llegado: aparece ahí, sin simular el viaje. Se guarda.

### Criterios de aceptación

- Un goblin ataca al mercenario del jugador, y el mercenario al goblin; con +40 de reputación con los goblins, ninguno de los dos.
- Los guardias de una aldea hostil al jugador atacan a su seguidor aunque sea de `villagers`; al despedirlo, dejan de hacerlo.
- Con `CHA` 10 y un escudero, no se puede contratar un mercenario, pero sí tener un sabueso; con `CHA` 13, entran los dos; con `CHA` 7, ninguno.
- Con `animal_handling` 3 se lleva un animal, y con 4, dos.
- Una partida guardada antes de que existiera `CHA` se carga con 10.
- Guardar y cargar conserva el vínculo, la orden y la lealtad.

---

## 2. La IA y las órdenes

Archivos: `src/entidades/AI-states/SeguidorAI.ts` (nuevo), `src/entidades/AI-states/AIStateFactory.ts`, `src/entidades/AI-states/estados.ts`, `src/entidades/AI-states/percepcion.ts`, `src/entidades/AI-states/MeleeCombatAI.ts`, `src/entidades/AI-states/HuirAI.ts`, `src/entidades/seguidores.ts`, `src/entidades/sigilo.ts`.

### Requisitos

- **SEO-1**: Un estado `seguidor`, que reemplaza al `idle` de sus datos mientras tiene el vínculo (se pone al unirse y al cargar). Los estados de combate, búsqueda y huida son los suyos, así que un arquero contratado dispara y un mago lanza.
- **SEO-2**: **Seguir**: se queda a 1 o 2 tiles del jefe, sin ponerse delante en un pasillo; a más, camina hacia él con el A\*, abriendo puertas y corriendo si el jefe corre y él puede. Entra en combate con un enemigo que ve a `RADIO_DE_COMBATE` (8) tiles o menos del jefe; si la pelea lo aleja a más de `RADIO_DE_COMBATE` + 2, la abandona y vuelve.
- **SEO-3**: **Esperar**: se queda en `lugar`, se defiende de lo que se le acerca a 4 tiles y vuelve.
- **SEO-4**: **Proteger**: no se aleja del jefe más de `RADIO_DE_PROTECCION` (3) tiles y ataca primero al enemigo que está al lado del jefe.
- **SEO-5**: **Atacar** `objetivo`: va a buscarlo mientras lo vea o sepa dónde está. Muerto o perdido, vuelve a la orden anterior (`seguir` o `esperar`). El objetivo puede ser un neutral, con la confirmación y la pérdida de reputación de siempre, para el jugador.
- **SEO-6**: Huye con la vida de su `huyeConVida` (por defecto, 0,25 para una persona), hacia donde está el jefe si se puede. Se cura con lo que lleva (`curarse`, en `reflejos.ts`) y usa vendas fuera de combate.
- **SEO-7**: **El sigilo**: mientras `seguir` o `proteger` a 3 tiles o menos de un jefe que anda sigiloso, un NPC no descubre al seguidor antes que al jefe. A cambio, el grupo se nota más: `SIGILO_POR_SEGUIDOR` (−8 de `sigilo` al jefe por cada uno, −3 si es un animal), con la fuente `seguidor`.
- **SEO-8**: Un seguidor no pisa por decisión propia un tile que quema, un terreno peligroso ni el paso de un arquero amigo si hay otro camino. Un arma de área del jugador lo alcanza como a cualquiera.
- **SEO-9**: **No monta guardia**: mientras el jefe duerme o descansa, el que tiene la orden `seguir` o `proteger` se queda a su lado y se comporta como en `esperar`. No avisa ni interrumpe la actividad: al jugador lo despierta lo mismo que cuando está solo (el daño, los gritos y la tirada de `alerta`).

### Criterios de aceptación

- El jugador camina 20 tiles por un pasillo con una vuelta y el mercenario lo sigue sin quedarse trabado.
- Con `esperar`, el seguidor no se mueve aunque el jugador se vaya a otra habitación; después de matar a una rata que lo atacó, vuelve a su lugar.
- Con `atacar`, va al arquero del fondo y no al goblin de al lado; muerto el arquero, vuelve a `seguir`.
- Con un lobo cerca de noche, la chance de que el jugador dormido se despierte es la misma con sabueso que sin él.
- Con dos seguidores, el jugador sigiloso se nota antes que solo.

---

## 3. Moverse en grupo

Archivos: `src/entidades/acciones/Bump.ts`, `src/entidades/acciones/Descender.ts`, `src/entidades/acciones/Ascender.ts`, `src/entidades/seguidores.ts`, `src/utils/event-manager/eventManager.ts`, `src/entidades/actividades/viajar.ts`, `src/entidades/acciones/Montar.ts`.

### Requisitos

- **SEM-1**: **Cambiar de lugar**: moverse contra un seguidor propio intercambia los dos tiles, con el costo del paso, si cada uno puede pisar el del otro. Vale con cualquier orden y también en medio de una pelea, y el seguidor no pierde su turno. Es lo que evita quedar encerrado en un pasillo. Los caminos del clic y del viaje pasan por encima de él.
  - **Entre seguidores** del mismo jefe también: el que avanza cambia con el que le cierra el paso, si ese no está peleando con alguien al lado. Un par no se cambia dos veces en el mismo turno del jefe, para que no se queden yendo y viniendo.
- **SEM-2**: **Las escaleras**: al subir o bajar, van con el jefe los que tienen la orden `seguir` o `proteger`, están a `DISTANCIA_PARA_PASAR` (3) tiles o menos y no tienen un enemigo al lado. Aparecen en un tile libre al lado de la llegada (`lugarLibreAlLado`); sin lugar, se quedan. Los que quedan pasan a `esperar` ahí: `Your mercenary stays behind.`
- **SEM-3**: **Lo que no cruza**: agua profunda, magma, un pasaje inundado o un respiradero se le aplican como a cualquiera (`puedePisar`, `cargaMaxima`). Si el jefe cruza y él no puede, espera en la orilla. Un caballo le saca ventaja: no hay montura para seguidores.
- **SEM-4**: **Los viajes**: el camino del clic y `viajar` se cortan si un seguidor con la orden `seguir` quedó a más de `DISTANCIA_PARA_ESPERARLO` (8) tiles: `You stop: your squire has fallen behind.` Retomar sigue igual, así que se lo puede dejar atrás a propósito.
- **SEM-5**: **Dormido**: a más de 2 chunks del jefe duerme como cualquier actor y pasa a `esperar`. El mapa del mundo marca dónde quedó. Al volver, se pone al día (`ponerAlDia`) y cobra y come lo que corresponda desde la última vez.

### Criterios de aceptación

- En un pasillo de un tile, el jugador camina hacia su seguidor y cambian de lugar, también con un enemigo a la vista.
- En un pasillo sin salida con tres seguidores detrás, el jugador sale sin que nadie quede trabado, y los tres lo siguen.
- Bajar con el mercenario a 2 tiles lo lleva abajo; a 10 tiles, se queda arriba esperando y el mapa lo marca.
- Viajar con un escudero malherido de una pierna se corta cuando queda lejos.

---

## 4. Lealtad, sueldo, comida y equipo

Archivos: `src/entidades/seguidores.ts`, `src/entidades/acciones/Seguidores.ts`, `src/utils/event-manager/eventManager.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/equipo.ts`, `src/entidades/contenedores.ts`.

### Requisitos

- **SEL-1**: **El sueldo**: a las 8 de cada día (`HORA_DE_LEVANTARSE` + 1), el que cobra toma su `salario` de las monedas del jefe. Si no alcanza, `LEALTAD_POR_NO_COBRAR` (−20) y la deuda no se acumula. El día en que se une ya está pago.
- **SEL-2**: **La comida**: una vez por día come hasta sumar `COMIDA_POR_DIA` (600) de alivio de hambre: primero de lo que lleva él y después de lo que lleva el jefe a 3 tiles o menos, sin tocar lo podrido ni lo que hace mal, y lo que se pudre antes, primero. Si no llega a la mitad, `LEALTAD_POR_NO_COMER` (−10) y `hungry` hasta el día siguiente. Un animal carnívoro come carne cruda sin enfermarse.
- **SEL-3**: **Lo demás**: un golpe del jefe, −15; un día pago y comido, +1; matar a un jefe con nombre juntos, +10.
- **SEL-4**: En 0, se va: rompe el vínculo, conserva lo que tiene puesto y vuelve a la aldea (SEG-11; `Oda has had enough. They leave.`). Por debajo de `LEALTAD_BAJA` (25) huye con la mitad de la vida. No roba ni ataca al jefe.
- **SEL-5**: **Pasarse cosas**: con el seguidor al lado, su inventario es un lugar más de la ventana de contenedores, con su `pesoMaximo` como límite. Un turno por pasada, como hoy. Lo que se le da es suyo mientras lo lleve; pedírselo no cuesta lealtad, salvo lo que tenía al llegar, que no lo da.
- **SEL-6**: **Se equipa solo**: al recibir un arma, una armadura o un escudo mejor que lo puesto (más `dañoEsperado` contra un enemigo típico, más armadura en la parte), se lo pone en su próximo turno tranquilo. Usa solo lo que su skill y su cuerpo permiten. Un animal no usa equipo.
- **SEL-7**: Practica las skills de combate como cualquier actor (`golpear` ya lo hace). Un escudero empieza peor que un mercenario y puede alcanzarlo.

### Criterios de aceptación

- Con 5 monedas y un mercenario de 10 por día, a la mañana no cobra y la lealtad baja 20; tres mañanas así, y se va (empieza con 50).
- Con pan en la mochila del jugador, el escudero come y la lealtad sube 1.
- Darle una cota de malla al escudero con armadura de cuero hace que se la ponga.
- Tres días en que durmió lejos se cobran al volver, no antes.

---

## 5. De dónde salen

Archivos: `src/datos/actores.json`, `src/datos/locaciones.json`, `src/mapa/pueblo/PuebloFactory.ts`, `src/mapa/aldea/AldeaFactory.ts`, `src/mapa/cabana/CabanaFactory.ts`, `src/mapa/campamento/CampamentoFactory.ts`, `src/mapa/fortaleza/FortalezaGoblinFactory.ts`, `src/entidades/conversacion.ts`, `src/entidades/reposicion.ts`, `src/entidades/acciones/Seguidores.ts`.

### Requisitos

- **SEC-1**: Cuatro actores nuevos, con saludos y descripción:

| Actor | Dónde | Precio y sueldo | Cómo es |
|---|---|---|---|
| `squire` | una aldea de cada dos | 20 y 4 por día | joven, con garrote y ropa; poca skill |
| `mercenary` | la posada de cada pueblo | 60 y 10 por día | hierro (escalón II), `long_blades` y `shields` 3 |
| `hound` | la cabaña del cazador | nada; se queda con quien le da carne | rápido, muerde, sigue rastros, ve de noche |
| `captive` | un campamento o una fortaleza goblin de cada dos | nada | sin equipo; una persona de la facción `villagers` |

  La lealtad con que empiezan: 50 los mercenarios, 60 el escudero y el sabueso, 70 el cautivo.
- **SEC-2**: Cuál hay y su raza, nombre y arma salen de la posición de la locación y `CANAL_DE_SEGUIDORES`. Contratado o muerto, el siguiente se ofrece a los 30 días (con la reposición de los mercaderes). El mercenario de un pueblo de nivel 5 o más es un `veteran_mercenary` (acero, skills 5; 200 y 25 por día).
- **SEC-3**: `Acciones.contratar(actor, otro)`: `motivoParaNoContratar` (no se ofrece, las monedas, el cupo, reputación por debajo de 0), paga el `precio` y lo une. En la conversación, `Hire (60 c, then 10 c a day)`.
- **SEC-4**: El sabueso está atado afuera de la cabaña, flaco. Darle un `chunk_of_raw_meat` (un turno, `Feed the hound`) lo une. Sin comida, gruñe y no se deja tocar; no ataca.
- **SEC-5**: **El cautivo** está atado (`actor.atado`) en el fondo de la locación: no actúa, no es enemigo de nadie y los de ahí no lo atacan. `Acciones.liberar(actor, otro)`, la actividad `liberar` de 10 s, con un enemigo a la vista no se puede. Libre, la conversación da dos salidas:
  - `Come with me`: sigue sin sueldo, con lealtad 70. Come como los demás.
  - `Go home`: vuelve a la aldea más cercana (SEG-11). Al llegar, aunque el jugador esté lejos, +10 de reputación con `villagers`, una vez.
- **SEC-6**: Los bandidos y los goblins no usan al cautivo de rehén ni lo matan: si el jugador se va, sigue ahí.

### Criterios de aceptación

- El mismo pueblo, con la misma semilla, ofrece al mismo mercenario, también después de guardar y cargar.
- Con −10 de reputación con `villagers` no se puede contratar a nadie.
- Liberar al cautivo del campamento con un bandido a la vista dice por qué no; sin nadie, tarda 10 s y después habla.
- Mandarlo a su casa sube la reputación 10 cuando llega, también si el jugador se fue para otro lado.

---

## 6. Interfaz

Archivos: `src/vistas/gamescreen/components/VentanaOrdenes.tsx` (nuevo), `src/vistas/gamescreen/controllers/controlOrdenes.ts` (nuevo), `src/vistas/gamescreen/controllers/comandos.ts`, `src/vistas/gamescreen/controllers/teclas.ts`, `src/vistas/gamescreen/controllers/conversacion.ts`, `src/vistas/gamescreen/controllers/controlContenedores.ts`, `src/vistas/gamescreen/controllers/controlMapa.ts`, `src/vistas/gamescreen/utils/describirSeguidor.ts` (nuevo), `src/vistas/gamescreen/utils/mensajesDeSeguidores.ts` (nuevo), `src/vistas/gamescreen/utils/consejos.ts`, `src/entidades/acciones/accionesPosibles.ts`.

### Requisitos

- **SEI-1**: El comando `ordenes` (`O`, `Orders`, en el menú de acciones; sin seguidores, `You have no companions.`) abre una ventana chica: los seguidores, su estado y las cuatro órdenes, con `1` a `4`. `Attack` pasa al modo apuntar. También `Everyone, follow me`.
- **SEI-2**: El menú contextual sobre un seguidor ofrece `Talk`, `Trade items`, `Wait here`, `Follow me` y `Dismiss`; sobre un enemigo, `Order: attack`. El clic sobre él cambia de lugar, no lo ataca.
- **SEI-3**: El sidebar tiene `Companions`: una línea por cada uno (`Oda, mercenary: 34/40, following`), con el color de la vida y, en el `title`, la lealtad en palabras (`loyal`, `content`, `unhappy`, `about to leave`), lo que cobra y si comió.
- **SEI-4**: La consola avisa lo que hace falta saber y no cada golpe de lejos: `Oda is badly hurt.`, `You can't pay Oda today.`, `Oda goes hungry.`, `Oda has had enough. They leave.`, `Oda is dead.`
- **SEI-5**: Un actor que sigue al jugador se dibuja con un borde del color de los aliados, y el mapa del mundo marca con `&` dónde quedó uno que espera.
- **SEI-6**: El menú de debug puede unir a cualquier actor y fijar su lealtad. Consejo de primera vez: `seguidor`, al conseguir el primero.

### Criterios de aceptación

- `O` y `2` dejan al mercenario esperando sin gastar un turno.
- Con uno esperando en la mina, el mapa muestra `&` y su nombre en la descripción del chunk.

---

## 7. Balance

Archivos: `tests/balance/arena.ts`, `tests/balance/perfiles.json`, `tests/balance/curvasDeSeguidores.test.ts` (nuevo), `docs/balance.md`.

### Requisitos

- **SEB-1**: La arena acepta `aliados` (ids o funciones que los crean), que se unen al jugador, con la orden `seguir`. `ResultadoDePelea` dice cuántos murieron.
- **SEB-2**: Lo que tienen que dar, con el prudente y el perfil del nivel de cada uno (el escudero en el 1 y 2, el mercenario en el 3 y 4, el veterano del 5 al 7):
  - Contra dos típicos del nivel, el acompañante sube las victorias del temerario entre 15 y 30 puntos (el prudente ya gana 80 % o más: no hay lugar para medirlo).
  - Contra uno típico de dos niveles más, no pasan de 50 %.
  - En un duelo del nivel, el seguidor muere menos de 1 de cada 20 veces, y en un escenario completo de locación, entre 1 de cada 10 y 1 de cada 4.
- **SEB-3**: El costo: la semana de un mercenario (sueldo y comida) es entre un quinto y un tercio de lo que dan los tres encargos de esa semana en su nivel (`tests/balance/economia.test.ts`). Al escudero se le pide desde el nivel 2: en el 1, solo el pan se lleva la mitad de esos encargos.
- **SEB-4**: Con el cupo completo (tres personas, `CHA` 16), contra tres típicos del nivel, el prudente no pasa de 90 % de victorias, y contra uno de dos niveles más, de 60 %.

### Criterios de aceptación

- Las curvas de siempre, sin seguidores, no cambian.
- `npm run test:balance` incluye las curvas nuevas y pasan.

### Fuera de alcance

Más de tres personas o tres animales, que el carisma cambie los precios o la reputación, monturas para los seguidores, romances o historias personales (las de las cadenas son del 74), subirles los atributos, que construyan o trabajen en la base, dejarlos de guardia en una casa para que defiendan de ataques (no hay ataques a la base) y que se pueda jugar con otro personaje al morir.

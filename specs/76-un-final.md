# Especificación: un final

Punto 76 y último de la hoja de ruta (`hoja-de-ruta.md`), de la fase 15, «lo desconocido y el final». Hoy se juega hasta morir: el mundo se vuelve más peligroso, los jefes se matan de a uno y nada los une. Quien llegó al nivel 8 con mithril no tiene nada más grande que hacer.

Con esto hay un final, grande y **optativo**:

- Tres **llaves**, repartidas entre tres jefes que ya existen.
- Una **puerta** en lo más hondo del mundo, y del otro lado, el nivel 6.
- Un jefe final con **fases**, armado en parte con lo que hizo el jugador.
- Tres **desenlaces**: sellarlo, quedarse con su poder o llevárselo. Y se puede seguir jugando.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Las llaves y la historia | Pendiente | — |
| 2 | La puerta y el nivel 6 | Pendiente | 1 |
| 3 | El rey hueco | Pendiente | 2 |
| 4 | Los tres desenlaces | Pendiente | 3 |
| 5 | Interfaz | Pendiente | 1 a 4 |
| 6 | Balance | Pendiente | 1 a 4 |

Depende de los jefes (61), del subsuelo profundo (63), del motor de las historias (74), del legado (69: la crónica y las sombras) y de levantar muertos (75). Conviene hacerlo último: usa casi todo lo anterior.

### Decisiones de diseño (diciembre 2026)

- **Es optativo, de verdad**: quien no lo busca no pierde nada ni ve un reloj. El mundo no se termina si no se hace, y la partida sin fin sigue siendo la forma normal de jugar.
- **Se cuenta con el motor del 74**: es una historia más (`the_hollow_king`), con papeles, diario y finales. Es la excepción a «una a la vez»: no ocupa el lugar de la que esté en curso.
- **Las llaves las tienen jefes que ya están**: el señor del túmulo (nivel 6), el caudillo goblin (5) y la guiverno madre (8). No hay jefes nuevos antes del último ni que recorrer el mundo de punta a punta: cada uno es el más cercano al inicio.
- **El nivel 6 es un solo lugar**, no un nivel del mundo: una locación cerrada, hecha a medida, sin regiones, sin fauna y sin vetas. `PROFUNDIDAD_MAXIMA` sigue en 5 para todo lo demás.
- **El jefe se pelea con lo que el jugador eligió ser**: sus fases piden cosas distintas (romper su guardia, aguantar a los suyos, ver en la oscuridad), y ninguna tiene una sola respuesta.
- **Los tres desenlaces valen lo mismo**: cada uno da algo que los otros no, y cambia el mundo. El juego no dice cuál es el bueno.
- **Morir ahí es morir**: en el modo normal, la partida se termina como siempre, con su crónica.
- **El azar**: dónde está la puerta sale de la posición (`CANAL_DEL_FINAL`, 27); el nivel 6 se construye con `RNG.conSecuencia`. La pelea usa el `RNG`.
- **Guardar y cargar conserva** las llaves dadas, el estado de la puerta y del nivel 6, la fase del jefe, el desenlace y lo que cambió; campos opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **Las llaves y la historia**: cómo se entera el jugador y qué busca.
2. **La puerta y el lugar**.
3. **El jefe**.
4. **Los desenlaces**.
5. **La interfaz** y 6. **el balance**.

---

## 1. Las llaves y la historia

Archivos: `src/datos/historias.json`, `src/datos/items.json`, `src/datos/actores.json`, `src/datos/esquemas/definiciones.ts`, `src/entidades/jefes.ts`, `src/entidades/acciones/Morir.ts`, `src/entidades/historias/papeles.ts`, `src/entidades/rumores.ts`, `src/mapa/pueblo/PuebloFactory.ts`.

### Requisitos

- **LLA-1**: `jefe.llave` en los datos de un jefe: el id de un item. `barrow_lord` tiene la `bone_key`, `goblin_warchief` la `iron_crown_key` y `elder_wyvern` la `ashen_key`, que está en su nido, no encima.
- **LLA-2**: Hay una de cada una por partida: la lleva el jefe más cercano al inicio de cada tipo. Los de más lejos no, y el diario dice cuál es el que falta. En una partida de antes con ese jefe ya muerto, la lleva el segundo más cercano.
- **LLA-3**: Las llaves no se venden, no se roban, no se rompen y no se queman. Si se pierden (en un chunk, en un cadáver, en un cofre), el diario dice dónde quedaron.
- **LLA-4**: **Cómo empieza**: con cualquiera de estas tres:
  - levantar una de las llaves: `It's cold, and it hums when you face downwards.`
  - leer `the_book_of_the_hollow_king`: en la biblioteca del pueblo (80 monedas), en la ciudadela en ruinas o en las ruinas enanas;
  - encontrar la puerta.
- **LLA-5**: **El diario** va diciendo qué es: un rey que cavó de más, al que los enanos encerraron, y tres que se quedaron con las llaves sin saber qué abren. El hechicero, el ermitaño y el bibliotecario saben cada uno una parte: hablar con ellos da el lugar aproximado de cada jefe y, con las tres partes, el de la puerta.
- **LLA-6**: **Sin pelear con los tres**: un jefe con el que se trata (73) da la suya a un aliado (30 de reputación), por un encargo. Es el caso del caudillo. Las otras dos se pueden robar: el nido, mientras la madre caza, y el túmulo, con sigilo.

### Criterios de aceptación

- En una partida con la semilla fija, los tres jefes con llave son siempre los mismos, y el cuarto túmulo que se despeja no da otra.
- Empezar por el libro, por una llave o por la puerta llega al mismo diario.
- Tirar la llave a un lago y volver: el diario dice en qué chunk está y sigue ahí.

---

## 2. La puerta y el nivel 6

Archivos: `src/datos/locaciones.json`, `src/datos/terrenos.json`, `src/datos/features.json`, `src/datos/biomas.json`, `src/mapa/salaHueca/PuertaHuecaFactory.ts` (nuevo), `src/mapa/salaHueca/SalaHuecaFactory.ts` (nuevo), `src/mapa/locaciones/locacionDeLaRegion.ts`, `src/mapa/subsuelo/salaHueca.ts` (nuevo), `src/mapa/builder`, `src/mapa/nivelDelMundo.ts`, `src/entidades/acciones/AbrirSello.ts`.

### Requisitos

- **PUE-1**: `hollow_gate`: una locación del `cz` 5 con un campo nuevo, `unica: true`: una por mundo, en la región con grietas más cercana al inicio entre las que están a 30 chunks o más. Tres cuartos con gólems rúnicos y, al fondo, la puerta (`hollow_door`), con tres cerraduras.
- **PUE-2**: Poner cada llave (`Acciones.ponerLlave`, un turno) la gasta y se oye en toda la locación. Con las tres, la puerta se abre a una escalera hacia el `cz` 6. No se fuerza, no se cava y `break_seal` no le hace nada: `This was made to outlast you.`
- **PUE-3**: Bajar pide confirmar, y dice lo que hay que saber: que la escalera sigue abierta hasta despertar al rey, y después no, hasta que termine.
- **PUE-4**: **El nivel 6** (`the_hollow`): un mapa de 60 × 60 tiles dentro de roca viva, que `contenidoNatural` da solo en esos chunks; el resto del `cz` 6 no existe y no se puede llegar ni excavando ni por el debug más que ahí. Es oscuro, silencioso y a 8 °C.
- **PUE-5**: Tiene cuatro partes, en orden:
  1. **La bajada**: una sala con agua limpia y nada más. El último lugar para descansar: ahí nada entra.
  2. **La galería de los nombres**: las estatuas de los que bajaron antes. Cada una es un caído del salón (69), o inventada si no hay, con una línea de su crónica.
  3. **Tres cámaras**, en el orden que se quiera, con una prueba cada una: guardianes (pelea), un cruce sobre el vacío, con puentes que se mueven con palancas (andar y pensar), y un archivo a oscuras donde algo escucha (sigilo). Cada una resuelta le saca algo al jefe (REY-5).
  4. **El trono**, una sala redonda de radio 12 con columnas.
- **PUE-6**: Nivel del mundo 8 fijo. No hay botín al azar: lo que hay está puesto a mano en los datos.
- **PUE-7**: Un seguidor (66) puede bajar. Un invocado, ahí, no se rebela y dura la mitad.

### Criterios de aceptación

- Con dos llaves la puerta sigue cerrada y dice cuántas faltan.
- El nivel 6 tiene las cuatro partes comunicadas con cualquier semilla, y se puede llegar al trono sin resolver ninguna cámara.
- Cavar en el nivel 5 fuera de la puerta no llega al 6.
- Guardar en la galería y cargar deja todo igual, también las palancas.

---

## 3. El rey hueco

Archivos: `src/datos/actores.json`, `src/datos/esquemas/componentes.ts`, `src/datos/hechizos.json`, `src/entidades/fases.ts` (nuevo), `src/entidades/acciones/golpear.ts`, `src/entidades/AI-states/FinalAI.ts` (nuevo), `src/entidades/AI-states/estados.ts`, `src/entidades/AI-states/AIStateFactory.ts`, `src/entidades/legado/hechos.ts`.

### Requisitos

- **REY-1**: `the_hollow_king`: jefe, facción propia (`hollow`, implacable), `NO_MUERTO`, cuerpo `humanoid`, `incansable`, `aterra` (radio 10). Espera sentado: empieza cuando el jugador cruza el centro de la sala o lo ataca. Antes, habla.
- **REY-2**: `combateComp.fases`: `[{ hasta, ...cambios }]`, una lista por fracción de vida. Al cruzar una, `cambiarDeFase` le cambia los modificadores, los hechizos y el estado de la IA, le quita los efectos y emite `cambioDeFase`. No puede morir de un golpe que cruce una fase: queda en el umbral. Sirve para cualquier otro jefe.
- **REY-3**: **Las tres fases**:

| Fase | Vida | Qué hace | Qué la quiebra |
|---|---|---|---|
| **La guardia** | 100 a 66 % | espada y armadura de adamantino, pasos lentos, golpes fuertes; bloquea lo que viene de frente | dos que lo rodean, las armas contundentes, la magia, hacerlo caminar entre las columnas |
| **La corte** | 66 a 33 % | se sienta y llama a sus sombras, de a dos, hasta cuatro en total; mientras quede una, casi no recibe daño | matarlas (son más débiles que en vida), sacarlo del trono con fuego |
| **El hueco** | 33 a 0 % | apaga todas las luces a 12 tiles, se mueve sin ruido, pega y desaparece | la luz mágica y los fuegos fatuos, ver en la oscuridad, quedarse contra una pared, el oído (`percepcion`) |

- **REY-4**: **Las sombras** salen de la partida: los jefes que el jugador mató (de `actor.hechos`) y, si faltan, los caídos del salón (69) y los guardianes de la puerta. Cada una pelea como en vida, con la mitad de la vida.
- **REY-5**: **Las cámaras**: la de los guardianes le quita la armadura al jefe (−2); la de los puentes, dos sombras; la del archivo, deja una luz encendida en la tercera fase. No hacer ninguna es posible, y mucho más difícil.
- **REY-6**: Retirarse no se puede: la escalera se cierra al empezar. Si pasan 30 turnos sin que ninguno de los dos vea al otro, vuelve al trono y recupera vida hasta el umbral de su fase.
- **REY-7**: Un seguidor o un invocado pelea, y la corte también va contra ellos. Un caído del salón que cae por segunda vez descansa (cuenta como encontrado).

### Criterios de aceptación

- Un golpe de 80 en la primera fase lo deja en el 66 %, no más abajo.
- Con cuatro jefes matados en la partida, las sombras son esas cuatro; con ninguno, salen del salón o de la puerta.
- En la tercera fase, una antorcha se apaga y `light` sigue alumbrando.
- El mecanismo de `fases` se prueba con un actor de prueba, sin el nivel 6.

---

## 4. Los tres desenlaces

Archivos: `src/datos/historias.json`, `src/datos/efectos.json`, `src/datos/items.json`, `src/entidades/historias/desenlaces.ts` (nuevo), `src/mapa/nivelDelMundo.ts`, `src/entidades/necesidades/Necesidades.ts`, `src/entidades/Facciones.ts`, `src/utils/partida/legado.ts`, `src/entidades/rumores.ts`.

### Requisitos

- **FNS-1**: Vencido, el rey deja el **corazón** (`hollow_heart`) sobre el trono. Tocarlo abre la decisión, con tres opciones y `Not yet`, que la deja para después. No hay límite de tiempo.
- **FNS-2**: **Sellarlo** (`Seal it`). Las llaves vuelven a la puerta, que se cierra con el corazón adentro.
  - El mundo se calma: `nivelPorTiempo` pasa a 0 para siempre en lo que falta explorar, y ningún chunk nuevo tiene un grupo de no muertos errantes.
  - +40 con los aldeanos y con los hechiceros. Los rumores lo cuentan.
- **FNS-3**: **Quedarse con su poder** (`Take it into yourself`). El efecto permanente `hollow_crown`:
  - ya no tiene hambre, sed ni cansancio, ve en la oscuridad, +25 % de vida y de maná máximos, y los no muertos no lo atacan salvo que él empiece;
  - la vida no se regenera sola, solo con lo que cura; los animales le huyen a 8 tiles, las monturas no lo llevan y los aldeanos bajan a −29: tratan, pero nadie enseña ni da encargos.
- **FNS-4**: **Llevárselo** (`Carry it out`). El corazón pesa 15 kg y no se puede guardar en un cofre. Mientras se lo lleva, no se duerme más de una hora seguida y los no muertos lo sienten a 15 tiles.
  - Entregarlo decide el resto: al hechicero (dos hechizos que no están en ningún otro lado y sus sellos abiertos), al pueblo (3000 monedas y una casa propia dentro de la muralla), a la fragua enana (un arma hecha con él, `heartforged`, la mejor del juego, de la clase que se elija) o a la goblin, si es aliada (los goblins, aliados para siempre).
  - Es el único que tiene un viaje después de la pelea.
- **FNS-5**: Los tres son un final de la historia y un `desenlace` de la crónica (69), que se escribe en ese momento, sin terminar la partida. Si el personaje muere más tarde, su crónica tiene las dos cosas.
- **FNS-6**: **Después**: la pantalla del final ofrece `Keep playing` o `Retire`. Retirarse termina la partida en el modo normal, con su crónica y sin caído que encontrar: aparece como un nombre en un rumor de la partida siguiente.
- **FNS-7**: No se puede hacer dos veces. El nivel 6 queda como quedó: se puede volver a bajar, salvo sellado.

### Criterios de aceptación

- Sellarlo el día 100 deja las regiones sin explorar con el nivel de su distancia, y las ya construidas como estaban.
- Con la corona, un mes sin comer no hace nada, y un caballo no se deja montar.
- Llevarle el corazón al pueblo abre la casa y nadie más lo acepta después.
- `Keep playing` sigue con todo; guardar y cargar conserva el desenlace.

---

## 5. Interfaz

Archivos: `src/vistas/gamescreen/components/VentanaDesenlace.tsx` (nuevo), `src/vistas/gamescreen/components/VentanaHistoria.tsx`, `src/vistas/gamescreen/components/SideBarVC.tsx`, `src/vistas/gamescreen/utils/mensajesDeHistorias.ts`, `src/vistas/gamescreen/controllers/controlDebug.ts`, `src/vistas/menuprincipal/SalonDeLosCaidos.tsx`.

### Requisitos

- **FIN-1**: La pestaña `Stories` lo muestra como `The hollow king`, con las tres llaves (`found`, `with Othric Palehand, in a barrow to the north`, `unknown`) y lo que falta saber.
- **FIN-2**: En la pelea, el sidebar tiene la vida del rey en palabras y su fase, y la consola cuenta cada cambio en una línea.
- **FIN-3**: La ventana del desenlace explica qué cambia con cada uno antes de elegir, sin esconder lo malo, y pide confirmar.
- **FIN-4**: La crónica de quien llegó al final tiene un título (`Oda, who sealed the hollow king`) y el salón los pone arriba.
- **FIN-5**: El menú de debug da las llaves, baja al nivel 6, elige la fase y aplica un desenlace.

### Criterios de aceptación

- Leyendo solo el diario se sabe qué hacer en cualquier momento de la historia.
- La ventana del desenlace se puede cerrar y volver a abrir tocando el corazón.

---

## 6. Balance

Archivos: `tests/balance/finales.test.ts` (nuevo), `tests/balance/perfiles.json`, `docs/balance.md`.

### Requisitos

- **FIB-1**: Con el perfil del nivel 8 y el bot prudente, sin acompañante: con las tres cámaras hechas, gana entre 40 y 60 %; con ninguna, menos de 15 %. Con un veterano al lado, 15 puntos más como mucho.
- **FIB-2**: Ninguna fase se lleva más de la mitad de las muertes.
- **FIB-3**: Un perfil de magia y uno de sigilo, que se agregan al del nivel 8, ganan a menos de 15 puntos del de siempre.
- **FIB-4**: Juntar las llaves y bajar es de 60 a 120 días de juego para quien va directo. La estimación sale de las distancias y del ritmo de `docs/balance.md`.

### Criterios de aceptación

- El test arma la pelea del trono sin construir el mundo y termina en menos de dos minutos con 50 peleas.
- Los desenlaces no cambian las curvas de las criaturas de siempre, salvo lo que dice cada uno.

### Fuera de alcance

Un final obligatorio o con plazo, más de un jefe final, dificultades y partida nueva con ventajas, cinemáticas, música, más niveles del subsuelo, terminar la historia sin bajar, y logros.

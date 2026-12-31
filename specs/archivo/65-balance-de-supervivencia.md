# Especificación: balance de la supervivencia

Punto 65 de la hoja de ruta (`hoja-de-ruta.md`), el último del plan para una partida larga. El 64 ajusta las peleas; esta spec ajusta todo lo demás, para que sobrevivir sea tan exigente como en CDDA:

- **La primera semana es escasa**: hay que juntar, cazar y armar un refugio.
- **El invierno se prepara** con tiempo: sin comida guardada y leña, no se pasa.
- **Una herida grave cuesta días**.
- **El dinero no sobra**.
- **El botín no regala** lo que se puede fabricar.

Para medirlo, un **simulador de días**: un bot que juega días enteros con las reglas del juego.

No agrega sistemas al juego: ajusta datos y constantes y quita del inicio lo que quedó del banco de pruebas.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | El simulador de días | Hecho | — |
| 2 | El inicio | Hecho | 1 |
| 3 | El invierno | Hecho | 1 |
| 4 | Heridas y curación | Hecho | 1 |
| 5 | La economía | Hecho | — |
| 6 | La escasez del botín | Hecho | — |
| 7 | La documentación | Hecho | 1 a 6 |

Depende de todos los puntos 48 a 64. Va al final porque mide el juego entero.

### Decisiones de diseño (diciembre 2026)

- **El simulador de días** es un bot de los tests (`SupervivienteAI`, en `tests/balance/`), que juega como un jugador prudente que sabe lo básico, con prioridades fijas:
  1. Huir de lo que lo supera (el bot prudente del 48).
  2. Tratar heridas.
  3. Beber agua segura (o hervirla).
  4. Comer.
  5. Dormir de noche en el mejor refugio que tenga.
  6. Juntar leña y comida.
  7. Cazar lo que no es peligroso.
  8. Craftear lo básico: la fogata, la olla, el ahumadero, el lazo, el techo y los muros.
  9. Guardar comida si el simulador se lo pide.

  No explora locaciones ni comercia. Juega con los pasos grandes (52), así que un mes de juego son minutos de cálculo. Es para medir la supervivencia, no para jugar bien.
- **El simulador tiene dos políticas de reserva**: `previsor` (desde el otoño, ahúma y guarda comida en la despensa hasta tener para 30 días) y `al_dia` (solo come lo que junta). Así se mide si el invierno exige preparación.
- **Las curvas de la supervivencia** (tests del proyecto `balance`, con 20 semillas):
  - **Primera semana**: el `previsor`, con el soldado en la pradera de primavera, sobrevive 7 días en el 90 % de las semillas. Con hambre o sed en algún momento en más del 50 %: la primera semana no sobra comida.
  - **El invierno**: el `al_dia` que llega al invierno sin reservas muere o queda famélico antes de la primavera en el 80 % de las semillas; el `previsor`, en menos del 20 %.
  - **El agua**: el que bebe siempre del lago sin hervir pasa al menos un día enfermo por semana en la mediana.
- **El inicio pierde el banco de pruebas**: el claro del jugador hoy tiene un hacha, un pico, un recurso de cada tipo y dos filas de muestrario de terrenos (`archivo/17-herramientas-y-recoleccion.md`, `archivo/37-barreras-magicas.md`), que son para probar, no para jugar. El claro queda como un claro de la pradera. Los **items** que había en el claro (las piedras, las ramas, el hacha, el pico, los pergaminos de luz y de dardo de fuego, y las 8 fibras del cofre) pasan a un comando del menú de debug (`F9`: `Give the old starting items`), que se los da al jugador. Las filas del muestrario de terrenos y las plantas puestas a mano se quitan sin reemplazo: el debug ya lleva a las locaciones donde está cada terreno. El equipo inicial es solo el del personaje (`personajes.json`, `trasfondos.json`), revisado: lo justo para la primera noche (un cuchillo de piedra o un arma del trasfondo, 2 antorchas, el yesquero, una venda, un frasco de agua, un pan), sin herramientas de nivel 2.
- **Heridas y curación** (los valores del 50):
  - Una parte malherida tarda de 4 a 6 días en sanar.
  - Una fractura entablillada, de 10 a 14.
  - Una infección sin tratar, a los 2 días, pone en peligro de muerte.
  - Se mide con un test que avanza el tiempo con la curación, no con el simulador.
- **La economía**:
  - Los precios (`valor`) se ordenan por escalón: un arma del escalón III cuesta lo que el jugador junta vendiendo el botín de dos o tres locaciones de su nivel.
  - Los mercaderes tienen un tope de monedas por semana (lo que reponen, 53), así que vender todo lo que se encuentra no da dinero sin fin.
  - Los encargos (59) son la fuente de dinero estable: con los tres de la semana se paga una noche en la posada y comida.
  - Un test con la reposición: vendiendo todo lo de una locación de nivel 3 a la aldea, en una semana no se juntan más de `TOPE_SEMANAL_DE_LA_ALDEA` monedas.
- **La escasez del botín**:
  - Las tablas (57) se ajustan para que lo que se fabrica con facilidad (las vendas, las flechas, las antorchas) aparezca poco: una locación de nivel 1 da, en promedio, menos de 3 consumibles curativos.
  - El equipo del escalón del nivel aparece gastado (54) y en pocas piezas: una locación da en promedio menos de una pieza de equipo de su escalón.
  - Lo del escalón siguiente es raro: menos de una cada cinco locaciones.
- **Nada nuevo en el guardado**.

### Cómo quedó (diciembre 2026)

Lo que cambió respecto de lo escrito arriba, al medirlo:

- **El invierno**: no hizo falta tocar la temperatura ni lo que crece el frío. Lo que obliga a prepararse es la comida: en invierno queda una parte de los grupos de presas (`PRESAS_EN_INVIERNO`). Para que guardar entrara en un otoño se agregaron recetas de a tandas (`batch_of_smoked_meat` y las demás).
- **Las partidas del invierno** empiezan con un soldado que ya vivió la primavera y el verano (`VETERANO_DEL_VERANO`): con el del primer día, la curva medía los combates.
- **Lo que dio el invierno preparado**: 8 de 8 partidas llegan a la primavera. El bot junta para 33 días y no sale a buscar comida después de las 17: lejos de la base, al oscurecer, lo mataba un `night_stalker`.
- **El `previsor`** guarda carne ahumada y también cebollas, que aguantan todo el otoño.
- **El bot** no pone lazos (atrapan un conejo cada varios días: rinden menos que cazar) y conoce el pozo de la aldea del inicio; el que bebe del lago es una opción.
- **Los lobos** de los biomas templados aparecen desde el nivel 2, y en manada desde el 3: en la primera semana mataban más que el hambre.
- **Con hambre o sed** es haber llegado al primer umbral (`hungry`, `thirsty`).
- **Las semillas en el CI**: 10 en la primera semana, 5 en el agua y en el invierno al día y 3 en el del previsor. Un mes simulado tarda de 3 a 6 minutos, no los 2 de BSV-3, y con 20 de cada una el CI pasaría de dos horas. Con `SEMILLAS=20` se miden las 20.
- **La septicemia** deja descansar, esperar y dormir (cada pulso interrumpe): sin esperar al lado del fuego, la milenrama congelada que la cura no se podía descongelar.
- **La milenrama** dura 30 días y no 5: en invierno no crece, y una herida infectada no tenía cura.
- **Los guardias** que perseguían a alguien lejos no encontraban el camino de vuelta, se quedaban ahí para siempre y lo buscaban en cada turno. Ahora vuelven por tramos (`AI-states/ir.ts`).
- **El oso de las cavernas** perdió un punto de fuerza: la curva de dos a la vez del nivel 6 estaba en el 33 % (pide de 40 a 70) y pasaba por la tolerancia. Con él da 50 %.

### Por qué este orden

1. **El simulador**: lo que mide lo demás.
2. **El inicio**, 3. **el invierno** y 4. **las heridas**: la supervivencia en el tiempo.
5. **La economía** y 6. **el botín**: lo que el jugador consigue sin fabricarlo.
7. **La documentación**.

---

## 1. El simulador de días

Archivos: `tests/balance/SupervivienteAI.ts` (nuevo), `tests/balance/simuladorDeDias.ts` (nuevo), `tests/balance/supervivencia.test.ts` (nuevo), `tests/balance/BotAI.ts`.

### Requisitos

- **BSV-1**: `simularDias(opciones)` arma una partida de prueba (`comenzarNuevaPartida` con una semilla, un personaje y una fecha de inicio), le pone al jugador `SupervivienteAI` con una política (`previsor`, `al_dia`) y avanza hasta `dias` días o la muerte, con los pasos grandes. Devuelve un registro por día: vida, necesidades (el peor nivel del día), partes dañadas, comida guardada (en días de comida), si estuvo enfermo, causa de muerte.
- **BSV-2**: `SupervivienteAI` actúa solo con `Acciones` y actividades, con las prioridades de las decisiones. No lee lo que el jugador no ve.
- **BSV-3**: Un mes de juego simulado tarda menos de 2 minutos en el CI.

### Criterios de aceptación

- Con una semilla, el bot sobrevive el primer día: hace una fogata, come y duerme.
- El mismo registro se repite con la misma semilla.

---

## 2. El inicio

Archivos: `src/mapa/builder/WorldBuilder.ts`, `src/entidades/debug/items.ts`, `src/entidades/debug/itemsDelClaro.ts` (nuevo), `src/vistas/gamescreen/components/VentanaDebug.tsx`, `src/datos/personajes.json`, `src/datos/trasfondos.json`, `docs/menu-de-debug.md`, `tests/balance/supervivencia.test.ts`.

### Requisitos

- **BSI-1**: El claro del inicio no tiene herramientas, items, recursos puestos a mano, el cofre ni el muestrario de terrenos: es un claro de la pradera (lo que genera el bioma, despejado). `WorldBuilder` deja de poner `PIEDRAS_INICIALES`, `RAMAS_INICIALES`, `HERRAMIENTAS_INICIALES`, `PERGAMINOS_INICIALES`, `COFRE_INICIAL`, los recursos y las filas del muestrario.
- **BSI-4**: `darItemsDelClaro(actor)` (en `src/entidades/debug/items.ts`) le da al jugador, con `darItem` (ignorando el peso), los items que ponía el claro, con sus cantidades: las piedras, las ramas, el hacha, el pico, los dos pergaminos y 8 fibras. La lista son las mismas constantes, que pasan de `WorldBuilder.ts` a `src/entidades/debug/itemsDelClaro.ts` (nuevo). En la ventana de debug, en `Items & knowledge`: `Give the old starting items`, con su línea `[debug] ...` en la consola.
- **BSI-2**: El equipo de cada personaje armado y de cada trasfondo, revisado: lo justo para la primera noche (las decisiones). El soldado lleva su arma y su armadura de cuero, y nada de lo que se fabrica el primer día.
- **BSI-3**: La curva de la primera semana (las decisiones) pasa.

### Criterios de aceptación

- Una partida nueva no tiene un hacha ni un pico en el claro.
- `Give the old starting items` deja en el inventario del jugador las piedras, las ramas, el hacha, el pico, los dos pergaminos y 8 fibras.
- La curva de la primera semana pasa con 20 semillas.

---

## 3. El invierno

Archivos: `src/datos/biomas.json`, `src/datos/necesidades.json`, `src/datos/features.json` (los rebrotes), `src/mapa/fauna/Fauna.ts`, `tests/balance/supervivencia.test.ts`.

### Requisitos

- **BSN-1**: Se ajustan la temperatura de invierno de los biomas templados, lo que el frío hace crecer la necesidad (`archivo/31-clima-y-temperatura.md`), la cría de la fauna en invierno (53) y los rebrotes, para que se cumplan las curvas del invierno.
- **BSN-2**: Las curvas del invierno (las decisiones) pasan, con una partida simulada que empieza a fines del verano.

### Criterios de aceptación

- Con 20 semillas, el `al_dia` no pasa el invierno en el 80 % o más; el `previsor` lo pasa en el 80 % o más.

---

## 4. Heridas y curación

Archivos: `src/datos/cuerpos.json`, `src/datos/efectos.json`, `src/entidades/cuerpo.ts`, `tests/balance/curacion.test.ts` (nuevo).

### Requisitos

- **BSH-1**: Un test avanza el tiempo sobre un jugador con cada tipo de daño (una parte malherida, una fractura entablillada y sin entablillar, una herida sin limpiar) con y sin tratamiento, durmiendo de noche, y comprueba los tiempos de las decisiones.
- **BSH-2**: Se ajustan `CURACION_DE_PARTES`, las duraciones de los efectos y la `regeneracion` para cumplirlos.

### Criterios de aceptación

- El test de la curación pasa para los cuatro casos.

---

## 5. La economía

Archivos: `src/datos/items.json` (`valor`), `src/datos/actores.json` (`comercio`), `src/mapa/aldea/AldeaFactory.ts` (las monedas por nivel), `src/datos/encargos.json`, `tests/balance/economia.test.ts` (nuevo).

### Requisitos

- **BEC-1**: Los `valor` de los items nuevos y de los de hoy, por escalón: el escalón II vale ≈ 3 veces el I, el III ≈ 3 veces el II, el IV ≈ 4 veces el III; los consumibles, por lo que cuesta hacerlos.
- **BEC-2**: `TOPE_SEMANAL_DE_LA_ALDEA` (las monedas que reponen los mercaderes de una aldea en una semana) y el del pueblo; un test: vender el botín de una locación de su nivel no supera el tope, y comprar un arma del escalón del nivel lleva entre 2 y 3 locaciones vendidas.
- **BEC-3**: Las recompensas de los encargos (59): los tres de la semana pagan ≈ una semana de comida comprada y una noche en la posada.

### Criterios de aceptación

- El test de la economía pasa.

---

## 6. La escasez del botín

Archivos: `src/datos/botin.json`, `tests/balance/botin.test.ts` (nuevo).

### Requisitos

- **BBT-1**: Un test construye 100 locaciones de cada nivel (con semillas distintas) y cuenta lo que dan sus cofres y sus enemigos: los consumibles curativos, las piezas de equipo de su escalón y las del escalón siguiente.
- **BBT-2**: Se ajustan los pesos de las tablas para cumplir las cantidades de las decisiones.

### Criterios de aceptación

- El test del botín pasa para los ocho niveles.

---

## 7. La documentación

Archivos: `docs/balance.md`, `docs/creacion-de-personaje.md`, `docs/menu-de-debug.md`.

### Requisitos

- **BSD-1**: `docs/balance.md` (del 64) suma las curvas de la supervivencia, el simulador de días y cómo se usa, la economía y el botín.
- **BSD-2**: `docs/creacion-de-personaje.md` y `docs/menu-de-debug.md` dicen lo que cambió en el inicio y el comando `Give the old starting items`.

### Criterios de aceptación

- Los documentos nombran el simulador y las curvas nuevas.

### Fuera de alcance

Una dificultad elegible al empezar, un modo "historia" más fácil, el balance de la magia como forma de supervivencia (calor interior en el invierno) más allá de lo que ya da, que el bot explore o comercie, y medir la diversión o el tiempo real que tarda una partida.

# Especificación: combate con stats

Punto 9 de la hoja de ruta (`../hoja-de-ruta.md`). Un ataque puede fallar, el daño varía y depende de la fuerza, la armadura lo reduce y hay golpes críticos. La consola cuenta cada golpe y cada fallo que el jugador ve, y al mirar a un actor se sabe qué tan peligroso es.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Resolver un ataque | Hecho | — |
| 2 | Mensajes de combate | Hecho | 1 |
| 3 | Qué tan peligroso parece | Hecho | 1 |
| 4 | Balance de los monstruos | Hecho | 1 |

### Decisiones de diseño (diciembre 2026)

- **Todo sale de stats, para que el equipo, los efectos y los traits los modifiquen** (punto 3): cuatro stats derivados nuevos. `punteria` y `esquiva` (de `DEX`), `armadura` (la natural de los datos) y `critico` (la chance en %, de `CUN`). El equipo (10) les va a sumar modificadores; una armadura de cuero es un `+2` a `armadura`.
- **Las fórmulas** (en `entidades/combate.ts`, con sus constantes):
  - Chance de acertar: `75 % + 5 % × (punteria del atacante − esquiva del defensor)`, entre 5 % y 95 %: nunca es segura.
  - Daño: una tirada entre el mínimo y el máximo del ataque, más la bonificación de fuerza `⌊(STR − 10) / 2⌋`, y como mínimo 1. Un crítico lo duplica. Después la armadura del defensor le resta su valor, y puede dejarlo en 0 ("no le haces daño").
  - Chance de crítico: `critico` = `5 + (CUN − 10)` %, entre 0 y 25.
- **Un solo ataque por actor, el natural, hasta que haya equipo**: `combateComp.dañoDesarmado` (`{ min, max }`) y `combateComp.armaduraNatural` en los datos. La plantilla `humanoide` tiene puños de 1 a 4; los monstruos, su propio ataque. El goblin lleva la daga en el inventario, pero recién la usa con el equipo (10): hasta entonces su "ataque natural" ya es el de un cuchillo (2 a 6).
- **Un evento por ataque**: `ataque` (con el resultado: si acertó, el daño, si fue crítico, cuánto absorbió la armadura y si lo mató) reemplaza a `daño`, que solo se emitía al acertar. Después, si lo mató, `muerte`, como hasta ahora.
- **Peligrosidad por valores esperados, sin azar**: cuántos turnos tarda el jugador en matarlo y cuántos tarda él en matar al jugador, con la vida actual de los dos. La lógica devuelve una categoría y la vista la escribe.
- **El combate no agrega estado**: no hay nada nuevo que guardar. El criterio de "guardar y cargar conserva X" de este punto es que un ataque después de cargar da lo mismo que sin guardar (ya lo cubre `tests/utils/partida/guardado.test.ts`: el jugador y los goblins pelean en esos turnos).

### Por qué este orden

1. **Resolver un ataque**: las fórmulas y los datos, sin interfaz.
2. **Mensajes**: lo que el jugador lee de cada golpe.
3. **Peligrosidad**: necesita las fórmulas para estimar.
4. **Balance**: se ajusta con las fórmulas hechas, con tests que simulan peleas.

---

## 1. Resolver un ataque

### Problema

Archivos: `src/entidades/acciones/Atacar.ts`, `src/entidades/stats/`, `src/datos/esquemas/componentes.ts`, `src/datos/actores.json`.

Hoy el daño es la `STR` del atacante, nunca se falla y no hay armadura: el jugador mata a cualquier monstruo de un golpe.

### Requisitos

- **COM-1**: `combateComp` en los datos de los actores: `dañoDesarmado` (`{ min, max }`, enteros, `0 ≤ min ≤ max`) y `armaduraNatural` (entero ≥ 0, opcional: sin él, 0). Un actor sin `combateComp` pelea con el ataque desarmado por defecto (`DAÑO_DESARMADO_POR_DEFECTO`, 1 a 2).
- **COM-2**: Stats derivados `punteria` (= `DEX`), `esquiva` (= `DEX`), `armadura` (= `armaduraNatural`, mínimo 0) y `critico` (= `5 + CUN − 10`, mínimo 0), con su explicación como los demás.
- **COM-3**: `resolverAtaque(atacante, defensor, dados?)` devuelve `{ acerto, critico, tirada, daño, absorbido }` con las fórmulas de las Decisiones; `dados` reemplaza a las tiradas del `RNG` en los tests. La chance de crítico tope es 25 %. Consume del `RNG`, en este orden, la tirada de acierto y, si acierta, la del daño y la del crítico.
- **COM-4**: `Acciones.atacar` resuelve el ataque, resta el daño, emite `ataque` (con `mata`) y, si lo mató, llama a `morir` y emite `muerte`. Fallar también consume el turno.
- **COM-5**: Funciones puras para la interfaz y los tests: `chanceDeAcertar(a, d)`, `chanceDeCritico(a)` (de 0 a 1), `rangoDeDaño(a)` (`{ min, max }` con la bonificación de fuerza y el mínimo de 1) y `dañoEsperado(a, d)` (por turno, contando fallos, críticos y armadura).

### Criterios de aceptación

- Con dados fijos: un acierto sin crítico con tirada 3, `STR` 10 y armadura 0 hace 3; con `STR` 14, 5; con `STR` 6 y tirada 1, 1 (el mínimo); un crítico duplica antes de la armadura; armadura 4 contra un golpe de 3 deja 0 y `absorbido` 3.
- Un fallo no cambia la vida, emite `ataque` con `acerto: false` y consume el turno.
- `chanceDeAcertar`: con `punteria` y `esquiva` iguales, 0,75; con 10 de diferencia a favor, 0,95 (el tope); con 10 en contra, 0,25; con 20 en contra, 0,05 (el mínimo).
- `critico` del jugador (`CUN` 10) es 5; un modificador `+3` a `critico` lo lleva a 8; `CUN` 40 da 25 % de chance (el tope).
- Un modificador a `armadura` (el equipo, más adelante) reduce el daño recibido.
- `dañoEsperado` coincide con el promedio de 20.000 ataques simulados (±5 %).
- Un actor de los datos con `dañoDesarmado.min > max` es un error de carga.

---

## 2. Mensajes de combate

### Requisitos

- **MSJ-1**: La consola cuenta los ataques que el jugador hace, recibe o ve (el tile del defensor está a la vista), con el daño: `Golpeas al goblin: 3 de daño.`, `El goblin te golpea: 2 de daño.`, `El goblin golpea al zombie: 4 de daño.`; los fallos: `Fallas al goblin.`, `El goblin te falla.`, `El goblin falla al zombie.`; un crítico empieza con `¡Crítico!`; un golpe que la armadura absorbe entero: `Golpeas al skeleton, pero no le haces daño.`
- **MSJ-2**: Un golpe que mata no tiene mensaje de golpe: alcanza con el de la muerte.
- **MSJ-3**: Lo que le pasa al jugador se distingue sin el color: el texto lo dice en segunda persona.

### Criterios de aceptación

- Cada uno de los mensajes de MSJ-1, con los actores y el resultado correspondientes.
- Un ataque entre dos goblins fuera de la vista del jugador no deja mensaje; uno a la vista, sí.
- Un golpe que mata deja solo el mensaje de la muerte.

---

## 3. Qué tan peligroso parece

### Requisitos

- **PEL-1**: `peligrosidad(actor, jugador)` compara los turnos que el jugador tarda en matarlo (su vida actual / `dañoEsperado(jugador, actor)`) con los que el actor tarda en matar al jugador: con la razón `r` = turnos del jugador / turnos del actor, `inofensivo` (r < 0,1), `masDebil` (< 0,6), `parejo` (< 1,5), `masFuerte` (< 4) o `mortal`. Si uno no le puede hacer daño al otro, lo que corresponda a una razón infinita o cero.
- **PEL-2**: La descripción de un actor visible (modo mirar y tooltip) agrega una línea, después de la del actor: `Parece inofensivo`, `Parece más débil que tú`, `Parece tan fuerte como tú`, `Parece más fuerte que tú` o `Parece mortal`. No al describir al jugador.

### Criterios de aceptación

- Un goblin con la vida llena contra el jugador con la vida llena: `masDebil`. Con el jugador a 3 de vida: `masFuerte` o `mortal`.
- Un actor que no le puede hacer daño al jugador (armadura alta del jugador): `inofensivo`.
- `describirTile` de un tile con un goblin a la vista incluye `Parece más débil que tú`; el del jugador no tiene esa línea.

---

## 4. Balance de los monstruos

### Requisitos

- **BAL-1**: Ningún monstruo muere de un golpe del jugador al empezar la partida: el daño máximo del jugador (con crítico) es menor que la vida máxima de cada uno.
- **BAL-2**: En un duelo con la vida llena, el jugador le gana a cada monstruo (goblin, esqueleto, zombi) al menos el 95 % de las veces, y pierde vida en promedio (pelear cuesta).
- **BAL-3**: Pelear contra tres goblins a la vez, en campo abierto, es peligroso: el jugador gana menos del 90 % de las veces.

Valores (simulados, diciembre 2026): puños del jugador 1 a 4; goblin 2 a 6 con `STR` 6; esqueleto 2 a 5 con `STR` 8 y armadura natural 1; zombi 2 a 6 con `STR` 12. Con eso (500 peleas simuladas por caso, `tests/entidades/balance.test.ts`), el jugador le gana el duelo a cada uno siempre y pierde ≈ 7 (goblin), 11 (esqueleto) y 14 (zombi) de vida; contra tres goblins a la vez gana el 62 %, contra tres esqueletos el 8 % y contra tres zombis el 1 %.

### Criterios de aceptación

- BAL-1 con los datos.
- BAL-2 y BAL-3 con 500 duelos simulados con `resolverAtaque` y una semilla fija.

### Fuera de alcance

Armas y armaduras equipadas (10); ataques a distancia (13); la velocidad por `DEX` y ataques más rápidos o más lentos; partes del cuerpo y heridas (19); que la IA huya o evalúe el peligro (14); experiencia o skills de combate (12).

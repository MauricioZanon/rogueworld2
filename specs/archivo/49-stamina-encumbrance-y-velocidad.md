# Especificación: stamina, encumbrance y velocidad

Punto 49 de la hoja de ruta (`../hoja-de-ruta.md`), que absorbe el 46 (Correr). Hoy una pelea no cansa, la armadura más pesada no tiene contra, la carga solo importa al llegar al máximo (no se puede pasar) y todos los actores tienen la misma velocidad: siempre se puede huir y siempre se puede pelear contra uno más. Con esto:

- La **stamina** se gasta al pelear, correr y nadar (y un poco al caminar), y sin stamina se pelea mal.
- La armadura **estorba**.
- El **encumbrance**: se puede cargar más que el peso máximo, con penalidades.
- Cada especie tiene su **velocidad**: no se le escapa a un lobo, y a un zombi sí.
- **Correr** es un modo que gasta stamina y hace ruido.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Velocidad por especie | Hecho | — |
| 2 | Stamina | Hecho | — |
| 3 | Estorbo | Hecho | 2 |
| 4 | Encumbrance | Hecho | 2 |
| 5 | Correr | Hecho | 1, 2, 4 |
| 6 | Interfaz | Hecho | 1 a 5 |

Hecha en diciembre 2026: cómo quedó está en `docs/stamina.md`, y lo que cambió de esta especificación al implementarla, en **Al implementarla**, al final.

Depende de las herramientas de balance (48): cada punto mide su efecto con la arena.

### Decisiones de diseño (diciembre 2026)

- **La velocidad ya es un stat** (`velocidad`, `VELOCIDAD_BASE` 100, en `stats/derivados.ts`): una acción cuesta `VELOCIDAD_BASE / velocidad` de lo normal. Pasa a tener una base por especie en los datos (`movimientoComp.velocidad`, por defecto 100), y los modificadores (el encumbrance, las piernas, 50) la cambian como a cualquier stat. Afecta todas las acciones, no solo moverse, como en CDDA: un actor lento también pega más lento.
- **La mayoría de los animales salvajes son bastante más rápidos que el jugador**: no se les escapa a pie, ni siquiera corriendo por mucho tiempo. Se los evita, se los enfrenta o se los espanta.
- **La stamina es una reserva**, como el maná: el máximo es un stat derivado (`staminaMaxima`) y lo actual, estado del actor (`stamina`; sin el campo, llena). Se recupera por segundo de juego (`recuperacionDeStamina`, un stat), solo si en ese turno no se gastó en otra cosa que caminar.
- **Qué gasta**:
  - Cada paso caminando, `GASTO_POR_PASO` (0,5): menos de lo que se recupera en ese segundo, así que caminar no corta la recuperación, solo la hace más lenta. Montado no se gasta (camina la montura).
  - Cada ataque cuerpo a cuerpo, `GASTO_POR_ATAQUE` (2) más el peso del arma en kg.
  - Cada disparo, 1.
  - Cada esquiva lograda, 1.
  - Cada paso corriendo, `GASTO_POR_PASO_CORRIENDO` (3), en lugar del de caminar.
  - Cada paso nadando, 2, en lugar del de caminar.
  - Todo multiplicado por el estorbo (3) y el encumbrance (4).
  - Los NPC gastan igual (lo que la IA hace con eso es del 51).
- **Sin stamina se pelea mal**: por debajo del 25 %, el actor está **agitado** (un efecto permanente que se aplica y se quita solo, como los umbrales de las necesidades: −3 a `punteria` y a `esquiva`); en 0, **exhausto** (−6, y cada acción cuesta 1,5 veces más). No mata ni daña.
- **El estorbo es de la armadura**: `armaduraComp.estorbo` (un número por pieza, 0 a 10); el total es la suma de lo puesto. Cada punto quita 1 de `esquiva` y 2 de `sigilo` y de `lanzarHechizos`, y sube 5 % el gasto de stamina. Es un stat derivado (`estorbo`), así que un trait o un hechizo lo pueden cambiar. En la interfaz se llama `Bulk`, para no confundirlo con el encumbrance.
- **El encumbrance empieza al pasar el `pesoMaximo`**: con lo cargado sobre el `pesoMaximo`:
  - Hasta el 100 %, nada (como hoy).
  - Hasta el 125 %, −10 de velocidad y +25 % de gasto de stamina.
  - Hasta el 150 %, −25 de velocidad y +50 % de gasto.
  - Hasta el 200 %, −50 de velocidad, +100 % de gasto y no se corre.
  - Más de eso no se puede levantar.
  - Se puede pasar del 100 % (hoy no) recogiendo, comprando o sacando de un contenedor, sin confirmación: el sidebar muestra el nivel.
- **Correr** es un modo del jugador, como andar sigiloso (`39-sigilo.md`): se prende y se apaga y queda prendido.
  - Cada paso cuesta `COSTO_CORRIENDO` (0,5) del normal y gasta stamina.
  - Hace un ruido leve de `RUIDO_AL_CORRER` (6 tiles) y anula el sigilo.
  - No se puede correr:
    - Andando sigiloso (prender uno apaga el otro).
    - Montado (la montura ya es rápida).
    - Con más del 150 % de carga.
    - A oscuras (sin luz en el tile, salvo que se vea en la oscuridad a 2 tiles o más).
    - Sin stamina.
  - En 0, se deja de correr solo (`You're out of breath.`).
  - La IA que huye corre si puede (una línea en `HuirAI`).
- **Valores iniciales**, para ajustar en el 64:
  - Velocidades:
    - El conejo y el ciervo, 200.
    - El caballo, 180.
    - El lobo, 160.
    - El jabalí, 150.
    - El pez, 150.
    - El oso, 140.
    - La mula, 130.
    - Los humanoides, 100.
    - El esqueleto, 90.
    - El zombi, 70.
  - `staminaMaxima` = 3 × `CON` + 2 × `STR` (el jugador, 50).
  - `recuperacionDeStamina` = 1 + ⌊`CON` / 5⌋ por segundo (el jugador, 3; nunca menos de 1, el doble de `GASTO_POR_PASO`).
  - Estorbo:
    - La armadura de cuero, 1.
    - La cota de malla, 4.
    - El escudo de madera, 1.
- **Nada usa el `RNG`**.
- **Guardar y cargar conserva** la stamina actual y el modo correr. Los campos son opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **La velocidad por especie**: lo más chico y lo que más cambia huir.
2. **La stamina**: la base de los demás.
3. **El estorbo** y 4. **el encumbrance**: multiplican el gasto.
5. **Correr**: usa todo lo anterior.
6. **La interfaz**.

---

## 1. Velocidad por especie

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/actores.json`, `src/entidades/stats/derivados.ts`, `src/vistas/gamescreen/utils/describirTile.ts`.

### Requisitos

- **VEL-1**: `movimientoComp.velocidad` (entero, 10 a 300, opcional) en los actores; la base del stat `velocidad` es ese valor o `VELOCIDAD_BASE`. Los valores de las decisiones.
- **VEL-2**: `describirTile` dice si un actor es más rápido o más lento que el jugador (`fast`, `slow`), y la enciclopedia, su velocidad en palabras (`Very fast: you can't outrun it.`).

### Criterios de aceptación

- Un lobo hace 16 acciones por cada 10 del jugador; un zombi, 7.
- En la arena, el jugador que se aleja de un lobo no se separa de él, ni corriendo hasta quedarse sin aliento; de un zombi, sí.

---

## 2. Stamina

Archivos: `src/entidades/stats/derivados.ts`, `src/entidades/stats/tipos.ts`, `src/entidades/stamina.ts` (nuevo), `src/entidades/combate.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/acciones/Disparar.ts`, `src/entidades/acciones/Avanzar.ts`, `src/entidades/regeneracion.ts`, `src/datos/efectos.json`, `src/entidades/serializacion.ts`.

### Requisitos

- **STM-1**: Stats derivados `staminaMaxima` y `recuperacionDeStamina` (fórmulas de las decisiones). `actor.stamina` (estado; sin el campo, `staminaMaxima`), con `gastarStamina(actor, cantidad)` y `staminaDe(actor)` en `stamina.ts`.
- **STM-2**: `golpear` gasta `GASTO_POR_ATAQUE` + el peso del arma (o 0 sin arma); un disparo, `GASTO_POR_DISPARO` (1); una esquiva lograda del defensor, `GASTO_POR_ESQUIVA` (1); un paso caminando, `GASTO_POR_PASO` (0,5), salvo montado; un paso por un terreno que se nada, `GASTO_POR_PASO_NADANDO` (2) en lugar del de caminar. Todo pasa por `multiplicadorDeGasto(actor)` (el estorbo y el encumbrance).
- **STM-3**: La recuperación corre con el reloj, como la regeneración (`regenerar`): `recuperacionDeStamina` por segundo de juego, salvo en el turno en que se gastó en otra cosa que caminar (`actor.gastoStaminaEn`, el turno, no se guarda; caminar no lo marca). Los dormidos de la simulación por cercanía se ponen al día con su stamina llena.
- **STM-4**: Los efectos `winded` (por debajo de `UMBRAL_AGITADO`, 25 %: −3 `punteria`, −3 `esquiva`) y `spent` (en 0: −6 y `velocidad` −33) se aplican y se quitan solos al cambiar la stamina, sin duración ni aviso repetido.
- **STM-5**: Guardar y cargar conserva la stamina.

### Criterios de aceptación

- Atacar con la espada corta (1 kg) gasta 3 de stamina; con el hacha (2 kg), 4.
- Diez ataques seguidos dejan al jugador agitado; dos turnos sin gastar le devuelven `recuperacionDeStamina` × el tiempo.
- Un paso por pasto gasta 0,5 de stamina; con 20 de stamina, el jugador que camina 10 pasos termina con más de 20.
- Con stamina en 0, la chance de acertar baja 30 puntos (6 × 5 %).
- Guardar y cargar con 12 de stamina la conserva.

---

## 3. Estorbo

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/items.json`, `src/entidades/stats/derivados.ts`, `src/entidades/stamina.ts`, `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/components/VentanaEquipo.tsx`.

### Requisitos

- **ESB-1**: `armaduraComp.estorbo` (entero, 0 a 10, opcional; por defecto 0). Valores iniciales de las decisiones.
- **ESB-2**: Stat derivado `estorbo`: la suma de lo puesto. Modificadores derivados: −1 `esquiva`, −2 `sigilo` y −2 `lanzarHechizos` por punto, con fuente `estorbo`, que la explicación del stat muestra (`Dodge 8: base 10, -2 (bulk)`).
- **ESB-3**: `multiplicadorDeGasto` suma 5 % por punto de estorbo.
- **ESB-4**: La descripción de una armadura y la comparación de la ventana de equipo muestran el estorbo (`Bulk 4`).

### Criterios de aceptación

- Con la cota de malla puesta, la esquiva baja 4 y el sigilo 8; quitársela los devuelve.
- Atacar con estorbo 4 gasta 20 % más de stamina.

---

## 4. Encumbrance

Archivos: `src/entidades/inventario.ts`, `src/entidades/stats/derivados.ts`, `src/entidades/acciones/Recoger.ts`, `src/entidades/acciones/accionesPosibles.ts`, `src/entidades/contenedores.ts`, `src/entidades/comercio.ts`, `src/vistas/gamescreen/controllers/controlInventario.ts`, `src/vistas/gamescreen/controllers/controlContenedores.ts`.

### Requisitos

- **CRG-1**: `nivelDeEncumbrance(actor)`: `'normal'`, `'cargado'`, `'muyCargado'`, `'sobrecargado'` según los umbrales de las decisiones (`UMBRALES_DE_ENCUMBRANCE`: nada hasta el 100 % del `pesoMaximo`). Cada nivel aplica sus modificadores a `velocidad` (fuente `encumbrance`) y a `multiplicadorDeGasto`.
- **CRG-2**: `puedeCargar` y `cantidadQuePuedeCargar` aceptan hasta `CARGA_MAXIMA` (2) × `pesoMaximo`. Los motivos dejan de decir el peso (`You can't carry the iron ingot.`, `You can't carry that much.`, `You can't carry more.`).
- **CRG-3**: La IA no levanta lo que la dejaría por encima del 100 %.

### Criterios de aceptación

- Con 30 kg sobre un máximo de 30, el jugador no tiene penalidad; con 35 kg, −10 de velocidad; con 50 kg, −50, y no puede correr.
- Recoger algo que lo dejaría en 61/30 kg no se puede, y el motivo no dice el peso; en 40/30 kg, se puede.

---

## 5. Correr

Archivos: `src/entidades/correr.ts` (nuevo), `src/entidades/acciones/Avanzar.ts`, `src/entidades/sigilo.ts`, `src/entidades/acciones/Montar.ts`, `src/entidades/AI-states/HuirAI.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **CORR-1**: `corre(actor)`, `motivoParaNoCorrer(actor)` (`You can't run while sneaking.` no aplica: prender uno apaga el otro; `You can't run while riding.`, `You're carrying too much to run.`, `It's too dark to run.`, `You're out of breath.`) y `cambiarCorrer(actor, corriendo)`. Estado `actor.corriendo` (se guarda).
- **CORR-2**: `Avanzar` de un actor que corre multiplica el costo por `COSTO_CORRIENDO` (0,5), gasta `GASTO_POR_PASO_CORRIENDO` (en lugar de `GASTO_POR_PASO`) y hace un ruido leve de `RUIDO_AL_CORRER` (6). Con la stamina en 0 deja de correr y emite `correr` (`corre: false`, `motivo: 'stamina'`).
- **CORR-3**: Prender correr apaga andar sigiloso y al revés; montar apaga correr.
- **CORR-4**: `HuirAI` corre mientras el actor tenga más de `UMBRAL_AGITADO` de stamina (los NPC no tienen el modo: corren por paso).
- **CORR-5**: Las actividades que mueven (el camino del clic, el viaje) respetan el modo: viajar corriendo gasta stamina y se detiene sola, sin correr, al agotarse.

### Criterios de aceptación

- Corriendo, un paso por pasto cuesta 0,5 y gasta 3 de stamina; sigiloso no se corre.
- Corriendo, el jugador se separa de un goblin (velocidad 100) hasta que se queda sin aliento.
- Guardar y cargar corriendo sigue corriendo.

---

## 6. Interfaz

Archivos: `src/vistas/gamescreen/utils/sincronizarSidebar.ts`, `src/vistas/gamescreen/components/SideBarVC.tsx`, `src/vistas/gamescreen/controllers/comandos.ts`, `src/vistas/gamescreen/controllers/teclas.ts`, `src/vistas/gamescreen/components/VentanaPersonaje.tsx`, `src/vistas/gamescreen/utils/consejos.ts`, `src/store/store.ts`.

### Requisitos

- **STMI-1**: El sidebar muestra `Stamina 34/50` (con `Winded` o `Spent` en texto cuando corresponde) y la carga con su nivel de encumbrance pasado el 100 % (`Load 34/30 kg (encumbered)`; `heavily encumbered`, `overloaded`), con el `title` que explica la penalidad.
- **STMI-2**: El comando `Run` (`R` por defecto, reasignable) prende y apaga correr; un botón en la barra de acciones con su estado (`Run: on`); el motivo en la consola si no se puede.
- **STMI-3**: La pantalla del personaje muestra la velocidad, la stamina, el estorbo (`Bulk`) y el encumbrance con su explicación.
- **STMI-4**: Consejos de primera vez: el primer `winded` (`Tip: Fighting tires you. Step back and catch your breath before you're spent.`) y la primera vez con encumbrance (`Tip: You're carrying more than you can handle: you're slower and tire faster.`).

### Criterios de aceptación

- El sidebar muestra la stamina y cambia a `Winded` al bajar del 25 %.
- El sidebar no muestra nivel de encumbrance con 30/30 kg, y muestra `encumbered` con 35/30 kg.
- El botón `Run` prende correr; con el jugador sigiloso, lo apaga.

### Fuera de alcance

Saltar, trepar y escalar; el cansancio de las necesidades por correr (se queda en la stamina); que el estorbo dependa de la ranura (las piernas pesan en la velocidad); monturas que se cansan; tirar de un carro corriendo; que la IA administre su stamina (51).

---

## Al implementarla

- **Velocidad** (VEL-1): la rata, la araña y el murciélago gigantes no están en la lista de las decisiones y quedaron en 100.
- **Stamina**:
  - La espada corta pesa 1,5 kg, no 1: un ataque gasta 3,5 (con el hacha, 4). Con el hacha, diez ataques seguidos dejan agitado al jugador; con la espada corta hace falta uno más.
  - `gastoStaminaEn` (el turno) es `gastoStamina`, un booleano que `recuperarStamina` borra al terminar el turno.
  - Arrojar gasta lo mismo que disparar. Lo que nada por naturaleza (el pez) no se cansa nadando.
  - La IA no trata `winded` y `spent` como algo que curar: se van solos.
- **Estorbo** (ESB-1): la cota de malla ya tenía −1 de esquiva y −4 de sigilo como modificadores propios. Los reemplaza el estorbo.
- **Encumbrance**:
  - La IA solo carga hasta el 100 % (CRG-3), pero los mercaderes llevan mercadería de más: están exentos, y no son más lentos por eso.
  - Recolectar y craftear siguen dejando en el suelo lo que pasa del 100 %, para no encumbrar al jugador sin que lo pida.
  - Quitarse la mochila y desmontar usan el límite del 200 %.
- **Correr**: con un carro tampoco se puede (`You can't run with a cart.`), lo que estaba fuera de alcance como "tirar de un carro corriendo". Si una condición cambia en el camino (se apaga la luz), el modo se apaga solo y lo avisa. Al quedar exhausto también se corta el camino del clic, no solo el viaje.
- **Interfaz**: ya no hay barra de acciones, así que el botón `Run` está en el sidebar, en la línea del sigilo. Los números llevan espacios (`Stamina 34 / 50`), como la vida y el maná, y la carga se ve siempre, no solo pasado el 100 %. `winded` y `spent` no se anuncian en la consola.
- **El balance** (lo ajusta el 64; están en `CURVAS_PENDIENTES` de `tests/balance/curvas.ts`):
  - El oso de nivel 3 pasó a ser demasiado: contra uno, el temerario gana el 66 % y el prudente el 37 %, porque se aleja de algo que lo alcanza. Las curvas del nivel 3, que se cumplían, quedan pendientes.
  - En el nivel 1, la del temerario contra un oso se empieza a cumplir (gana el 18 %; antes, el 81 %).
  - Contra un goblin, un bandido o tres goblins, el soldado sigue ganando todo: la stamina sola no castiga pelear contra muchos en los niveles bajos.
  - En `tests/entidades/balance.test.ts`, el jugador base le gana al jabalí el 84 % de las peleas (el test pide 75 %, no 90 %), y el enano ya no muere contra tres goblins: el test pide que pierda en promedio más de un cuarto de la vida.
  - El test del doble de daño del oso (48) pasó de dos osos a uno.
  - El bot temerario no prende correr: siempre corriendo gana mucho menos (contra el oso, del 70 % al 10 %), porque llega a la pelea sin stamina.

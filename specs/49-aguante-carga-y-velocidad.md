# Especificación: aguante, carga y velocidad

Punto 49 de la hoja de ruta (`hoja-de-ruta.md`), que absorbe el 46 (Correr). Hoy una pelea no cansa, la armadura más pesada no tiene contra, la carga solo importa al llegar al máximo (no se puede pasar) y todos los actores tienen la misma velocidad: siempre se puede huir y siempre se puede pelear contra uno más. Con esto:

- El **aguante** se gasta al pelear, correr y nadar, y sin aguante se pelea mal.
- La armadura **estorba**.
- La **carga** pesa de a poco.
- Cada especie tiene su **velocidad**: no se le escapa a un lobo corriendo, y a un zombi sí.
- **Correr** es un modo que gasta aguante y hace ruido.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Velocidad por especie | Pendiente | — |
| 2 | Aguante | Pendiente | — |
| 3 | Estorbo | Pendiente | 2 |
| 4 | Carga graduada | Pendiente | 2 |
| 5 | Correr | Pendiente | 1, 2, 4 |
| 6 | Interfaz | Pendiente | 1 a 5 |

Depende de las herramientas de balance (48): cada punto mide su efecto con la arena.

### Decisiones de diseño (diciembre 2026)

- **La velocidad ya es un stat** (`velocidad`, `VELOCIDAD_BASE` 100, en `stats/derivados.ts`): una acción cuesta `VELOCIDAD_BASE / velocidad` de lo normal. Pasa a tener una base por especie en los datos (`movimientoComp.velocidad`, por defecto 100), y los modificadores (la carga, las piernas, 50) la cambian como a cualquier stat. Afecta todas las acciones, no solo moverse, como en CDDA: un actor lento también pega más lento.
- **El aguante es una reserva**, como el maná: el máximo es un stat derivado (`aguanteMaximo`) y lo actual, estado del actor (`aguante`; sin el campo, lleno). Se recupera por segundo de juego (`recuperacionDeAguante`, un stat), solo si en ese turno no se gastó.
- **Qué gasta**:
  - Cada ataque cuerpo a cuerpo, `GASTO_POR_ATAQUE` (2) más el peso del arma en kg.
  - Cada disparo, 1.
  - Cada esquiva lograda, 1.
  - Cada paso corriendo, `GASTO_POR_PASO_CORRIENDO` (3).
  - Cada paso nadando, 2.
  - Todo multiplicado por el estorbo (3) y la carga (4).
  - Los NPC gastan igual (lo que la IA hace con eso es del 51).
- **Sin aguante se pelea mal**: por debajo del 25 %, el actor está **agitado** (un efecto permanente que se aplica y se quita solo, como los umbrales de las necesidades: −3 a `punteria` y a `esquiva`); en 0, **exhausto** (−6, y cada acción cuesta 1,5 veces más). No mata ni daña.
- **El estorbo es de la armadura**: `armaduraComp.estorbo` (un número por pieza, 0 a 10); el total es la suma de lo puesto. Cada punto quita 1 de `esquiva` y 2 de `sigilo` y de `lanzarHechizos`, y sube 5 % el gasto de aguante. Es un stat derivado (`estorbo`), así que un trait o un hechizo lo pueden cambiar.
- **La carga es graduada**: con lo cargado sobre el `pesoMaximo`:
  - Hasta el 50 %, nada.
  - Hasta el 75 %, −10 de velocidad y +25 % de gasto de aguante.
  - Hasta el 100 %, −25 de velocidad y +50 % de gasto.
  - Hasta el 150 %, −50 de velocidad, +100 % de gasto y no se corre.
  - Más de eso no se puede levantar (el motivo de hoy, con el 150 %).
  - Se puede pasar del 100 % (hoy no) recogiendo, comprando o sacando de un contenedor, con una confirmación la primera vez (`You'll be overloaded: 34/30 kg. Pick it up anyway?`).
- **Correr** es un modo del jugador, como andar sigiloso (`archivo/39-sigilo.md`): se prende y se apaga y queda prendido.
  - Cada paso cuesta `COSTO_CORRIENDO` (0,5) del normal y gasta aguante.
  - Hace un ruido leve de `RUIDO_AL_CORRER` (6 tiles) y anula el sigilo.
  - No se puede correr:
    - Andando sigiloso (prender uno apaga el otro).
    - Montado (la montura ya es rápida).
    - Con más del 100 % de carga.
    - A oscuras (sin luz en el tile, salvo que se vea en la oscuridad a 2 tiles o más).
    - Sin aguante.
  - En 0, se deja de correr solo (`You're out of breath.`).
  - La IA que huye corre si puede (una línea en `HuirAI`).
- **Valores iniciales**, para ajustar en el 64:
  - Velocidades:
    - El conejo, el ciervo y el caballo, 150.
    - El lobo, 130.
    - El jabalí, 110.
    - Los humanoides, 100.
    - El oso, 100.
    - El zombi, 70.
    - El esqueleto, 90.
  - `aguanteMaximo` = 3 × `CON` + 2 × `STR` (el jugador, 50).
  - `recuperacionDeAguante` = 1 + ⌊`CON` / 5⌋ por segundo.
  - Estorbo:
    - La armadura de cuero, 1.
    - La cota de malla, 4.
    - El escudo de madera, 1.
- **Nada usa el `RNG`**.
- **Guardar y cargar conserva** el aguante actual y el modo correr. Los campos son opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **La velocidad por especie**: lo más chico y lo que más cambia huir.
2. **El aguante**: la base de los demás.
3. **El estorbo** y 4. **la carga**: multiplican el gasto.
5. **Correr**: usa todo lo anterior.
6. **La interfaz**.

---

## 1. Velocidad por especie

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/actores.json`, `src/entidades/stats/derivados.ts`, `src/vistas/gamescreen/utils/describirTile.ts`.

### Requisitos

- **VEL-1**: `movimientoComp.velocidad` (entero, 10 a 300, opcional) en los actores; la base del stat `velocidad` es ese valor o `VELOCIDAD_BASE`. Los valores de las decisiones.
- **VEL-2**: `describirTile` dice si un actor es más rápido o más lento que el jugador (`fast`, `slow`), y la enciclopedia, su velocidad en palabras (`Very fast: you can't outrun it.`).

### Criterios de aceptación

- Un lobo hace 13 acciones por cada 10 del jugador; un zombi, 7.
- En la arena, el jugador que se aleja de un lobo no se separa de él; de un zombi, sí.

---

## 2. Aguante

Archivos: `src/entidades/stats/derivados.ts`, `src/entidades/stats/tipos.ts`, `src/entidades/aguante.ts` (nuevo), `src/entidades/combate.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/acciones/Disparar.ts`, `src/entidades/acciones/Avanzar.ts`, `src/entidades/regeneracion.ts`, `src/datos/efectos.json`, `src/entidades/serializacion.ts`.

### Requisitos

- **AGN-1**: Stats derivados `aguanteMaximo` y `recuperacionDeAguante` (fórmulas de las decisiones). `actor.aguante` (estado; sin el campo, `aguanteMaximo`), con `gastarAguante(actor, cantidad)` y `aguanteDe(actor)` en `aguante.ts`.
- **AGN-2**: `golpear` gasta `GASTO_POR_ATAQUE` + el peso del arma (o 0 sin arma); un disparo, `GASTO_POR_DISPARO` (1); una esquiva lograda del defensor, `GASTO_POR_ESQUIVA` (1); un paso por un terreno que se nada, `GASTO_POR_PASO_NADANDO` (2). Todo pasa por `multiplicadorDeGasto(actor)` (el estorbo y la carga).
- **AGN-3**: La recuperación corre con el reloj, como la regeneración (`regenerar`): `recuperacionDeAguante` por segundo de juego, salvo en el turno en que se gastó (`actor.gastoAguanteEn`, el turno, no se guarda). Los dormidos de la simulación por cercanía se ponen al día con su aguante lleno.
- **AGN-4**: Los efectos `winded` (por debajo de `UMBRAL_AGITADO`, 25 %: −3 `punteria`, −3 `esquiva`) y `spent` (en 0: −6 y `velocidad` −33) se aplican y se quitan solos al cambiar el aguante, sin duración ni aviso repetido.
- **AGN-5**: Guardar y cargar conserva el aguante.

### Criterios de aceptación

- Atacar con la espada corta (1 kg) gasta 3 de aguante; con el hacha (2 kg), 4.
- Diez ataques seguidos dejan al jugador agitado; dos turnos sin gastar le devuelven `recuperacionDeAguante` × el tiempo.
- Con aguante en 0, la chance de acertar baja 30 puntos (6 × 5 %).
- Guardar y cargar con 12 de aguante lo conserva.

---

## 3. Estorbo

Archivos: `src/datos/esquemas/componentes.ts`, `src/datos/items.json`, `src/entidades/stats/derivados.ts`, `src/entidades/aguante.ts`, `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/components/VentanaEquipo.tsx`.

### Requisitos

- **ESB-1**: `armaduraComp.estorbo` (entero, 0 a 10, opcional; por defecto 0). Valores iniciales de las decisiones.
- **ESB-2**: Stat derivado `estorbo`: la suma de lo puesto. Modificadores derivados: −1 `esquiva`, −2 `sigilo` y −2 `lanzarHechizos` por punto, con fuente `estorbo`, que la explicación del stat muestra (`Dodge 8: base 10, -2 (encumbrance)`).
- **ESB-3**: `multiplicadorDeGasto` suma 5 % por punto de estorbo.
- **ESB-4**: La descripción de una armadura y la comparación de la ventana de equipo muestran el estorbo (`Encumbrance 4`).

### Criterios de aceptación

- Con la cota de malla puesta, la esquiva baja 4 y el sigilo 8; quitársela los devuelve.
- Atacar con estorbo 4 gasta 20 % más de aguante.

---

## 4. Carga graduada

Archivos: `src/entidades/inventario.ts`, `src/entidades/stats/derivados.ts`, `src/entidades/acciones/Recoger.ts`, `src/entidades/contenedores.ts`, `src/entidades/comercio.ts`, `src/vistas/gamescreen/controllers/controlInventario.ts`.

### Requisitos

- **CRG-1**: `nivelDeCarga(actor)`: `'liviana'`, `'cargado'`, `'muyCargado'`, `'sobrecargado'` según los umbrales de las decisiones (`UMBRALES_DE_CARGA`). Cada nivel aplica sus modificadores a `velocidad` (fuente `carga`) y a `multiplicadorDeGasto`.
- **CRG-2**: `puedeCargar` y `cantidadQuePuedeCargar` aceptan hasta `CARGA_MAXIMA` (1,5) × `pesoMaximo`; el motivo dice el nuevo límite (`You can't carry that much: 46/45 kg.`).
- **CRG-3**: La primera vez que una acción del jugador lo dejaría por encima del 100 %, la interfaz pide confirmación (`You'll be overloaded: 34/30 kg. Pick it up anyway?`). Las mochilas, la montura y el desmontar usan el 100 % como hasta ahora (no se puede desmontar si se quedaría sobrecargado).
- **CRG-4**: La IA no levanta lo que la dejaría por encima del 100 %.

### Criterios de aceptación

- Con 20 kg sobre un máximo de 30, el jugador tiene −10 de velocidad; con 32 kg, −50, y no puede correr.
- Recoger algo que lo dejaría en 46/30 kg no se puede; en 40/30 kg, se puede con confirmación.

---

## 5. Correr

Archivos: `src/entidades/correr.ts` (nuevo), `src/entidades/acciones/Avanzar.ts`, `src/entidades/sigilo.ts`, `src/entidades/acciones/Montar.ts`, `src/entidades/AI-states/HuirAI.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **CORR-1**: `corre(actor)`, `motivoParaNoCorrer(actor)` (`You can't run while sneaking.` no aplica: prender uno apaga el otro; `You can't run while riding.`, `You're carrying too much to run.`, `It's too dark to run.`, `You're out of breath.`) y `cambiarCorrer(actor, corriendo)`. Estado `actor.corriendo` (se guarda).
- **CORR-2**: `Avanzar` de un actor que corre multiplica el costo por `COSTO_CORRIENDO` (0,5), gasta `GASTO_POR_PASO_CORRIENDO` y hace un ruido leve de `RUIDO_AL_CORRER` (6). Con el aguante en 0 deja de correr y emite `correr` (`corre: false`, `motivo: 'aguante'`).
- **CORR-3**: Prender correr apaga andar sigiloso y al revés; montar apaga correr.
- **CORR-4**: `HuirAI` corre mientras el actor tenga más de `UMBRAL_AGITADO` de aguante (los NPC no tienen el modo: corren por paso).
- **CORR-5**: Las actividades que mueven (el camino del clic, el viaje) respetan el modo: viajar corriendo gasta aguante y se detiene sola, sin correr, al agotarse.

### Criterios de aceptación

- Corriendo, un paso por pasto cuesta 0,5 y gasta 3 de aguante; sigiloso no se corre.
- Corriendo, el jugador se separa de un goblin (velocidad 100) hasta que se queda sin aliento.
- Guardar y cargar corriendo sigue corriendo.

---

## 6. Interfaz

Archivos: `src/vistas/gamescreen/utils/sincronizarSidebar.ts`, `src/vistas/gamescreen/components/SideBarVC.tsx`, `src/vistas/gamescreen/controllers/comandos.ts`, `src/vistas/gamescreen/controllers/teclas.ts`, `src/vistas/gamescreen/components/VentanaPersonaje.tsx`, `src/vistas/gamescreen/utils/consejos.ts`, `src/store/store.ts`.

### Requisitos

- **AGNI-1**: El sidebar muestra `Stamina 34/50` (con `Winded` o `Spent` en texto cuando corresponde) y la carga con su nivel (`Load 24/30 kg (burdened)`), con el `title` que explica la penalidad.
- **AGNI-2**: El comando `Run` (`R` por defecto, reasignable) prende y apaga correr; un botón en la barra de acciones con su estado (`Run: on`); el motivo en la consola si no se puede.
- **AGNI-3**: La pantalla del personaje muestra la velocidad, el aguante, el estorbo y la carga con su explicación.
- **AGNI-4**: Consejos de primera vez: el primer `winded` (`Tip: Fighting tires you. Step back and catch your breath before you're spent.`) y la primera vez cargado.

### Criterios de aceptación

- El sidebar muestra el aguante y cambia a `Winded` al bajar del 25 %.
- El botón `Run` prende correr; con el jugador sigiloso, lo apaga.

### Fuera de alcance

Saltar, trepar y escalar; el cansancio de las necesidades por correr (se queda en el aguante); que el estorbo dependa de la ranura (las piernas pesan en la velocidad); monturas que se cansan; tirar de un carro corriendo; que la IA administre su aguante (51).

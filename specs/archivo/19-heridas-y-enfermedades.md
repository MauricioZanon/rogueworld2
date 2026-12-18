# Especificación: heridas, curación y enfermedades

Punto 19 de la hoja de ruta (`hoja-de-ruta.md`). Hasta ahora un golpe solo quitaba vida, y la vida volvía con el tiempo. Con esto, un golpe con filo o una mordida puede **abrir una herida que sangra**; la herida que no se limpia **se infecta** y la infección sin tratar termina en una **septicemia** que mata. La comida **se pudre** y comerla podrida **intoxica**, y la mordida de un zombi contagia una **fiebre**. Cada estado dice con qué se trata, y hay con qué: **vendas**, **milenrama** (una hierba que se recolecta) y el antídoto.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: efectos que evolucionan, ataques que hieren, comida perecedera | Hecho | — |
| 2 | Heridas en combate | Hecho | 1 |
| 3 | Comida que se pudre | Hecho | 1 |
| 4 | Interfaz y contenido | Hecho | 2, 3 |

### Decisiones de diseño (diciembre 2026)

- **Todo es un efecto** (los de `efectos.json`, spec `archivo/04-efectos-temporales.md`): sangrar, tener una herida abierta, una infección, una septicemia, una intoxicación o una fiebre. No hay un sistema de heridas por parte del cuerpo (CDDA): un actor tiene o no tiene cada estado. Se tratan con lo que ya existe: un consumible con `quitaEfectos` (la venda quita el sangrado).
- **Un efecto puede empeorar solo**: un efecto con duración y `alVencer` se convierte, al vencer sin que nadie lo quite, en otro efecto. La herida abierta dura 1 h y, si no se limpió, se vuelve una infección; la infección dura 12 h y se vuelve una septicemia. Es determinista (sin `RNG`), así que la puesta al día de un actor dormido sigue sin azar, y el tiempo que muestra el sidebar es justo el que falta para que empeore. No agrega estado para guardar: es el `restante` del efecto.
- **Un golpe hiere con una chance**: un ataque (el de un arma, un disparo, un item arrojado o el ataque natural de un actor) puede tener `alGolpear`: entradas con una chance (en %) y los efectos que aplica. Se tira una vez por entrada cuando el golpe acierta, hace daño (después de la armadura) y no mata; un crítico las aplica todas sin tirar. Las armas con filo y las flechas abren una herida que sangra (`sangrado` y `herida` juntos), los colmillos y las garras de los animales también, y la mordida del zombi contagia la fiebre de tumba. Los garrotes, los puños y las piedras no hieren.
- **El sangrado se corta solo, la herida no**: sangrar quita 1 de vida cada 20 s durante 3 min (9 de vida: casi un goblin entero, la quinta parte del jugador); la venda lo corta. La herida queda aunque se corte el sangrado: hay que limpiarla con milenrama en la hora siguiente, o se infecta. Así una pelea con cortes deja dos tareas, una urgente (vendarse) y una con plazo (limpiar), y el sidebar muestra las dos con su tiempo.
- **Las enfermedades bajan stats, no quitan vida de a poco**: la infección (−2 `CON`), la fiebre de tumba (−2 `STR` y `CON`, −1 `WIS`, 1 día) y la intoxicación (−2 `STR` y `DEX`, −1 `CON`, 2 h) debilitan, y como `CON` baja la vida máxima, también la vida. Solo el sangrado, la septicemia (−4 `CON` y 1 de vida cada 2 min) y el fuego quitan vida periódicamente: un daño periódico interrumpe las actividades, y no tendría sentido no poder dormir por una intoxicación.
- **No se descansa sangrando**: descansar y dormir no se pueden empezar ni retomar con un efecto que quita vida periódicamente (`You can't rest while you're bleeding.`), porque el primer pulso los cortaría. Comer o recolectar sí (se pausan con el daño, como ahora).
- **Cada estado dice con qué se trata**, sin escribirlo a mano: los tratamientos de un efecto son los items de los datos que lo quitan (`quitaEfectos`), así que la descripción, el sidebar y la consola dicen `Treat it with a bandage.` y nunca se contradicen con los datos. Lo que empeora dice en qué y cuándo (`It will become infected in 52 min.`).
- **La comida se pudre con el reloj**: un item con `perecedero` (segundos) guarda cuándo se pudre (`vence`, en ms del reloj de la partida: estado de la instancia, se guarda). Estar podrido se deduce comparando con el reloj: no hay que avanzar nada, y la comida de un chunk lejano se pudre igual. Las pilas juntan su `vence` con el promedio pesado por la cantidad (agregar comida fresca a una pila no la pudre de golpe ni la vuelve fresca), y una pila podrida no se junta con una fresca. Lo que sale de carnear un cadáver se pudre cuando se pudría el cadáver: un cadáver viejo da carne podrida.
- **Comer podrido intoxica**: un item podrido hace lo de siempre y además aplica `intoxicacion`. La interfaz lo dice en el nombre (`bread (rotten)`), en la descripción y pide confirmación antes de comerlo (es uno de los ejemplos del principio de controles accesibles). La IA no come, así que no hace falta que lo evite.
- **Las enfermedades de zonas** (el pantano) esperan a los biomas (29): el mecanismo es el mismo (un efecto que aplica el terreno), pero no hay zonas todavía.
- **Guardar y cargar conserva** los efectos con su tiempo (ya se guardaban), el `vence` de cada item perecedero (en un inventario, en el equipo o en el piso) y, por lo tanto, si está podrido.

### Por qué este orden

1. **Los datos**: lo que necesitan los otros tres puntos, validado al cargar.
2. **Heridas en combate**: que un golpe hiera y que la herida empeore sola.
3. **La comida que se pudre**: el estado de los items, las pilas, el guardado y la intoxicación.
4. **La interfaz y el contenido**: que cada estado diga qué es y con qué se trata, y que haya con qué tratarlo.

---

## 1. Datos: efectos que evolucionan, ataques que hieren, comida perecedera

Archivos: `src/datos/esquemas/efectos.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarEfectos.ts`, `src/datos/cargarDefiniciones.ts`.

### Requisitos

- **HERD-1**: Un efecto acepta `alVencer` (el id de otro efecto). Pide `duracion` (`alVencer pide duracion: un efecto permanente no vence`) y el efecto tiene que existir. Los errores nombran archivo, id y campo (`efectos.json: herida: alVencer: no existe el efecto: ...`).
- **HERD-2**: `alGolpear` (un array de `{ chance, efectos }`: `chance` en % de 1 a 100, `efectos` ids de `efectos.json`, al menos uno) en `armaComp` (el golpe cuerpo a cuerpo), en `armaComp.disparo` (el disparo), en `arrojadizoComp` (arrojado) y en `combateComp` (el ataque natural). Los ids se validan al cargar.
- **HERD-3**: Un item acepta `perecedero` (segundos de juego > 0 hasta que se pudre). Un item con `perecedero` no puede ser una luz.
- **HERD-4**: Lo que se usa al pudrirse es el efecto `intoxicacion` (`IDS_EFECTOS.intoxicacion`, con un test que verifica que existe).

### Criterios de aceptación

- Un efecto con `alVencer` sin `duracion`, o con un `alVencer` que no existe, no carga y el error nombra archivo, id y campo.
- Un arma con `alGolpear: [{ chance: 0, efectos: ['sangrado'] }]`, con `efectos: []` o con un efecto que no existe no carga.
- `efectos.json` carga con `sangrado`, `herida`, `infeccion`, `septicemia`, `intoxicacion` y `fiebre_de_tumba`; `herida` vence en `infeccion` e `infeccion` en `septicemia`.

---

## 2. Heridas en combate

Archivos: `src/entidades/combate.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/efectos/Efectos.ts`, `src/entidades/actividades/descansar.ts`, `src/entidades/actividades/dormir.ts`.

### Requisitos

- **HERC-1**: `Ataque` lleva el `alGolpear` de lo que ataca: el arma de la mano principal (o, sin arma, el `combateComp` del actor), el disparo del arma o el item arrojado. Un item arrojado sin `alGolpear` no hiere.
- **HERC-2**: `resolverAtaque` devuelve además `efectos` (los ids que aplica el golpe, sin repetir): si acierta y hace daño (> 0 después de la armadura), por cada entrada de `alGolpear`, en orden, tira `dados.herida()` (de 0 a 1, del `RNG`) y aplica sus efectos si es menor que `chance / 100`; con un crítico, los de todas sin tirar. Sin `alGolpear`, sin acertar o sin daño no consume números. `Dados.herida` es opcional en los tests (sin él, nunca hiere): `dadosFijos({ herida })`.
- **HERC-3**: `golpear` aplica los `efectos` del resultado al objetivo si sobrevive (`Efectos.aplicar`, que avisa con `efectoAplicado`), después de emitir `ataque` (que los lleva en `efectos`).
- **HERC-4**: Al vencer un efecto con `alVencer` (no al quitarlo), `Efectos.avanzar` le aplica el siguiente y emite `efectoEvoluciono` (`actor`, `efecto`: el que venció, `siguiente`: el nuevo); `efectoTerminado` no se emite. El tiempo que sobra del avance cuenta para el nuevo (un actor que se pone al día después de 2 h pasa de la herida a la infección y la infección ya lleva 1 h).
- **HERC-5**: Descansar y dormir no se pueden empezar ni retomar con un efecto activo que quita vida periódicamente (`motivoPorLosEfectos` en `actividades/descansar.ts`) (`You can't rest while you're bleeding.`, con el nombre del efecto).
- **HERC-6**: Los efectos que aplica un golpe son perjudiciales: la IA que `necesitaCura` usa lo que lleva para quitarlos (`valorCurativo` ya cuenta los efectos perjudiciales que quita).

### Criterios de aceptación

- Un golpe con la daga y `herida: 0` deja al goblin con `sangrado` y `herida`, y `ataque` los lleva; con `herida: 0.99`, no.
- Un golpe crítico con la daga hiere sin tirar; un golpe absorbido entero por la armadura, un fallo o un golpe con el garrote no hieren y no consumen números del `RNG`.
- Un golpe que mata no aplica efectos.
- Sangrar 3 min quita 9 de vida y después termina; vendarse lo quita.
- Con la herida 1 h sin tratar, el actor tiene `infeccion` (−2 `CON`) y no `herida`, y se emitió `efectoEvoluciono` y no `efectoTerminado`; 12 h después, `septicemia`. Con la milenrama, la herida se quita y no evoluciona.
- Un actor con una herida al que le pasan 2 h de una vez (como al ponerse al día al despertar) tiene la infección con 11 h restantes.
- Descansar sangrando no se puede (`You can't rest while you're bleeding.`); con la herida sin sangrado, sí.
- La mordida de un zombi con `herida: 0` contagia `fiebre_de_tumba`.
- Guardar y cargar conserva la herida con su tiempo, y vence en la infección a la misma hora que sin guardar.

---

## 3. Comida que se pudre

Archivos: `src/entidades/Item.ts`, `src/entidades/serializacion.ts`, `src/utils/partida/guardado.ts`, `src/entidades/acciones/Usar.ts`, `src/entidades/recoleccion.ts`.

### Requisitos

- **POD-1**: Un item con `perecedero` tiene `vence` (ms del reloj: `Tiempo.obtenerTranscurrido()` al crearlo más `perecedero × 1000`). `podrido` es si el reloj llegó a `vence`; sin `perecedero`, nunca. `restanteParaPudrirse` es lo que falta (0 si está podrido).
- **POD-2**: Pilas: `apilaCon` también pide que las dos estén podridas o las dos no; `juntar` deja el promedio de los `vence` pesado por la cantidad (redondeado); `separar` copia el `vence`.
- **POD-3**: `serializarItem` guarda `vence` de los perecederos y `deserializarItem` lo restaura (sin el campo, el de un item nuevo). Vale para el inventario, el equipo y los tiles.
- **POD-4**: Consumir un item podrido hace lo de siempre y además aplica `intoxicacion` al objetivo. `motivoParaNoUsar` no cambia: comer podrido es una decisión del jugador.
- **POD-5**: Lo que da carnear un cadáver perecedero (`parte: 'item'`) se pudre, si es perecedero, a la vez que el cadáver, o antes si el producto se pudre antes (el menor de los dos `vence`).
- **POD-6**: `usar` (el evento) lleva `podrido` si la unidad estaba podrida.

### Criterios de aceptación

- Un pan nuevo no está podrido; después de su `perecedero`, sí, y `restanteParaPudrirse` es 0.
- Juntar 1 baya a punto de pudrirse con 3 frescas deja una pila de 4 con el promedio; una baya podrida no se junta con una fresca, ni en el tile ni en el inventario; separar 2 de una pila conserva su `vence`.
- Comer carne podrida aplica `intoxicacion` y alivia el hambre; la fresca no intoxica. El antídoto quita la intoxicación.
- Carnear un ciervo muerto hace más de un día da carne podrida; uno recién muerto, carne fresca que se pudre cuando se pudría el cadáver (el cuero y el hueso no se pudren).
- Guardar y cargar conserva el `vence` de un pan en el inventario y de una baya en el piso, y se pudren a la misma hora.

---

## 4. Interfaz y contenido

Archivos: `src/vistas/gamescreen/utils/describirEfecto.ts`, `mensajesDeEfectos.ts`, `mensajesDeCombate.ts`, `describirItem.ts`, `controllers/controlInventario.ts`, `components/CapaDeVentanas.tsx`, `src/store/store.ts`, los JSON de datos, `ChunkFactory`, `WorldBuilder`, `DungeonFactory`.

### Requisitos

- **HERI-1**: `tratamientosDe(idEfecto)` (en la lógica, sin dependencias de la vista) devuelve los nombres de los items que lo quitan (`quitaEfectos`), en el orden de los datos. `comoSeTrata(idEfecto)` arma la frase: `Treat it with a bandage.`, `Treat it with a sprig of yarrow or an antidote.` (con el artículo, `conArticulo`); sin tratamiento, nada.
- **HERI-2**: El `title` de un efecto en el sidebar es su descripción, más cómo se trata y, si tiene `alVencer`, en qué se convierte y cuándo (`It will become infected in 52 min.`).
- **HERI-3**: La consola avisa al jugador cuando le aplican un efecto perjudicial con su tratamiento (`You are affected by: bleeding. Treat it with a bandage.`: el aviso de siempre, con el tratamiento) y cuando uno evoluciona (`You are now infected. Treat it with a sprig of yarrow.`), sin avisar que el anterior terminó.
- **HERI-4**: Los mensajes de combate que ve el jugador dicen los efectos del golpe en otro actor (`You hit the goblin: 3 damage. The goblin is bleeding and wounded.`); los del jugador los dice `mensajesDeEfectos`.
- **HERI-5**: El nombre de un item podrido dice `(rotten)` (`bread (rotten)`, `3 berries (rotten)`). `describirItem` de un perecedero dice cuánto falta (`It will go bad in about 3 days.`) o que está podrido (`It's rotten: eating it will make you sick.`); lo que quita un tratamiento ya lo dice su línea `Removes:` (`Removes: bleeding.`).
- **HERI-6**: Comer o beber un item podrido desde el inventario (o con `E`/`a`) pide confirmación (`The bread is rotten. Eat it anyway?`, una `ventana` del store: `comerPodrido`); Sí lo come como siempre, No no hace nada.
- **HERI-7**: Contenido:
  - efectos: `sangrado` (`bleeding`, 1 de vida cada 20 s, 3 min), `herida` (`wounded`, 1 h, vence en `infeccion`), `infeccion` (`infected`, −2 `CON`, 12 h, vence en `septicemia`), `septicemia` (`septic`, −4 `CON` y 1 de vida cada 2 min, permanente), `intoxicacion` (`sick`, −2 `STR` y `DEX`, −1 `CON`, 2 h), `fiebre_de_tumba` (`feverish`, −2 `STR` y `CON`, −1 `WIS`, 1 día); todos perjudiciales;
  - items: la venda (`venda`, `bandage`, apilable, usar, quita `sangrado`) y la milenrama (`milenrama`, `sprig of yarrow`, apilable, comer en un turno, quita `herida`, `infeccion`, `septicemia` y `fiebre_de_tumba`); el antídoto quita también `intoxicacion`;
  - la feature `planta_milenrama` (`yarrow plant`), en el pasto (1 % de los tiles, `RECURSOS_NATURALES`), que se recolecta sin herramienta en 10 s y da 1 a 3 milenramas;
  - `alGolpear`: la daga, las espadas, el hacha y la lanza (golpe y arrojada), el arco (disparo); el lobo, el oso y el jabalí (heridas); el zombi (`fiebre_de_tumba`, 25 %);
  - perecederos: la carne cruda (1 día), la baya (3 días), el pan (5 días), la milenrama (5 días) y los cadáveres (1 día);
  - el jugador empieza con 3 vendas; el chamán goblin lleva 2; el dungeon tiene vendas y milenrama entre sus items.

### Criterios de aceptación

- El `title` de `bleeding` en el sidebar dice `Treat it with a bandage.`; el de `wounded`, `It will become infected in 1 h.`
- Recibir una herida deja en la consola `You are affected by: bleeding. Treat it with a bandage.`; que se infecte, `You are now infected. Treat it with a sprig of yarrow.`
- Herir a un goblin que se ve deja `The goblin is bleeding and wounded.` después del mensaje del golpe.
- El inventario muestra `bread (rotten)`; comerlo pide confirmación y con No el pan sigue ahí; con Sí, empieza a comerlo; el pan fresco no pide confirmación.
- `describirItem` de la venda dice `Removes: bleeding.`; el del pan, `It will go bad in about 5 days.`
- El claro inicial tiene una planta de milenrama, y recolectarla da milenrama.

### Fuera de alcance

Heridas por parte del cuerpo y fracturas; cauterizar, coser y entablillar; que las vendas y las hierbas se hagan (crafteo, 21) o se cocinen (21); conservar la comida (sal, ahumar, frío: 21 y 31); enfermedades de zonas (29) y contagio entre actores; que la IA coma o evite lo podrido; que los cadáveres desaparezcan o atraigan carroñeros; la velocidad de pudrirse según la temperatura (31); los rasgos y razas resistentes a enfermedades (26, 27).

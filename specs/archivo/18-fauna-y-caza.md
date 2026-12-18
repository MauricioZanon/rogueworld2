# Especificación: fauna y caza

Punto 18 de la hoja de ruta (`hoja-de-ruta.md`). Hasta ahora la superficie estaba vacía: los únicos actores eran los goblins de la cueva y los no muertos del cementerio, todos bajo tierra o encerrados. Con esto, la superficie tiene **animales**: presas que huyen (el conejo, el ciervo), un animal que se defiende si lo atacan (el jabalí) y depredadores que cazan al jugador (el lobo, en manada, y el oso). Los actores dejan un **cadáver** al morir, y el de un animal se **carnea** con algo que corte para sacar carne, cuero y hueso: es lo que después cocina y transforma el crafteo (21).

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: animales y cadáveres | Hecho | — |
| 2 | Cadáveres y carnear | Hecho | 1 |
| 3 | Cazar: atacar animales y provocarlos | Hecho | 1 |
| 4 | La IA de los animales | Hecho | 3 |
| 5 | La fauna en el mundo | Hecho | 4 |
| 6 | Interfaz | Hecho | 2, 3 |

### Decisiones de diseño (diciembre 2026)

- **Dos facciones**: `fauna` (neutral con todos: el conejo, el ciervo, el jabalí) y `depredadores` (hostil con todos salvo con la fauna: el lobo, el oso). Los depredadores no cazan a las presas todavía: si se cazaran entre ellos, el jugador encontraría el campo vacío y no ganaría nada.
- **Un animal neutral se puede atacar**: la regla "no se puede atacar a un neutral" (pensada para los aldeanos, 32) tiene una excepción, el flag `ANIMAL`. Atacarlo (acierte o no, de cerca o de lejos) lo **provoca**: desde ese momento él y su agresor son enemigos, aunque sus facciones no lo sean. Así el ciervo herido huye del cazador y el jabalí lo ataca, y un animal tranquilo no interrumpe las actividades del jugador ni corta sus caminos (solo lo hacen los enemigos).
- **La provocación es del animal, no de su facción**: los demás ciervos no se enteran (huyen por su cuenta, ver abajo). Se olvida al volver a `idle` (cuando dejó de ver a su agresor y terminó de buscarlo o de huir): un jabalí que perdió al jugador lo deja tranquilo la próxima vez. Mientras dura, es estado del actor y se guarda.
- **Las presas son asustadizas**: un animal con `aiComp.distanciaDeHuida` huye de cualquier actor que ve a esa distancia o menos y que no es su aliado, sea o no su enemigo. Por eso cazar pide acercarse sin ser visto (de noche, sin antorcha) o atacar de lejos (un arco, una honda, piedras): el ciervo huye a 6 tiles, más lejos de lo que se arroja una piedra; el conejo, a 4.
- **Todos tienen la misma velocidad**: un animal que huye no se deja alcanzar, pero tampoco se escapa; la velocidad por especie queda para más adelante (ver Fuera de alcance).
- **El cadáver es un item por especie** (`cadaver_ciervo`, con la plantilla abstracta `cadaver`), que el actor nombra en su definición (`cadaver`). Queda en el tile donde murió, debajo de lo que llevaba (se ve el botín antes que el cuerpo), pesa lo que pesa el animal (al ciervo no se lo lleva nadie) y no se pudre todavía.
- **Carnear es recolectar** el cadáver: un item puede tener `recoleccion` (como un terreno o una feature), con la herramienta, el tiempo y lo que da; al terminar, el item desaparece. Es la misma actividad `recolectar`, con la misma tecla (`G`), el mismo panel, los mismos avisos y la misma skill (`recoleccion`): el menú dice `Butcher the deer corpse`. Un tile ofrece un solo recurso: primero el item de más arriba que tenga uno, después la feature y después el terreno.
- **Los cadáveres de los goblins y los zombis** también quedan (`goblin corpse`), pero no se carnean. Los esqueletos no dejan cadáver (dejan su hueso, como ahora) y el jugador tampoco (la partida termina).
- **La fauna aparece por chunk** de la superficie, la primera vez que el chunk entra en la zona activa (la de la simulación por cercanía): qué especie, cuántos y dónde salen de un número por chunk (`getAleatorioDePosicion` con un canal propio), así que no consumen el `RNG` y no dependen de cuándo se pobló. Qué chunks ya se poblaron es estado de la partida y se guarda: cargar no vuelve a poblarlos. No vuelven a aparecer animales en un chunk ya poblado (la reproducción y las estaciones, 31).
- **Lejos del inicio, más peligro**: el chunk del jugador no tiene animales, y los depredadores solo aparecen a 3 chunks o más del inicio (fuera de la zona activa del principio: nunca aparecen en pantalla).
- **Guardar y cargar conserva** los animales (como cualquier actor), los provocados, los cadáveres (son items de los chunks), la carneada en curso o pausada y qué chunks ya tienen su fauna.

### Por qué este orden

1. **Los datos**: el flag, las facciones, los animales, los cadáveres y lo que dan.
2. **Cadáveres y carnear**: lo que queda al morir y cómo se aprovecha.
3. **Cazar**: poder atacar a un animal neutral y que reaccione.
4. **La IA**: deambular, huir de lo que asusta, pelear o huir al ser atacado.
5. **La fauna en el mundo**: dónde y cuándo aparece, y su guardado.
6. **La interfaz**: lo que se ve y se dice.

---

## 1. Datos: animales y cadáveres

### Problema

Archivos: `src/types/types.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/datos/actores.json`, `src/datos/items.json`, `src/datos/facciones.json`, `src/entidades/Item.ts`, `src/entidades/Actor.ts`.

### Requisitos

- **FAUD-1**: El flag `ANIMAL`. Las facciones `fauna` (`animals`, actitud por defecto neutral) y `depredadores` (`predators`, hostil por defecto y neutral con `fauna`).
- **FAUD-2**: Un actor puede tener `cadaver`: el id de un item (validado al cargar: tiene que existir y no ser apilable).
- **FAUD-3**: Un item puede tener `recoleccion` (el esquema de los recursos, RECD-2), sin `queda` (desaparece al recolectarlo) y sin ser apilable. Al cargar se valida lo que da como en los terrenos y las features.
- **FAUD-4**: `aiComp.distanciaDeHuida` (opcional, entero ≥ 1): a cuántos tiles huye de quien no es su aliado.
- **FAUD-5**: Contenido. La plantilla abstracta `animal` (`ANIMAL`, facción `fauna`, IA `deambular` / `huir` / `searching`). Los animales, con su cadáver:
  - `conejo` (`rabbit`): muy débil (5 de vida), huye a 4 tiles.
  - `ciervo` (`deer`): huye a 6 tiles; acorralado, patea.
  - `jabali` (`boar`): no huye; atacado, pelea (`meleeCombat`) hasta morir.
  - `lobo` (`wolf`): `depredadores`, `meleeCombat`, avisa a la manada (`radioDeAviso`) y huye con poca vida; ve bien de noche.
  - `oso` (`bear`): `depredadores`, `meleeCombat`, mucho más fuerte que el jugador sin equipo.
- **FAUD-6**: Los items `cadaver` (plantilla abstracta: `%`, no apilable), `cadaver_conejo` (2 kg), `cadaver_ciervo` (60 kg), `cadaver_jabali` (70 kg), `cadaver_lobo` (35 kg) y `cadaver_oso` (200 kg), que se carnean con `CORTAR` 1 (de 5 minutos el conejo a 1 hora el oso) y dan `carne_cruda` (`chunk of raw meat`, apilable, se come: alivia el hambre, menos que el pan), `cuero` (`hide`, apilable) y `hueso` (que pasa a ser apilable: `bones`); y `cadaver_goblin` y `cadaver_zombi`, que no se carnean. El goblin (y por herencia el arquero y el chamán) y el zombi dejan el suyo.

### Criterios de aceptación

- Los cinco animales y los cadáveres cargan; los animales tienen `ANIMAL` y su facción.
- Un actor con un `cadaver` que no existe o es apilable no carga; un item con `recoleccion.queda`, o apilable con `recoleccion`, tampoco.
- `Facciones.relacion('fauna', 'jugador')` es neutral; `('depredadores', 'jugador')`, hostil; `('depredadores', 'fauna')`, neutral.

---

## 2. Cadáveres y carnear

### Problema

Archivos: `src/entidades/acciones/Morir.ts`, `src/entidades/recoleccion.ts`, `src/entidades/actividades/recolectar.ts`.

### Requisitos

- **CAD-1**: Al morir, un actor con `cadaver` deja ese item en su tile y, encima, lo que llevaba (como ahora).
- **CAD-2**: `recursoDe(tile)` mira primero los items, de arriba hacia abajo: el primero con `recoleccion` es el recurso (`parte: 'item'`, con el item); si no hay, la feature y el terreno, como antes.
- **CAD-3**: Recolectar un item (carnear) sigue las reglas de REC-2 a REC-8 (al lado o encima, la herramienta, la duración, lo que da, la práctica de `recoleccion`, el evento `recolectar`); la actividad recuerda el id de la definición del item (`recurso`) y, al terminar, quita del tile el de más arriba con ese id. Si ya no hay ninguno, se pausa con `The deer corpse is gone.`.

### Criterios de aceptación

- Matar un ciervo deja `cadaver_ciervo` en su tile; matar a un goblin deja su cadáver debajo de su daga y sus monedas; un esqueleto no deja cadáver.
- Con una daga, carnear un ciervo dura lo que dicen los datos; al terminar, el cadáver ya no está, el jugador tiene la carne, el cuero y los huesos que le entran (el resto, en su tile) y practicó `recoleccion`.
- Sin nada que corte, el motivo es `You need something to cut with, like a rusty dagger.`.
- Un cadáver encima de un arbusto de bayas es el recurso del tile; carneado, el recurso es el arbusto.
- Si alguien se lleva el cadáver (o se arroja otro item encima: sigue habiendo un cadáver), la carneada sigue o se pausa según haya un cadáver de esa especie.
- El cadáver de un goblin no es un recurso.
- Guardar y cargar con una carneada pausada y retomarla da lo mismo que no haber guardado.

---

## 3. Cazar: atacar animales y provocarlos

### Problema

Archivos: `src/entidades/Facciones.ts`, `src/entidades/acciones/motivoParaNoAtacar.ts`, `src/entidades/acciones/Bump.ts`, `src/entidades/acciones/golpear.ts`, `src/entidades/componentes/AIComp.ts`, `src/entidades/AI-states/percepcion.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **CAZ-1**: `motivoParaNoAtacar(actor, otro)`: un enemigo se puede atacar; un aliado, no; un neutral, solo si tiene `ANIMAL`.
- **CAZ-2**: Moverse hacia un animal que se puede atacar lo ataca, si quien se mueve es el jugador. Un NPC que camina contra un animal neutral no lo ataca (un goblin que deambula no caza).
- **CAZ-3**: Un actor con IA (no el jugador) al que otro ataca sin ser su enemigo queda provocado por él: guarda el `idInstancia` del agresor en `aiComp.agresores`. `sonEnemigos(a, b)` es verdad si sus facciones son hostiles o si uno provocó al otro.
- **CAZ-4**: Al volver a `idle` (`cambiarEstado`), el actor olvida a sus agresores.
- **CAZ-5**: `serializar` guarda los agresores (si hay) y `deserializar` los restaura.

### Criterios de aceptación

- El jugador puede atacar a un ciervo, no a un aldeano neutral (`It's not your enemy.`); el lobo puede atacar al jugador.
- Un goblin que camina contra un conejo no lo ataca y no gasta el turno; el jugador que camina contra un conejo lo ataca.
- Después de que el jugador ataca a un jabalí (aunque falle), el jabalí y el jugador son enemigos; los demás jabalíes no.
- Un ciervo provocado que deja de ver al jugador y vuelve a `idle` ya no es su enemigo.
- Un animal neutral a la vista no interrumpe la actividad del jugador; uno provocado, sí.
- Guardar y cargar conserva a los agresores.

---

## 4. La IA de los animales

### Problema

Archivos: `src/entidades/AI-states/DeambularAI.ts` (nuevo), `src/entidades/AI-states/HuirAI.ts`, `src/entidades/AI-states/percepcion.ts`, `src/entidades/AI-states/estados.ts`, `src/entidades/AI-states/AIStateFactory.ts`.

### Requisitos

- **FAI-1**: `amenazasALaVista(entidad)`: los enemigos que ve más, con `distanciaDeHuida`, los actores que ve a esa distancia o menos y que no son sus aliados; del más cercano al más lejano.
- **FAI-2**: El estado `deambular`: si ve a un enemigo, entra en combate (`entrarEnCombate`); si no, si ve una amenaza, pasa a `flee`; si no, da un paso al azar uno de cada tres turnos (`CHANCE_DE_DAR_UN_PASO`) y si no, espera.
- **FAI-3**: `HuirAI` huye de las amenazas (no solo de los enemigos): sin amenazas a la vista, vuelve a `idle` (o espera escondido si huye por la vida). Acorralado, ataca solo a un enemigo adyacente.

### Criterios de aceptación

- Un ciervo en `deambular` que ve al jugador a 5 tiles pasa a `flee` y se aleja; a 8 tiles, sigue deambulando.
- Un ciervo huye de un lobo (no es su aliado) aunque el lobo no lo ataque; no huye de otro ciervo.
- Un jabalí en `deambular` no huye del jugador; atacado, lo ataca.
- Un lobo que ve al jugador entra en combate y avisa a los lobos cercanos.
- Un ciervo acorralado contra el jugador sin provocar espera; provocado, patea.
- Balance (sin equipo, como en `balance.test.ts`): el jugador gana el duelo contra un lobo y contra un jabalí al menos el 90 % de las veces, gana menos de la mitad contra tres lobos y pierde contra el oso más de la mitad de las veces.

---

## 5. La fauna en el mundo

### Problema

Archivos: `src/mapa/fauna/Fauna.ts` (nuevo), `src/mapa/registroDeFauna.ts` (nuevo, sin dependencias), `src/mapa/Mapa.ts`, `src/utils/event-manager/eventManager.ts`, `src/mapa/builder/WorldBuilder.ts`, `src/utils/partida/guardado.ts`.

### Requisitos

- **FAUM-1**: `grupoDelChunk(chunk)`: el grupo de animales de un chunk de la superficie, o `null`: con chance `CHANCE_DE_GRUPO` (35 %), una especie de `GRUPOS_DE_FAUNA` (por peso; sin los depredadores a menos de `DISTANCIA_DE_DEPREDADORES`, 3 chunks, del chunk 0,0), una cantidad en su rango y un tile de centro. Sale solo de `getAleatorioDePosicion` con `CANAL_DE_FAUNA`: no consume el `RNG`. El chunk 0,0 y los del subsuelo no tienen.
- **FAUM-2**: `poblar(chunks)`: a cada chunk de la superficie que todavía no se pobló (`RegistroDeFauna`) le pone su grupo (cada animal en el tile libre más cercano al centro que no quema) y lo marca como poblado.
- **FAUM-3**: El `EventManager` llama al poblador (`usarPoblador`; `reiniciar` lo quita) con los chunks de la zona activa cada vez que la actualiza. `crearMundoInicial` (con jugador) y `restaurarPartida` lo ponen.
- **FAUM-4**: El guardado tiene `fauna` (los chunks poblados), si hay alguno; restaurar los marca antes de armar la cola. `Mapa.reiniciar` vacía el registro.

### Criterios de aceptación

- Con una semilla fija, `grupoDelChunk` da lo mismo cuando se lo llame, no consume números del `RNG`, y sobre muchos chunks reparte especies cerca de los pesos; nunca da depredadores cerca del inicio.
- Después de `crearMundoInicial`, hay animales en la superficie, ninguno en el chunk del jugador ni depredadores; están en la cola (cerca) y en tiles libres.
- Cuando el jugador camina hasta otro chunk, los chunks que entran en la zona activa se pueblan; volver a un chunk poblado no agrega animales.
- Guardar y cargar no duplica animales y, al seguir jugando, da lo mismo que no haber guardado.

---

## 6. Interfaz

### Problema

Archivos: `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/mensajesDeRecoleccion.ts` (sin cambios: carnear usa el texto de los datos).

### Requisitos

- **FAUI-1**: La descripción de un actor que no es enemigo del jugador (un animal tranquilo) dice `Not hostile`.
- **FAUI-2**: El menú contextual de un tile con un cadáver que se carnea ofrece `Butcher the deer corpse` (`G`) o su motivo; el de un animal al lado, `Attack the deer`.
- **FAUI-3**: Terminar de carnear avisa en la consola: `You butcher the deer corpse: 7 chunks of raw meat, 2 hides and 4 bones.`.

### Criterios de aceptación

- `describirTile` de un ciervo tranquilo incluye `Not hostile`; de uno provocado o de un lobo, no.
- El menú contextual de un ciervo muerto al lado ofrece `Butcher the deer corpse`.
- La consola dice `You butcher the deer corpse: …` al terminar.

### Fuera de alcance

Velocidad por especie (que el ciervo corra más que el jugador); que los depredadores cacen a las presas y coman cadáveres; que los cadáveres y la carne se pudran y la comida en mal estado (19); cocinar (21); carnear un cadáver del inventario; fauna del subsuelo (ratas, murciélagos) y por bioma (29); que los animales se reproduzcan o vuelvan a aparecer; rastros y huellas; domesticar; que los animales beban, coman o duerman.

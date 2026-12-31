# Especificación: domar y criar

Punto 68 de la hoja de ruta (`hoja-de-ruta.md`), de la fase 12, «compañía». Hoy un animal es carne que camina o una montura que se compra. La base, además, solo guarda cosas: una vez cosechado y ahumado, no hay nada vivo que cuidar ni que dé algo mañana.

Con esto:

- Un animal **toma confianza** con comida y paciencia, hasta quedar manso.
- Un **corral** da leche, huevos, lana y crías.
- El ganado come: en invierno hace falta **forraje** guardado.
- Un **lobezno** criado desde cachorro termina siendo un compañero.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Los animales nuevos y la confianza | Pendiente | — |
| 2 | El corral, el comedero y el forraje | Pendiente | 1 |
| 3 | Lo que dan y las crías | Pendiente | 2 |
| 4 | El lobezno | Pendiente | 1 |
| 5 | Interfaz y balance | Pendiente | 1 a 4 |

Depende de los seguidores (66: el vínculo, llevar un animal y el sabueso), de la fauna (18), de la renovación del mundo (53), de la agricultura (55) y del refugio (56).

### Decisiones de diseño (diciembre 2026)

- **Manso no es mascota**: el ganado no pelea ni recibe órdenes. Usa el vínculo de los seguidores (66) con una `clase` nueva, `ganado`, que solo entiende `seguir` (para llevarlo) y `esperar`. No ocupa el cupo de personas ni el de animales: tiene el suyo, `GANADO_QUE_SIGUE` (3).
- **La confianza** es del animal con el jugador, de 0 a 100, y sube con comida: poca cada vez y con horas en el medio. No hay una tirada: lo que cuesta es tiempo y comida, y no espantarlo. La skill `animal_handling` (66) la acelera: cada comida suma un 5 % más por nivel. Amansar uno la practica (`PRACTICA_POR_GANARSE_UN_ANIMAL`).
- **El corral se calcula por fecha**, como las plantas y los lazos: lo que comieron, lo que dieron y las crías se resuelven al volver, día por día. Nada corre mientras el jugador está lejos, y no consume el `RNG` (`CANAL_DE_GANADO`, 20).
- **Los depredadores no atacan el corral.** Un lobo no caza ganado, como hoy no caza ciervos: nada viene a la base (ver Decisiones de la hoja de ruta). El enemigo del corral es el invierno.
- **El ganado no hace innecesaria la caza ni la huerta**: es una tercera fuente, estable y lenta, que cuesta materiales y forraje (punto 5).
- **Machos y hembras no se distinguen**: dos adultos bien alimentados de la misma especie crían.
- **Guardar y cargar conserva** la confianza, el dueño, lo que cada animal tiene para dar, cuándo comió y cuándo nació, y hasta cuándo se calculó cada uno; campos opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **La confianza**: cómo se consigue un animal.
2. **El corral y el forraje**: dónde vive y qué come.
3. **Lo que dan**: para qué sirve.
4. **El lobezno**: la confianza, usada para otra cosa.
5. **La interfaz y el balance**.

---

## 1. Los animales nuevos y la confianza

Archivos: `src/datos/actores.json`, `src/datos/biomas.json`, `src/datos/items.json`, `src/datos/esquemas/componentes.ts`, `src/entidades/domar.ts` (nuevo), `src/entidades/acciones/Alimentar.ts` (nuevo), `src/entidades/acciones/Acciones.ts`, `src/entidades/AI-states/DeambularAI.ts`, `src/entidades/AI-states/percepcion.ts`, `src/entidades/serializacion.ts`, `src/entidades/acciones/Montar.ts`.

### Requisitos

- **DOM-1**: Tres animales de la plantilla `animal`, con su cadáver, que se carnea:

| Animal | Dónde vive | Cómo es |
|---|---|---|
| `goat` | colinas, montañas; el mercader | asustadiza; cuernos de 1 a 4 |
| `sheep` | pradera; el mercader | asustadiza y lenta |
| `hen` | la granja abandonada; el mercader | muy asustadiza; cuerpo `simple` |

- **DOM-2**: Un actor acepta `domable`: `{ come: [ids], confianza, clase }`. `come` son los items que le gustan, `confianza` cuánto suma cada comida y `clase`, `ganado` o `animal` (66). El ciervo, el jabalí y el conejo no son domables.
- **DOM-3**: `actor.confianza` (`{ de, valor, comioEn }`). Se le da de comer de dos formas:
  - **Dejar comida** en el suelo a 6 tiles o menos de un animal tranquilo que la ve: va, la come y suma la mitad. Si el jugador está a la vista y sin sigilo a menos de su `distanciaDeHuida`, no se acerca.
  - **De la mano** (`Acciones.alimentar`, al lado, un turno): suma `confianza` entera. Con menos de `CONFIANZA_PARA_LA_MANO` (30), huye antes.
- **DOM-4**: Solo cuenta una comida cada `HORAS_ENTRE_COMIDAS` (8). Pierde 5 por cada día sin verlo y todo si el jugador le pega. Con la `confianza` de sus datos (`goat` 15, `sheep` 20, `hen` 25), lleva de 2 a 4 días.
- **DOM-5**: Con confianza, la `distanciaDeHuida` ante el jugador baja en proporción, hasta 0 en 100. En 100 queda **manso** (`Eventos.emitir('amansado')`): toma el vínculo de seguidor con su `clase` y la orden `esperar`, no huye más del jugador y pasa a ser suyo.
- **DOM-6**: **Comprado, ya es manso**: `comercio.ganado` (ids) del mercader de la aldea, como `comercio.monturas`: gallina 12, oveja 40 y cabra 45 monedas.
- **DOM-7**: `Lead` y `Leave here` dan las órdenes `seguir` y `esperar` a un manso de al lado. Siguen al paso, sin bajar escaleras, hasta `GANADO_QUE_SIGUE` (3) a la vez. Con un enemigo a la vista, huyen y después vuelven.
- **DOM-8**: `Slaughter` faena a un manso de al lado (una actividad de 1 min, sin pelea) y deja su cadáver. Atacarlo es otra cosa: pide confirmar y espanta a los demás a 6 tiles (−30 de confianza).

### Criterios de aceptación

- Dejarle comida cuatro veces a una cabra y darle de la mano otras cinco, cada 8 horas, la amansa; dárselo todo junto suma una sola vez.
- Una cabra con 50 de confianza deja acercarse a la mitad de la distancia de antes; de un lobo huye igual.
- Llevar 3 ovejas y pedirle a la cuarta que siga dice que no puede.

---

## 2. El corral, el comedero y el forraje

Archivos: `src/datos/terrenos.json`, `src/datos/features.json`, `src/datos/recetas.json`, `src/datos/items.json`, `src/mapa/corrales.ts` (nuevo), `src/mapa/habitaciones.ts`, `src/entidades/acciones/puertas.ts`, `src/entidades/AI-states/DeambularAI.ts`.

### Requisitos

- **COR-1**: `fence` (terreno intransitable que deja ver; 2 ramas y 1 tronco por tramo, se desarma) y su tranquera, `closed_fence_gate` y `open_fence_gate`: una puerta común, `ESTRECHO`. El ganado y los demás animales no las abren ni las saltan. Arde como una pared de madera.
- **COR-2**: `corralDe(tile)`: los tiles transitables conectados, hasta `TAMAÑO_MAXIMO_DEL_CORRAL` (100), rodeados por cercos, muros y puertas cerradas. Mismo mecanismo y caché que `habitacionDe`, sin pedir techo. Un manso adentro de uno cerrado es **de corral** y deambula ahí.
- **COR-3**: `trough` (comedero): una feature contenedor de 30 kg donde se deja la comida. Sirve lo que come alguno de los animales del corral.
- **COR-4**: **Pastar**: de primavera a otoño, un tile de `grass_floor` sin nieve alimenta; hacen falta `PASTO_POR_ANIMAL` (6) por cabra u oveja y 2 por gallina. Lo que falta sale del comedero. El pasto no se gasta.
- **COR-5**: **El forraje**: `bundle_of_hay` se hace en el secadero o al sol (`8 plant_fiber`, 12 h, de a 4 fardos), pesa 1 kg y no se pudre. Una cabra u oveja come uno por día en invierno; una gallina, un `wheat` o la mitad de un nabo.
- **COR-6**: **Sin comer**, un animal deja de dar al día siguiente. A los `DIAS_SIN_COMER` (10) muere y deja su cadáver con la fecha en que murió. Un corral abierto con hambre se vacía: los animales se van, siguen mansos y quedan cerca.
- **COR-7**: Un animal con agua a la vista o nieve no necesita más: no hay sed. El frío no los mata si están bajo techo o el corral tiene `DIAS_SIN_COMER` cubiertos; a la intemperie en invierno comen el doble.

### Criterios de aceptación

- Un corral de 5 × 5 de pasto alimenta 4 ovejas en verano sin comedero; en invierno, con 30 fardos, pasan 7 días (a la intemperie, 3).
- Volver a los 40 días da lo mismo que haberse quedado: la misma comida gastada y los mismos animales vivos.
- Abrir la tranquera con todos comidos no los hace irse.

---

## 3. Lo que dan y las crías

Archivos: `src/datos/actores.json`, `src/datos/items.json`, `src/datos/recetas.json`, `src/entidades/ganado.ts` (nuevo), `src/entidades/acciones/Ordenar.ts` (nuevo), `src/mapa/corrales.ts`, `src/utils/event-manager/eventManager.ts`.

### Requisitos

- **GAN-1**: `produce` en los datos de un actor: `{ da, cada, estaciones?, maximo, herramienta?, usa?, accion }`.

| Animal | Da | Cada | Con qué |
|---|---|---|---|
| `hen` | un `egg` | 1 día, no en invierno | con las manos; quedan en el suelo del corral, 5 como mucho |
| `goat` | un `flask_of_milk` (guarda 2) | 1 día, no en invierno | un `empty_flask` |
| `sheep` | 3 `wool` | 60 días, primavera y verano | `CORTAR` 1 |

- **GAN-2**: `revisarGanado(animal, ahora)`: por cada día desde la última vez, si comió, suma para dar (hasta `maximo`) o para criar. Se llama al despertar el actor, al cargar y cada hora de juego a los activos. `Acciones.sacar(actor, animal)` (`Milk the goat`, 2 min; `Shear the sheep`, 10 min) es una actividad.
- **GAN-3**: **Crías**: por cada pareja de adultos de la misma especie de un corral cerrado, comidos, una cría cada `DIAS_DE_CRIA_DEL_GANADO` (40; la gallina, 20), sin contar el invierno, mientras el corral tenga `LUGAR_POR_ANIMAL` (4 tiles) para uno más. Nace con `nacioEn`: es `young` por 30 días, no da ni cría y se carnea por la mitad.
- **GAN-4**: **Lo que se hace con eso**:
  - `egg`: crudo (30), `fried_egg` (120) y un componente más del guiso.
  - `flask_of_milk`: calma hambre y sed; se pudre en 2 días. `wheel_of_cheese` (4 de leche y 2 de sal, `cooking` 2, 6 h) aguanta 120 días y pesa poco: la mejor comida para viajar.
  - `wool`: 4 dan un `bolt_of_cloth` en el telar, y 6 un `wool_coat` (la ranura del `hide_coat`: más abrigo y menos armadura).
- **GAN-5**: El estiércol no existe. Una feature o un item en el corral no molesta.

### Criterios de aceptación

- Una cabra comida da 5 de leche en 5 días de verano si se la ordeña cada día, y como mucho 2 si se la deja.
- Dos ovejas en primavera tienen una cría a los 40 días; en un corral de 9 tiles, no pasan de 2.
- Una cría que nació hace 10 días no da lana, y a los 30 es adulta.

---

## 4. El lobezno

Archivos: `src/datos/actores.json`, `src/datos/locaciones.json`, `src/mapa/cueva/CuevaFactory.ts`, `src/entidades/domar.ts`, `src/entidades/seguidores.ts`.

### Requisitos

- **LOB-1**: `wolf_pup`: en la guarida de bestias (`beast_den`), uno al fondo en una de cada dos. No pelea ni huye. Se lo puede alzar (`Pick up the pup`: pasa a ser un seguidor de clase `animal`) después de que no queden lobos adultos a la vista.
- **LOB-2**: Come carne cruda todos los días. Con `DIAS_PARA_CRECER` (30) comido casi siempre (3 faltas como mucho), se vuelve `tame_wolf`: un seguidor de clase `animal`, más fuerte y menos fiel que el sabueso (lealtad 60, y un golpe del jefe le quita el doble). Con más faltas, se escapa una noche.
- **LOB-3**: Los aldeanos no reciben a un lobo: con él a la vista, un mercader no comercia (`Not with that beast here.`). Esperando afuera, sí. Los lobos salvajes lo atacan igual que al jugador.
- **LOB-4**: Los lobos adultos, los osos y las demás bestias no se doman.

### Criterios de aceptación

- El lobezno de una guarida con la misma semilla está siempre en el mismo lugar.
- A los 30 días con comida es un lobo que obedece órdenes; con 5 días sin comer, se fue.

---

## 5. Interfaz y balance

Archivos: `src/entidades/acciones/accionesPosibles.ts`, `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/describirGanado.ts` (nuevo), `src/vistas/gamescreen/utils/mensajesDeGanado.ts` (nuevo), `src/vistas/gamescreen/controllers/conversacion.ts`, `src/vistas/gamescreen/utils/consejos.ts`, `tests/balance/`.

### Requisitos

- **GNI-1**: Mirar un animal domable dice cuánto confía (`wary`, `curious`, `trusting`, `tame`) y, después de haberle dado de comer una vez, qué le gusta. El menú contextual: `Feed the goat`, `Lead`, `Leave here`, `Milk`, `Shear`, `Slaughter`. Moverse contra un manso cambia de lugar con él (como SEM-1 del 66).
- **GNI-2**: Mirar el comedero o la tranquera resume el corral: `5 animals. Fodder for about 12 days.` y, si no es cerrado, `The pen isn't closed.`
- **GNI-3**: La consola, al volver: `Your sheep had a lamb while you were away.`, `Two hens starved.`, una línea por cosa. `The goat is no longer afraid of you.` Consejo `corral`, al amansar el primero, y `forraje`, al empezar el otoño con ganado.
- **GNI-4**: **Balance**: un corral de 2 cabras y 4 gallinas, atendido cada día de primavera a otoño, da un tercio de lo que come el jugador; guardar forraje para que pasen el invierno pide de 2 a 3 días de trabajo del otoño. El bot de supervivencia no cría: estas cuentas van en un test propio, con los datos.

### Criterios de aceptación

- El test de las cuentas lee los datos y falla si un cambio las saca del rango.
- Con el corral abierto, la interfaz lo dice antes de que se vaya un animal.

### Fuera de alcance

Que los depredadores ataquen el corral, enfermedades del ganado, razas y rasgos heredados, distinguir machos y hembras, vacas y caballos criados (la montura se compra), arados tirados por animales, estiércol, apicultura (es del 70) y vender ganado criado a los mercaderes por más que su carne.

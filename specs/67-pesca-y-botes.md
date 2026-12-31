# Especificación: pesca y botes

Punto 67 de la hoja de ruta (`hoja-de-ruta.md`). Abre la fase 13, «oficios». Hoy el agua es un obstáculo: los peces se atrapan a golpes, un lago se rodea, y en invierno, cuando la caza baja a menos de la mitad (`PRESAS_EN_INVIERNO`), quien no guardó comida no tiene a qué dedicarle el día.

Con esto, el agua da de comer y se cruza:

- Una **caña** y carnada, para pescar mientras pasa el tiempo.
- Una **nasa**, que atrapa sola, como los lazos.
- Un **hoyo en el hielo**, para pescar en invierno.
- Una **balsa**, que hace de un lago un camino.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Los peces de cada agua | Pendiente | — |
| 2 | La caña y la skill | Pendiente | 1 |
| 3 | La nasa y el hielo | Pendiente | 1, 2 |
| 4 | La balsa | Pendiente | — |
| 5 | Contenido, interfaz y balance | Pendiente | 1 a 4 |

Depende de la renovación del mundo (53: el invierno en el terreno y el cálculo por fecha), de los lazos (56), de las monturas y carros (43: cómo se arrastra una feature) y del balance de supervivencia (65). Con los seguidores (66), uno sube a la balsa; sin ellos, no cambia nada.

### Decisiones de diseño (diciembre 2026)

- **Los peces de una zona son un número**, no actores: cada chunk con agua tiene una población que baja al pescar y se recupera con los días. Los peces que se ven (`fish`, `blind_fish`) siguen como están y se pueden matar igual; no se descuentan entre sí.
- **Se pesca una pieza con su nombre** (`trout`, `pike`, `eel`): son items que se limpian como los cadáveres y dan `chunk_of_raw_fish`. No hay recetas distintas por pez.
- **Pescar es una actividad larga**, de una tirada cada `MINUTOS_POR_INTENTO` (10): se deja corriendo, se interrumpe y se retoma como cualquier otra. No es un minijuego.
- **Una skill nueva**, `fishing`, con sus tres manuales como las demás.
- **El azar**: qué peces hay y cuántos, y lo que cae en una nasa, salen de `getAleatorioDePosicion` con `CANAL_DE_PESCA` (19), así que da lo mismo revisarla cada hora que al volver un mes después. Las tiradas de la caña usan el `RNG`: las hace el jugador en su turno.
- **La balsa es una feature que se mueve con quien la usa**, como el carro: lo que lleva encima son los items de su tile. No es un actor ni tiene vida.
- **Pescar alcanza para no morirse, no para engordar**: un día entero de caña en invierno da entre la mitad y dos tercios de lo que se come en un día (punto 5).
- **Guardar y cargar conserva** la población de cada zona pescada, lo que hay en cada nasa y si el jugador está en una balsa; campos opcionales: no cambia `VERSION_DEL_GUARDADO`.

### Por qué este orden

1. **Los peces**: qué hay y cuánto.
2. **La caña**: la forma activa de sacarlos.
3. **La nasa y el hielo**: la que trabaja sola y la del invierno.
4. **La balsa**: independiente de lo demás.
5. **El contenido, la interfaz y el balance**.

---

## 1. Los peces de cada agua

Archivos: `src/datos/biomas.json`, `src/datos/esquemas/biomas.ts`, `src/datos/items.json`, `src/mapa/pesca/pesca.ts` (nuevo), `src/mapa/pesca/registroDePesca.ts` (nuevo), `src/mapa/serializacionMapa.ts`.

### Requisitos

- **PEZ-1**: Un bioma acepta `pesca`: `{ poblacion: { min, max }, especies: [{ id, peso, estaciones?, horas?, soloProfunda? }] }`. `id` es un item. `horas` es `dia` o `noche`. Se valida al cargar.
- **PEZ-2**: `peces(chunk, ahora)`: cuántos quedan. La población entera sale de la posición y del rango del bioma, por la parte del chunk que es agua (menos de 8 tiles de agua: ninguno). Lo pescado se resta y vuelve de a uno por día (`PECES_POR_DIA`), la mitad en invierno, por fecha: nada corre en los chunks descargados.
- **PEZ-3**: Solo los chunks donde se pescó tienen una entrada en el registro (`{ quedan, desde }`). Al volver a la población entera, se borra.
- **PEZ-4**: Los items: cada uno con `perecedero` y `recoleccion` con `CARNEAR` 1, como `dead_fish`.

| Pez | Dónde | Cuándo | Da |
|---|---|---|---|
| `trout` | lago, colinas | todo el año, de día | 2 `chunk_of_raw_fish` |
| `pike` | lago, en lo profundo | otoño e invierno | 4 |
| `eel` | pantano, costa, lago | de noche, no en invierno | 3 |
| `dead_fish` | cualquier agua dulce o salada | siempre | 1 |
| `blind_fish` | el lago subterráneo | siempre | el que ya da |

### Criterios de aceptación

- El mismo chunk, con la misma semilla, tiene los mismos peces, también al descargarlo y volver.
- Pescar 5 de 8 deja 3; a los 5 días de verano, hay 8 otra vez y la entrada se borró.
- Un charco de 3 tiles no tiene peces.

---

## 2. La caña y la skill

Archivos: `src/datos/skills.json`, `src/datos/items.json`, `src/datos/recetas.json`, `src/entidades/cualidades.ts`, `src/entidades/actividades/pescar.ts` (nuevo), `src/entidades/pesca.ts` (nuevo), `src/entidades/acciones/accionesPosibles.ts`, `src/datos/actores.json`, `src/datos/botin.json`.

### Requisitos

- **PSC-1**: La cualidad `PESCAR` (`fish`, `a fishing rod`) y el item `fishing_rod` (nivel 1; una rama larga, 3 de fibra y un anzuelo: un `nail` o un `bone`). Se gasta con cada pieza, como una herramienta.
- **PSC-2**: La skill `fishing` (`aplica: 'siempre'`), que suma al stat nuevo `pesca` (derivado, base 0): +4 por nivel. Tres manuales, como las demás skills: hasta 2, 5 y 8. Un punto de práctica cada 18 minutos de caña (`SEGUNDOS_POR_PUNTO_DE_PRACTICA`), pique o no.
- **PSC-3**: **Carnada** (`cebo` en los datos de un item: cuánto suma): `worm` (+10, sale de labrar la tierra: uno cada tres veces), un `chunk_of_raw_meat` (+10) o un `chunk_of_raw_fish` (+15, solo para el `pike`). Se gasta una por pieza o cada tres intentos.
- **PSC-4**: La actividad `pescar` (`larga`; `origen`, el tile de agua, propio o a 2 tiles o menos, con línea de visión): cada `MINUTOS_POR_INTENTO` (10) tira contra `chanceDePescar`:
  - `CHANCE_DE_PESCAR` (15 %) + `pesca` + la carnada + 10 al amanecer y al anochecer − 10 con tormenta; por la parte de la población que queda (de 0,25 a 1). Entre 2 % y 80 %.
  - Si pica, el pez sale por peso entre los que aceptan la estación, la hora y la profundidad. Lo que no se puede cargar queda en el suelo.
- **PSC-5**: `motivoParaNoPescar`: sin caña (`You need a fishing rod.`), sin agua, agua helada (`The water is frozen. Dig a hole.`), sin peces (`Nothing bites here. Give it some days.`), montado. Termina al llegar a las horas elegidas, si se acaba la población o si algo la interrumpe.
- **PSC-6**: Pescar hace silencio: no suma sospecha. Pero un enemigo a la vista interrumpe, como siempre.

### Criterios de aceptación

- Con la semilla fija, 8 horas de pesca con carnada y `fishing` 0 dan 5 a 12 piezas en un lago lleno.
- Pescar hasta dejar la población en 0 termina la actividad y dice por qué.
- Un lobo que aparece interrumpe; retomarla no vuelve a gastar la carnada del intento en curso.

---

## 3. La nasa y el hielo

Archivos: `src/datos/features.json`, `src/datos/terrenos.json`, `src/datos/recetas.json`, `src/datos/esquemas/componentes.ts`, `src/mapa/trampas.ts`, `src/mapa/rebrotes.ts`, `src/entidades/acciones/Rearmar.ts`, `src/mapa/invierno.ts`.

### Requisitos

- **NAS-1**: `fish_trap`: una feature que se construye en agua poco profunda o salada (`terrenos` de la receta; 6 ramas y 6 de fibra), con `nasa` `{ horas: 12, chance: 0.5, maximo: 3 }`. Se revisa como los lazos (`cambioEn`, al cargar el chunk y cada hora): cada tirada que sale baja uno de la población y lo suma al tile.
- **NAS-2**: Los peces de una nasa están vivos hasta que se los saca: no se pudren. Es un contenedor (4 kg) del que solo se saca; vaciarla la deja andando, sin rearmarla. Con `maximo` adentro, no atrapa más.
- **NAS-3**: Con el agua helada, no atrapa y no se puede vaciar. Al derretirse, sigue.
- **NAS-4**: **El hoyo**: el hielo del agua (`ice` como terreno efectivo) tiene una recolección `Dig a fishing hole` (`CAVAR` 1, 5 min) que pone la feature `ice_hole`. Desde ahí se pesca como en el agua, con la carnada y `trout` y `pike`. Dura `DIAS_DEL_HOYO` (1) y desaparece antes si el hielo se derrite: `The hole has frozen over.` No se cae nadie por él.
- **NAS-5**: Un hoyo está en agua que en verano es profunda: es la forma de alcanzar el `pike` sin balsa.

### Criterios de aceptación

- Dejar una nasa tres días y volver da los mismos peces que quedarse al lado.
- Una nasa en un chunk sin peces no atrapa nada.
- Con −8 °C de media se cava un hoyo y se pesca; con +2 °C, la feature no está y el tile es agua otra vez.

---

## 4. La balsa

Archivos: `src/datos/features.json`, `src/datos/esquemas/componentes.ts`, `src/entidades/botes.ts` (nuevo), `src/entidades/acciones/Navegar.ts` (nuevo), `src/entidades/acciones/Avanzar.ts`, `src/entidades/acciones/Acciones.ts`, `src/entidades/transitabilidad.ts`, `src/entidades/peligros.ts`, `src/entidades/serializacion.ts`.

### Requisitos

- **BOT-1**: La feature `raft` (`bote: { costo: 1.5, pasajeros: 1 }`, contenedor de 80 kg; 8 troncos y 10 de fibra, carpintería 1): se construye en un tile de agua, desde la orilla.
- **BOT-2**: `Acciones.embarcar` (desde al lado, un turno) y `Acciones.desembarcar(tile)` (a un tile de tierra o agua poco profunda de al lado). Embarcado, `actor.navegando` es la posición de la balsa, que es la suya.
- **BOT-3**: Cada paso mueve la balsa con el jugador (la feature y los items de su tile, como `arrastrarCarro`): solo a un tile con `AGUA` o con agua profunda, sin otra feature ni actor. Cuesta `bote.costo` por paso, en lugar del costo del agua, y 1 de stamina; no moja ni ahoga. No entra al hielo ni a un pasaje inundado: `Your raft can't go there.`
- **BOT-4**: Embarcado se puede pelear, disparar, lanzar hechizos, pescar (cuenta como agua profunda, +10 de chance) y descansar; no correr, dormir ni andar sigiloso. Un jabalí nada hasta la balsa y ataca como en tierra.
- **BOT-5**: Con un seguidor (66) de clase `persona` o `animal` al lado y la orden `seguir`, embarcar lo lleva: sale del mapa y de la cola, como una montura (`actor.pasajero`), y al desembarcar baja en el primer tile libre. Mientras tanto no pelea ni lo atacan. Uno por balsa.
- **BOT-6**: La balsa se arrastra por tierra como un carro lento: enganchada, con `COSTO_DEL_CARRO` y solo por tierra sin obstáculos. Es la forma de pasarla de un lago a otro. Un caballo no sube.
- **BOT-7**: El camino del clic, embarcado, va por el agua. El viaje del mapa del mundo no embarca ni desembarca solo.

### Criterios de aceptación

- Cruzar un lago de 12 tiles de agua profunda en la balsa no da `drowning` ni `wet`, y tarda la mitad que nadando.
- Los 40 kg de carne que lleva encima llegan con ella.
- Si el lago se hiela con la balsa en el medio, se baja caminando y la balsa queda ahí.
- Guardar y cargar en el medio del lago sigue en la balsa, con su carga y su pasajero.

---

## 5. Contenido, interfaz y balance

Archivos: `src/datos/locaciones.json`, `src/mapa/pesquera/PesqueraFactory.ts` (nuevo), `src/datos/encargos.json`, `src/datos/actores.json`, `src/vistas/gamescreen/controllers/accionesDelJugador.ts`, `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/utils/mensajesDePesca.ts` (nuevo), `src/vistas/gamescreen/utils/consejos.ts`, `tests/balance/`.

### Requisitos

- **PEI-1**: Una locación, `fishing_shack` (nivel 1, lago y costa, desde 3 chunks; fábrica nueva): una casilla con un muelle de tablones, una balsa amarrada, dos nasas, una caña vieja y el manual básico. Sin enemigos propios. Su rumor da la pista: `there's a shack by the water, and whoever fished there left in a hurry`.
- **PEI-2**: El mercader vende la caña y carnada. `bring_supplies` puede pedir `trout`.
- **PEI-3**: `Fish here` en el menú contextual y en interactuar, con la chance por intento (`about 1 in 4 every 10 minutes`); `Board the raft` y `Step off`. El panel de la actividad dice cuántas piezas van.
- **PEI-4**: `describirTile` del agua: `Fish: plenty`, `some`, `few` o `none`, si el jugador tiene una caña o `fishing` 1. La enciclopedia dice dónde y cuándo se pesca cada pez que ya vio.
- **PEI-5**: La consola: `You catch a trout.`, `The fish trap holds 2 fish.` (como el aviso de los lazos), `You board the raft.` Consejo `pescar`, el primer invierno con una caña encima.
- **PEI-6**: **Balance**: el bot de supervivencia pesca cuando la caza no alcanza. Un día de invierno de 8 horas de caña con `fishing` 2 y carnada da de comer entre medio día y dos tercios; tres nasas dan un cuarto. Pasar el invierno sin guardar nada sigue sin ser posible solo pescando (`tests/balance/curvasDeSupervivencia*`).

### Criterios de aceptación

- `fishing_shack` cumple los tests de los planos de las locaciones por nivel.
- El simulador de días, con caña y sin despensa, no pasa el invierno en más de una de cada cinco partidas; con media despensa y caña, sí en la mayoría.

### Fuera de alcance

Un mar navegable, barcos con vela, redes, criar peces, peces que se pelean por turnos, corrientes, combate entre botes y que los NPC pesquen o naveguen.

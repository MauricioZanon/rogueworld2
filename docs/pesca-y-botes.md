# Pesca y botes

Spec `specs/archivo/67-pesca-y-botes.md`. El agua da de comer (con una caña, con una nasa y, en invierno, por un hoyo en el hielo) y se cruza en una balsa.

## Los peces de cada agua

`mapa/pesca/pesca.ts`, estado en `mapa/pesca/registroDePesca.ts`. **Son un número por chunk, no actores.** Los que se ven (`fish`, `blind_fish`: ver Fauna y caza) son aparte y no se descuentan.

- **Datos**: un bioma acepta `pesca`: `{ poblacion: { min, max }, especies: [{ id, peso, estaciones?, horas?, soloProfunda? }] }`. `id` es un item, validado al cargar; `horas`, `dia` o `noche`.
- **`poblacionEntera(chunk)`**: un número del rango, según la posición (`CANAL_DE_PESCA`, 19), por la parte del chunk que es agua con peces. Con menos de `AGUA_MINIMA` (8) tiles, ninguno. Un pasaje inundado (`sumergido`) no cuenta.
- **`peces(chunk, ahora)`**: cuántos quedan. Lo pescado vuelve de a `PECES_POR_DIA` (1), por fecha, igual en toda estación. Solo los chunks donde se pescó tienen una entrada `{ quedan, desde }`, que se borra al volver a la población entera.
- **`especiesEn(tile, ahora, profunda)`**: los que pican en esa estación, hora y profundidad. Bajo tierra no hay estaciones ni horas.

| Pez | Dónde | Cuándo | Carne |
|---|---|---|---|
| `trout` | lago, colinas | de día (en invierno, solo en el lago) | 2 |
| `pike` | lago, en lo profundo | otoño e invierno | 4 |
| `eel` | pantano, costa, lago | de noche, no en invierno | 3 |
| `dead_fish` | toda agua con peces | siempre (en invierno, solo en el lago); también en el lago subterráneo | 1 |

Se limpian con `CARNEAR` 1, como un cadáver, y dan `chunk_of_raw_fish`. **En invierno, en la superficie, solo hay pesca en los lagos**: en los demás biomas ninguna especie tiene `invierno`.

## La caña

Consultas y tirada en `entidades/pesca.ts`; la actividad, en `entidades/actividades/pescar.ts`.

- **Se pesca** con la cualidad `PESCAR` (`fishing_rod`, receta que el jugador conoce de entrada), en agua a `ALCANCE_DE_LA_CAÑA` (2) tiles o menos y a la vista. `motivoParaNoPescar` dice por qué no: sin caña, helada, fuera de estación, sin peces, montado.
- **La actividad `pescar`** es larga (`origen`, el agua; `duracion`, las horas): cada `MINUTOS_POR_INTENTO` (10), una tirada (`intentar`) con el `RNG`. Termina al llegar a las horas o al quedarse sin peces (evento `sinPeces`). Su estado está en `actividad.pesca` (`{ piezas, intento, carnada?, intentos? }`): la carnada se gasta al ponerla en el anzuelo, así que interrumpir y retomar no gasta otra.
- **`chanceDePescar`**: `CHANCE_DE_PESCAR` (15 %) + el stat `pesca` + la carnada + 10 al amanecer o al anochecer − 10 con tormenta + 10 desde un bote, por la parte de la población que queda (al menos 0,25). Entre 2 % y 80 %. **La estación no la cambia**: en invierno se pesca igual de bien, pero hay que llegar al agua.
- **La carnada** (`cebo` de un item: `{ suma, para? }`): `worm` (+10, sale a veces al labrar), `chunk_of_raw_meat` (+10) y `chunk_of_raw_fish` (+15, solo para el `pike`: lo que suma saca solo a ese). Se usa sola la mejor que se lleva. Dura una pieza o `INTENTOS_POR_CARNADA` (3) tiradas.
- **La skill `fishing`** suma 4 a `pesca` por nivel. Un punto de práctica cada 18 minutos, pique o no. Manuales: `anglers_primer` (hasta 2), `river_fishers_handbook` (5) y `book_of_still_waters` (8).

## La nasa

`fish_trap` (`nasa: { horas: 12, chance: 0.5, maximo: 3 }`), `mapa/pesca/nasas.ts`. Se construye en agua poco profunda o salada.

- Se revisa por fecha, como los lazos (`cambioEn`): al cargar el chunk y cada hora. Cada tirada sale de la posición y la hora, y las de un mismo chunk van en orden porque comparten los peces: da lo mismo quedarse al lado que volver al mes.
- Es un contenedor de 4 kg del que solo se saca (`soloSacar`) y donde nada se pudre (`conservacion: 0`). Vaciarla la deja andando. Llena, no atrapa más.
- **No sirve en invierno**: helada no atrapa ni se vacía, y en la costa y el pantano no hay peces.
- `avisarDeLasNasas` (al terminar el turno del jugador) emite `nasaConPeces` una vez por lo que cayó, si la ve o está a menos de 10 tiles.

## El hielo

`mapa/invierno.ts` y `mapa/pesca/hielo.ts`.

- **Un bioma con `tiempo.seHiela`** (el lago: `["invierno"]`) se hiela en esas estaciones sin mirar la temperatura. En los demás sigue decidiendo `UMBRAL_DE_HIELO`. Cuenta el bioma del propio tile.
- **El hoyo** (`ice_hole`, `hoyo: true`): el hielo sobre un lago se cava (`Dig a fishing hole`, `CAVAR` 1, 30 min; es una recolección con `pone`). Desde ahí se pesca con la misma chance y los mismos peces, cuenta como agua profunda si la de abajo lo es (el `pike` sin balsa), y también se bebe y se llenan frascos.
- Dura `DIAS_DEL_HOYO` (1) o hasta que se derrite (`revisarHoyo`). Si el jugador lo ve cerrarse, `hoyoCerrado`.
- Los peces que se ven en un tile que se heló salen del mapa, y la fauna no pone otros ahí hasta que se derrite.

## La balsa

`raft` (`bote: { costo, pasajeros }`), una feature que se mueve con quien va en ella. Consultas en `entidades/botes.ts`, lo que cambia el mundo en `entidades/acciones/Navegar.ts` y por dónde va en `entidades/transitabilidad.ts` (`boteDe`, `admiteBotes`).

- **Se construye** en un tile de agua, desde la orilla: 8 troncos y 10 de fibra; se aprende con carpintería 1.
- **`Acciones.embarcar` y `desembarcar`**, un turno cada una. `actor.navegando` es la posición de la balsa, la misma que la del actor. Moverse contra ella sube, y moverse hacia donde se hace pie baja.
- **Cada paso** lleva la feature y los items de su tile (80 kg). Solo a un tile de agua sin otra feature ni actor; ni al hielo ni a un pasaje inundado (`Your raft can't go there.`). Cuesta `bote.costo` (1,5) en lugar de lo del agua, y `GASTO_POR_PASO_REMANDO` (1) de stamina. No moja ni ahoga.
- **A bordo** se pelea, se dispara, se pesca y se descansa; no se corre, no se duerme ni se anda sigiloso. El camino del clic va por el agua; el viaje del mapa del mundo no embarca.
- **Un seguidor** que está al lado con la orden `seguir` (persona o animal, no una montura) sube en `actor.pasajero`: sale del mapa y de la cola, y baja en el primer tile libre. Los días a bordo los cobra y los come al bajar.
- **Por tierra** se arrastra como un carro, a `COSTO_DEL_CARRO` y nunca montado (ver Monturas y carros).
- Si el lago se hiela con ella en el medio, se baja caminando y la balsa queda ahí.

## Contenido

- **`fishing_shack`** (`mapa/pesquera/PesqueraFactory.ts`, fábrica `pesquera`): en lagos y costas, desde 3 chunks. Una casilla con un muelle de tablones (`plank_floor`, sin techo) sobre el agua profunda, una balsa, dos nasas y un cofre con una caña gastada, lombrices y el manual básico. Sin enemigos. En el medio de un lago, un vado poco profundo sale hacia el oeste.
- El mercader vende la caña y lombrices. `bring_supplies` puede pedir de 2 a 4 truchas: los encargos aceptan items no apilables si son perecederos.

## Interfaz

- `Fish here (about 1 in 4 every 10 minutes)` en el menú contextual, en interactuar (solo con una caña) y en el menú de acciones: abre `VentanaPescar`, con los peces que quedan, la chance, la carnada y las horas (`HORAS_DE_PESCA`: 1, 2, 4, 8 o 12). También `Board the raft`, `Step off the raft`, `Drag the raft` y `Let go of the raft`.
- `utils/describirPesca.ts`: `Fish: plenty.`, `some`, `few` o `none` al mirar el agua, con una caña o `fishing` 1; en la enciclopedia, dónde y cuándo se pesca cada pez conocido.
- `utils/mensajesDePesca.ts`: `You catch a trout.`, `The fish trap holds 2 fish.`, `The hole has frozen over.`, `You board the raft.` Cuántas piezas van lo dice `describirActividad` (`2 fish so far`); el sidebar no muestra las actividades.
- Consejo `pescar`: el primer invierno con una caña encima.

## Guardado

La población de los chunks pescados va en `pesca` de la partida (`guardado.ts`); las nasas, los hoyos y la balsa, con su chunk; `navegando` y `pasajero` (serializado adentro, como una montura), con el actor. Todos opcionales: no cambió `VERSION_DEL_GUARDADO`.

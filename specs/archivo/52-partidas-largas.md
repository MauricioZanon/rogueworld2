# Especificación: partidas largas, memoria y tiempo

Punto 52 de la hoja de ruta (`hoja-de-ruta.md`). Una partida de CDDA dura meses o años de juego: se vuelve a la base, se espera a que crezca la cosecha y se cruza el mundo muchas veces. Hoy el juego no está hecho para eso:

- **Los chunks nunca se descargan**: el `Map` de `Mapa` crece con todo lo explorado, y cada uno pesa ≈ 176 KB.
- **El guardado crece** con cada chunk modificado y con la memoria del FOV.
- **Las actividades largas simulan cada segundo**: craftear 10 horas o dormir son miles de turnos, y no hay forma de esperar.

Esta spec deja al juego en condiciones de durar indefinidamente:

- Se **descargan los chunks lejanos**.
- El guardado queda **acotado** y comprimido.
- El tiempo avanza en **pasos grandes** cuando no hay nada cerca.
- Se puede **esperar**.
- Los presupuestos quedan medidos con tests.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Descargar los chunks lejanos | Hecho | — |
| 2 | Lo explorado sin el chunk | Hecho | 1 |
| 3 | Guardado comprimido | Hecho | — |
| 4 | Pasos grandes | Hecho | — |
| 5 | Esperar | Hecho | 4 |
| 6 | Presupuestos | Hecho | 1 a 5 |

### Decisiones de diseño (diciembre 2026)

- **Descargar un chunk es serializarlo**: `serializacionMapa.ts` ya sabe guardar las diferencias de un chunk modificado con lo que genera la semilla. Un chunk a más de `RADIO_DE_CARGA` (4) chunks del jugador, o en otro nivel, se **descarga**:
  - Si está modificado, su diferencia (`ChunkSerializado`) pasa a un almacén en memoria (`ChunksDescargados`), que es lo que guarda la partida.
  - Después se saca del `Map`.
  - Al volver a pedirlo, `Mapa.obtenerChunk` lo regenera desde la semilla y le aplica la diferencia guardada.
  - El guardado deja de serializar los chunks cargados: guarda los descargados más los cargados modificados.
- **Los actores no viven en el chunk**: los dormidos ya están en el `EventManager`, guardados por chunk (`archivo/07-simulacion-por-cercania.md`). Descargar un chunk no los toca; el `RADIO_DE_CARGA` (4) es mayor que el `RADIO_DE_SIMULACION` (2), así que un actor activo nunca está en un chunk descargado.
- **Lo que pide un chunk lejano no lo carga**: el A\* de los caminos ya no genera chunks (`archivo/33-mapa-del-mundo.md`), pero otras consultas sí (el FOV, la fauna, las locaciones al construirse). Las consultas de solo lectura sobre un chunk descargado (`terrenoEn`, `esTransitable`) usan `contenidoNatural` más la diferencia guardada, sin crear tiles. Construir una locación carga sus chunks, la construye y los deja descargarse después.
- **Cuándo**: la descarga corre al cambiar el jugador de chunk o de nivel (donde ya corre `actualizarCercania`) y descarga como mucho `CHUNKS_POR_DESCARGA` (4) por vez, para no trabar un frame.
- **Lo explorado no depende de que el chunk esté cargado**: hoy `estaExplorado` pide `Mapa.existeChunk`. Pasa a mirar solo la memoria del jugador (`visionComp.memoria`).
- **La memoria del FOV se poda**: de un chunk explorado que el jugador no ve hace `DIAS_PARA_RESUMIR_MEMORIA` (30) días y que no tiene nada que el mapa grande muestre de cerca, se guarda solo un resumen (el bioma y la locación, lo que dibuja el mapa del mundo), no cada tile. Volver a verlo lo vuelve a llenar. Así el mapa del mundo no pierde nada y el guardado no crece con cada tile visto una vez.
- **El guardado se comprime** en el proceso principal: `partida.json.gz` con `zlib` (gzip), a un temporal y después renombrado, como hoy. Leer acepta el archivo viejo sin comprimir, y lo reemplaza al guardar. El renderer sigue mandando texto: el tamaño del IPC no cambia, pero el disco sí.
- **Los pasos grandes**:
  - Una actividad larga (dormir, descansar, craftear, leer, esperar, meditar, una lección) sin **ningún actor activo hostil** al jugador a la vista ni a `RADIO_DE_TRANQUILIDAD` (15) tiles avanza en bloques de `PASO_GRANDE` (60 s de juego) en lugar de un turno por vez.
  - Un bloque avanza el reloj y pone al día al jugador con la misma función con la que se ponen al día los dormidos: necesidades, efectos, regeneración, stamina, partes, dolor, luces y temperatura.
  - Los actores activos no hostiles (los aldeanos, los animales que no lo ven) dan sus turnos normales, pero acotados a `TURNOS_POR_PASO_GRANDE` (10) cada uno: un animal que deambula no necesita 60 pasos para seguir siendo creíble.
  - Si en el bloque cambia algo que interrumpiría la actividad (un umbral, un hostil que aparece, el fuego), el bloque se corta ahí y la actividad se interrumpe como siempre.
  - El jugador no se da cuenta salvo porque es más rápido: la velocidad visible de las actividades (pasos por frame) se mantiene, pero cada paso vale más.
- **Esperar** es una actividad (`esperar`): hasta una hora, hasta el amanecer, hasta el anochecer o hasta que pase algo (una cantidad de horas, con un máximo de 24). Se interrumpe como descansar, pero no pide estar herido: es para esperar la cosecha, que deje de llover o que se haga de día. Con los pasos grandes, esperar un día cuesta segundos.
- **Presupuestos medidos**: un test simula un año de juego (con los pasos grandes, sin dibujar), con el jugador viajando entre `N` puntos de un mundo de prueba. Mide:
  - La memoria (los chunks cargados no pasan de `(2 × RADIO_DE_CARGA + 1)²` por nivel visitado recientemente).
  - El tamaño del guardado (por debajo de `TAMAÑO_MAXIMO_DEL_GUARDADO`, 5 MB comprimido, con 2 000 chunks explorados).
  - El tiempo de dormir 8 horas (por debajo de 1 s de cálculo).
- **Nada usa el `RNG`** salvo lo que ya lo usaba: un paso grande de una actividad tranquila consume los números que hubiese consumido el jugador (casi ninguno), así que cargar una partida guardada en medio sigue siendo exacto.
- **Guardar y cargar conserva** los chunks descargados (su diferencia), la memoria resumida y la actividad `esperar`. **Cambia `VERSION_DEL_GUARDADO`**: el formato de los chunks guardados y de la memoria cambian, y las partidas viejas se convierten al cargar (`migrarDe5`).

### Notas de la implementación (diciembre 2026)

- Un chunk con un fuego ardiendo no se descarga: el fuego sigue en él hasta apagarse.
- Un actor de un chunk que se descarga queda anotado en el `Mapa` y vuelve a su tile al generarse el chunk; al despertar, el `EventManager` vuelve a resolver los tiles de su camino.
- El viaje supone transitable una posición recordada de un chunk descargado si su terreno lo es (`Mapa.terrenoSinCargar`).
- Un paso grande dura exactamente un minuto, así que el corte "por minuto" de PLT-3 es el final del paso.
- El aviso al interrumpirse la espera usa el formato de siempre: `You stop waiting: you see a wolf.` (no `a wolf comes into view`).
- Cargar una partida calcula el FOV sin recordar: si no, cambiaría cuándo se vio cada chunk y cargar y seguir no daría lo mismo.
- Los tests que miden las actividades de a un paso apagan los pasos grandes (`EventManager.usarPasosGrandes(false)`).
- El mundo de prueba de los presupuestos es un pasillo bajo tierra sin poblador (los pasillos de cada tramo se abren antes de viajar, sin cargar los chunks) con 2 000 chunks de la superficie explorados al empezar. Medido: 6 chunks cargados como mucho, 11 KB de guardado comprimido, 55 ms para dormir 8 horas, unos 15 s en total.

### Por qué este orden

1. **Descargar**: lo que más memoria ahorra y lo que necesita lo demás.
2. **Lo explorado sin el chunk**: lo único que se rompe al descargar.
3. **El guardado comprimido**: independiente.
4. **Los pasos grandes** y 5. **esperar**: lo que hace posible jugar meses.
6. **Los presupuestos**: lo que defiende todo lo anterior.

---

## 1. Descargar los chunks lejanos

Archivos: `src/mapa/Mapa.ts`, `src/mapa/Chunk.ts`, `src/mapa/chunksDescargados.ts` (nuevo), `src/mapa/serializacionMapa.ts`, `src/mapa/builder/ChunkFactory.ts`, `src/utils/event-manager/eventManager.ts`, `src/utils/partida/guardado.ts`, `src/utils/partida/reiniciarPartida.ts`.

### Requisitos

- **PLD-1**: `ChunksDescargados`: un almacén de `ChunkSerializado` por clave de chunk, con `guardar`, `tomar` (lo quita), `obtener` (lo lee sin quitarlo), `todos` y `reiniciar` (en `reiniciarEstadoDePartida`).
- **PLD-2**: `Mapa.descargarLejanos(centro)`: los chunks a más de `RADIO_DE_CARGA` del chunk del jugador (Chebyshev) o en otro nivel, hasta `CHUNKS_POR_DESCARGA` por llamada, los más lejanos primero. Un chunk modificado deja su diferencia en `ChunksDescargados`; uno sin modificar solo se borra. Se llama donde se llama `actualizarCercania`.
- **PLD-3**: `Mapa.obtenerChunk` de un chunk que no está: lo genera y, si `ChunksDescargados` tiene su diferencia, la aplica (`restaurarChunk`) y la quita del almacén.
- **PLD-4**: Consultas sin cargar: `Mapa.terrenoSinCargar(posicion)` y `Mapa.esTransitableSinCargar(posicion, actor?)` usan el chunk si está o, si no, `contenidoNatural` con la diferencia guardada. Las usan el viaje, los encargos (59) y las apariciones (58).
- **PLD-5**: El guardado serializa `ChunksDescargados.todos()` más los chunks cargados modificados; cargar los deja todos en `ChunksDescargados`, y los cercanos al jugador se cargan al pedirlos.

### Criterios de aceptación

- El jugador viaja 10 chunks al este: los chunks del inicio ya no están en el `Map`; si tenían una fogata construida, su diferencia está en `ChunksDescargados`.
- Volver al inicio muestra la fogata en su lugar.
- Los actores dormidos de un chunk descargado siguen en el `EventManager` y despiertan al volver.
- Guardar con chunks descargados y cargar conserva todas las diferencias.

---

## 2. Lo explorado sin el chunk

Archivos: `src/entidades/mapaDelMundo/conocimiento.ts`, `src/entidades/vision/memoria.ts` (nuevo, si hace falta separar), `src/entidades/serializacion.ts`.

### Requisitos

- **PLE-1**: `estaExplorado(actor, chunk)` mira solo la memoria del actor (no `Mapa.existeChunk`).
- **PLE-2**: `resumirMemoria(actor)`: los chunks de la memoria que el jugador no ve hace `DIAS_PARA_RESUMIR_MEMORIA` pasan a un resumen (`visionComp.resumen`: por chunk, que está explorado). `estaExplorado` y el mapa del mundo aceptan el resumen. Ver un tile de un chunk resumido lo vuelve a memoria completa (el resumen de ese chunk se borra cuando lo vuelve a tener).
- **PLE-3**: Lo que el jugador recuerda tile a tile de un chunk resumido se pierde: al volver lo ve de nuevo (como en CDDA, la memoria del mapa se borra con el tiempo). Las locaciones visitadas siguen visitadas (se guardan en el resumen).
- **PLE-4**: Guardar y cargar conserva el resumen.

### Criterios de aceptación

- Un chunk explorado y descargado sigue explorado en el mapa del mundo.
- Pasados 30 días sin verlo, la memoria del chunk queda resumida: el mapa del mundo lo muestra igual, y el guardado es más chico.

---

## 3. Guardado comprimido

Archivos: `electron/archivoDePartida.ts`, `tests/electron/archivoDePartida.test.ts`.

### Requisitos

- **PLC-1**: `escribirPartida` comprime con `zlib.gzipSync` a `partida.json.gz` (un temporal y después renombrar); `leerPartida` lee el comprimido o, si no está, el `partida.json` viejo. Escribir el comprimido borra el viejo.
- **PLC-2**: `borrarPartida` borra los dos.

### Criterios de aceptación

- Escribir y leer da el mismo texto; el archivo en disco es gzip.
- Con solo un `partida.json` viejo, leer lo devuelve; el siguiente guardado deja solo el `.gz`.

---

## 4. Pasos grandes

Archivos: `src/utils/event-manager/eventManager.ts`, `src/entidades/actividades/Actividades.ts`, `src/entidades/puestaAlDia.ts` (nuevo, si hace falta sacar la de los dormidos), `src/entidades/vigilancia.ts`.

### Requisitos

- **PLT-1**: `puedeDarPasoGrande(jugador)`: el jugador hace una actividad marcada `larga` (dormir, descansar, craftear, leer, esperar, meditar, lección, recolectar más de 10 minutos) y no hay ningún actor activo que sea hostil a él y lo vea o esté a `RADIO_DE_TRANQUILIDAD` tiles.
- **PLT-2**: Con eso, el turno del jugador avanza `PASO_GRANDE` de reloj de una vez (o lo que le falte a la actividad, si es menos): se pone al día al jugador (`ponerAlDia(actor, ms)`, la misma que despierta a los dormidos, ampliada con la stamina, las partes y el dolor) y la actividad avanza ese tiempo. Los demás actores activos dan hasta `TURNOS_POR_PASO_GRANDE` turnos.
- **PLT-3**: Si la puesta al día cruza un umbral de necesidad, un efecto que vence o evoluciona, o un actor hostil aparece, el paso se corta en ese momento (por minuto) y la actividad se interrumpe con su motivo de siempre.
- **PLT-4**: Un paso grande avanza también el fuego, el tiempo meteorológico y las luces que se gastan; el fuego en un chunk activo impide el paso grande (los pulsos de 1 s siguen).

### Criterios de aceptación

- Dormir 8 horas sin nadie cerca tarda menos de 1 s de cálculo y deja las necesidades igual que dormir turno a turno (con 1 % de tolerancia).
- Con un goblin que se acerca durante la noche, el sueño se interrumpe cuando entra a 15 tiles, como hoy.
- Craftear la armadura de cuero sin nadie cerca termina en un frame o pocos.

---

## 5. Esperar

Archivos: `src/entidades/actividades/esperar.ts` (nuevo), `src/entidades/actividades/Actividades.ts`, `src/vistas/gamescreen/components/VentanaEsperar.tsx` (nuevo), `src/vistas/gamescreen/controllers/comandos.ts`, `src/vistas/gamescreen/utils/mensajesDeActividades.ts`.

### Requisitos

- **PLW-1**: La actividad `esperar` con un objetivo: una cantidad de minutos (de 1 a 24 h), `amanecer`, `anochecer` o `hastaQuePasealgo` (hasta 24 h o una interrupción). Se interrumpe como descansar (enemigos, daño, necesidades) y se retoma con `r`.
- **PLW-2**: El comando `Wait` (`W`, en la barra de acciones) abre una ventana con las opciones (`Wait 1 hour`, `Wait until dawn`, `Wait until dusk`, `Wait until something happens`, `Wait…` con las horas a elegir), con el mouse, la letra o las flechas.
- **PLW-3**: La consola: `You wait until dawn.`, `You stop waiting: a wolf comes into view.`

### Criterios de aceptación

- Esperar hasta el amanecer desde la medianoche avanza el reloj hasta el amanecer y termina.
- Un enemigo a la vista interrumpe la espera.

---

## 6. Presupuestos

Archivos: `tests/rendimiento/partidaLarga.test.ts` (nuevo), `tests/rendimiento/mundoDePrueba.ts` (nuevo).

### Requisitos

- **PLP-1**: Un test (en el proyecto `balance` de Jest, como las curvas del 48: no en `npm test` de cada día) simula un año de juego en un mundo con semilla fija: el jugador viaja (con `viajar`) entre 12 puntos a 20 chunks uno de otro, construye una fogata en cada uno y espera una semana en cada uno.
- **PLP-2**: Verifica:
  - Nunca hay más de `(2 × RADIO_DE_CARGA + 1)²` chunks cargados del nivel del jugador.
  - El guardado comprimido pesa menos de `TAMAÑO_MAXIMO_DEL_GUARDADO`.
  - Dormir 8 horas en el último punto tarda menos de 1 s.
  - Cargar el guardado y seguir da el mismo estado que no haberlo guardado (el test de ida y vuelta de `archivo/08-guardar-y-cargar.md`, en una partida larga).

### Criterios de aceptación

- El test corre en el CI en menos de 2 minutos y pasa.

### Fuera de alcance

Varias partidas guardadas, guardar en la nube, descargar los actores dormidos a disco (siguen en memoria, que es poca), un viaje del mapa del mundo que salte el tiempo sin recorrer el camino, hilos o workers para la simulación y que los chunks de otros niveles se descarguen con otro radio.

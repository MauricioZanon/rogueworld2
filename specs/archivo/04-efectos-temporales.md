# Especificación: efectos temporales

Punto 4 de la hoja de ruta (`../hoja-de-ruta.md`). Efectos con duración en el estado del actor (`envenenado`, `regenerándose`, `fuerza de gigante`), definidos en `src/datos/efectos.json`. Un efecto aplica modificadores (punto 3), puede actuar cada cierto tiempo (daño o curación) y vence según el reloj.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos de los efectos | Hecho | — |
| 2 | Efectos en el actor | Hecho | 1 |
| 3 | Mostrar los efectos | Hecho | 2 |

### Decisiones de diseño (diciembre 2026)

- **El tiempo es el del reloj, no el de los turnos**: como la regeneración, un efecto avanza con el costo de cada acción de su actor (el `EventManager` lo avanza al reprogramarlo). Una acción que cuesta el doble (el agua) avanza el doble. La duración y el intervalo se escriben en segundos de juego en los datos (una acción ≈ 1 segundo) y se guardan en milisegundos en el estado.
- **El efecto es la fuente de sus modificadores**: al aplicarse agrega los suyos con la fuente `efecto:<id>` y el nombre del efecto, y al terminar los quita con `Stats.quitarModificadores`. Así la explicación de un stat ya dice de dónde sale ("+4 (fuerza de gigante)").
- **Un efecto no se acumula consigo mismo**: aplicar uno que ya está renueva la duración (queda la mayor de las dos) y no duplica sus modificadores. La intensidad (veneno más fuerte por cada dosis) queda fuera de alcance.
- **Sin duración, permanente**: un efecto sin `duracion` dura hasta que su fuente lo quita (las razas, los traits y el hambre lo van a usar).
- **Todavía sin fuentes en el juego**: como los modificadores del punto 3, los efectos llegan al jugador con los consumibles (11), el combate (9), las heridas (19) y la magia (34). Esta spec deja el mecanismo, los datos mínimos y la interfaz.

### Por qué este orden

1. **Los datos** primero: el esquema y la validación, como las facciones.
2. **El mecanismo** sobre el actor: aplicar, avanzar, vencer, guardar.
3. **La interfaz** al final: muestra lo que hace el anterior.

---

## 1. Datos de los efectos

### Problema

No hay dónde definir un efecto. Cada sistema que los necesita (hambre, pociones, heridas, clima, hechizos) inventaría el suyo.

### Requisitos

- **EFD-1**: Los efectos están en `src/datos/efectos.json` (o en archivos de la carpeta `efectos/`), un array. No son definiciones de entidades: no heredan ni tienen `tipo`. Cada uno tiene:
  - `id` (el formato de los ids, único entre los efectos);
  - `nombre`: lo que se muestra ("envenenado"), no vacío;
  - `descripcion`: una frase corta para el jugador ("Pierdes vida poco a poco."), no vacía;
  - `perjudicial` (opcional, `false` por defecto): si es malo para quien lo tiene (la interfaz lo muestra distinto);
  - `duracion` (opcional): segundos de juego, mayor que 0; sin el campo, el efecto es permanente;
  - `modificadores` (opcional): una lista de `{ stat, tipo, valor }`, con `stat` uno de los stats (`STR`... `rangoVision`), `tipo` `suma` o `multiplicador` y, para un multiplicador, `valor` no negativo;
  - `periodico` (opcional): `{ cada, daño }` o `{ cada, curacion }`, con `cada` en segundos (mayor que 0) y la cantidad de vida mayor que 0; exactamente uno de los dos.
- **EFD-2**: Los esquemas son estrictos (un campo desconocido es un error) y los errores se informan con los de las definiciones, con el archivo, el id y el campo (`efectos.json: veneno: periodico.cada: ...`).
- **EFD-3**: `cargarDefiniciones` devuelve los efectos (`efectos`) y `Definiciones.recargar` los carga en el registro `Efectos`. `Efectos.obtener(id)` lanza `Efecto desconocido: <id>` si no existe.
- **EFD-4**: `npm run esquemas` genera `efectos.schema.json`, asociado en `.vscode/settings.json` a `efectos.json` y a `efectos/*.json`.
- **EFD-5**: Contenido mínimo: `veneno` (perjudicial, daño periódico), `regeneracion` (curación periódica) y `fuerza_de_gigante` (+`STR`, sin periódico).

### Criterios de aceptación

- `efectos.json` carga y tiene `veneno`, `regeneracion` y `fuerza_de_gigante`.
- Un efecto con un campo desconocido, sin `descripcion`, con `duracion` 0, con un `stat` que no existe, con `periodico` con `daño` y `curacion` a la vez (o sin ninguno) no se carga, y el error nombra el archivo, el id y el campo.
- Dos efectos con el mismo id no se cargan, y el error nombra los archivos.
- `Efectos.obtener('no_existe')` lanza `Efecto desconocido: no_existe`.
- El JSON Schema de los efectos está al día y rechaza campos desconocidos.

### Diseño propuesto

- `src/datos/esquemas/efectos.ts`: `esquemaEfecto` (zod, `strictObject`), `DatosEfecto`.
- `src/datos/cargarEfectos.ts`: como `cargarFacciones`, devuelve `{ efectos, errores }`; `TIPO_EFECTOS = 'efectos'`.
- `src/entidades/efectos/Efectos.ts`: el registro (`cargar`, `obtener`) y las operaciones de la especificación 2.

---

## 2. Efectos en el actor

### Problema

Archivos: `src/entidades/Actor.ts`, `src/utils/event-manager/eventManager.ts`, `src/entidades/serializacion.ts`.

Los modificadores no tienen duración: alguien tiene que quitarlos. Y no hay forma de que algo dañe o cure con el tiempo, salvo la regeneración natural.

### Requisitos

- **EFA-1**: Los efectos activos son estado de la instancia (`actor.efectos`, en el orden en que se aplicaron): `{ id, restante, desdeElPulso }`, con `restante` en milisegundos (sin el campo, permanente) y `desdeElPulso`, los milisegundos desde el último pulso periódico.
- **EFA-2**: `Efectos.aplicar(actor, id)` agrega el efecto con su duración y sus modificadores (fuente `efecto:<id>`, nombre el del efecto). Si ya lo tiene, se queda con la mayor duración restante (un permanente sigue permanente) y no duplica los modificadores. Emite `efectoAplicado`.
- **EFA-3**: `Efectos.quitar(actor, id)` lo quita con sus modificadores y emite `efectoTerminado`; devuelve si lo tenía.
- **EFA-4**: `Efectos.avanzar(actor, milisegundos)` hace pasar el tiempo para los efectos del actor, en orden:
  - un efecto periódico actúa una vez por cada `cada` segundos que se completan mientras está activo (el tiempo después de que vence no cuenta): el daño resta vida; la curación suma, sin pasar de la `saludMaxima` efectiva;
  - si el daño lo deja en 0 o menos, el actor muere (`Morir`) y se emite `muerte` sin atacante, con la `causa` (el nombre del efecto); los demás efectos no siguen;
  - un efecto cuyo `restante` llega a 0 termina (como `quitar`).
- **EFA-5**: El `EventManager`, al reprogramar a un actor, avanza sus efectos con el costo de la acción (después de la regeneración). Si un efecto lo mata, no vuelve a la cola (y si es el jugador, la partida termina).
- **EFA-6**: Un actor sin salud no recibe daño ni curación de los periódicos, pero sí sus modificadores y su duración.
- **EFA-7**: El daño de un efecto interrumpe el camino del jugador como cualquier daño (`vigilancia`).
- **EFA-8**: `serializar` guarda los efectos (id, restante y tiempo desde el pulso) y `deserializar` los restaura; los modificadores ya se guardan aparte (punto 3), así que no se duplican. Un efecto que ya no existe en los datos es un error que nombra el actor y el efecto.

### Criterios de aceptación

- Aplicar `fuerza_de_gigante` al jugador: `Efectos.activos(jugador)` lo tiene, `STR` sube según el efecto y la explicación lo nombra; aplicarlo otra vez no duplica el modificador.
- Aplicarlo con 10 segundos restantes renueva la duración a la completa; con más restante que la duración (no pasa hoy, pero un permanente sí), se queda con la mayor.
- Avanzar la duración completa de `fuerza_de_gigante`: el efecto termina, el `STR` vuelve a la base y se emite `efectoTerminado`.
- `veneno` con 1 de daño cada 2 segundos: avanzar 5 segundos quita 2 de vida; avanzar 1 y otra vez 1, 1 (los restos se acumulan).
- Avanzar mucho más que la duración del veneno solo hace el daño de su duración.
- `regeneracion` no pasa de la `saludMaxima`.
- Un goblin con poca vida y envenenado muere al avanzar: no está en el mapa ni en la cola, y se emite `muerte` con `causa` y sin `atacante`.
- En la cola de turnos: el jugador envenenado que espera varios turnos pierde vida según el tiempo que pasó; un goblin que muere por el veneno no vuelve a actuar; el jugador que muere así termina la partida.
- El jugador siguiendo un camino envenenado interrumpe el camino al recibir el daño.
- `quitar` devuelve `false` si no lo tenía y no emite nada.
- Un efecto permanente (en un mock) no vence nunca.
- `serializar` y `deserializar` conservan los efectos y los modificadores (sin duplicarlos); con un efecto que ya no existe, el error nombra el efecto.

### Diseño propuesto

- `Entidad` y `Actor` tienen `efectos?: EfectoActivo[]` (en el `Actor`, `[]` desde que se crea).
- `Efectos.avanzar` importa `Morir` directamente (no `Acciones`), para que el `EventManager` lo pueda importar sin ciclos que dejen algo en `undefined`.
- Eventos nuevos: `efectoAplicado` y `efectoTerminado` (`{ actor, efecto }`, con la definición del efecto). `muerte` pasa a tener `atacante` opcional y `causa` opcional.

### Fuera de alcance

Las fuentes de efectos en el juego (consumibles, armas, trampas, hechizos), la intensidad y la acumulación, la resistencia a un efecto, efectos sobre los tiles (fuego en el suelo) y que la IA reaccione a ellos (huir envenenada).

---

## 3. Mostrar los efectos

### Problema

Un efecto que no se ve confunde: la vida baja sola, la fuerza sube sin motivo. El principio transversal pide que pasar el mouse explique y que el color no sea la única forma de dar información.

### Requisitos

- **EFI-1**: El sidebar muestra los efectos activos del jugador, cada uno con su nombre y, si no es permanente, el tiempo que le queda (`envenenado 12 s`, `bendecido 5 min`, `bien alimentado 2 h`), redondeado hacia arriba en la unidad. Al pasar el mouse, su descripción (`title`).
- **EFI-2**: Los perjudiciales se distinguen por el color y por una marca de texto (`!` antes del nombre), no solo por el color.
- **EFI-3**: `sincronizarSidebar` copia los efectos al store solo si cambiaron.
- **EFI-4**: La consola avisa al jugador cuando empieza y cuando termina uno de sus efectos (`Te afecta: envenenado.` / `Ya no te afecta: envenenado.`), y una muerte por un efecto que el jugador ve (`El goblin ha muerto: envenenado.`, `Has muerto: envenenado.`).

### Criterios de aceptación

- `tiempoRestante` formatea 12 300 ms como `13 s`, 5 minutos como `5 min`, 61 segundos como `2 min`, 2 horas como `2 h`; un permanente, sin tiempo.
- Con el jugador envenenado y con fuerza de gigante, `sincronizarSidebar` deja en el store los dos, en orden, y el sidebar muestra `! envenenado 20 s` con el `title` de la descripción y `fuerza de gigante 1 min`.
- Dos llamadas a `sincronizarSidebar` sin cambios no vuelven a escribir los efectos en el store.
- Aplicarle un efecto al jugador escribe `Te afecta: ...` en la consola; a un goblin, nada. Al terminar, `Ya no te afecta: ...`.
- Un goblin visible que muere envenenado escribe en la consola `... ha muerto: envenenado.`; uno que no se ve, nada.

### Diseño propuesto

- `vistas/gamescreen/utils/describirEfecto.ts`: `tiempoRestante(ms)` y `efectosParaElSidebar(actor)` (`{ id, nombre, descripcion, perjudicial, restante }`).
- Store: `efectosJugador: EfectoMostrado[]`.
- `vistas/gamescreen/utils/mensajesDeEfectos.ts`, suscrito en `GameScreenVC` como los otros mensajes; `mensajesDeCombate` cubre la muerte con `causa`.

### Fuera de alcance

Mostrar los efectos de otros actores (al mirarlos o en el tooltip) y la pantalla del personaje (punto 12).

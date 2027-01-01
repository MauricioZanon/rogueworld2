# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

RogueWorld 2: roguelike por turnos con gráficos ASCII. Electron + React 19 + TypeScript, renderizado del mapa con PIXI.js 7, estado global con Zustand 3. Todo el código, los nombres y los commits están en español; mantener esa convención. Los textos que ve el jugador (interfaz, consola, motivos, descripciones, nombres en los datos) y los `id` de `src/datos/*.json` (ver `src/datos/CLAUDE.md`) van en **inglés**; los errores para el desarrollador (validación de datos, `console.warn`) siguen en español.

## Comandos

- `npm run dev`: levanta el dev server de webpack (puerto 4000) y, cuando responde, compila y abre Electron. Es la forma normal de correr el juego.
- `npm run dev:react` / `npm run dev:electron`: las dos mitades por separado (siempre `dev:react` primero).
- Compilar sin levantar nada (útil para verificar cambios): `npx webpack --config webpack/react.webpack.js --mode development` y lo mismo con `webpack/electron.webpack.js`.
- `npm run lint`: ESLint con `--fix` sobre `src/` (modifica archivos). Para solo revisar: `npx eslint src/`. La configuración es `eslint.config.js` (configuración plana de ESLint 9, con typescript-eslint 8).
- `npm test`: todos los tests de `tests/` (salvo las curvas de balance). Un archivo: `npx jest tests/mapa/Posicion.test.ts`; un test por nombre: `npx jest -t "nombre del test"`.
- `npm run test:balance`: las curvas de balance (`tests/balance/curvas*.test.ts`, `equipo.test.ts`) y los presupuestos de una partida larga (`tests/rendimiento/`), el proyecto `balance` de Jest (`jest.balance.config.js`), ≈ 15 min (un archivo solo: `npx jest --config jest.balance.config.js tests/balance/curvas.test.ts`). `npm run balance -- [--nivel N] [--enemigo id] [--peleas N] [--semilla s]`: el reporte de balance, en `.balance/reporte.md`. Ver `docs/herramientas-de-balance.md`.
- `npm run typecheck`: `tsc --noEmit` sobre `src/`, `electron/` y `tests/`.
- `node herramientas/jugar.js [opciones] [pasos...]` (o `npm run jugar -- ...`): abre el juego sin el dev server, hace una lista de pasos (teclas, clics, `foto`, `texto`) y lo cierra; las capturas quedan en `.jugar/fotos/`. Para ver un cambio de la interfaz o del mapa funcionando: `node herramientas/jugar.js --nueva F9 foto`. Ver `docs/jugar-desde-la-consola.md`.
- `npm run empaquetar`: compila en modo producción y arma la app, sin instalador, en `packages/` (en Windows, `packages/win-unpacked/`) con electron-builder. Sirve para comprobar que el empaquetado sigue funcionando después de actualizar dependencias.
- `npm run esquemas`: regenera los JSON Schema de los datos (`src/datos/esquemas/*.schema.json`) después de cambiar un esquema.
- `.claude/settings.json`: al terminar cada turno, un hook (`.claude/hooks/verificar.js`) corre `typecheck` y ESLint si cambió algo en `src/`, `electron/` o `tests/`, y si fallan, Claude no termina hasta arreglarlo (una vez; si sigue fallando, lo avisa).
- CI (`.github/workflows/ci.yml`): en cada push corre `typecheck`, `test`, `test:balance` y ESLint sobre `src/` con `--max-warnings 0`, así que un aviso de lint lo hace fallar.

## Tests y tipos

- La compilación la hace Babel (`babel.config.js`), que solo quita los tipos: un error de tipos **no** rompe el build ni los tests. Después de cambiar código, correr `npm run typecheck` además de `npm test`.
- Jest usa `babel-jest` (la misma configuración de Babel que el build) con entorno `jsdom`.
- Para tests deterministas, fijar la semilla con `RNG.setSemilla(...)` y, si se regenera el mundo, llamar a `Mapa.reiniciar()` (ver `tests/mapa/GeneracionMundo.test.ts`).
- Los helpers de los tests (tiempo, luz, inventario y recetas fijos) y cómo mockear las definiciones están en `tests/CLAUDE.md`.

## Reglas para todo el código

- Toda la lógica de juego que modifica el mundo vive en `src/entidades/acciones/` y se invoca con el objeto `Acciones`. Las acciones devuelven `true` si consumieron el turno, y no reprograman al actor ni avanzan el reloj: de eso se encarga el `EventManager`.
- La lógica no conoce a la vista: avisa lo que pasa por el bus `utils/eventos/Eventos.ts`, y ningún archivo de `entidades/` ni `mapa/` importa el store.
- Todo el azar sale de `utils/RNG/RNG.ts`: nunca usar `Math.random`. Lo que depende de una posición usa `getAleatorioDePosicion`, que no consume números de la secuencia.
- Nada de Node en `src/`: el renderer corre sin acceso a Node. Lo que lo necesita va en `electron/` y llega por el `preload`.
- Los datos del juego están en `src/datos/*.json` y se validan con zod. Un campo nuevo se agrega en el esquema (y después `npm run esquemas`), nunca escribiendo un tipo a mano.
- Las definiciones son compartidas e inmutables; los actores y los items guardan solo su estado. Un stat se lee siempre con `Stats.valor(actor, stat)`.
- El estado nuevo se guarda: el global se reinicia en `reiniciarEstadoDePartida` y se guarda en `utils/partida/guardado.ts`; el de un actor va en `entidades/serializacion.ts`. Cada spec incluye el criterio "guardar y cargar conserva X".
- Ojo con los ciclos de imports alrededor de `Acciones` y el `EventManager`: un ciclo deja una referencia en `undefined` (ver `src/entidades/CLAUDE.md`).

## Dónde está cada cosa

Cada parte grande tiene su propio `CLAUDE.md` con lo general de esa carpeta, y se carga solo al trabajar ahí:

- `src/datos/`: los JSON del juego, sus esquemas y la validación (`src/datos/CLAUDE.md`).
- `src/entidades/`: entidades, stats, items y acciones (`src/entidades/CLAUDE.md`); los estados de la IA, en `src/entidades/AI-states/CLAUDE.md`.
- `src/mapa/`: chunks, tiles, coordenadas y el mundo inicial (`src/mapa/CLAUDE.md`).
- `src/utils/`: la cola de turnos, el azar y el reloj (`src/utils/CLAUDE.md`); la partida y el guardado, en `src/utils/partida/CLAUDE.md`.
- `src/vistas/` y `src/store/`: la interfaz, el game loop, el teclado y las ventanas (`src/vistas/CLAUDE.md`).
- `tests/`: `tests/CLAUDE.md`.
- `electron/`: el proceso principal y el `preload`.

Cada sistema del juego tiene un archivo en `docs/` con lo que hace y cómo está implementado. Esos archivos no se cargan solos: **antes de cambiar un sistema, leer su documento**, y al terminar, actualizarlo. Cuando un texto dice "ver X", X es una sección de un `CLAUDE.md` de carpeta o un documento de `docs/`:

- Actores, Stats, Items y Acciones: `src/entidades/CLAUDE.md`.
- Turnos (la cola, el costo de las acciones, la regeneración, el azar y el reloj): `src/utils/CLAUDE.md`; los estados de la IA, en `src/entidades/AI-states/CLAUDE.md`.
- Guardado: `src/utils/partida/CLAUDE.md`.
- El mundo inicial: `src/mapa/CLAUDE.md`.

- Pilas de items (`docs/pilas-de-items.md`): items apilables, cantidades, juntar y separar.
- Equipo (`docs/equipo.md`): ranuras, armas y armaduras, equipar y quitar.
- Desgaste y reparación (`docs/desgaste-y-reparacion.md`): la durabilidad de los items, lo gastado y lo roto, el botín gastado y reparar.
- Materiales y equipo (`docs/materiales-y-equipo.md`): los escalones del equipo, los metales y sus vetas, los talleres, las cualidades, la plata, las ballestas y la munición, y los libros que enseñan skills.
- Consumibles (`docs/consumibles.md`): usar, comer y beber items (`usoComp`).
- Skills (`docs/skills.md`): experiencia, niveles, práctica y bonificaciones.
- Razas (`docs/razas.md`): modificadores, skills, necesidades y relaciones por raza.
- Traits (`docs/traits.md`): ventajas y defectos, y las reglas para elegirlos.
- Creación de personaje (`docs/creacion-de-personaje.md`): trasfondos, personajes armados, puntos y la pantalla de creación.
- Combate (`docs/combate.md`): tiradas de ataque, daño, crítico, armadura y peligrosidad.
- Ataques a distancia (`docs/ataques-a-distancia.md`): disparar, arrojar, munición y trayectoria.
- Stamina (`docs/stamina.md`): la stamina, el estorbo de la armadura, el encumbrance, la velocidad por especie y correr.
- Sigilo (`docs/sigilo.md`): andar sigiloso, la sospecha de los NPC, el ruido leve y el golpe a traición.
- IA táctica (`docs/ia-tactica.md`): rodear, manadas, rastrear, emboscadas, nocturnos y turnarse para recuperar el aliento.
- Barreras (`docs/barreras.md`): puertas, llaves, forzar, trancas, romper, ruido y mecanismos. No confundir con Barreras mágicas.
- Simulación por cercanía (`docs/simulacion-por-cercania.md`): actores activos y dormidos por chunk.
- Actividades (`docs/actividades.md`): acciones de varios turnos, interrupciones y velocidad.
- Facciones (`docs/facciones.md`): relaciones entre facciones y quién es enemigo de quién.
- Efectos (`docs/efectos.md`): efectos temporales, periódicos y sus modificadores.
- Partes del cuerpo (`docs/partes-del-cuerpo.md`): dónde pega un golpe, armadura por parte, consecuencias, fracturas, dolor y curación.
- Necesidades (`docs/necesidades.md`): hambre, sed y cansancio, comer, beber y dormir.
- Luz y fuego (`docs/luz-y-fuego.md`): iluminación, visión en la oscuridad, luces portátiles y fuego.
- Recolección (`docs/recoleccion.md`): herramientas y sus cualidades, y los recursos del mapa.
- Recetas y crafteo (`docs/crafteo.md`): recetas, componentes y la pantalla de crafteo.
- Aprender recetas (`docs/aprender-recetas.md`): qué recetas conoce un actor, leer y aprender con la práctica.
- Construcción y muebles (`docs/construccion.md`): construir, desarmar, camas, herrería y el modo construir.
- Contenedores (`docs/contenedores.md`): cofres, mochilas y la pantalla para pasar items.
- Fauna y caza (`docs/fauna-y-caza.md`): animales, provocación, cadáveres y población.
- Criaturas (`docs/criaturas.md`): los rasgos (resistencias, regenerarse, aterrar, volar), los jefes con nombre y las criaturas de cada nivel.
- Heridas y enfermedades (`docs/heridas-y-enfermedades.md`): golpes que hieren, efectos que evolucionan y comida perecedera.
- Clima y temperatura (`docs/clima-y-temperatura.md`): calendario, tiempo que hace, temperatura, frío y calor.
- Aldeas, NPC y comercio (`docs/aldeas.md`): rutinas, reputación, comercio, maestros, conversación y la aldea.
- Encargos (`docs/encargos.md`): lo que piden las aldeas, el plazo, la recompensa, fallar, el descuento por reputación y la ventana `Jobs`.
- Magia y Aprender hechizos (`docs/magia.md`): maná, hechizos, lanzarlos y aprenderlos, santuarios.
- Transitabilidad por actor (`docs/transitabilidad.md`): quién pisa qué terreno y terrenos peligrosos.
- Barreras mágicas (`docs/barreras-magicas.md`): sellos, roca viva, agua sumergida y el pantano.
- Contenido mágico (`docs/contenido-magico.md`): NPC que lanzan hechizos, items mágicos, alquimia y la bóveda.
- Biomas (`docs/biomas.md`): clima, terreno, recursos y fauna de la superficie.
- Locaciones (`docs/locaciones.md`): regiones, qué locación hay en cada una, sus fábricas y sus variantes.
- El subsuelo profundo (`docs/subsuelo-profundo.md`): los niveles 2 a 5, sus biomas, las escaleras, las vetas mágicas, quién vive ahí y sus locaciones.
- Niveles del mundo (`docs/niveles-del-mundo.md`): el peligro de cada lugar, la amenaza que crece con el tiempo en lo que falta explorar, los grupos de enemigos (`encuentros.json`) y las tablas de botín (`botin.json`) por nivel.
- Mapa del mundo (`docs/mapa-del-mundo.md`): lo explorado, rumores, notas y viajar.
- Seguidores (`docs/seguidores.md`): quién acompaña al jugador, el cupo, las órdenes, cambiar de lugar, el sueldo, la lealtad y de dónde salen.
- Domar y criar (`docs/domar-y-criar.md`): amansar animales con comida, el corral y su forraje, la leche, los huevos, la lana y las crías.
- Monturas y carros (`docs/monturas-y-carros.md`): montar, desmontar, comprar una montura, arrastrar un carro y los pasos estrechos.
- Pesca y botes (`docs/pesca-y-botes.md`): los peces de cada agua, la caña, la carnada, la nasa, el hoyo en el hielo y la balsa.
- Jugar desde la consola (`docs/jugar-desde-la-consola.md`): abrir el juego, mandarle teclas y clics y sacar capturas, sin jugar a mano.
- Ayuda en el juego (`docs/ayuda-en-el-juego.md`): las descripciones de los datos, lo que conoce el personaje, la enciclopedia, examinar y los consejos de primera vez.
- Balance (`docs/balance.md`): qué tan difícil tiene que ser cada pelea, los perfiles, el ritmo de las skills y cómo agregar una criatura o un arma.
- Herramientas de balance (`docs/herramientas-de-balance.md`): la arena, los bots, los perfiles por nivel, los escenarios, el reporte y las curvas objetivo, en `tests/balance/`.
- Partidas largas (`docs/partidas-largas.md`): descargar los chunks lejanos, la memoria resumida, el guardado comprimido, los pasos grandes, esperar y los presupuestos.
- Renovación del mundo (`docs/renovacion-del-mundo.md`): plantas que vuelven a dar, la cría de la fauna, los mercaderes que reponen y el invierno en el terreno.
- Agricultura, cocina y conservación (`docs/agricultura-y-conservacion.md`): lo que se pudre según la temperatura, el agua, los cultivos, cocinar y conservar.
- Refugio y base (`docs/refugio-y-base.md`): techos, habitaciones cerradas, muros de piedra, la chimenea, trabar puertas, lazos y pozos.
- Menú de debug (`docs/menu-de-debug.md`): solo en desarrollo, `F9`; cambiar al jugador, los items, el mundo, el reloj y los actores sin jugar hasta ahí.

## Especificaciones

Las mejoras planificadas están en `specs/` y se implementan con spec driven development: tests de los criterios de aceptación primero, después la implementación, y por último actualizar el estado en la tabla de la especificación y la documentación: el archivo del sistema en `docs/` (o uno nuevo, agregado al índice de arriba) y, si cambia algo general, el `CLAUDE.md` de la carpeta. Respetar el orden y las dependencias indicados en la especificación. Cuando todos los puntos de una especificación están hechos, se mueve a `specs/archivo/`.

`specs/hoja-de-ruta.md` es el índice de la hoja de ruta (lo general y el orden); el qué y el porqué de cada punto está en `specs/hoja-de-ruta/`, un archivo por punto. Leer solo el del punto en el que se trabaja; un punto nuevo suma su archivo y su fila en el índice.

## Estilo

Indentación con tabs, comillas simples, comas finales en literales multilínea (ver `eslint.config.js` y `.prettierrc`).

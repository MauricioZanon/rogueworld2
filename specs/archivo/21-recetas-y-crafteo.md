# Especificación: recetas y crafteo

Punto 21 de la hoja de ruta (`hoja-de-ruta.md`). Hasta ahora los items se encontraban hechos o salían de recolectar. Con esto, el jugador **fabrica** cosas con lo que recolecta: un cuchillo y un hacha de piedra, antorchas, una fogata, carne asada, vendas, un arco con flechas y ropa de cuero. Las recetas están en los datos (`recetas.json`), craftear es una actividad (como recolectar: lleva su tiempo, se interrumpe y se retoma) y cada receta practica una skill de crafteo. Una pantalla lista las recetas por categoría, con búsqueda, primero las que se pueden hacer con lo que hay cerca y, de las demás, qué falta.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos: recetas, skills de crafteo y el ritmo | Hecho | — |
| 2 | Craftear | Hecho | 1 |
| 3 | Contenido | Hecho | 1 |
| 4 | Interfaz | Hecho | 2 |

### Decisiones de diseño (diciembre 2026)

- **Las recetas son datos, no definiciones**: `recetas.json` es una lista con id (como las skills o los efectos), validada al cargar contra las definiciones (los items y las features que nombra) y las skills. No heredan.
- **Componentes con alternativas**: cada componente es una lista de alternativas (`[{ id, cantidad }]`), y se usa la primera que alcanza, en el orden de los datos (la antorcha se hace con fibra o con aceite). Los componentes se gastan; las **herramientas** no: son cualidades con nivel (`CORTAR` 1), como en la recolección.
- **Lo que hay cerca**: los componentes y las herramientas salen del inventario del actor (y, las herramientas, también de lo puesto) y de los items del suelo de su tile y de los de al lado. Se gasta primero lo del inventario. Nada podrido sirve de componente. Una receta puede pedir además estar junto a una feature (`cerca`: la carne se asa junto a una fogata, un brasero o un fuego) o algo con qué encender (`encender`: la fogata, con las mismas reglas que una luz).
- **Craftear es una actividad** (`craftear`): dura el `tiempo` de la receta dividido por el stat nuevo `ritmoDeCrafteo` (100 %). Los componentes se gastan **al terminar**: así pausar, retomar y guardar no necesitan guardar qué se apartó, y si en el medio falta algo, se pausa sola con el motivo (`Missing: 2 branches.`). Se interrumpe como las demás.
- **El resultado** es un item (al inventario lo que entra, el resto al suelo del actor, como en la recolección) o una feature (la fogata), que se pone en un tile de al lado libre: transitable, sin agua, sin feature, sin actor ni items. Si hay uno solo, va ahí; si hay varios, se pide la dirección. Construir de verdad (elegir el lugar con el mouse, muros, muebles) es el punto 23.
- **Skills de crafteo**: `carpinteria` (madera y piedra: herramientas, armas, antorchas), `sastreria` (cuero y fibra: ropa y vendas), `cocina` y `herbolaria`. Aplican cuando se craftea una receta suya (`aplica: crafteo`, como `ataque` aplica al atacar con su arma): cada nivel suma 10 % al `ritmoDeCrafteo` de esa receta, y no a las de otra skill. Una receta puede pedir un nivel mínimo de su skill (el arco, la armadura de cuero). Terminar una receta practica su skill un punto por minuto de `tiempo` (al menos uno). La **herrería** llega con el yunque (23): sin él no hay recetas de metal.
- **Todas las recetas se conocen**: aprenderlas es el punto 22.
- **La IA no craftea.**
- **Guardar y cargar conserva** la actividad de craftear (en curso o pausada, con la receta, el lugar de la feature y el progreso), lo crafteado (items en el inventario o en el suelo, la fogata: una diferencia del chunk) y la experiencia de las skills.

### Por qué este orden

1. **Los datos**: las recetas, las skills nuevas y el stat, validados al cargar.
2. **Craftear**: qué se puede hacer con lo que hay cerca, la actividad y el resultado.
3. **El contenido**: los items nuevos y las recetas.
4. **La interfaz**: la pantalla de crafteo, el comando, el panel de la actividad y la consola.

---

## 1. Datos: recetas, skills de crafteo y el ritmo

Archivos: `src/datos/esquemas/recetas.ts`, `src/datos/cargarRecetas.ts` (nuevos), `src/datos/cargarDefiniciones.ts`, `src/datos/index.ts`, `src/datos/esquemas/skills.ts`, `src/entidades/crafteo/RegistroDeRecetas.ts` (nuevo, sin dependencias), `src/entidades/stats/`, `src/entidades/skills/bonificaciones.ts`.

### Requisitos

- **RCD-1**: Una receta de `recetas.json`: `id`; `categoria` (`herramientas`, `armas`, `ropa`, `comida`, `medicina` o `fuego`); `resultado` (`{ id, cantidad? }`: un item o una feature; 1 por defecto); `componentes` (al menos uno: cada uno, una lista de al menos una alternativa `{ id, cantidad? }`); `herramientas` (opcional: `[{ cualidad, nivel? }]`, nivel 1 por defecto); `encender` (opcional, `true`); `cerca` (opcional: ids de features, al menos uno); `skill` y `nivel` (opcionales; `nivel`, entero ≥ 0, pide `skill`); `verbo` (opcional: `cook`; por defecto `make`, o `build` si el resultado es una feature) y `tiempo` (segundos, > 0).
- **RCD-2**: Al cargar se valida, con el archivo, el id y el campo: que el resultado sea un item o una feature (una feature, de a una; un item, apilable si sale más de uno), que los componentes sean items, que `cerca` sean features, que `skill` sea una skill de crafteo y que los ids no se repitan. `cargarDefiniciones` devuelve las recetas en `recetas` y `Definiciones.recargar` las carga en `RegistroDeRecetas` (`obtener`, `existe`, `todas`).
- **RCD-3**: `aplica` de las skills acepta `crafteo`: la skill aplica cuando el actor craftea una receta suya (la vista `vistaDelCrafteo(actor, receta)`, como la de un ataque arrojado).
- **RCD-4**: El stat derivado `ritmoDeCrafteo` (base 100, en %, mínimo 10).

### Criterios de aceptación

- Las recetas de los datos cargan; una con un resultado que no existe, un componente que es un terreno, una feature en `cerca` que no existe, una skill que no es de crafteo o `nivel` sin `skill` no carga, y el error nombra el archivo, la receta y el campo.
- Una receta que da 5 de un item no apilable, o 2 fogatas, no carga.
- `Stats.valor(jugador, 'ritmoDeCrafteo')` es 100; con `carpinteria` en el nivel 2, es 120 en la vista de una receta de carpintería y 100 en la de una de cocina.

---

## 2. Craftear

Archivos: `src/entidades/crafteo/crafteo.ts` (nuevo), `src/entidades/actividades/craftear.ts` (nueva), `src/entidades/actividades/Actividades.ts`, `src/utils/eventos/Eventos.ts`.

### Requisitos

- **CRA-1**: `itemsCercanos(actor)`: los items del inventario y del suelo del tile del actor y de los de al lado, en ese orden, sin los podridos. `nivelDeCualidadCerca(actor, cualidad)`: el mayor nivel entre lo que lleva (también puesto) y los items del suelo cercano.
- **CRA-2**: `planDeReceta(actor, receta)`: para cada componente, la primera alternativa que alcanza con lo que hay cerca, descontando lo que ya usan los componentes anteriores; o, si ninguna alcanza, que falta.
- **CRA-3**: `faltantes(actor, receta)`: lo que falta, en este orden: el nivel de la skill (`woodworking 1`), las herramientas (`a tool to cut (like a rusty dagger)`, con el primer item de los datos que la tiene; con nivel 2 o más, `a tool to dig at level 2 (like a pickaxe)`), algo con qué encender (`something to light it with (like a tinderbox)`), la feature cercana (`to be next to a campfire, a brazier or a fire`) y los componentes (`2 branches`; con alternativas, `2 plant fibers or a flask of lamp oil`). `motivoParaNoCraftear(actor, receta, origen?)` es `Missing: ` y los faltantes separados por `; `, con un punto; con una feature de resultado, además, el lugar (CRA-5).
- **CRA-4**: `duracionDeCrafteo(actor, receta)`: `tiempo × 100 / ritmoDeCrafteo` (en la vista de la receta), en ms.
- **CRA-5**: Una receta de feature necesita un lugar: `lugaresParaLaFeature(actor)` son los tiles de al lado transitables, sin `AGUA`, sin feature, sin actor y sin items. Sin ninguno, el motivo es `There's no room next to you to build it.`; con un `origen` que no es uno de ellos, `You can't build it there.`.
- **CRA-6**: La actividad `craftear` (`Actividades.empezar(actor, 'craftear', { receta, origen? })`): dura lo de CRA-4, su motivo para empezar, retomar o seguir es el de CRA-3 (una receta que no existe, `You don't know how to make that.`, y una de feature sin lugar elegido, `Choose where to build it.`), y en cada paso se pausa con él si falta algo. Sus nombres son los de la receta (`make a stone axe` y `Making a stone axe`; `build a campfire`; `cook a piece of roasted meat`). Es `silenciosaAlTerminar`.
- **CRA-7**: Al terminar (`completarCrafteo`): gasta los componentes del plan (primero del inventario, después del suelo, en el orden de CRA-1), crea el resultado (un item: al inventario lo que entra por peso y el resto al tile del actor; una feature: en el `origen`, y recalcula el FOV del jugador si la ve), practica la skill (`max(1, round(tiempo / 60))` puntos) y emite `craftear` (`actor`, `receta`, `obtenidos`, `enElSuelo` y, con una feature, `tile`).

### Criterios de aceptación

- Con 1 piedra, 1 rama y 2 de fibra en el inventario, el cuchillo de piedra se puede hacer; sin la fibra, el motivo es `Missing: 2 plant fibers.`. Las ramas en el suelo de al lado también sirven; las de dos tiles más allá, no.
- La antorcha se hace con fibra si hay y, si no, con aceite. Una receta que pide 2 ramas en un componente y 1 en otro necesita 3.
- El hacha de piedra sin nada que corte dice `Missing: a tool to cut (like a rusty dagger).`; con un cuchillo de piedra en el suelo de al lado, se puede.
- Hacer el hacha de piedra (900 s) dura 900 s; con `carpinteria` en el nivel 5, 600 s. Al terminar, el jugador tiene el hacha, ya no tiene la piedra, la rama y la fibra que usó, practicó `carpinteria` y se emitió `craftear`.
- La carne se asa solo junto a una fogata; la carne podrida no sirve.
- La fogata pide con qué encender y un lugar libre al lado; al terminar, el tile elegido tiene la fogata, que ilumina.
- El arco corto con `carpinteria` en 0 dice `Missing: woodworking 1; ...`.
- Ver un goblin pausa el crafteo; retomarlo sigue con el progreso. Si mientras tanto se soltó un componente lejos, retomar no se puede y el motivo dice qué falta.
- Guardar y cargar con un crafteo pausado a la mitad y retomarlo da lo mismo que no haber guardado.

---

## 3. Contenido

### Requisitos

- **CRC-1**: Skills `carpinteria` (`woodworking`), `sastreria` (`tailoring`), `cocina` (`cooking`) y `herbolaria` (`herbalism`), de crafteo, `+10` a `ritmoDeCrafteo` por nivel.
- **CRC-2**: Items nuevos: el cuchillo de piedra (`CORTAR` 1, un arma corta débil), el hacha de piedra (`TALAR` 1 y `CORTAR` 1, un hacha débil), la carne asada (se come, quita más hambre que la cruda y tarda más en pudrirse) y la cataplasma de milenrama (se usa: quita el sangrado, la herida y la infección, y aplica regeneración; se pudre).
- **CRC-3**: Recetas: cuchillo de piedra, hacha de piedra (con `CORTAR`), antorcha (rama y fibra o aceite), fogata (troncos o ramas y piedras, con qué encender), carne asada (junto al fuego, `cocina`), venda (fibra, `sastreria`), cataplasma (milenrama, `herbolaria`), arco corto (`carpinteria` 1, con `CORTAR`), flechas (5, con punta de piedra o de hueso) y armadura de cuero (`sastreria` 1, con `CORTAR`).

### Criterios de aceptación

- Con lo que da el claro inicial (piedras, ramas, pasto para la fibra) se puede hacer un cuchillo de piedra, y con él, un hacha de piedra.
- Cada categoría tiene al menos una receta, y cada skill de crafteo tiene al menos una receta.

---

## 4. Interfaz

Archivos: `src/vistas/gamescreen/components/VentanaCrafteo.tsx`, `src/vistas/gamescreen/controllers/controlCrafteo.ts`, `src/vistas/gamescreen/utils/mensajesDeCrafteo.ts` (nuevos), `controllers/teclas.ts`, `controllers/comandos.ts`, `controllers/barraDeAcciones.ts`, `controllers/accionesDelJugador.ts`, `controllers/PlayerViewController.ts`, `store/store.ts`.

### Requisitos

- **CRI-1**: Comando `craftear` (`Craft`, teclas `m` y `&`, en la barra): abre la pantalla de crafteo (`ventana: { tipo: 'crafteo' }`). Con la partida terminada, no.
- **CRI-2**: La pantalla lista las recetas de la categoría elegida (`All` y las que tienen recetas: `Tools`, `Weapons`, `Clothing`, `Food`, `Medicine`, `Light and fire`; con un clic o con Tab) cuyo nombre contiene la búsqueda (se escribe con el teclado; Backspace borra), en dos grupos: `Can make` y `Missing something`, cada uno en el orden de los datos. Las que no se pueden hacer están deshabilitadas con el motivo. Al resaltar una, al lado: qué es (la descripción del item), los componentes, las herramientas, lo que pide cerca, la skill (cada línea con `✓` o `✗`) y el tiempo.
- **CRI-3**: Elegir una receta (un clic o Enter) cierra la pantalla y empieza a craftearla. Si es de una feature y hay varios lugares, pide la dirección (`accionPendiente`); con uno, la pone ahí. Si no se puede, la consola dice por qué.
- **CRI-4**: El panel de la actividad dice qué se hace (`Making a stone axe`) y la consola avisa al dejar de hacerlo (`You stop making a stone axe: you see a goblin.`) y al terminar: `You make a stone axe.`, `You make 5 arrows.`, `You build a campfire.`; si algo no entró, `You can't carry ...: it's on the ground.`.
- **CRI-5**: La ayuda explica las teclas de la pantalla (Tab y escribir). La pantalla del personaje muestra `ritmoDeCrafteo` (`Crafting speed`) y las skills nuevas.

### Criterios de aceptación

- `m` abre la pantalla de crafteo; la tecla de la ayuda la muestra en `Actions`.
- Con lo necesario para el cuchillo de piedra, aparece en `Can make`; el arco, en `Missing something`, deshabilitado con su motivo.
- Escribir `axe` deja solo el hacha de piedra; Tab pasa a la categoría siguiente.
- Elegir el cuchillo cierra la pantalla y el jugador empieza a hacerlo; al terminar, la consola dice `You make a stone knife.`.
- Con la fogata y dos lugares libres, elegirla pide la dirección; una tecla de movimiento la pone ahí.

### Fuera de alcance

Aprender recetas (22); construir en el mapa con vista previa, muebles, el banco de trabajo y el yunque (23), y con ellos la herrería; craftear varias unidades de una vez; elegir a mano qué alternativa usar; desarmar items; la calidad de lo crafteado; que el resultado herede cuándo se pudre de sus componentes; que la IA craftee; cocinar en recipientes y conservar comida (31).

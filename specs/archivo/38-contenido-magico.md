# Especificación: contenido mágico

Punto 38 de la hoja de ruta (`hoja-de-ruta.md`), el último de la Fase 6. Con el maná, los hechizos, las escuelas y las barreras mágicas hechos (34 a 37), esto agrega el **contenido** que los usa: **enemigos que lanzan hechizos** (el chamán goblin pasa a ser mago, y un nigromante), **items mágicos** (armas con efectos, un bastón, anillos y amuletos en dos ranuras nuevas, y el pico rúnico que la spec del 37 dejó pendiente), **pociones que se craftean** (la alquimia, con la herbolaria) y una **locación de alto nivel** que combina varias barreras.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Enemigos que lanzan hechizos | Hecho | — |
| 2 | Items mágicos: anillos, amuletos y armas encantadas | Hecho | — |
| 3 | Alquimia | Hecho | — |
| 4 | La bóveda arcana | Hecho | 1, 2 |
| 5 | Interfaz | Hecho | 1 a 4 |

### Decisiones de diseño (diciembre 2026)

- **Un NPC conoce los hechizos de su definición** (`hechizosIniciales`, como `recetasIniciales`): no se guardan, se deducen de los datos. Lanza con las mismas reglas que el jugador (`Acciones.lanzar`: maná, chance, contragolpe, potencia de su escuela) y **de memoria**: la IA no lee pergaminos.
- **La IA elige el primer hechizo de sus datos que sirve** contra el enemigo más cercano (el orden de `hechizosIniciales` es la prioridad): dañino, que le llega, que no alcanza a nadie que no sea su enemigo (ni a él mismo) y, si solo aplica efectos, que el enemigo no los tenga todos. Sin hechizo que sirva (o sin maná), pelea como antes. Con poca vida, se cura con un hechizo propio si no tiene un item que le sirva.
- **Dos ranuras nuevas, de un item cada una**: `cuello` (un amuleto) y `anillo` (un anillo). Un solo anillo: dos piden elegir la ranura al equipar, y por ahora no hace falta.
- **Lo que da un item puesto** son `modificadores` (como hasta ahora: fuerza, maná, abrigo, armadura) o **efectos concedidos** (`concede`): mientras lo tiene puesto, el actor cuenta como si tuviera esos efectos (respirar bajo el agua deja pasar el agua profunda; la luz mágica ilumina), sin duración y sin guardarlos. Un efecto concedido no puede tener modificadores ni daño o curación periódicos (lo que cambia stats va en `modificadores`): así no se acumula con el mismo efecto de un hechizo.
- **Las armas encantadas** usan lo que ya existe: `alGolpear` (la espada de escarcha hiela, la daga venenosa envenena) y `concede` (la espada llameante da luz).
- **La alquimia es una categoría de recetas** de la skill `herbolaria`: las pociones se hacen cerca de una **mesa de alquimia** (un mueble que se construye) con un frasco de agua y hierbas. Cuatro hierbas nuevas crecen en los biomas (el hongo luminoso, la raíz amarga, las algas y la flor de escarcha), y hay dos pociones nuevas: la de maná y la de calor. Las recetas se aprenden con las notas del alquimista (un libro), del curandero y del ermitaño, y el acólito conoce las dos básicas.
- **La bóveda arcana** (lejos, desde el nivel 4) combina las barreras: un sello en la entrada, roca viva y un pasaje inundado a oscuras, y al final un nigromante con esqueletos que cuida un objeto mágico.
- **Guardar y cargar** no agrega estado: los hechizos de los NPC salen de los datos, su maná ya se guarda (`mana`), lo equipado en las ranuras nuevas se guarda como el resto del equipo y los efectos concedidos se deducen de lo puesto. `VERSION_DEL_GUARDADO` no cambia.

### Por qué este orden

1. **Los enemigos que lanzan**: usan los hechizos tal como están.
2. **Los items mágicos**: dos ranuras y una regla nueva (los efectos concedidos).
3. **La alquimia**: recetas, hierbas y una poción que recupera maná.
4. **La bóveda**: el contenido que junta 1 y 2 con las barreras del 37.
5. **Interfaz**: que se vea lo nuevo.

---

## 1. Enemigos que lanzan hechizos

Archivos: `src/datos/esquemas/definiciones.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/magia/conocimiento.ts`, `src/entidades/AI-states/magiaDeLaIA.ts` (nuevo), `src/entidades/AI-states/MagoAI.ts` (nuevo), `src/entidades/AI-states/reflejos.ts`, `src/entidades/AI-states/AIStateFactory.ts`, `src/entidades/AI-states/estados.ts`, `src/datos/actores.json`.

### Requisitos

- **MAGN-1**: Un actor puede tener `hechizosIniciales` (ids de hechizos, validados al cargar). `conoceHechizo` y `hechizosConocidos` los incluyen (primero los del trasfondo, después estos y después los aprendidos).
- **MAGN-2**: `hechizoContra(actor, enemigo)` (`AI-states/magiaDeLaIA.ts`): el primero de `hechizosConocidos` que es dañino, de objetivo `actor`, `direccion` o `area`, que se puede lanzar sobre el tile del enemigo (`motivoParaNoLanzar`), cuyo alcance lo incluye, que no alcanza a nadie que no sea enemigo del actor (ni al actor) y que, si no hace daño, aplica algún efecto que el enemigo no tiene. `null` si ninguno sirve.
- **MAGN-3**: `hechizoParaCurarse(actor)`: el primero de sus hechizos propios que se puede lanzar y le cura vida que le falta o le quita un efecto perjudicial que tiene. `curarse` (`reflejos.ts`) lo lanza si el actor necesita cura y no tiene un item que le sirva.
- **MAGN-4**: El estado `mago` (`MagoAI`, combate): reacciona (se cura o huye), cura con items al aliado herido como el `curandero`, lanza `hechizoContra` el enemigo más cercano y, si no, pelea como `aDistancia`.
- **MAGN-5**: El chamán goblin pasa a `mago`, con `INT` 9 y `WIS` 9, y conoce dardo de fuego y curar heridas (en ese orden).
- **MAGN-6**: El nigromante (`nigromante`, `necromancer`, `N` violeta, plantilla `humanoide`, facción `no_muertos`; `idle` `quieto`, `combat` `mago`): `STR` 8, `DEX` 10, `INT` 14, `WIS` 12, `CON` 8; conoce debilitar, plaga y toque marchito; lleva el bastón arcano y una poción de curación.

### Criterios de aceptación

- Un chamán con un enemigo a la vista a 5 tiles le lanza un dardo de fuego; sin maná, le tira con la honda.
- No lanza plaga si el área alcanza a un aliado; sí con el enemigo solo.
- No lanza debilitar a un enemigo que ya está debilitado (pasa al siguiente hechizo).
- Un chamán herido sin hierbas ni vendas se lanza curar heridas.
- Un actor sin `hechizosIniciales` no conoce ninguno; un id que no existe es un error al cargar.
- Guardar y cargar conserva el maná que le queda al chamán.

---

## 2. Items mágicos: anillos, amuletos y armas encantadas

Archivos: `src/entidades/ranuras.ts`, `src/entidades/equipo.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/cargarDefiniciones.ts`, `src/entidades/efectos/Efectos.ts`, `src/entidades/efectos/luzDeEfectos.ts`, `src/datos/items.json`, `src/datos/terrenos.json`, `src/mapa/locaciones/botin.ts`, `src/datos/actores.json`.

### Requisitos

- **MAGI-1**: Las ranuras `cuello` y `anillo` (después de `espalda`), con `COSTO_DE_RANURA` 1. Una armadura sin `armadura` (0) va en ellas como cualquier otra.
- **MAGI-2**: `concede` (ids de efectos) en `armaComp` y `armaduraComp`: validados al cargar (que existan, no sean perjudiciales y no tengan `modificadores` ni `periodico`). `efectosConcedidos(actor)` (`Efectos.ts`): los de lo que tiene puesto, sin repetir. `Efectos.tiene` los cuenta, así que valen para `paso`, `peligro.salvo` y todo lo que pregunta por un efecto; `Efectos.activos` no (no vencen, no se guardan, no se quitan). La luz de un efecto concedido ilumina (`radioDeLuzDeEfectos`); poner y quitar el item actualiza al portador.
- **MAGI-3**: Los items: el anillo de las profundidades (`anillo_profundidades`, concede respirar bajo el agua), el anillo de fuerza (`anillo_fuerza`, +2 `STR`), el anillo de protección (`anillo_proteccion`, armadura 1), el amuleto arcano (`amuleto_arcano`, +10 `manaMaximo`, +1 `regeneracionDeMana`), el amuleto del búho (`amuleto_buho`, +3 `visionEnLaOscuridad`), el amuleto de calor (`amuleto_calor`, abrigo 8), la espada de escarcha (`espada_escarcha`, 35 % de `helado`), la espada llameante (`espada_llameante`, 25 % de `quemado`, concede `luz_magica`), la daga venenosa (`daga_venenosa`, 30 % de `veneno`), el bastón arcano (`baston_arcano`, a dos manos, +10 `lanzarHechizos`, +5 `manaMaximo`) y el pico rúnico (`pico_runico`, `CAVAR` 3).
- **MAGI-4**: La roca viva se cava con `CAVAR` 3 (`recoleccion`: 10 min, da piedras, queda piso de piedra); su motivo pasa a `This rock is too hard for any ordinary tool.`.
- **MAGI-5**: El botín: desde el nivel 3, el anillo de protección, el de fuerza, el amuleto del búho, el de calor y la daga venenosa; desde el 4, el anillo de las profundidades, el amuleto arcano, las dos espadas, el bastón y el pico rúnico. El ermitaño vende un amuleto arcano.

### Criterios de aceptación

- Con el anillo de las profundidades puesto, un actor que no nada pisa el agua profunda y no se ahoga en el pasaje inundado; al sacárselo, no.
- Con la espada llameante puesta, el actor ilumina; al guardarla, no.
- El anillo de fuerza suma 2 a la fuerza mientras está puesto.
- Un item que concede un efecto perjudicial o con modificadores no carga.
- El pico rúnico cava la roca viva; el pico, no.
- Guardar y cargar conserva el anillo puesto y lo que concede.

---

## 3. Alquimia

Archivos: `src/datos/esquemas/recetas.ts`, `src/datos/esquemas/componentes.ts`, `src/entidades/acciones/Usar.ts`, `src/datos/recetas.json`, `src/datos/items.json`, `src/datos/features.json`, `src/datos/biomas.json`, `src/datos/actores.json`, `src/datos/trasfondos.json`, `src/mapa/builder/WorldBuilder.ts`.

### Requisitos

- **MAGA-1**: La categoría de recetas `alquimia` (después de `medicina`).
- **MAGA-2**: `usoComp.mana`: el maná que recupera (sin pasar del máximo). `motivoParaNoUsar` dice `It wouldn't do anything: your mana is full.` si solo recupera maná y el maná está lleno.
- **MAGA-3**: Las hierbas (items apilables) y sus plantas (features que se recolectan, sin herramienta): el hongo luminoso (`hongo_luminoso`, de `hongos_luminosos`: el bosque profundo), la raíz amarga (`raiz_amarga`, de `planta_raiz_amarga`: el pantano), las algas (`alga`, de `algas`: el agua poco profunda del lago y la costa) y la flor de escarcha (`flor_escarcha`, de `planta_flor_escarcha`: la tundra). Una de cada una en el claro del inicio.
- **MAGA-4**: La mesa de alquimia (`mesa_alquimia`, mueble, se construye con 2 troncos y 4 piedras, se desarma). Las pociones nuevas: la de maná (`pocion_mana`, recupera 15) y la de calor (`pocion_calor`, aplica calor interior).
- **MAGA-5**: Las recetas de alquimia (`herbolaria`, cerca de la mesa, con un frasco de agua): poción de curación (2 milenramas, 3 bayas), antídoto (2 raíces amargas), tónico amargo (2 raíces amargas, 1 milenrama), poción de maná (2 hongos luminosos), poción de calor (2 flores de escarcha; herbolaria 1) y poción de respirar bajo el agua (3 algas; herbolaria 2).
- **MAGA-6**: Las notas del alquimista (`notas_alquimista`, un libro) enseñan la mesa y las seis pociones; están en el botín desde el nivel 2 y las vende el curandero. El curandero enseña la mesa, la poción de curación, el antídoto y el tónico; el ermitaño, la poción de maná y la de calor. El acólito conoce la mesa y el antídoto.

### Criterios de aceptación

- Con la mesa al lado, un frasco de agua y dos raíces amargas, el acólito hace un antídoto; sin la mesa, no.
- La poción de maná recupera 15 de maná; con el maná lleno, no se puede tomar.
- Cada receta de alquimia se aprende de algún lado (un libro, un maestro o el trasfondo).
- Cada hierba nueva crece en algún bioma y se recolecta sin herramienta.

---

## 4. La bóveda arcana

Archivos: `src/mapa/boveda/BovedaArcanaFactory.ts` (nuevo), `src/mapa/locaciones/fabricas.ts`, `src/mapa/locaciones/nombresDeFabricas.ts`, `src/datos/locaciones.json`, `src/mapa/locaciones/botin.ts`.

### Requisitos

- **MAGL-1**: La bóveda arcana (`boveda_arcana`, `arcane vault`, `A`, fábrica `boveda`, en montañas, colinas, tundra y bosque profundo, desde 18 chunks: nivel 4 o más). En la superficie, un edificio de ladrillo de 5 × 5 con una puerta sellada al sur y la escalera en el medio.
- **MAGL-2**: Abajo, un vestíbulo con la subida; hacia el este, un pasillo cerrado por dos tiles de roca viva; después, un pasaje inundado de 6 tiles; al final, la cámara (7 × 5) con el nigromante, `nivel − 2` esqueletos y un cofre con botín de un nivel más y un objeto mágico (`objetoMagico(nivel)`, con el `RNG`: uno de los items mágicos del botín de ese nivel).

### Criterios de aceptación

- A la escalera no se llega sin romper el sello; a la cámara no se llega sin pasar la roca viva y el pasaje inundado.
- El cofre de la cámara tiene un objeto mágico.
- La bóveda cumple lo de toda fábrica: la superficie cambia a 15 tiles o menos, cada actor en un tile transitable, la escalera baja a una subida.

---

## 5. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirEquipo.ts`, `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/utils/describirEfecto.ts`, `src/vistas/gamescreen/controllers/controlCrafteo.ts`.

### Requisitos

- **MAGU-1**: Las ranuras nuevas se llaman `Neck` y `Ring` (`the neck`, `a finger`).
- **MAGU-2**: `describirItem` dice lo que concede (`While worn: water breathing.`) y el maná que recupera (`Restores 15 mana.`).
- **MAGU-3**: El sidebar muestra los efectos concedidos que el jugador no tiene de otra forma, con `(worn)` en lugar del tiempo.
- **MAGU-4**: La categoría `Alchemy` en la pantalla de crafteo.

### Criterios de aceptación

- La pantalla del equipo tiene `Neck` y `Ring`.
- Con el anillo de las profundidades puesto, el sidebar muestra `water breathing (worn)`.
- La descripción de la poción de maná dice `Restores 15 mana.`; la del anillo, `While worn: water breathing.`.

---

## Fuera de alcance

- Que la IA lance hechizos de utilidad (luz, ojos de gato), para pasar barreras o desde pergaminos, y que aprenda hechizos.
- Dos anillos, items malditos, cargas, identificar items y encantar.
- Destilar, mezclar pociones, venenos para las armas y frascos vacíos que se recuperan.
- Hechizos sostenidos, invocaciones (el nigromante no levanta muertos) y teletransporte.

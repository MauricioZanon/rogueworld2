# Especificación: skills y práctica

Punto 12 de la hoja de ruta (`../hoja-de-ruta.md`). Skills que suben al usarlas (aprender haciendo, sin niveles de personaje ni clases) y que mejoran las acciones con modificadores de stats (punto 3). Una pantalla del personaje con los stats y las skills, cada uno explicado, y un aviso en la consola cuando una skill sube.

Formato y flujo como en `mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Datos de las skills | Hecho | — |
| 2 | Nivel, práctica y bonificaciones | Hecho | 1 |
| 3 | Practicar en el combate y el contenido | Hecho | 2 |
| 4 | Pantalla del personaje y avisos | Hecho | 2, 3 |

### Decisiones de diseño (diciembre 2026)

- **Las skills son datos**: `src/datos/skills.json`, como los efectos (no son definiciones ni heredan): `id`, `nombre`, `descripcion` (qué es y cómo se practica, en una frase para el jugador), `aplica` (cuándo da su bonificación) y `porNivel` (lo que suma a cada stat por nivel).
- **Toda la mejora es un modificador de stat**: una skill no cambia ninguna fórmula; suma a stats que ya existen (`punteria`, `critico`, `esquiva`), así que la explicación del stat la muestra (`Puntería 13: DEX 10, +3 (armas cortas 3)`) y la comparación del equipo, la peligrosidad y el combate la tienen en cuenta sin cambios. Estos modificadores **no se guardan**: `Stats` los calcula en cada lectura con el nivel y el equipo (fuente `skill:<id>`), así que no hay que sincronizarlos al equiparse ni al subir de nivel.
- **Cuándo aplica**: `ataque` (las de armas: solo la skill con la que se ataca, la del arma de la mano principal o, sin arma, `desarmado`), `equipo` (con un item puesto de esa skill: el escudo) o `siempre` (la esquiva). Las armas dicen su skill en `armaComp.skill` (obligatorio) y las armaduras que la tienen, en `armaduraComp.skill`; se validan al cargar.
- **Estado: solo la experiencia**: `actor.skills` guarda la experiencia de cada skill practicada (sin la skill, 0). El nivel se deduce de la experiencia: hacen falta `10 × n × (n + 1)` puntos para el nivel `n` (20 para el 1, 60 para el 2, 300 para el 5, 1100 para el 10), y el máximo es 10. Así nivel y experiencia nunca se contradicen.
- **Se practica usando**: cada ataque (acierte o no) da 1 punto a la skill del ataque; cada ataque recibido da 1 punto a `esquiva` y a la skill de cada armadura puesta que tenga una (el escudo). Un actor muerto no practica. Todos los actores practican, no solo el jugador; los monstruos empiezan en 0 como el jugador (las skills iniciales llegan con las razas, 26), así que el balance del punto 9 no cambia.
- **La inteligencia acelera el aprendizaje**: un stat derivado nuevo, `aprendizaje` (`100 + 5 × (INT − 10)` %, como mínimo 10), multiplica cada práctica. Así `INT` sirve para algo, y un trait (27) lo puede cambiar con un modificador.
- **Lista inicial**: `desarmado`, `armas_cortas`, `armas_largas`, `hachas`, `contundentes`, `lanzas`, `escudos` y `esquiva`. Las de armas: `+1` a `punteria` y `+1` a `critico` por nivel; `esquiva` y `escudos`: `+1` a `esquiva` por nivel. La de los arcos llega con los arcos (13): una skill que no se puede practicar confunde. Se agrega `desarmado` porque el jugador empieza peleando sin armas. Para que `armas_largas` se pueda practicar, se agrega la espada larga.
- **Pantalla del personaje**: un comando nuevo, `personaje` (tecla `C`, también en la barra), abre una ventana con los atributos, los stats de combate y los demás derivados, y las skills con su nivel y cuánto falta para el siguiente. Es una lista que se recorre con el mouse o las flechas: el resaltado muestra la explicación del stat y qué hace la skill (examinar es resaltar, como en el inventario). No cambia nada: elegir una línea no hace nada.
- **La consola avisa** cuando sube una skill del jugador: `Tu habilidad en armas cortas sube a 2.` En la interfaz se llaman "habilidades"; en el código y en los datos, `skills`.
- **Guardar y cargar conserva la experiencia** de cada skill (`skills` en el actor serializado). Agregar el campo no cambia la versión del guardado: sin él, ninguna skill practicada.

### Por qué este orden

1. **Los datos** primero: qué skills hay, qué dan y qué arma usa cuál, validado al cargar.
2. **El modelo**: nivel, práctica y las bonificaciones en los stats.
3. **El combate**: dónde se practica, y el contenido (la skill de cada arma, la espada larga).
4. **La interfaz**: la pantalla del personaje y los avisos.

---

## 1. Datos de las skills

### Problema

Archivos: `src/datos/skills.json`, `src/datos/esquemas/skills.ts`, `src/datos/cargarSkills.ts`, `src/datos/cargarDefiniciones.ts`, `src/datos/esquemas/componentes.ts`, `src/datos/index.ts`, `src/datos/esquemas/generarEsquemasJson.ts`, `.vscode/settings.json`.

No hay skills, y las armas no dicen con qué se usan.

### Requisitos

- **SKD-1**: `skills.json` es un array de skills: `id` (formato de los ids), `nombre` y `descripcion` (textos no vacíos), `aplica` (`ataque`, `equipo` o `siempre`) y `porNivel` (al menos uno: `{ stat, valor }`, con un stat existente y un valor distinto de 0). Es estricto, y los ids no se repiten. Lo valida `cargarSkills` dentro de `cargarDefiniciones`, que devuelve las skills en `skills`, con los errores en el mismo formato (`skills.json: esquiva: porNivel.0.stat: ...`).
- **SKD-2**: `armaComp.skill` (obligatorio) y `armaduraComp.skill` (opcional) son ids de skills: la de un arma tiene que tener `aplica: ataque`, y la de una armadura, `aplica: equipo`. Si no, es un error de carga con el archivo, el id del item y el campo (`items.json: daga_oxidada: armaComp.skill: no existe la skill: ...`).
- **SKD-3**: `RegistroDeSkills` (sin dependencias, como `RegistroDeEfectos`) las guarda congeladas por id, en el orden de los datos; `Definiciones.recargar` las carga. `obtener` lanza `Skill desconocida: <id>`.
- **SKD-4**: `IDS_SKILLS` tiene las skills que usa el código (`desarmado`, `esquiva`); un test verifica que existan en los datos con el `aplica` que el código espera.
- **SKD-5**: `npm run esquemas` genera `skills.schema.json`, asociado a `skills.json` en `.vscode/settings.json`.

### Criterios de aceptación

- Una skill con un `aplica` desconocido, sin `porNivel`, con un stat desconocido, con un valor 0 o con un campo desconocido es un error de carga con su campo; un id repetido también.
- Un arma sin `skill`, con una skill que no existe o con una de `aplica: siempre`, y una armadura con una skill de `aplica: ataque`, son errores de carga que nombran el item y el campo.
- Los datos del juego cargan, y cada arma tiene una skill de ataque.

---

## 2. Nivel, práctica y bonificaciones

### Requisitos

- **SKM-1**: `actor.skills` (estado: experiencia por id de skill, sin la skill es 0). `Skills.experiencia(entidad, id)` y `Skills.nivel(entidad, id)`: el mayor `n ≤ NIVEL_MAXIMO_DE_SKILL` (10) con `experienciaParaNivel(n) = 10 × n × (n + 1)` ≤ la experiencia. `Skills.progreso(entidad, id)`: `{ nivel, experiencia, desde, hasta, fraccion }` (`hasta` y la fracción hacia el próximo nivel; en el máximo, `hasta` es `null` y la fracción, 1).
- **SKM-2**: Stat derivado `aprendizaje`: `100 + 5 × (INT − 10)`, mínimo 10. Se muestra como `Aprendizaje`.
- **SKM-3**: `Skills.practicar(actor, id, puntos = 1)`: suma `puntos × aprendizaje / 100` a la experiencia (sin pasar de la del nivel máximo; en el máximo no hace nada). Si el nivel sube, emite `skillSubio` (`actor`, `skill`: los datos, `nivel`: el nuevo) una sola vez, con el nivel final. Devuelve el nivel nuevo si subió, si no `null`. Lanza `Skill desconocida` con un id que no existe. No usa el `RNG`.
- **SKM-4**: `skillDelAtaque(entidad)`: la `armaComp.skill` del arma de la mano principal o, sin arma, `desarmado`.
- **SKM-5**: `Stats` suma, después de los modificadores guardados, los de las skills con nivel mayor que 0 que aplican ahora (`ataque`: si es `skillDelAtaque`; `equipo`: si tiene puesto un item con esa `skill` en `armaComp` o `armaduraComp`; `siempre`: siempre): por cada `porNivel`, una suma de `valor × nivel` al stat, con la fuente `skill:<id>` y el nombre `<nombre> <nivel>` (`armas cortas 3`). No se guardan en `actor.modificadores` ni se pueden quitar con `quitarModificadores`.
- **SKM-6**: `serializar` guarda `skills` (si practicó alguna) y `deserializar` la restaura; una skill que ya no existe es un error que la nombra.

### Criterios de aceptación

- Con 0 de experiencia, nivel 0; con 19, 0; con 20, 1; con 59, 1; con 60, 2; con 1100 o más, 10. `progreso` con 40 es nivel 1, de 20 a 60, fracción 0.5.
- Con `INT` 10, practicar suma 1; con `INT` 14, 1.2; con `INT` 0, 0.5; con el aprendizaje en su mínimo (10), 0.1. `INT` no baja de 0, así que el mínimo solo se alcanza con un modificador al aprendizaje.
- Practicar 20 veces `armas_cortas` desde 0 emite `skillSubio` una sola vez, con nivel 1, en la vigésima; practicar 60 puntos de golpe desde 0 la emite una vez, con nivel 2. En el nivel 10, practicar no cambia nada.
- Con `armas_cortas` 3 y la daga en la mano, la puntería es `DEX + 3` y el crítico, 3 más; con el garrote, no (`contundentes` 0); sin arma, tampoco, salvo que tenga `desarmado`. `Stats.explicar` muestra la parte `+3 (armas cortas 3)` con la fuente `skill:armas_cortas`.
- Con `esquiva` 2, la esquiva sube 2 siempre; con `escudos` 2, sube 2 más solo con el escudo puesto.
- `simularEquipo` con otra arma da la puntería con la skill de esa arma.
- Guardar y cargar un actor con experiencia en dos skills la conserva, y sus stats dan lo mismo; una skill guardada que ya no existe es un error que la nombra.

---

## 3. Practicar en el combate y el contenido

### Requisitos

- **SKC-1**: `Acciones.atacar`, después de resolver el ataque y emitir `ataque`: el atacante practica `skillDelAtaque` (acierte o no); si el defensor no murió, practica `esquiva` y la skill de cada armadura puesta que tenga una (`armaduraComp.skill`). Practicar no consume números del `RNG`.
- **SKC-2**: Las armas tienen su skill: la daga y la espada corta, `armas_cortas`; el garrote, `contundentes`; el hacha, `hachas`; la lanza, `lanzas`; el escudo de madera (armadura), `escudos`.
- **SKC-3**: Contenido: la espada larga (`espada_larga`, `armas_largas`, daño 3–8, 3 kg), que aparece en las habitaciones del dungeon.

### Criterios de aceptación

- El jugador sin arma ataca a un goblin y falla: suma 1 a `desarmado`; acierta sin matarlo: suma 1 a `desarmado` y el goblin (`INT` 5) 0.75 a `esquiva`. Con el escudo puesto, el goblin que ataca al jugador le suma 1 a `esquiva` y 1 a `escudos`.
- Con la daga, atacar suma a `armas_cortas`, no a `desarmado`.
- Un golpe que mata no hace practicar al muerto.
- Con dados fijos, la secuencia del `RNG` después de un ataque es la misma que sin skills (practicar no tira dados).
- La espada larga carga con `armas_largas`, y el balance del punto 9 sigue pasando.

---

## 4. Pantalla del personaje y avisos

### Requisitos

- **SKI-1**: Comando `personaje` (tecla `C`, `Personaje`, grupo Interfaz), en la barra de acciones y en la ayuda; abre la ventana `personaje`. Con la partida terminada, también (como el equipo, solo muestra).
- **SKI-2**: La ventana (`Personaje`) es una `ListaDeOpciones` con cuatro grupos: Atributos (los seis, con su nombre: `Fuerza 10`, y `▲`/`▼` si están modificados), Combate (puntería, esquiva, armadura, crítico), Otros (vida máxima, peso máximo, velocidad, visión, aprendizaje) y Habilidades (todas las de los datos, en su orden: `Armas cortas 2 · 40 %`, o `máximo` en el nivel 10). Al resaltar un stat se ve qué hace (una frase) y de dónde sale su valor (`describirStat`); al resaltar una skill, su descripción, lo que da por nivel y cuándo (`Por nivel: +1 a Puntería, +1 a Crítico, al pelear con ella.`), lo que da con su nivel si tiene alguno (`Con el nivel 1: +1 a Puntería, +1 a Crítico.`, y `Ahora no la usas.` si ahora no aplica: otra arma en la mano), y la práctica (`Práctica: 37 de 60 para el nivel 2.`, o `Nivel máximo.`). Elegir una línea no hace nada.
- **SKI-3**: La consola avisa cuando sube una skill del jugador: `Tu habilidad en armas cortas sube a 2.` (las de los demás actores, no).
- **SKI-4**: `describirItem` dice la skill de un arma o una armadura que tiene una: `Habilidad: armas cortas.`

### Criterios de aceptación

- `C` abre la ventana del personaje; muestra `Fuerza 10`, `Puntería 10` y `Armas cortas 0 · 0 %`; Escape la cierra. El botón Personaje de la barra también la abre.
- Con `armas_cortas` en 40 de experiencia, la línea dice `Armas cortas 1 · 50 %` y, resaltada, `Práctica: 40 de 60 para el nivel 2.`, `Con el nivel 1: +1 a Puntería, +1 a Crítico.` y, sin un arma corta en la mano, `Ahora no la usas.` (con `esquiva`, que aplica siempre, no).
- Al resaltar Fuerza se ve qué hace y `Fuerza 10: base 10`.
- Cuando el jugador sube `desarmado` a 1, la consola dice `Tu habilidad en desarmado sube a 1.`; cuando la sube un goblin, no dice nada.
- Al resaltar la daga en el inventario se ve `Habilidad: armas cortas.`
- La ayuda muestra el comando con su tecla.

### Fuera de alcance

Skills iniciales en los datos de los actores (con las razas, 26) y skills que dan los trasfondos (28); los arcos y su skill (13); las skills de supervivencia, crafteo y magia (con sus sistemas); que la práctica dependa de la dificultad (no aprender de un enemigo inofensivo) o que la experiencia se pierda; olvidar skills; un tope de práctica por día; que el nivel cambie el tiempo de las acciones; la IA que elige el arma según sus skills (14); entrenar con un maestro (32); mostrar las skills de otros actores al mirarlos.

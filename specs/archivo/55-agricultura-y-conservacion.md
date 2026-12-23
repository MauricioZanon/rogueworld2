# Especificación: agricultura, cocina y conservación

Punto 55 de la hoja de ruta (`hoja-de-ruta.md`). En CDDA, sobrevivir más allá de las primeras semanas pasa por asegurar la comida: cultivar, cocinar comidas que rinden más y conservar lo que se caza antes de que llegue el invierno. Hoy la comida se junta, se caza o se compra; la carne cruda se pudre en un día, el pan en cinco y no hay forma de guardar nada. Y beber de cualquier lago es seguro.

Con esto:

- Se **cultiva**: se ara, se siembra, crece según la estación y se cosecha.
- Se **cocinan** comidas compuestas que rinden más.
- El agua sin hervir **puede enfermar**.
- La comida se **conserva**: ahumada, seca, salada, en una despensa o con el frío.

Formato y flujo como en `archivo/mejoras-tecnicas.md`: requisitos con identificador, criterios de aceptación que se convierten en tests antes de implementar, diseño propuesto y fuera de alcance.

| # | Especificación | Estado | Depende de |
|---|---|---|---|
| 1 | Pudrirse según la temperatura | Hecha | — |
| 2 | Agua hervida | Hecha | — |
| 3 | Agricultura | Hecha | — |
| 4 | Cocina | Hecha | 2, 3 |
| 5 | Conservación | Hecha | 1 |
| 6 | Interfaz | Hecha | 1 a 5 |

Depende de la renovación del mundo (53): los cultivos crecen con el mismo mecanismo por fecha que las plantas que vuelven a dar.

### Decisiones de diseño (diciembre 2026)

- **Pudrirse pasa a depender de la temperatura**. Hoy un item perecedero guarda `vence`, el momento en que se pudre. Pasa a guardar cuánto se pudrió (`podredumbre`, en segundos a temperatura normal) y cuándo se revisó (`revisadoEn`). Al leerlo (`podrido`, `restanteParaPudrirse`, comer, juntar pilas), se suma lo de desde `revisadoEn`, por el **factor de la temperatura** del lugar donde está:
  - Bajo 0 °C, 0: se **congela** (`frozen`). No se pudre, pero no se come hasta descongelarlo (al lado del fuego, o al pasar arriba de 0 °C, `DESCONGELAR` 1 hora).
  - De 0 a 5 °C, 0,25.
  - De 5 a 15 °C, 0,5.
  - De 15 a 25 °C, 1.
  - Más de 25 °C, 1,5.

  La temperatura es la media del día del lugar (`temperaturaSinElTiempo`), día por día: así un item en un chunk descargado se pone al día al volver sin simular nada. Lo que lleva un actor usa el lugar donde está el actor al revisarlo (una simplificación: no se recorre el camino que hizo). Bajo tierra, 12 °C (factor 0,5): un sótano conserva.
- **El factor del contenedor**: una feature contenedora puede tener `conservacion` (un factor que se multiplica con el de la temperatura): la despensa (`pantry`, 0,5) y el sótano de raíces (`root_cellar`, que se construye en un tile cavado, 0,25). El barril y el cofre, 1.
- **Agua**: beber de un terreno con `AGUA` puede enfermar: el terreno tiene `aguaSucia` (la chance, de 0 a 1: el lago, 0,1; el agua de la costa, salada, no se bebe; el pantano y el barro maldito, 0,4) y beber tira (del `RNG`) al terminar. Enfermarse es el efecto `stomach_sick` (6 h, −2 `CON`, hambre y sed más rápidas, no se duerme bien). El pozo de la aldea (una feature `well`) da agua limpia. **Hervirla**:
  - Llenar un frasco vacío (`empty_flask`, lo que deja beber un frasco de agua) en un tile de agua da un frasco de agua sin hervir (`flask_of_unboiled_water`), con la misma chance.
  - Se hierve con una olla (`cooking_pot`, cualidad nueva `HERVIR` 1) junto al fuego, y da el frasco de agua de siempre.
- **Cultivos** (`cultivos` en `features.json`, sin archivo nuevo: un cultivo son features por etapa):
  - Cada etapa (`brote`, `creciendo`, `maduro`) es una feature con `crece` (`{ a, dias, estaciones }`), el mismo mecanismo que `rebrota` (53).
  - La madura tiene `recoleccion` (cosechar: da el fruto y semillas) y `queda` vacía, así que vuelve la tierra labrada.
  - Una **helada** (un día con media bajo `UMBRAL_DE_HELADA` del cultivo, por defecto 0 °C) mientras crece lo **mata** (`dead_crop`, que se limpia). Se calcula por día, como la podredumbre.
- **Arar y sembrar**:
  - **Arar** es una actividad de recolección con `CAVAR` 1 sobre pasto, tierra o tierra de bosque de la superficie, que deja la **tierra labrada** (`tilled_soil`, un terreno nuevo); tarda 5 minutos.
  - **Sembrar** es usar una semilla (`semillaComp: { cultivo }`, la feature del brote) sobre un tile de tierra labrada sin feature, al lado o propio: un turno.
  - Una cuadra de 4 × 4 se ara y se siembra en una hora y media.
  - No hace falta regar: la lluvia alcanza (fuera de alcance).
- **Contenido de cultivos**:
  - **El trigo**: 4 etapas, 30 días en primavera y verano. Da de 4 a 8 espigas (`wheat`) y de 1 a 3 semillas.
  - **El nabo**: 20 días, de primavera a otoño, resiste −3 °C. Da de 2 a 4 nabos, que se comen crudos, y de 1 a 2 semillas.
  - **La cebolla**: 25 días, de primavera a otoño. Da de 3 a 6 cebollas y de 1 a 2 semillas.
  - **De dónde salen las semillas**: los mercaderes las venden, la granja abandonada tiene una bolsa de cada una, y las plantas silvestres de la pradera las dan (el `wild_onion`, nuevo, se recolecta: cebollas y semillas).
- **Cocina**:
  - **La harina** (`flour`) se muele de las espigas en un molinillo de mano (`quern`, un mueble de piedra de la pestaña de construcción).
  - **El pan** (el `bread` de siempre, ahora con receta) es harina y agua junto al horno.
  - **El guiso** (`stew`): carne o pescado, un vegetal y agua, con la olla junto al fuego. Rinde 3 raciones que quitan más hambre que la carne asada y dan `well_fed`.
  - **La sopa de cebolla** y **las gachas** (`porridge`: harina y agua) para quien no caza.
  - Las comidas compuestas se pudren más lento que la carne y dan `well_fed`. `well_fed` pasa a valer la pena: +10 % de recuperación de stamina y de curación de partes.
- **Conservación**:
  - **Ahumar** (el ahumadero, `smoking_rack`, un mueble; 4 h con leña): la carne y el pescado ahumados duran 30 días.
  - **Secar** (el secadero, `drying_rack`): las bayas secas duran 60 días, la carne seca 20.
  - **Salar** (con sal, `salt`): la carne salada dura 60 días.
  - **La sal** sale de los depósitos de sal (`salt_deposit`, una feature de la costa y de las minas, que no vuelve) o se compra.
- **El azar**: beber agua sucia y llenar un frasco usan el `RNG`; lo demás es por fecha y temperatura, sin azar (la cosecha da cantidades con el `RNG`, como toda recolección).
- **Guardar y cargar conserva** la podredumbre de cada item, los cultivos (son features con `cambioEn`) y los frascos. **Cambia `VERSION_DEL_GUARDADO`**: `vence` pasa a `podredumbre` y `revisadoEn`, y las partidas viejas se convierten al cargar (lo que faltaba para `vence`, a podredumbre).

### Cambios al implementarla

- **La temperatura media del día** es `mediaDelDia` (`mapa/invierno.ts`), la misma del terreno de invierno.
- **La helada** cuenta todos los días, también los de las estaciones en que el cultivo no crece: el invierno mata lo que no maduró.
- **Las recetas devuelven el frasco vacío** del agua que usan (`devuelve`), y el agua sin hervir sirve para lo que se cocina en la olla.
- **El pescado** pasa a ser un item propio (`chunk_of_raw_fish`, y asado).
- **HRV-2**: la tirada es con el primer trago, no al terminar: si bajó la sed, hubo riesgo, aunque se interrumpa.
- **AGRU-3**: la confirmación del agua se pide siempre, no solo la primera vez.
- **`well_fed` sigue durando 2 minutos**: el +10 % de curación de las partes casi no se nota.

### Por qué este orden

1. **Pudrirse según la temperatura**: cambia el estado de todos los perecederos, mejor antes que la comida nueva.
2. **El agua**: lo más chico y lo que más cambia el principio de la partida.
3. **La agricultura**, 4. **la cocina** y 5. **la conservación**: de dónde sale la comida, cómo rinde y cómo dura.
6. **La interfaz**.

---

## 1. Pudrirse según la temperatura

Archivos: `src/entidades/perecedero.ts` (nuevo; hoy la lógica está en `Item.ts` y `efectos`), `src/entidades/Item.ts`, `src/entidades/inventario.ts`, `src/entidades/acciones/Usar.ts`, `src/mapa/meteorologia/meteorologia.ts`, `src/datos/esquemas/definiciones.ts`, `src/datos/features.json`, `src/entidades/serializacion.ts`, `src/utils/partida/guardado.ts`.

### Requisitos

- **PUD-1**: `item.podredumbre` y `item.revisadoEn` reemplazan a `vence`. `revisar(item, lugar)`: suma por cada día (o fracción) desde `revisadoEn` el tiempo por `factorDeTemperatura(media del día en el lugar)` por `conservacion` del contenedor del tile, y actualiza `revisadoEn`. `podrido(item)` = `podredumbre ≥ perecedero`.
- **PUD-2**: `FACTORES_DE_TEMPERATURA` de las decisiones. Bajo 0 °C, `congelado(item)` es verdadero hasta `DESCONGELAR` de tiempo arriba de 0 °C o junto a una feature con calor; congelado no se come (`It's frozen solid.`).
- **PUD-3**: `conservacion` (número en (0, 1], opcional) en las features contenedoras. La despensa (0,5; madera, receta de muebles) y el sótano de raíces (0,25; se construye en un tile de tierra cavada o en el subsuelo).
- **PUD-4**: Juntar pilas promedia la podredumbre (como hoy `vence`); carnear pasa la del cadáver.
- **PUD-5**: Migración del guardado: `podredumbre = perecedero − (vence − transcurrido) / 1000` (sin bajar de 0), `revisadoEn = transcurrido`.

### Criterios de aceptación

- Carne cruda (1 día) en un lugar a 20 °C se pudre en 1 día; a 10 °C, en 2; bajo tierra, en 2; en un sótano de raíces bajo tierra, en 8.
- En invierno bajo 0 °C, la carne se congela: no se pudre ni se come; junto a la fogata se descongela en 1 hora.
- Un item en un chunk descargado se pone al día al volver.
- Guardar y cargar conserva la podredumbre; una partida de la versión anterior carga con la misma frescura.

---

## 2. Agua hervida

Archivos: `src/datos/terrenos.json`, `src/datos/esquemas/definiciones.ts`, `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/efectos.json`, `src/datos/features.json`, `src/entidades/actividades/consumir.ts`, `src/entidades/acciones/Llenar.ts` (nuevo), `src/entidades/acciones/accionesPosibles.ts`, `src/entidades/cualidades.ts`.

### Requisitos

- **HRV-1**: `aguaSucia` (0 a 1, opcional) en los terrenos: el agua poco profunda y la profunda, 0,1; el barro y el barro maldito, 0,4. El agua de la costa: terreno nuevo `salt_water`, que no se bebe (`It's salt water.`).
- **HRV-2**: Al terminar de beber de un tile con `aguaSucia`, una tirada del `RNG`: si acierta, `stomach_sick`. El pozo (`well`, feature de la aldea, con `AGUA` y sin `aguaSucia`) se bebe como un tile de agua.
- **HRV-3**: El frasco de agua deja un `empty_flask` al beberse (`usoComp.deja`, nuevo). `Acciones.llenar(actor, frasco, tile)` (`Fill the flask`, en el menú contextual y el inventario): un `empty_flask` adyacente al agua pasa a `flask_of_unboiled_water` (si el agua es sucia) o a `flask_of_water` (el pozo).
- **HRV-4**: La cualidad `HERVIR`; la olla (`cooking_pot`, `HERVIR` 1, receta de herrería 1 con un lingote, o de arcilla —fuera de alcance—; la venden los mercaderes). La receta `boil_water`: un frasco sin hervir, la olla, junto a un fuego; 5 minutos.
- **HRV-5**: El efecto `stomach_sick` (6 h; −2 `CON`; el hambre y la sed crecen 1,5 veces; `dolor` 10). El antídoto lo quita.

### Criterios de aceptación

- Beber del lago con el dado fijo a enfermar aplica `stomach_sick`; del pozo, nunca.
- Llenar un frasco vacío en el lago da agua sin hervir; hervirla junto a la fogata con la olla da un frasco de agua.
- No se bebe del agua de la costa.

---

## 3. Agricultura

Archivos: `src/datos/terrenos.json`, `src/datos/features.json`, `src/datos/items.json`, `src/datos/esquemas/definiciones.ts`, `src/datos/esquemas/componentes.ts`, `src/mapa/rebrotes.ts`, `src/entidades/acciones/Sembrar.ts` (nuevo), `src/entidades/recoleccion.ts`, `src/mapa/granja/GranjaFactory.ts`, `src/datos/biomas.json`.

### Requisitos

- **AGR-1**: El terreno `tilled_soil` (transitable, `costoMovimiento` 1,2, `enInvierno: 'snow'`). Arar: `recoleccion` en el pasto, la tierra y la tierra de bosque con la acción `Till the soil` (`CAVAR` 1, 300 s, `da` nada, `queda: 'tilled_soil'`), solo en la superficie. Arar no compite con cortar pasto: el pasto da las dos acciones (`recoleccion` pasa a aceptar una lista; el menú contextual las muestra a las dos, y `G` hace la primera).
- **AGR-2**: `crece` (`{ a, dias, estaciones, helada? }`) en las features, que `rebrotar` trata como `rebrota` y que, además, si en los días contados hubo uno con media bajo `helada` (por defecto 0), cambia a `dead_crop`.
- **AGR-3**: `semillaComp: { cultivo }` (la feature del brote) en los items. `Acciones.sembrar(actor, item, tile)`: en tierra labrada sin feature, propio o al lado; gasta una semilla, pone el brote con `cambioEn`. Motivo: `You can only sow on tilled soil.`.
- **AGR-4**: Los tres cultivos con sus etapas, su cosecha (`recoleccion` en la madura, `queda` sin feature) y sus semillas. El `dead_crop` se limpia con `recoleccion` (sin herramienta, 30 s, no da nada).
- **AGR-5**: La cebolla silvestre (`wild_onion`, recurso de la pradera y el bosque en `biomas.json`). La granja abandonada tiene una bolsa de semillas de cada cultivo; el mercader vende las tres.

### Criterios de aceptación

- Arar el pasto con la pala deja tierra labrada; sembrar trigo pone el brote.
- A los 30 días de primavera y verano el trigo está maduro y se cosecha; la tierra queda labrada.
- Una noche de helada a mitad del crecimiento lo mata; el nabo resiste −3 °C.
- Guardar y cargar con un cultivo creciendo lo conserva en su etapa y madura en la misma fecha.

---

## 4. Cocina

Archivos: `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/features.json`, `src/datos/efectos.json`.

### Requisitos

- **COCI-1**: El molinillo de mano (`quern`, feature de muebles: 6 piedras, `MARTILLAR`, sin skill) y la receta de harina (2 espigas cerca del molinillo, 10 minutos, `cooking`).
- **COCI-2**: Recetas de cocina:
  - Pan: harina y agua, cerca del horno, 1 h, `cooking` 1.
  - Gachas: harina y agua, con la olla junto al fuego.
  - Guiso: carne o pescado, un vegetal (nabo o cebolla) y agua, con la olla; 3 raciones, `cooking` 2.
  - Sopa de cebolla: 2 cebollas y agua.
  - Nabo asado.
  - Las de más nivel se aprenden con la práctica (`conPractica`).
- **COCI-3**: `well_fed` suma +10 % a `recuperacionDeStamina` (49) y a la curación de las partes (50, como un multiplicador del efecto).
- **COCI-4**: Valores (`alivia.hunger`) para que una comida compuesta rinda más que sus ingredientes por separado. Por ejemplo, el guiso (3 raciones de 280) contra la carne asada (240) y el nabo (60).

### Criterios de aceptación

- Con espigas y el molinillo al lado se hace harina; con harina y agua junto al horno, pan.
- El guiso da 3 raciones y cada una aplica `well_fed`.

---

## 5. Conservación

Archivos: `src/datos/items.json`, `src/datos/recetas.json`, `src/datos/features.json`, `src/datos/biomas.json`, `src/mapa/mina/MinaFactory.ts`.

### Requisitos

- **CNS-1**: El ahumadero (`smoking_rack`) y el secadero (`drying_rack`), muebles de carpintería 1.
- **CNS-2**: Recetas:
  - Carne ahumada y pescado ahumado: la pieza cruda y 2 troncos, cerca del ahumadero, 4 h; perecedero 30 días.
  - Bayas secas: 10 bayas, cerca del secadero, 12 h; perecedero 60 días.
  - Carne seca: cerca del secadero, 12 h; 20 días.
  - Carne salada: carne y 2 de sal, 30 min; 60 días.
  - Todas de `cooking`.
- **CNS-3**: La sal (`salt`, apilable) y el depósito de sal (`salt_deposit`, feature con `recoleccion`, `CAVAR` 1, que no vuelve), en la costa (recurso de `biomas.json`) y en las galerías de la mina.

### Criterios de aceptación

- La carne ahumada aguanta 30 días a 20 °C; la cruda, 1.
- En la despensa, la carne ahumada aguanta 60 días.

---

## 6. Interfaz

Archivos: `src/vistas/gamescreen/utils/describirItem.ts`, `src/vistas/gamescreen/utils/describirTile.ts`, `src/vistas/gamescreen/controllers/controlInventario.ts`, `src/vistas/gamescreen/utils/mensajesDeItems.ts`, `src/vistas/gamescreen/utils/mensajesDeRecoleccion.ts`, `src/vistas/gamescreen/utils/consejos.ts`.

### Requisitos

- **AGRU-1**: La descripción de un perecedero dice cuánto le falta al ritmo de ahora y dónde dura más (`Fresh for about 2 days here. Keeps longer somewhere cold.`), y `(frozen)` en el nombre.
- **AGRU-2**: La descripción de un cultivo dice su etapa y cuándo madura (`Wheat, growing. Ready in about 12 days.`), y si una helada lo pondría en riesgo (`A frost would kill it.`).
- **AGRU-3**: Beber de un tile con `aguaSucia` pide confirmación la primera vez (`The water might make you sick. Drink anyway?`); `Fill the flask` en el menú contextual y el inventario; `Sow` en el inventario sobre una semilla (y en el menú contextual de la tierra labrada, con las semillas que se tienen).
- **AGRU-4**: Consejos de primera vez: el primer `stomach_sick` (`Tip: Boil water in a pot by a fire before drinking it.`), la primera carne que está por pudrirse (`Tip: Smoke, dry or salt meat to keep it for weeks.`).

### Criterios de aceptación

- Un trozo de carne en el inventario dice cuánto le falta; congelado, `(frozen)`.
- Mirar un cultivo dice cuándo madura.
- Beber del lago la primera vez pide confirmación.

### Fuera de alcance

Regar, abonar y plagas; animales de granja y criar ganado (domesticar); árboles frutales y huertas de hierbas; la arcilla y la alfarería; destilar alcohol; nutrición detallada (vitaminas, calorías) y aburrirse de comer lo mismo; que la IA coma o cultive; recolectar agua de lluvia; el calor que pudre más rápido junto al fuego.

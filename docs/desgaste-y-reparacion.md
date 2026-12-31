# Desgaste y reparación

**Desgaste y reparación** (spec `specs/archivo/54-desgaste-y-reparacion.md`): las armas, lo que protege y las herramientas se gastan con el uso, gastadas rinden menos y rotas no sirven hasta repararlas. No desaparecen.

**Datos** (`items.json`): `durabilidad` (cuántos usos aguanta entero) y, en lo que no tiene receta, `reparacion` (`{ skill?, nivel?, componentes, herramientas?, cerca?, tiempo }`, con el formato de las recetas y las cantidades de hacerlo entero). Un item con durabilidad no puede ser `apilable`, y `cargarRecetas` exige que tenga una receta que lo dé o una `reparacion`. No tienen durabilidad la ganzúa (se apila y se rompe al fallar: ver Barreras) ni lo que no resta daño (las botas, las mochilas, los anillos y los amuletos: nada los gastaría).

**Estado**: `item.durabilidad` (lo que le queda; sin el campo, entero), que se guarda con el item (`ItemSerializado` y `esquemaItem` de `utils/partida/guardado.ts`: un campo del item que no está en ese esquema se pierde al cargar). `entidades/durabilidad.ts` solo lee y no tiene dependencias (lo usan `Item`, los stats, el equipo y el combate): `durabilidadDe`, `fraccionDeDurabilidad`, `estadoDeDesgaste` (`UMBRALES_DE_DESGASTE`) y lo que hace cada estado:

| Estado | Le queda | Arma | Pieza de armadura | Herramienta |
|---|---|---|---|---|
| `entero` | más del 50 % | — | — | — |
| `gastado` (`worn`) | hasta el 50 % | −20 % de daño | resta 1 menos | 25 % más lenta |
| `muyGastado` (`badly worn`) | hasta el 25 % | −40 % | resta la mitad, hacia abajo | 50 % más lenta |
| `roto` (`broken`) | 0 | ataque natural | nada, ni modificadores ni efectos | no cuenta |

Una pieza de armadura 1 no protege desde el 50 %, y como lo que no resta daño no se gasta, ahí se queda hasta repararla. Lo roto que estaba puesto sigue puesto, y no se puede volver a equipar (`motivoParaNoPonerse`: `It's broken.`). Lo que se arroja roto pega como cualquier cosa.

**Qué gasta** (`entidades/desgaste.ts`, `gastar(item, dueño, cantidad = 1)`: emite `itemGastado` al dejar de estar entero e `itemRoto` al llegar a 0). Los NPC gastan igual, y no reparan; un arquero con el arco roto cambia de arma.

- Un golpe que acierta gasta el arma de la mano (también la de disparo; ni la munición ni lo arrojado) y cada pieza que le restó daño (`piezasQueCubren`). Uno esquivado gasta el escudo, salvo que el defensor estuviera desprevenido o no pueda levantarlo.
- Terminar de recolectar, desarmar, romper (si lleva algo para talar), forzar con la pata de cabra o craftear gasta la herramienta usada: `herramientaPara` elige la de más nivel y, a igual nivel, la menos gastada; el crafteo, la menos gastada que alcanza, también del suelo cercano.

**Al morir** (`specs/archivo/65-balance-de-supervivencia.md`, BEC-1): lo que un enemigo llevaba puesto queda roto con `CHANCE_DE_ROMPERSE_AL_MORIR` (0,92; no lo encantado): es para repararlo o venderlo por poco. El valor de lo gastado baja (`VALOR_POR_DESGASTE`: 1, 0,7, 0,4 y 0,1 si está roto).

**El botín** (`gastarBotin` en `mapa/locaciones/botin.ts`): todo lo que se crea al construir una locación, también lo que llevan sus enemigos (qué es, sale de `botin.json`: ver Niveles del mundo), queda entre el 30 y el 90 %. `construirRegion` anota los items (`EntidadFactory.itemsCreadosEn`) y los gasta al final, con la misma secuencia de azar: así las tiradas no cambian lo que se construye. La aldea y la ermita (`FABRICAS_CON_TODO_ENTERO`) no: lo que se vende está entero.

**Reparar** (`entidades/reparacion.ts`): siempre deja el item entero. `requisitosDeReparacion(item)` escala la primera receta que lo da, o su `reparacion`: cada componente y el tiempo, por la fracción que falta y por 0,5 (`FRACCION_DE_REPARACION`, `FRACCION_DE_TIEMPO_DE_REPARACION`), hacia arriba; las herramientas, los muebles y la skill, iguales. `motivoParaNoReparar` pide la skill al nivel de la receta, no conocerla; lo demás son los faltantes del crafteo (las funciones de `crafteo.ts` aceptan `Requisitos`: una receta sin su resultado). `Acciones.empezarReparacion(actor, item)` empieza la actividad `reparar`, que gasta los componentes al terminar y se pausa sola si falta algo. La práctica es la del tiempo que lleva: la mitad de la de la receta si estaba roto, y menos si le faltaba menos.

**Interfaz**: el nombre (`short sword (worn)`), la línea de `describirItem` (`utils/describirDesgaste.ts`), `Repair` en las acciones del inventario (con el motivo si no se puede), la pestaña `Repair` de la ventana de crafteo (`reparacionesParaLaPantalla`; solo si lleva algo que no está entero), la ventana de equipo, la consola (`mensajesDeItems.ts`: `Your short sword is wearing out.`, `breaks!`, `is broken.` al atacar con ella rota, `You repair the short sword.`) y el consejo `desgaste`. Para lo que está puesto, la interfaz dice `(equipped)`: `(worn)` es gastado.

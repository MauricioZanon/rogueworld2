import { Actividades } from '../actividades/Actividades';
import type Entidad from '../Entidad';
import type Item from '../Item';

/**
 * Empieza a reparar un item que lleva (RPR-3 de `specs/archivo/54-desgaste-y-reparacion.md`): la actividad `reparar`. Devuelve si la empezó: no consume
 * el turno (los pasos los da el `EventManager`).
 */
export default (actor: Entidad, item: Item): boolean => Actividades.empezar(actor, 'reparar', { item: item.idInstancia, recurso: item.id });

import Actor from '../Actor';
import EntidadFactory from '../EntidadFactory';
import { DEFINICION_DEL_PERSONAJE, EleccionDePersonaje } from './creacion';

/** El id de instancia de la vista previa: no es de la partida (el contador empieza en 1). */
const ID_DE_LA_VISTA_PREVIA = 0;

/**
 * Cómo queda el personaje (CRC-6 de `specs/archivo/28-creacion-de-personaje.md`): un actor con la raza, los traits, los atributos, el
 * trasfondo y las skills iniciales, sin items. No está en la cola de turnos ni gasta ids de instancia: solo sirve para leer
 * sus stats con `Stats`, así que el resumen nunca se contradice con el juego. Lanza un error con una raza, un trasfondo, un
 * trait o un atributo que no existen.
 */
export function vistaPreviaDelPersonaje(eleccion: EleccionDePersonaje): Actor {
	const actor = new Actor(DEFINICION_DEL_PERSONAJE, ID_DE_LA_VISTA_PREVIA, undefined, {
		raza: eleccion.raza,
		traits: eleccion.traits,
		atributos: eleccion.atributos,
		trasfondo: eleccion.trasfondo,
		nombre: eleccion.nombre?.trim(),
	});
	EntidadFactory.darSkillsIniciales(actor);
	return actor;
}

import Ascender from './Ascender';
import Atacar from './Atacar';
import Avanzar from './Avanzar';
import Bump from './Bump';
import Descender from './Descender';
import Esperar from './Esperar';
import Morir from './Morir';

/**
 * Las acciones que puede hacer una entidad en su turno devuelven `true` si consumieron el turno.
 * Ninguna reprograma a la entidad: de eso se encarga el `EventManager`.
 */
export default {
	ascender: Ascender,
	atacar: Atacar,
	avanzar: Avanzar,
	bump: Bump,
	descender: Descender,
	esperar: Esperar,
	morir: Morir,
};

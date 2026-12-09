import Abrir from './Abrir';
import Arrojar from './Arrojar';
import Ascender from './Ascender';
import Atacar from './Atacar';
import Avanzar from './Avanzar';
import Bump from './Bump';
import Cerrar from './Cerrar';
import Descender from './Descender';
import Desequipar from './Desequipar';
import Disparar from './Disparar';
import Equipar from './Equipar';
import Esperar from './Esperar';
import Morir from './Morir';
import Recoger from './Recoger';
import Soltar from './Soltar';
import Usar from './Usar';

/**
 * Las acciones que puede hacer una entidad en su turno devuelven `true` si consumieron el turno.
 * Ninguna reprograma a la entidad: de eso se encarga el `EventManager`.
 */
export default {
	abrir: Abrir,
	arrojar: Arrojar,
	ascender: Ascender,
	atacar: Atacar,
	avanzar: Avanzar,
	bump: Bump,
	cerrar: Cerrar,
	descender: Descender,
	desequipar: Desequipar,
	disparar: Disparar,
	equipar: Equipar,
	esperar: Esperar,
	morir: Morir,
	recoger: Recoger,
	soltar: Soltar,
	usar: Usar,
};

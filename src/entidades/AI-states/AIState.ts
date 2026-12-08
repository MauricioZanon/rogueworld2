import Entidad from '../Entidad';

/** Un estado de IA (`idle`, `combat`, `searching`). Para pasar de uno a otro, `cambiarEstado` (`percepcion.ts`). */
interface AIState {

	/** Ejecuta la acción del turno. Devuelve `true` si consumió el turno. */
	actuar(entidad: Entidad): boolean;

}

export default AIState;

import Entidad from '../Entidad';

export default interface AIState {

	/** Ejecuta la acción del turno. Devuelve `true` si consumió el turno. */
	actuar(entidad: Entidad): boolean;
	exitState();
	enterState();
	
}

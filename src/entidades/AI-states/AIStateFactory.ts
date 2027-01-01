import ADistanciaAI from './ADistanciaAI';
import AIState from './AIState';
import BuscandoAI from './BuscandoAI';
import CuranderoAI from './CuranderoAI';
import DeambularAI from './DeambularAI';
import GanadoAI from './GanadoAI';
import GuardianAI from './GuardianAI';
import HuirAI from './HuirAI';
import MagoAI from './MagoAI';
import MeleeCombatAI from './MeleeCombatAI';
import PlayerAI from './PlayerAI';
import PuestoAI from './PuestoAI';
import QuietoAI from './QuietoAI';
import RandomWalkAI from './RandomWalkAI';
import RutinaAI from './RutinaAI';
import SeguidorAI, { ConCorreaAI } from './SeguidorAI';

export namespace AIStateFactory {

	/**
	 * Devuelve el estado con ese nombre, o `null` si no existe.
	 * Al agregar un caso, agregar el nombre en `estados.ts`.
	 * Los estados inexistentes se avisan una sola vez al cargar las entidades (`cargarDefiniciones`).
	 */
	export function getState(nombre: string): AIState | null {
		switch(nombre) {
			case 'playerIdle':
			case 'playerCombat':
			case 'playerSearching':
				return new PlayerAI();
			case 'randomWalk':
				return new RandomWalkAI();
			case 'meleeCombat':
				return new MeleeCombatAI();
			case 'quieto':
				return new QuietoAI();
			case 'searching':
				return new BuscandoAI();
			case 'huir':
				return new HuirAI();
			case 'aDistancia':
				return new ADistanciaAI();
			case 'curandero':
				return new CuranderoAI();
			case 'mago':
				return new MagoAI();
			case 'deambular':
				return new DeambularAI();
			case 'rutina':
				return new RutinaAI();
			case 'puesto':
				return new PuestoAI();
			case 'guardian':
				return new GuardianAI();
			case 'seguidor':
				return new SeguidorAI();
			case 'ganado':
				return new GanadoAI();
			default:
				return null;
		}
	}

	/** Ese estado de pelea o de búsqueda, para quien sigue a alguien: no lo aleja de su jefe (SEO-2 de `specs/archivo/66-seguidores.md`). */
	export function conCorrea(estado: AIState): AIState {
		return new ConCorreaAI(estado);
	}

}

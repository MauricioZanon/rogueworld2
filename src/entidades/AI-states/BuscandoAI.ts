import { ESTE, NORESTE, NOROESTE, NORTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { distanciaEntre } from '../../mapa/Posicion';
import RNG from '../../utils/RNG/RNG';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { esPeligroso } from '../transitabilidad';
import AIState from './AIState';
import { cambiarEstado, enemigoALaVista, entrarEnCombate } from './percepcion';

/** Cuántos turnos busca antes de darse por vencido. */
export const TURNOS_DE_BUSQUEDA = 20;
/** Hasta qué distancia (Chebyshev) del lugar donde perdió al enemigo se aleja buscándolo. */
export const RADIO_DE_BUSQUEDA = 4;

const DIRECCIONES = [NOROESTE, NORTE, NORESTE, OESTE, ESTE, SUDOESTE, SUR, SUDESTE];

/**
 * Busca al enemigo que perdió de vista (`searching`): durante `TURNOS_DE_BUSQUEDA` turnos camina al azar sin alejarse
 * más de `RADIO_DE_BUSQUEDA` tiles del lugar donde lo perdió (`aiComp.busqueda`, que deja `MeleeCombatAI`), y después
 * vuelve a `idle`. Si ve a un enemigo, pasa a `combat` y actúa con él en el mismo turno. Si tiene una pista nueva del jugador (lo
 * vio sin descubrirlo u oyó algo, SIGR-3 de `specs/archivo/39-sigilo.md`), recentra la búsqueda en ella.
 */
export default class BuscandoAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		const ia = entidad.aiComp;
		const enemigo = enemigoALaVista(entidad);
		if (enemigo) {
			ia.busqueda = undefined;
			return entrarEnCombate(entidad, enemigo);
		}
		if (ia.pista) {
			ia.busqueda = { centro: { ...ia.pista }, turnosRestantes: TURNOS_DE_BUSQUEDA };
			ia.pista = undefined;
		}
		// Sin búsqueda en curso (por ejemplo, si el estado se asignó a mano): busca alrededor de donde está.
		ia.busqueda ??= { centro: { ...entidad.posicion }, turnosRestantes: TURNOS_DE_BUSQUEDA };
		const busqueda = ia.busqueda;
		if (busqueda.turnosRestantes <= 0) {
			ia.busqueda = undefined;
			return cambiarEstado(entidad, 'idle');
		}
		busqueda.turnosRestantes--;

		// Solo tiles libres y que no queman: `bump` no ataca ni abre puertas, y el paso siempre consume el turno.
		const opciones = DIRECCIONES.filter((direccion) => {
			const tile = Mapa.obtenerTile(entidad.posicion, direccion);
			return tile.estaLibre(entidad) && !esPeligroso(entidad, tile) && distanciaEntre(tile.posicion, busqueda.centro) <= RADIO_DE_BUSQUEDA;
		});
		if (!opciones.length) {
			return Acciones.esperar(entidad);
		}
		return Acciones.bump(entidad, RNG.getElementoRandom(opciones));
	}

}

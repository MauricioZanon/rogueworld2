import { Direcciones, ESTE, NORESTE, NOROESTE, NORTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import RNG from '../../utils/RNG/RNG';
import Acciones from '../acciones/Acciones';
import { Busqueda } from '../componentes/AIComp';
import Entidad from '../Entidad';
import { esPeligroso } from '../transitabilidad';
import AIState from './AIState';
import { siguientePaso } from './MeleeCombatAI';
import { cambiarEstado, enemigoALaVista, entrarEnCombate } from './percepcion';
import { Rastro } from './rastro';

/** Cuántos turnos busca, desde que perdió el rastro, antes de darse por vencido. */
export const TURNOS_DE_BUSQUEDA = 20;
/** Hasta qué distancia (Chebyshev) del lugar donde perdió al enemigo se aleja buscándolo. */
export const RADIO_DE_BUSQUEDA = 4;

const DIRECCIONES = [NOROESTE, NORTE, NORESTE, OESTE, ESTE, SUDOESTE, SUR, SUDESTE];

/**
 * Busca al enemigo que perdió de vista (`searching`, IAS-2 de `specs/archivo/51-ia-tactica.md`). Si ve a un enemigo, pasa a `combat` y actúa con él en
 * el mismo turno. Si no, en este orden:
 * - va a la última posición donde lo vio, si todavía no llegó (`MeleeCombatAI` ya suele haber ido);
 * - si rastrea, sigue el rastro del jugador (`Rastro.siguientePisada`) mientras lo haya;
 * - va al lugar donde lo perdió o donde oyó algo (`aiComp.busqueda`; una pista nueva del jugador, lo que vio sin descubrirlo u oyó,
 *   SIGR-3 de `specs/archivo/39-sigilo.md`, la reemplaza);
 * - camina al azar sin alejarse más de `RADIO_DE_BUSQUEDA` tiles de ahí.
 * A los `TURNOS_DE_BUSQUEDA` turnos de haber perdido el rastro se da por vencido y vuelve a `idle`.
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
			ia.ultimaPosicionVista = undefined;
		}
		if (ia.ultimaPosicionVista) {
			const paso = pasoHacia(entidad, ia.ultimaPosicionVista);
			if (paso) return darPaso(entidad, paso);
			ia.busqueda = nuevaBusqueda(entidad);
			ia.ultimaPosicionVista = undefined;
		}
		const siguiente = ia.rastrea ? Rastro.siguientePisada(entidad) : null;
		if (siguiente) return seguirElRastro(entidad, siguiente);

		// Sin búsqueda en curso (por ejemplo, si el estado se asignó a mano): busca alrededor de donde está.
		ia.busqueda ??= nuevaBusqueda(entidad);
		const busqueda = ia.busqueda;
		if (busqueda.turnosRestantes <= 0) {
			ia.busqueda = undefined;
			return cambiarEstado(entidad, 'idle');
		}
		busqueda.turnosRestantes--;
		if (!busqueda.llego) {
			const paso = pasoHacia(entidad, busqueda.centro);
			if (paso) return darPaso(entidad, paso);
			// Está ahí, o no puede llegar.
			busqueda.llego = true;
		}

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

function nuevaBusqueda(entidad: Entidad): Busqueda {
	return { centro: { ...entidad.posicion }, turnosRestantes: TURNOS_DE_BUSQUEDA };
}

/** El paso hacia esa posición, o `null` si ya está ahí, si no hay camino o si hay alguien parado en ella: llegó hasta donde pudo. */
function pasoHacia(entidad: Entidad, destino: PosicionLocal): Tile | null {
	const distancia = distanciaEntre(entidad.posicion, destino);
	if (distancia === 0 || (distancia === 1 && Mapa.obtenerTile(destino).actor)) return null;
	return siguientePaso(entidad, destino);
}

/** Da el paso (abriendo o rompiendo la puerta que haya); si hay alguien o no se puede, espera. */
function darPaso(entidad: Entidad, tile: Tile): boolean {
	if (tile.actor) return Acciones.esperar(entidad);
	return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, tile.posicion)) || Acciones.esperar(entidad);
}

/** Da el paso por el rastro y vuelve a empezar a contar desde ahí: si lo pierde, busca alrededor. La primera vez avisa con `rastro`. */
function seguirElRastro(entidad: Entidad, tile: Tile): boolean {
	const ia = entidad.aiComp;
	if (!ia.encontroElRastro) {
		ia.encontroElRastro = true;
		Eventos.emitir('rastro', { actor: entidad });
	}
	const paso = darPaso(entidad, tile);
	ia.busqueda = nuevaBusqueda(entidad);
	return paso;
}

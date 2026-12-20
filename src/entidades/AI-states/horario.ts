import { Direcciones } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, distanciaEntre, obtenerGlobal, obtenerLocal, sonIguales } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { hayLuzNatural } from '../../utils/FOV/luz';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { esPeligroso } from '../transitabilidad';
import { pasoLibreHacia } from './tactica';

/**
 * Los nocturnos (spec `specs/archivo/51-ia-tactica.md`, punto 5), y los diurnos: `aiComp.horario` dice cuándo andan por la superficie. Fuera de su
 * horario, tranquilos, buscan un refugio y esperan ahí; si ven a un enemigo, pelean igual. Sin azar.
 */

/** Hasta cuántos tiles busca un refugio. */
export const RADIO_DE_REFUGIO = 15;
/** A cuántos refugios prueba llegar, del más cercano al más lejano, antes de quedarse donde está. */
const REFUGIOS_A_PROBAR = 5;

/** Si el actor anda a esta hora (IAN-1): sin horario o bajo tierra, siempre; si no, según haya o no luz natural donde está. */
export function estaEnSuHorario(actor: Entidad): boolean {
	const horario = actor.aiComp?.horario;
	if (!horario || !actor.posicion || actor.posicion.cz > 0) return true;
	return hayLuzNatural(actor.posicion) === (horario === 'dia');
}

/** Si el tile sirve de refugio (IAN-2): techado, o sin luz natural. */
export function esRefugio(tile: Tile): boolean {
	return !!tile.terreno?.flags.has('TECHADO') || !hayLuzNatural(tile.posicion);
}

/** Si el actor está escondido en su refugio, esperando su hora. */
export function estaEscondido(actor: Entidad): boolean {
	return actor.aiComp?.estadoActual === 'idle' && !!actor.posicion && !estaEnSuHorario(actor) && esRefugio(Mapa.obtenerTile(actor.posicion));
}

/**
 * El turno de un actor tranquilo fuera de su horario (IAN-2): va al refugio más cercano a `RADIO_DE_REFUGIO` tiles o menos y espera ahí. Si no hay
 * ninguno al que llegue, se queda quieto donde está. Devuelve si consumió el turno, o `null` si está en su horario y el estado da su paso
 * normal. Lo llaman `deambular`, `randomWalk` y `quieto`.
 */
export function refugiarse(entidad: Entidad): boolean | null {
	const ia = entidad.aiComp;
	if (ia.estadoActual !== 'idle' || estaEnSuHorario(entidad)) {
		ia.refugio = undefined;
		return null;
	}
	if (esRefugio(Mapa.obtenerTile(entidad.posicion))) return Acciones.esperar(entidad);
	// El elegido, mientras sirva: buscarlo recorre muchos tiles. Sin ninguno (`null`), no busca más hasta su próximo horario.
	if (ia.refugio === undefined || (ia.refugio && !sirve(entidad, Mapa.obtenerTile(ia.refugio)))) ia.refugio = buscarRefugio(entidad);
	const paso = ia.refugio ? pasoLibreHacia(entidad, Mapa.obtenerTile(ia.refugio)) : null;
	if (!paso) return Acciones.esperar(entidad);
	return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, paso.posicion)) || Acciones.esperar(entidad);
}

function sirve(entidad: Entidad, tile: Tile): boolean {
	return esRefugio(tile) && tile.estaLibre(entidad) && !esPeligroso(entidad, tile);
}

/** El refugio libre más cercano al que llega, o `null`. */
function buscarRefugio(entidad: Entidad): PosicionLocal | null {
	const centro = obtenerGlobal(entidad.posicion);
	const refugios: PosicionLocal[] = [];
	for (let dx = -RADIO_DE_REFUGIO; dx <= RADIO_DE_REFUGIO; dx++) {
		for (let dy = -RADIO_DE_REFUGIO; dy <= RADIO_DE_REFUGIO; dy++) {
			const posicion = obtenerLocal({ x: centro.x + dx, y: centro.y + dy, z: centro.z });
			if (!sonIguales(posicion, entidad.posicion) && sirve(entidad, Mapa.obtenerTile(posicion))) refugios.push(posicion);
		}
	}
	return refugios
		.sort((a, b) => distanciaEntre(entidad.posicion, a) - distanciaEntre(entidad.posicion, b))
		.slice(0, REFUGIOS_A_PROBAR)
		.find((posicion) => pasoLibreHacia(entidad, Mapa.obtenerTile(posicion))) ?? null;
}

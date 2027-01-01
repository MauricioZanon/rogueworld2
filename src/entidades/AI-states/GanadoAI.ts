import { Direcciones } from '../../mapa/Direcciones';
import { corralDe } from '../../mapa/corrales';
import Mapa from '../../mapa/Mapa';
import { distanciaEntre } from '../../mapa/Posicion';
import type Tile from '../../mapa/Tile';
import RNG from '../../utils/RNG/RNG';
import Acciones from '../acciones/Acciones';
import type Entidad from '../Entidad';
import { jefeDe } from '../registroDeSeguidores';
import { esPeligroso } from '../transitabilidad';
import AIState from './AIState';
import { CHANCE_DE_DAR_UN_PASO } from './DeambularAI';
import { irPorLaComida } from './irPorLaComida';
import { amenazasALaVista, cambiarEstado } from './percepcion';
import { caminar, seguirA } from './SeguidorAI';

/** A campo abierto, hasta cuántos tiles se aleja de donde lo dejaron. */
export const RADIO_DEL_GANADO = 3;
/** Lo que le hace su dueño: mientras tanto, se queda quieto. */
const QUE_LO_ATIENDEN = ['sacar', 'faenar'];

/**
 * El estado tranquilo del ganado manso (`ganado`, punto 1 de `specs/archivo/68-domar-y-criar.md`): con un enemigo de su dueño a la vista, huye; si no,
 * sigue a su dueño o deambula donde lo dejaron. Adentro de un corral cerrado, por todo el corral; no abre las puertas ni se para en ellas.
 */
export default class GanadoAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		const jefe = jefeDe(entidad);
		if (!jefe || !entidad.seguidor) return Acciones.esperar(entidad);
		if (amenazasALaVista(entidad).length) return cambiarEstado(entidad, 'flee');
		if (loAtienden(entidad, jefe)) return Acciones.esperar(entidad);
		if (entidad.seguidor.orden === 'seguir') return jefe.posicion ? seguirA(entidad, jefe) : Acciones.esperar(entidad);
		return irPorLaComida(entidad) ?? quedarse(entidad);
	}

}

function loAtienden(entidad: Entidad, { actividad }: Entidad): boolean {
	return !!actividad?.origen && actividad.pausa === undefined && QUE_LO_ATIENDEN.includes(actividad.id) && distanciaEntre(actividad.origen, entidad.posicion) === 0;
}

/** Deambula sin irse: por su corral o cerca de su lugar. Si está lejos de él, vuelve. */
function quedarse(entidad: Entidad): boolean {
	const vinculo = entidad.seguidor;
	const corral = corralDe(Mapa.obtenerTile(entidad.posicion));
	const suLugar = vinculo.lugar && Mapa.obtenerTile(vinculo.lugar);
	// Cerraron la puerta con él adentro: ahora es su corral.
	if (corral?.cerrado && !corral.tiles.has(suLugar)) vinculo.lugar = { ...entidad.posicion };
	const enSuCorral = !!corral && corral.tiles.has(Mapa.obtenerTile(vinculo.lugar ?? entidad.posicion));
	if (!enSuCorral && vinculo.lugar && distanciaEntre(entidad.posicion, vinculo.lugar) > RADIO_DEL_GANADO) return caminar(entidad, vinculo.lugar);
	if (RNG.getRandom() >= CHANCE_DE_DAR_UN_PASO) return Acciones.esperar(entidad);
	const direccion = RNG.getElementoRandom([...Direcciones.TODAS]);
	const tile = Mapa.obtenerTile(entidad.posicion, direccion);
	const puede = tile.estaLibre(entidad) && !tile.terreno.flags.has('ESTRECHO') && !tile.feature?.contenedor && !esPeligroso(entidad, tile)
		&& (enSuCorral ? corral.tiles.has(tile) : !vinculo.lugar || seAcercaOSigueCerca(entidad, tile));
	return (puede && Acciones.bump(entidad, direccion)) || Acciones.esperar(entidad);
}

function seAcercaOSigueCerca({ posicion, seguidor }: Entidad, tile: Tile): boolean {
	const distancia = distanciaEntre(tile.posicion, seguidor.lugar);
	return distancia <= RADIO_DEL_GANADO || distancia < distanciaEntre(posicion, seguidor.lugar);
}

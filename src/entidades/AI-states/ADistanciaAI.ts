import { Direcciones, ESTE, NORESTE, NOROESTE, NORTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import Acciones from '../acciones/Acciones';
import { armaADistancia, motivoParaNoDisparar, municionPara } from '../distancia';
import { estaRoto } from '../durabilidad';
import Entidad from '../Entidad';
import { esPeligroso } from '../transitabilidad';
import AIState from './AIState';
import { perseguir } from './MeleeCombatAI';
import { enemigosALaVista } from './percepcion';
import { reaccionar } from './reflejos';

const DIRECCIONES = [NOROESTE, NORTE, NORESTE, OESTE, ESTE, SUDOESTE, SUR, SUDESTE];

/**
 * Pelea de lejos (`aDistancia`, ADI-2 de `specs/archivo/14-ia-ampliada.md`): el arquero. Antes que nada, se cura o huye
 * (`reaccionar`); después, `pelearADistancia`.
 */
export default class ADistanciaAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		return reaccionar(entidad) ?? pelearADistancia(entidad);
	}

}

/**
 * El turno de `aDistancia` sin las reacciones (lo usa también el curandero):
 * - sin munición para el arma de disparo que tiene en la mano, o si está rota, se pone un arma cuerpo a cuerpo del inventario si tiene;
 * - si no puede disparar (sin arma de disparo o sin munición), pelea como `meleeCombat`;
 * - con el enemigo más cercano adyacente, se aleja un paso (a un tile libre que no esté al lado de ningún enemigo que ve)
 *   o, si no puede, lo golpea;
 * - si le puede disparar, le dispara; si no (lejos, o algo en el medio), se acerca como `meleeCombat`;
 * - sin enemigo a la vista, lo busca como `meleeCombat`.
 */
export function pelearADistancia(entidad: Entidad): boolean {
	const cambio = cambiarDeArma(entidad);
	if (cambio !== null) return cambio;
	if (motivoParaNoDisparar(entidad)) return perseguir(entidad);
	const enemigos = enemigosALaVista(entidad);
	const [enemigo] = enemigos;
	if (!enemigo) return perseguir(entidad);
	entidad.aiComp.ultimaPosicionVista = { ...enemigo.posicion };

	if (distanciaEntre(entidad.posicion, enemigo.posicion) === 1) {
		const retirada = pasoDeRetirada(entidad, enemigos);
		const destino = retirada ? retirada.posicion : enemigo.posicion;
		return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, destino));
	}
	const tile = Mapa.obtenerTile(enemigo.posicion);
	if (!motivoParaNoDisparar(entidad, tile)) {
		return Acciones.disparar(entidad, tile);
	}
	return perseguir(entidad);
}

/**
 * Si tiene en la mano un arma de disparo sin munición y lleva un arma cuerpo a cuerpo en el inventario, se la pone (y
 * devuelve si consumió el turno); si no, `null`.
 */
function cambiarDeArma(entidad: Entidad): boolean | null {
	const deDisparo = armaADistancia(entidad);
	if (!deDisparo || (municionPara(entidad) && !estaRoto(deDisparo))) return null;
	const arma = (entidad.inventarioComp?.items ?? []).find((item) => item.armaComp && !item.armaComp.disparo && !estaRoto(item));
	return arma ? Acciones.equipar(entidad, arma) : null;
}

/** El primer tile libre adyacente que no quema ni está al lado de ninguno de los enemigos, o `null`. */
function pasoDeRetirada(entidad: Entidad, enemigos: Entidad[]): Tile | null {
	for (const direccion of DIRECCIONES) {
		const tile = Mapa.obtenerTile(entidad.posicion, direccion);
		if (tile.estaLibre(entidad) && !esPeligroso(entidad, tile) && enemigos.every((enemigo) => distanciaEntre(tile.posicion, enemigo.posicion) > 1)) {
			return tile;
		}
	}
	return null;
}

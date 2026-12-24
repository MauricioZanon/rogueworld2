import Mapa from '../../mapa/Mapa';
import { distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import Acciones from '../acciones/Acciones';
import { delLadoDeLaTranca } from '../acciones/puertas';
import Definiciones from '../Definiciones';
import Entidad from '../Entidad';
import { sonEnemigos } from '../Facciones';
import AIState from './AIState';
import { investigar } from './investigar';
import { ir } from './ir';
import { enemigoALaVista, entrarEnCombate } from './percepcion';
import { esDeDia } from './rutina';

/** A cuántos tiles del portón tiene que estar alguien, de noche, para que el portero le abra (y para que no lo cierre). */
export const DISTANCIA_PARA_ABRIRLE = 2;

/**
 * El que está en su puesto (`puesto`, LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`) de día y de noche: el posadero detrás de su mesa y los porteros del pueblo. Si algo lo sacó de
 * su lugar (`aiComp.trabajo`), vuelve. Con un portón al lado (un terreno con `tranca` o que queda en uno al cerrarlo), lo destraba de día y lo
 * traba de noche; de noche le abre al que se acerca, si no es hostil. Ante un enemigo, entra en combate como los demás.
 */
export default class PuestoAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		const enemigo = enemigoALaVista(entidad);
		if (enemigo) return entrarEnCombate(entidad, enemigo);
		const investigo = investigar(entidad);
		if (investigo !== null) return investigo;
		const { trabajo } = entidad.aiComp;
		if (trabajo && distanciaEntre(entidad.posicion, trabajo) > 0) return ir(entidad, trabajo);
		return atenderElPorton(entidad) || Acciones.esperar(entidad);
	}

}

/** Abre o cierra el portón de al lado, si corresponde. Devuelve si usó el turno. */
function atenderElPorton(entidad: Entidad): boolean {
	const trabado = Mapa.obtenerTilesAdyacentes(entidad.posicion).find((tile) => tile.terreno?.tranca && delLadoDeLaTranca(entidad.posicion, tile));
	if (trabado) return (esDeDia() || alguienEspera(entidad, trabado)) && Acciones.destrabar(entidad, trabado);
	if (esDeDia()) return false;
	const abierto = Mapa.obtenerTilesAdyacentes(entidad.posicion).find(esPortonAbierto);
	return !!abierto && !alguienEspera(entidad, abierto) && Acciones.cerrar(entidad, abierto);
}

/** Un portón abierto: al cerrarlo queda trabado. */
function esPortonAbierto({ terreno }: Tile): boolean {
	return !!terreno?.cerrar && !!Definiciones.obtener(terreno.cerrar).tranca;
}

/** Si hay cerca del portón alguien que no es del pueblo ni su enemigo y que sabe abrir puertas (un ciervo no golpea la puerta). */
function alguienEspera(entidad: Entidad, porton: Tile): boolean {
	return EventManager.obtenerCola().some((otro) => (
		otro !== entidad && !!otro.posicion && otro.faccion !== entidad.faccion && otro.flags.has('ABRE_PUERTAS')
		&& distanciaEntre(otro.posicion, porton.posicion) <= DISTANCIA_PARA_ABRIRLE && !sonEnemigos(entidad, otro)
	));
}

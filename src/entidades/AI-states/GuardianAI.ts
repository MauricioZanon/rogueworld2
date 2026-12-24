import { distanciaEntre } from '../../mapa/Posicion';
import { EventManager } from '../../utils/event-manager/eventManager';
import { puedeVer } from '../../utils/FOV/FOV';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { reputacionCon } from '../reputacion';
import AIState from './AIState';
import { ir } from './ir';
import { cambiarEstado, enemigoALaVista, entrarEnCombate } from './percepcion';

/**
 * El guardián de un cuarto (`guardian`: el gólem de la torre, LPC-3 de `specs/archivo/62-locaciones-por-nivel.md`): espera en su lugar y deja en paz a quien no entra. Quien está en lo
 * que cuida (`guarda`: los tiles a `radio` o menos de `aiComp.trabajo`) sin la reputación que hace falta pasa a ser su enemigo, como si lo
 * hubiera atacado (`aiComp.agresores`); lo olvida al volver a `idle`, como cualquiera.
 */
export default class GuardianAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		const enemigo = enemigoALaVista(entidad);
		if (enemigo) return entrarEnCombate(entidad, enemigo);
		const intruso = EventManager.obtenerCola().find((otro) => esIntruso(entidad, otro));
		if (intruso) {
			const ia = entidad.aiComp;
			ia.agresores = [...(ia.agresores ?? []), (intruso as { idInstancia?: number }).idInstancia];
			ia.ultimaPosicionVista = { ...intruso.posicion };
			return cambiarEstado(entidad, 'combat');
		}
		const { trabajo } = entidad.aiComp;
		if (trabajo && distanciaEntre(entidad.posicion, trabajo) > (entidad.guarda?.radio ?? 0)) return ir(entidad, trabajo);
		return Acciones.esperar(entidad);
	}

}

/** Si el otro está donde no debe y el guardián lo ve. */
function esIntruso(entidad: Entidad, otro: Entidad): boolean {
	const { guarda, aiComp: { trabajo } } = entidad;
	if (!guarda || !trabajo || otro === entidad || !otro.posicion || (otro as { idInstancia?: number }).idInstancia === undefined) return false;
	if (otro.faccion === entidad.faccion || otro.posicion.cz !== trabajo.cz || distanciaEntre(otro.posicion, trabajo) > guarda.radio) return false;
	return reputacionCon(otro, entidad.faccion) < guarda.reputacion && puedeVer(entidad, otro);
}

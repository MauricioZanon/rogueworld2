import { Direcciones } from '../../mapa/Direcciones';
import { distanciaEntre } from '../../mapa/Posicion';
import { EventManager } from '../../utils/event-manager/eventManager';
import { puedeVer } from '../../utils/FOV/FOV';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { Facciones } from '../Facciones';
import type Item from '../Item';
import { pelearADistancia } from './ADistanciaAI';
import AIState from './AIState';
import { itemParaCurar, necesitaCura } from './consumibles';
import { siguientePaso } from './MeleeCombatAI';
import { reaccionar } from './reflejos';

/**
 * Cura a sus aliados (`curandero`, ADI-3 de `specs/archivo/14-ia-ampliada.md`): el chamán. Antes que nada, se cura o huye
 * (`reaccionar`). Después, si ve a un aliado que necesita cura y lleva algo que le sirve, va hasta el más cercano y lo
 * usa en él. Si no hay a quién curar (o no puede llegar), pelea como `aDistancia`.
 */
export default class CuranderoAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		return reaccionar(entidad) ?? curarAliado(entidad) ?? pelearADistancia(entidad);
	}

}

/**
 * Si ve a un aliado que necesita cura y lleva algo que le sirve, va hasta el más cercano y lo usa en él (devuelve si consumió el
 * turno); si no hay a quién curar o no puede llegar, `null`.
 */
export function curarAliado(entidad: Entidad): boolean | null {
	const herido = heridoParaCurar(entidad);
	if (!herido) return null;
	const { aliado, item } = herido;
	if (distanciaEntre(entidad.posicion, aliado.posicion) === 1) {
		return Acciones.usar(entidad, item, aliado);
	}
	const paso = siguientePaso(entidad, aliado.posicion);
	if (paso && !paso.actor) {
		return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, paso.posicion));
	}
	return null;
}

/** El aliado más cercano que ve, necesita cura y para el que lleva algo que le sirve, con ese item; o `null`. */
export function heridoParaCurar(entidad: Entidad): { aliado: Entidad, item: Item } | null {
	let mejor: { aliado: Entidad, item: Item } | null = null;
	let distanciaMinima = Infinity;
	for (const otro of EventManager.obtenerCola()) {
		if (otro === entidad || !otro.posicion || Facciones.entre(entidad, otro) !== 'aliado') continue;
		const distancia = distanciaEntre(entidad.posicion, otro.posicion);
		if (distancia >= distanciaMinima || !necesitaCura(otro) || !puedeVer(entidad, otro)) continue;
		const item = itemParaCurar(entidad, otro);
		if (!item) continue;
		mejor = { aliado: otro, item };
		distanciaMinima = distancia;
	}
	return mejor;
}

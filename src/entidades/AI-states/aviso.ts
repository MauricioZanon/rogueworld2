import { distanciaEntre } from '../../mapa/Posicion';
import { EventManager } from '../../utils/event-manager/eventManager';
import { Eventos } from '../../utils/eventos/Eventos';
import { Actividades } from '../actividades/Actividades';
import { duerme } from '../actividades/durmiendo';
import Entidad from '../Entidad';
import { Facciones } from '../Facciones';
import { jefeDe } from '../registroDeSeguidores';

/**
 * El actor grita para avisar a sus aliados de un enemigo (AVI-1 de `specs/archivo/14-ia-ampliada.md`). Si tiene `radioDeAviso`, los
 * actores activos (los de la cola) que son sus aliados, que están en su nivel a esa distancia o menos y en `idle` o
 * `searching`, recuerdan dónde está el enemigo y pasan a `combat`, sin actuar ahora (actúan en su turno). Es un grito:
 * no hace falta que se vean. Emite `aviso` con los avisados. El grito despierta a los que duermen a esa distancia
 * (DOR-3 de `specs/archivo/15-necesidades.md`). Sin `radioDeAviso` (los no muertos), no hace nada. Sin dependencias de `Acciones`:
 * la usa `golpear`.
 */
export function avisar(actor: Entidad, enemigo: Entidad): void {
	const radio = actor.aiComp?.radioDeAviso;
	if (!radio || !actor.posicion || !enemigo.posicion) return;
	// Un seguidor no despierta a su jefe (SEO-9 de `specs/archivo/66-seguidores.md`): nadie monta guardia.
	const jefe = jefeDe(actor);
	if (jefe && (duerme(jefe) || jefe.actividad?.id === 'descansar')) return;
	const avisados: Entidad[] = [];
	for (const otro of EventManager.obtenerCola()) {
		if (!puedeSerAvisado(actor, otro, radio)) continue;
		const ia = otro.aiComp;
		ia.ultimaPosicionVista = { ...enemigo.posicion };
		ia.busqueda = undefined;
		ia.estadoActual = 'combat';
		avisados.push(otro);
	}
	Eventos.emitir('aviso', { actor, enemigo, avisados });
	for (const otro of EventManager.obtenerCola()) {
		if (otro !== actor && duerme(otro) && otro.posicion?.cz === actor.posicion.cz && distanciaEntre(actor.posicion, otro.posicion) <= radio) {
			Actividades.interrumpir(otro, 'a shout woke you up');
		}
	}
}

function puedeSerAvisado(actor: Entidad, otro: Entidad, radio: number): boolean {
	if (otro === actor || otro.atado || !otro.aiComp || !otro.posicion || otro.flags.has('JUGADOR')) return false;
	// Un emboscador oculto no deja su lugar (IAE-3 de `specs/archivo/51-ia-tactica.md`).
	if (otro.aiComp.oculto) return false;
	if (otro.aiComp.estadoActual !== 'idle' && otro.aiComp.estadoActual !== 'searching') return false;
	if (Facciones.entre(actor, otro) !== 'aliado') return false;
	return distanciaEntre(actor.posicion, otro.posicion) <= radio;
}

import { distanciaEntre } from '../../mapa/Posicion';
import { horaDelDia } from '../../utils/tiempo/calendario';
import type Entidad from '../Entidad';

/**
 * La rutina de los aldeanos (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, RUT-1 y RUT-3): cuándo es de día y si un NPC duerme. Sin
 * dependencias de `Acciones`, para que el comercio, los golpes y la vista lo importen sin ciclos (el estado está en `RutinaAI`).
 */

/** Desde esta hora los aldeanos van a trabajar. */
export const HORA_DE_LEVANTARSE = 7;
/** Desde esta hora los aldeanos van a dormir. */
export const HORA_DE_ACOSTARSE = 21;
/** De día, hasta qué distancia (Chebyshev) de su trabajo anda un aldeano. */
export const RADIO_DE_TRABAJO = 3;
/** El nombre del estado de la rutina en los datos (`aiComp.idle`). */
export const RUTINA = 'rutina';

/** Si a esa hora (por defecto, la del reloj) los aldeanos están despiertos. */
export function esDeDia(hora = horaDelDia()): boolean {
	return hora >= HORA_DE_LEVANTARSE && hora < HORA_DE_ACOSTARSE;
}

/** Si el NPC con rutina ya está donde le toca a esta hora: en su cama de noche, cerca de su trabajo de día. */
export function estaEnSuPuesto(actor: Entidad): boolean {
	const { idle, estadoActual, hogar, trabajo } = actor.aiComp;
	if (idle !== RUTINA || estadoActual !== 'idle') return false;
	const deNoche = !esDeDia() && hogar;
	const lugar = deNoche ? hogar : trabajo ?? hogar;
	return !lugar || distanciaEntre(actor.posicion, lugar) <= (deNoche ? 0 : RADIO_DE_TRABAJO);
}

/**
 * Si el NPC duerme (RUT-3): su estado tranquilo es la rutina y está en él, es de noche, está en su hogar y nadie lo provocó.
 * Dormido no busca enemigos, no comercia ni enseña.
 */
export function duermeElNPC(actor: Entidad): boolean {
	const ia = actor.aiComp;
	if (!ia || ia.idle !== RUTINA || ia.estadoActual !== 'idle' || !ia.hogar || !actor.posicion) return false;
	if (ia.agresores?.length) return false;
	return !esDeDia() && distanciaEntre(actor.posicion, ia.hogar) === 0;
}

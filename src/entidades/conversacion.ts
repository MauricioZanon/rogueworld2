import { horaDelDia } from '../utils/tiempo/calendario';
import { motivoParaNoTratar, nombreDe } from './comercio';
import type Entidad from './Entidad';
import { sonEnemigos } from './Facciones';

/**
 * Hablar con un NPC (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, ALDI-1 y ALDI-2): con quién se puede, cómo se lo nombra y qué dice
 * al saludar. Sin dependencias de `Acciones` ni de la vista.
 */

/** Si el actor habla con el otro (tiene `saludos`) y no son enemigos: entonces tiene la acción `hablar`. */
export function hablaCon(actor: Entidad, otro: Entidad): boolean {
	return Boolean(otro.saludos?.length) && !otro.atado && otro !== actor && !sonEnemigos(actor, otro);
}

/** Por qué no puede hablar con el otro ahora (lejos, dormido, hostil), o `undefined`. */
export function motivoParaNoHablar(actor: Entidad, otro: Entidad): string | undefined {
	if (!otro.saludos?.length) return 'They have nothing to say.';
	return motivoParaNoTratar(actor, otro, 'talk to you');
}

/** El nombre de un NPC con su oficio: `Aldric, the merchant`; sin nombre propio, `Merchant`. */
export function nombreConOficio(actor: Entidad): string {
	const oficio = nombreDe(actor);
	if (actor.nombrePropio) return `${ actor.nombrePropio }, the ${ oficio }`;
	return oficio.charAt(0).toUpperCase() + oficio.slice(1);
}

/** Lo que dice al saludar: uno de sus `saludos`, por su id de instancia y la hora (sin el `RNG`: cambia con las horas). */
export function saludoDe(actor: Entidad): string {
	const saludos = actor.saludos ?? [];
	if (saludos.length === 0) return '';
	const indice = ((actor as { idInstancia?: number }).idInstancia ?? 0) + Math.floor(horaDelDia());
	return saludos[indice % saludos.length];
}

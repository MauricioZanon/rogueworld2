import Mapa from '../mapa/Mapa';
import { Eventos } from '../utils/eventos/Eventos';
import { estaIluminado } from '../utils/FOV/luz';
import { Actividades } from './actividades/Actividades';
import { impide } from './cuerpo';
import type Entidad from './Entidad';
import { nivelDeEncumbrance } from './inventario';
import { tileDelCarro } from './monturas';
import { cambiarSigilo } from './sigilo';
import { estaAgitado, estaExhausto } from './stamina';
import { Stats } from './stats/stats';
import { boteDe } from './transitabilidad';

/**
 * Correr (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`, punto 5): un modo del jugador, como andar sigiloso, que queda prendido
 * (`actor.corriendo`). Cada paso cuesta la mitad, gasta stamina y hace ruido (ver `acciones/Avanzar.ts`). Los NPC no tienen el modo: los que
 * huyen corren por paso (`corriendoSiPuede`). Nada usa el `RNG`.
 */

/** Por cuánto se multiplica el costo de un paso corriendo. */
export const COSTO_CORRIENDO = 0.5;
/** A cuántos tiles se oyen los pasos del jugador que corre, en lugar de `RUIDO_DE_PASOS`. */
export const RUIDO_AL_CORRER = 6;
/** A oscuras solo corre quien ve sin luz a estos tiles o más. */
export const VISION_PARA_CORRER_A_OSCURAS = 2;

/** Lo que dice el viaje que se detiene porque el jugador se quedó sin aliento. */
export const SIN_ALIENTO = 'you need to catch your breath';

/** Por qué no se puede correr. */
export type MotivoParaNoCorrer = 'montado' | 'bote' | 'carro' | 'carga' | 'oscuridad' | 'stamina' | 'pierna';

export const TEXTOS_PARA_NO_CORRER: Readonly<Record<MotivoParaNoCorrer, string>> = Object.freeze({
	montado: 'You can\'t run while riding.',
	bote: 'You can\'t run on a raft.',
	carro: 'You can\'t run with a cart.',
	carga: 'You\'re carrying too much to run.',
	oscuridad: 'It\'s too dark to run.',
	stamina: 'You\'re out of breath.',
	pierna: 'Your leg is too hurt to run.',
});

/** Si el actor tiene prendido el modo correr. */
export function corre(actor: Entidad): boolean {
	return !!actor.corriendo;
}

function queLeImpideCorrer(actor: Entidad): MotivoParaNoCorrer | undefined {
	if (actor.montando) return 'montado';
	if (boteDe(actor)) return 'bote';
	if (impide(actor, 'correr')) return 'pierna';
	if (tileDelCarro(actor)) return 'carro';
	if (nivelDeEncumbrance(actor) === 'sobrecargado') return 'carga';
	if (actor.posicion && Stats.valor(actor, 'visionEnLaOscuridad') < VISION_PARA_CORRER_A_OSCURAS && !estaIluminado(Mapa.obtenerTile(actor.posicion))) {
		return 'oscuridad';
	}
	if (estaExhausto(actor)) return 'stamina';
	return undefined;
}

/**
 * Por qué el actor no puede correr, en una frase para el jugador, o `undefined` si puede (CORR-1). Andar sigiloso no lo impide: prender uno
 * apaga el otro.
 */
export function motivoParaNoCorrer(actor: Entidad): string | undefined {
	const motivo = queLeImpideCorrer(actor);
	return motivo && TEXTOS_PARA_NO_CORRER[motivo];
}

/**
 * Prende o apaga el modo correr y avisa con `correr`, con el `motivo` si se apaga solo. Prenderlo apaga andar sigiloso (CORR-3). No es una
 * acción: no consume el turno. No mira si puede (`motivoParaNoCorrer`).
 */
export function cambiarCorrer(actor: Entidad, corriendo: boolean, motivo?: MotivoParaNoCorrer): void {
	if (corre(actor) === corriendo) return;
	if (corriendo) {
		cambiarSigilo(actor, false);
		actor.corriendo = true;
	} else {
		delete actor.corriendo;
	}
	Eventos.emitir('correr', { actor, corre: corriendo, ...(motivo ? { motivo } : {}) });
}

/**
 * Si el actor da corriendo el paso que está por dar. Si tiene el modo prendido pero ya no puede (se apagó la luz, cargó de más), lo apaga
 * y avisa por qué.
 */
export function correEstePaso(actor: Entidad): boolean {
	if (!corre(actor)) return false;
	const motivo = queLeImpideCorrer(actor);
	if (motivo) cambiarCorrer(actor, false, motivo);
	return !motivo;
}

/**
 * Después de un paso corriendo: si se quedó sin stamina, deja de correr (CORR-2) y deja también el camino del clic o el viaje que seguía
 * (CORR-5): quedar exhausto en medio del camino es para que el jugador decida.
 */
export function descansarSiNoDaMas(actor: Entidad): void {
	if (!estaExhausto(actor)) return;
	cambiarCorrer(actor, false, 'stamina');
	if (actor.movimientoComp?.path?.length) actor.movimientoComp.path = [];
	if (actor.actividad?.id === 'viajar') Actividades.interrumpir(actor, SIN_ALIENTO);
}

/**
 * Un NPC que huye hace `accion` corriendo, si puede y no está agitado (CORR-4): le prende el modo solo para ella, sin avisar.
 */
export function corriendoSiPuede(actor: Entidad, accion: () => boolean): boolean {
	if (corre(actor) || estaAgitado(actor) || queLeImpideCorrer(actor)) return accion();
	actor.corriendo = true;
	try {
		return accion();
	} finally {
		delete actor.corriendo;
	}
}

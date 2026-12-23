import { Eventos } from '../../utils/eventos/Eventos';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import type Entidad from '../Entidad';
import { cambiarReputacion } from '../reputacion';
import type { EncargoActivo } from './tipos';

/**
 * Fallar un encargo (spec `specs/archivo/59-encargos.md`, ENX-3): por el plazo o por abandonarlo. No importa `locaciones.ts`: lo usa el
 * `EventManager`.
 */

/** La facción de las aldeas: con la que sube y baja la reputación de los encargos. */
export const FACCION_DE_LAS_ALDEAS = 'villagers';
/** Cuánta reputación se pierde al fallar uno. */
export const PERDIDA_POR_FALLAR = 5;

/** Por qué falló: pasó el plazo o el actor lo abandonó. */
export type MotivoDelFallo = 'plazo' | 'abandono';

/**
 * Le quita el encargo, le baja la reputación y lo avisa (`encargoFallado`). Si tenía que entregar un paquete, se lo queda: ya no lo debe
 * (`debeEntregar`).
 */
function fallar(actor: Entidad, encargo: EncargoActivo, motivo: MotivoDelFallo): void {
	actor.encargos = actor.encargos.filter((otro) => otro !== encargo);
	Eventos.emitir('encargoFallado', { actor, encargo, motivo });
	cambiarReputacion(actor, FACCION_DE_LAS_ALDEAS, -PERDIDA_POR_FALLAR);
}

/** Abandona el encargo activo con ese id (ENR-3), en el acto. Devuelve si lo tenía. */
export function abandonarEncargo(actor: Entidad, id: string): boolean {
	const encargo = (actor.encargos ?? []).find((otro) => otro.id === id);
	if (!encargo) return false;
	fallar(actor, encargo, 'abandono');
	return true;
}

/** Fallan los que vencieron. La llama el `EventManager` cuando el reloj cruza una hora. */
export function vencerEncargos(actor: Entidad | null, ahora = Tiempo.obtenerTranscurrido()): void {
	(actor?.encargos ?? []).filter(({ vence }) => vence <= ahora).forEach((encargo) => fallar(actor, encargo, 'plazo'));
}

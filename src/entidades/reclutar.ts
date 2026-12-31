import { monedasDe, motivoParaNoTratar } from './comercio';
import type Entidad from './Entidad';
import { FACCION_DE_LAS_ALDEAS } from './encargos/fallar';
import { nombreDe } from './monturas';
import { jefeDe } from './registroDeSeguidores';
import { reputacionCon } from './reputacion';
import { motivoPorElCupo } from './seguidores';
import { distanciaEntre } from '../mapa/Posicion';
import { sonEnemigos } from './Facciones';
import type Item from './Item';

/**
 * Conseguir a alguien que siga al jugador (spec `specs/archivo/66-seguidores.md`, punto 5): contratarlo, darle de comer o liberarlo, y por qué no se
 * puede. Sin dependencias de `Acciones`: las acciones están en `acciones/Seguidores.ts`.
 */

/** Lo que come el sabueso para irse con alguien (SEC-4). */
export const COMIDA_DEL_SABUESO = 'chunk_of_raw_meat';

/** Si se lo contrata por plata (SEC-3). */
export function seContrata(otro: Entidad): boolean {
	const { contrato } = otro;
	return !!contrato && contrato.clase === 'persona' && (contrato.precio > 0 || contrato.salario > 0) && !jefeDe(otro);
}

/** Si es un cautivo libre que todavía no decidió adónde ir (SEC-5). */
export function esUnLiberado(otro: Entidad): boolean {
	const { contrato } = otro;
	return !!contrato && contrato.clase === 'persona' && contrato.precio === 0 && contrato.salario === 0
		&& !otro.atado && !otro.vuelve && !otro.aiComp?.trabajo && !jefeDe(otro);
}

/** Si es un animal que se queda con quien le da de comer (SEC-4). */
export function seGanaConComida(otro: Entidad): boolean {
	return otro.contrato?.clase === 'animal' && !jefeDe(otro);
}

/** Por qué no lo puede contratar (SEC-3), o `undefined`: no se ofrece, no se puede tratar con él, la mala fama, el cupo o las monedas. */
export function motivoParaNoContratar(actor: Entidad, otro: Entidad): string | undefined {
	if (!seContrata(otro)) return `The ${ nombreDe(otro) } isn't for hire.`;
	const motivo = motivoParaNoTratar(actor, otro, 'work for you');
	if (motivo) return motivo;
	if (reputacionCon(actor, FACCION_DE_LAS_ALDEAS) < 0) return 'Your bad name got here first: nobody will work for you.';
	const { precio } = otro.contrato;
	const monedas = monedasDe(actor);
	return motivoPorElCupo(actor, 'persona') ?? (precio > monedas ? `You need ${ precio } coins; you have ${ monedas }.` : undefined);
}

/** La carne que lleva para dársela, o `undefined`. */
export function comidaParaElSabueso(actor: Entidad): Item | undefined {
	return actor.inventarioComp?.items.find((item) => item.id === COMIDA_DEL_SABUESO && !item.podrido);
}

/** Por qué no se lo puede ganar con comida (SEC-4), o `undefined`. */
export function motivoParaNoAlimentar(actor: Entidad, otro: Entidad): string | undefined {
	const nombre = nombreDe(otro);
	if (!seGanaConComida(otro)) return `The ${ nombre } doesn't want anything from you.`;
	if (!estaAlLado(actor, otro)) return 'It\'s too far away.';
	if (sonEnemigos(actor, otro)) return `The ${ nombre } is hostile to you.`;
	if (!comidaParaElSabueso(actor)) return `The ${ nombre } growls: it won't let you near without raw meat.`;
	return motivoPorElCupo(actor, 'animal');
}

/** Por qué no lo puede soltar (SEC-5), o `undefined`. Los enemigos a la vista los mira la actividad. */
export function motivoParaNoLiberar(actor: Entidad, otro: Entidad | null | undefined): string | undefined {
	if (!otro?.atado || seGanaConComida(otro)) return 'There\'s nobody to free there.';
	return estaAlLado(actor, otro) ? undefined : 'It\'s too far away.';
}

function estaAlLado(actor: Entidad, otro: Entidad): boolean {
	return !!actor.posicion && !!otro.posicion && distanciaEntre(actor.posicion, otro.posicion) <= 1;
}

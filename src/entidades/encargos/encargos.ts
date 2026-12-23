import { Locacion, locacionEn } from '../../mapa/locaciones/locaciones';
import { claveDeRegion, RegionPos } from '../../mapa/locaciones/regiones';
import { MS_POR_DIA_DE_JUEGO } from '../../utils/tiempo/calendario';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { motivoParaNoHablar } from '../conversacion';
import type Entidad from '../Entidad';
import { cantidadQuePuedeCargar } from '../inventario';
import Item from '../Item';
import { reputacionCon, UMBRAL_HOSTIL } from '../reputacion';
import { FACCION_DE_LAS_ALDEAS } from './fallar';
import { encargosDeLaAldea, esAldea, semanaDe } from './generacion';
import { ITEM_DEL_ENCARGO } from './paquete';
import { progresoDe } from './progreso';
import { RegistroDeEncargos } from './RegistroDeEncargos';
import { nombreDelLugar, nombreSegunCuantos } from './textos';
import type { Encargo, EncargoActivo } from './tipos';

export { FACCION_DE_LAS_ALDEAS, PERDIDA_POR_FALLAR, abandonarEncargo, vencerEncargos } from './fallar';
export { progresoDe } from './progreso';
export type { Encargo, EncargoActivo } from './tipos';

/**
 * Los encargos de las aldeas (spec `specs/archivo/59-encargos.md`): de qué aldea es cada NPC, qué ofrece, lo que se cobra y por qué no se
 * puede aceptar o cobrar uno. Aceptar y cobrar son acciones (`acciones/Encargos.ts`). Qué ofrece cada aldea sale de `generacion.ts`.
 */

/** Cuántos se pueden tener a la vez. */
export const MAXIMO_DE_ENCARGOS = 3;
/** Las monedas que se pagan por cada nivel del objetivo, por el factor del tipo de encargo. */
export const MONEDAS_POR_NIVEL = 20;

/** La aldea en la que vive el NPC (por su cama; sin ella, por donde está), o `null`: los de una ermita no dan encargos. */
export function aldeaDe(npc: Entidad): Locacion | null {
	const lugar = npc.aiComp?.hogar ?? npc.posicion;
	if (npc.faccion !== FACCION_DE_LAS_ALDEAS || !npc.saludos?.length || !lugar) return null;
	const locacion = locacionEn(lugar);
	return esAldea(locacion) ? locacion : null;
}

/** Los que el NPC le ofrece al actor ahora: los de su aldea en esta semana, sin los que ya tomó. */
export function encargosQueOfrece(actor: Entidad, npc: Entidad): Encargo[] {
	const aldea = aldeaDe(npc);
	return aldea ? encargosDeLaAldea(aldea.region, semanaDe(), actor) : [];
}

/** La región de la aldea que lo paga: la que lo dio o, si hay que llevar algo, la de destino. */
export function dondeSeCobra(encargo: Encargo): RegionPos {
	return encargo.tipo === 'llevar' ? encargo.objetivo.region : encargo.aldea;
}

/** Los encargos activos del actor que paga la aldea del NPC, hechos o no. */
export function encargosQuePaga(actor: Entidad, npc: Entidad): EncargoActivo[] {
	const aldea = aldeaDe(npc);
	if (!aldea) return [];
	return (actor.encargos ?? []).filter((encargo) => claveDeRegion(dondeSeCobra(encargo)) === claveDeRegion(aldea.region));
}

/** Las monedas que paga. */
export function monedasDelEncargo({ modelo, nivel }: Encargo): number {
	return Math.round(MONEDAS_POR_NIVEL * nivel * RegistroDeEncargos.obtener(modelo).recompensa.monedas);
}

/** Los días que hay para cumplirlo desde que se acepta. */
export function plazoDelEncargo({ modelo }: Encargo): number {
	return RegistroDeEncargos.obtener(modelo).plazo;
}

/** Los días que le quedan a uno activo, contando el que corre. */
export function diasQueQuedan({ vence }: EncargoActivo): number {
	return Math.max(0, Math.ceil((vence - Tiempo.obtenerTranscurrido()) / MS_POR_DIA_DE_JUEGO));
}

/** Por qué el actor no puede tomar el encargo (ENR-2), o `undefined`. */
export function motivoParaAceptar(actor: Entidad, encargo: Encargo): string | undefined {
	if (reputacionCon(actor, FACCION_DE_LAS_ALDEAS) <= UMBRAL_HOSTIL) return 'The villagers won\'t give you work.';
	if ((actor.encargos ?? []).length >= MAXIMO_DE_ENCARGOS) return 'You can\'t take on more work.';
	if (encargo.tipo === 'llevar' && !puedeLlevarElPaquete(actor)) return 'You can\'t carry the parcel.';
	return undefined;
}

function puedeLlevarElPaquete(actor: Entidad): boolean {
	// Uno de prueba, que no se crea en la partida: solo importa lo que pesa.
	return !!actor.inventarioComp && cantidadQuePuedeCargar(actor, new Item(ITEM_DEL_ENCARGO, -1)) > 0;
}

/** Por qué el NPC no le paga el encargo al actor (ENX-2), o `undefined`: no puede hablarle, no es su aldea o no está hecho. */
export function motivoParaCobrar(actor: Entidad, npc: Entidad, encargo: EncargoActivo): string | undefined {
	const motivo = motivoParaNoHablar(actor, npc);
	if (motivo) return motivo;
	if (!encargosQuePaga(actor, npc).includes(encargo)) return 'This isn\'t the village that pays for that.';
	const { hechos, total, hecho } = progresoDe(actor, encargo);
	if (hecho) return undefined;
	const faltan = total === undefined ? undefined : total - hechos;
	switch (encargo.tipo) {
		case 'traer':
			return `You still need ${ faltan } more ${ nombreSegunCuantos(encargo.objetivo.item, faltan) }.`;
		case 'cazar':
			return `There ${ faltan === 1 ? 'is' : 'are' } still ${ faltan } ${ nombreSegunCuantos(encargo.objetivo.especie, faltan) } alive.`;
		case 'despejar':
			return `The ${ nombreDelLugar(actor, encargo.objetivo.region) } isn't clear yet.`;
		case 'llevar':
			return 'You don\'t have the parcel.';
	}
}

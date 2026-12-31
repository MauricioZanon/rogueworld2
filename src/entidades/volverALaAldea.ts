import { locacionDeLaRegion } from '../mapa/locaciones/locacionDeLaRegion';
import { regionDe, TAMAÑO_REGION } from '../mapa/locaciones/regiones';
import { TAMAÑO_CHUNK } from '../mapa/Chunk';
import { PosicionLocal, distanciaEntre, obtenerGlobal } from '../mapa/Posicion';
import { Tiempo } from '../utils/tiempo/Tiempo';
import type Entidad from './Entidad';
import { FACCION_DE_LAS_ALDEAS } from './encargos/fallar';
import { VELOCIDAD_BASE } from './stats/derivados';
import { Stats } from './stats/stats';

/**
 * Volver a una aldea (SEG-11 de `specs/archivo/66-seguidores.md`): el despedido, el que se va y el cautivo liberado. Mientras está activo camina: la aldea
 * pasa a ser su `trabajo`, y su rutina lo lleva. Los actores lejanos no se mueven, así que al dormirse se anota cuándo llega y, pasada esa fecha,
 * `llegarALasAldeas` (`mapa/locaciones/llegadas.ts`) lo pone ahí. Acá no hay nada que construya el mundo: lo usa el `EventManager`.
 */
export type VueltaALaAldea = {
	destino: PosicionLocal,
	/** Cuándo llega, en ms de juego. Solo mientras está dormido. */
	llegaEn?: number,
	/** Un cautivo: al llegar, su aldea se lo agradece al jugador (SEC-5). */
	premio?: true,
};

/** Los tipos de locación donde viven los aldeanos. */
const DONDE_VIVEN: readonly string[] = ['village', 'town'];
/** Hasta cuántas regiones más allá se busca una aldea: hay un pueblo en cada cuadrado de unas pocas. */
const REGIONES_ALREDEDOR = 8;
/** Lo que tarda un paso a velocidad normal, en ms de juego. */
const MS_POR_PASO = 1000;

/** El centro de la aldea o el pueblo más cercano a la posición (en línea recta, por la superficie), o `null`. */
export function aldeaMasCercana(posicion: PosicionLocal): PosicionLocal | null {
	const { x, y } = obtenerGlobal(posicion);
	const region = regionDe(posicion);
	let mejor: PosicionLocal | null = null;
	let distanciaMejor = Infinity;
	for (let anillo = 0; anillo <= REGIONES_ALREDEDOR; anillo++) {
		// Una de un anillo más lejano no puede estar más cerca que esto.
		if (distanciaMejor <= (anillo - 1) * TAMAÑO_REGION * TAMAÑO_CHUNK) break;
		for (let dx = -anillo; dx <= anillo; dx++) {
			for (let dy = -anillo; dy <= anillo; dy++) {
				if (Math.max(Math.abs(dx), Math.abs(dy)) !== anillo) continue;
				const locacion = locacionDeLaRegion({ rx: region.rx + dx, ry: region.ry + dy });
				if (!locacion || !DONDE_VIVEN.includes(locacion.tipo.id)) continue;
				const centro = obtenerGlobal(locacion.centro);
				const distancia = Math.max(Math.abs(centro.x - x), Math.abs(centro.y - y));
				if (distancia < distanciaMejor) {
					mejor = { ...locacion.centro };
					distanciaMejor = distancia;
				}
			}
		}
	}
	return mejor;
}

/** Lo manda a su lugar (su cama, su trabajo) o, sin uno, a la aldea más cercana. Un animal o alguien que no es de las aldeas se queda donde está. */
export function mandarALaAldea(actor: Entidad, { premio = false } = {}): void {
	const ia = actor.aiComp;
	if (!ia || !actor.posicion || actor.faccion !== FACCION_DE_LAS_ALDEAS || actor.flags.has('ANIMAL')) return;
	const destino = ia.trabajo ?? ia.hogar ?? aldeaMasCercana(actor.posicion);
	if (!destino) return;
	ia.trabajo = { ...destino };
	actor.vuelve = { destino: { ...destino }, ...(premio ? { premio: true as const } : {}) };
}

/** Se duerme en el camino: cuándo llega, a su paso y en línea recta. */
export function anotarLlegada(actor: Entidad, ahora = Tiempo.obtenerTranscurrido()): void {
	const { vuelve } = actor;
	if (!vuelve || vuelve.llegaEn !== undefined) return;
	const desde = obtenerGlobal(actor.posicion);
	const hasta = obtenerGlobal(vuelve.destino);
	const pasos = Math.max(Math.abs(hasta.x - desde.x), Math.abs(hasta.y - desde.y));
	vuelve.llegaEn = ahora + Math.round(pasos * MS_POR_PASO * VELOCIDAD_BASE / Stats.valor(actor, 'velocidad'));
}

/** Se despierta en el camino: sigue a pie desde donde está. */
export function olvidarLlegada(actor: Entidad): void {
	if (actor.vuelve) delete actor.vuelve.llegaEn;
}

/** A cuántos tiles de su destino ya llegó. */
export const DISTANCIA_PARA_LLEGAR = 4;

/** Si el que vuelve ya llegó: caminando, o por la fecha. */
export function yaLlego(actor: Entidad, ahora = Tiempo.obtenerTranscurrido()): boolean {
	const { vuelve } = actor;
	if (!vuelve) return false;
	return (vuelve.llegaEn !== undefined && vuelve.llegaEn <= ahora) || distanciaEntre(actor.posicion, vuelve.destino) <= DISTANCIA_PARA_LLEGAR;
}

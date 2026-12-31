import { PosicionLocal, distanciaEntre, obtenerGlobal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import { linea } from '../../utils/FOV/lineaDeVision';
import { duerme } from '../actividades/durmiendo';
import { armaADistancia } from '../distancia';
import type Entidad from '../Entidad';
import { sonEnemigos } from '../Facciones';
import { jefeDe, seguidoresDe, sonDelMismoGrupo } from '../registroDeSeguidores';
import { andaSigiloso, loDescubrio } from '../sigilo';

/**
 * Lo que decide un seguidor con lo que ve (spec `specs/archivo/66-seguidores.md`, punto 2): a quién enfrenta según su orden, hasta dónde se aleja y con
 * quién cambia de lugar. Sin dependencias de `Acciones`: las acciones las hacen `SeguidorAI` y los estados de combate.
 */

/** Siguiendo, enfrenta a los enemigos a estos tiles o menos de su jefe (SEO-2). */
export const RADIO_DE_COMBATE = 8;
/** Cuánto más se aleja persiguiendo antes de abandonar la pelea. */
export const MARGEN_DE_PERSECUCION = 2;
/** Protegiendo, no se aleja más que esto de su jefe (SEO-4). */
export const RADIO_DE_PROTECCION = 3;
/** Esperando, se defiende de lo que se le acerca a esto (SEO-3); también al lado de un jefe que duerme o descansa (SEO-9). */
export const RADIO_DE_DEFENSA = 4;
/** Siguiendo, a cuántos tiles de su jefe se queda (SEO-2). */
export const DISTANCIA_AL_SEGUIR = 2;

/** Si el jefe duerme o descansa: los suyos se quedan a su lado (SEO-9). */
function descansaSuJefe(jefe: Entidad): boolean {
	return duerme(jefe) || jefe.actividad?.id === 'descansar';
}

/** Alrededor de dónde está su orden, hasta dónde enfrenta a alguien y hasta dónde se aleja. Sin límites, `null`: tiene que atacar. */
export function correaDe(actor: Entidad): { centro: PosicionLocal, enfrenta: number, seAleja: number } | null {
	const jefe = jefeDe(actor);
	const vinculo = actor.seguidor;
	if (!jefe?.posicion || !vinculo || vinculo.orden === 'atacar') return null;
	if (vinculo.orden === 'esperar') return { centro: vinculo.lugar ?? actor.posicion, enfrenta: RADIO_DE_DEFENSA, seAleja: RADIO_DE_DEFENSA };
	if (descansaSuJefe(jefe)) return { centro: jefe.posicion, enfrenta: RADIO_DE_DEFENSA, seAleja: RADIO_DE_DEFENSA };
	if (vinculo.orden === 'proteger') return { centro: jefe.posicion, enfrenta: RADIO_DE_PROTECCION, seAleja: RADIO_DE_PROTECCION };
	return { centro: jefe.posicion, enfrenta: RADIO_DE_COMBATE, seAleja: RADIO_DE_COMBATE + MARGEN_DE_PERSECUCION };
}

/** Si el seguidor se alejó más de lo que su orden le deja: vuelve. */
export function estaLejos(actor: Entidad): boolean {
	const correa = correaDe(actor);
	return !!correa && distanciaEntre(actor.posicion, correa.centro) > correa.seAleja;
}

/** El objetivo de la orden `atacar`, si está vivo y activo. */
export function objetivoDe(actor: Entidad): Entidad | undefined {
	const id = actor.seguidor?.orden === 'atacar' ? actor.seguidor.objetivo : undefined;
	return id === undefined ? undefined : EventManager.obtenerCola().find((otro) => (otro as { idInstancia?: number }).idInstancia === id);
}

/**
 * Si al seguidor le toca enfrentar a ese enemigo que ve: el que le mandaron atacar o, con las demás órdenes, el que está cerca del centro de
 * la suya o a su lado. Con su jefe sigiloso, no empieza una pelea con quien todavía no lo descubrió (SEO-7). A quien no sigue a nadie, todos.
 */
export function leToca(actor: Entidad, enemigo: Entidad): boolean {
	const jefe = jefeDe(actor);
	if (!jefe) return true;
	if (actor.seguidor?.orden === 'atacar') return actor.seguidor.objetivo === (enemigo as { idInstancia?: number }).idInstancia;
	const correa = correaDe(actor);
	if (!correa) return true;
	if (actor.seguidor?.orden !== 'esperar' && andaSigiloso(jefe) && !loDescubrio(enemigo, jefe)) return false;
	return distanciaEntre(correa.centro, enemigo.posicion) <= correa.enfrenta || distanciaEntre(actor.posicion, enemigo.posicion) <= 1;
}

/** Protegiendo, primero los que están al lado de su jefe (SEO-4): cuanto más chico, antes. Sin esa orden, todos iguales. */
export function urgencia(actor: Entidad, enemigo: Entidad): number {
	if (actor.seguidor?.orden !== 'proteger') return 0;
	const jefe = jefeDe(actor);
	return jefe?.posicion && distanciaEntre(jefe.posicion, enemigo.posicion) <= 1 ? 0 : 1;
}

/** Los demás del grupo del actor que están en el mapa. */
export function compañeros(actor: Entidad): Entidad[] {
	const jefe = jefeDe(actor) ?? actor;
	return [jefe, ...seguidoresDe(jefe)].filter((otro) => otro !== actor && !!otro.posicion);
}

/**
 * Los tiles entre un compañero que tira de lejos y el enemigo más cercano al que le apunta (SEO-8): el seguidor no los pisa si hay otro
 * camino. Vacío para quien no sigue a nadie.
 */
export function tilesEnLaMira(actor: Entidad): Set<Tile> {
	const tiles = new Set<Tile>();
	if (!jefeDe(actor)) return tiles;
	const cola = EventManager.obtenerCola();
	compañeros(actor).filter((otro) => armaADistancia(otro) && distanciaEntre(otro.posicion, actor.posicion) <= RADIO_DE_COMBATE).forEach((arquero) => {
		const blanco = cola
			.filter((otro) => otro.posicion && distanciaEntre(otro.posicion, arquero.posicion) <= RADIO_DE_COMBATE && sonEnemigos(arquero, otro))
			.sort((a, b) => distanciaEntre(a.posicion, arquero.posicion) - distanciaEntre(b.posicion, arquero.posicion))[0];
		if (blanco) linea(obtenerGlobal(arquero.posicion), obtenerGlobal(blanco.posicion)).slice(1).forEach((tile) => tiles.add(tile));
	});
	return tiles;
}

/** Si pelea con alguien que tiene al lado: no deja su lugar. */
export function peleaConAlguien(actor: Entidad): boolean {
	return EventManager.obtenerCola().some((otro) => !!otro.posicion && distanciaEntre(otro.posicion, actor.posicion) <= 1 && sonEnemigos(actor, otro));
}

/**
 * Si al que sigue a su jefe le sirve cambiar con el compañero que le cierra el paso (SEM-1): no con uno que también va hacia el jefe y está más
 * cerca, o en un pasillo se pasarían uno al otro para siempre.
 */
export function leSirveCambiar(actor: Entidad, otro: Entidad): boolean {
	const jefe = jefeDe(actor);
	if (!jefe || otro === jefe || !sonDelMismoGrupo(actor, otro)) return false;
	if (actor.aiComp.estadoActual !== 'idle' || otro.seguidor?.orden === 'esperar') return true;
	return distanciaEntre(otro.posicion, jefe.posicion) > distanciaEntre(actor.posicion, jefe.posicion);
}

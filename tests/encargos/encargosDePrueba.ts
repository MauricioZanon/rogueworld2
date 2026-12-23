import Actor from '../../src/entidades/Actor';
import { encargosDeLaAldea } from '../../src/entidades/encargos/generacion';
import type { Encargo, EncargoActivo } from '../../src/entidades/encargos/tipos';
import type Entidad from '../../src/entidades/Entidad';
import { locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { MS_POR_DIA_DE_JUEGO } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';

/** La región de la aldea del este, una de las locaciones del inicio. */
export const ALDEA_DEL_ESTE = { rx: 1, ry: 0 };

export function elJugador(): Actor {
	return useStore.getState().player as Actor;
}

/** Los vecinos de la aldea del este. */
export function vecinos(): Entidad[] {
	const { hogar } = { hogar: locacionDeLaRegion(ALDEA_DEL_ESTE).centro };
	return EventManager.obtenerActores().filter((actor) => (
		actor.faccion === 'villagers' && Math.abs((actor.aiComp.hogar ?? actor.posicion).cx - hogar.cx) <= 1 && Math.abs((actor.aiComp.hogar ?? actor.posicion).cy - hogar.cy) <= 1
	));
}

/** Pone al jugador al lado de un vecino de la aldea del este, y lo devuelve. */
export function alLadoDeUnVecino(id = 'merchant'): Entidad {
	const vecino = vecinos().find((actor) => actor.id === id);
	llevarA(elJugador(), Mapa.buscarTileLibreCercano(vecino.posicion, 1));
	return vecino;
}

export function llevarA(actor: Entidad, tile: ReturnType<typeof Mapa.buscarTileLibreCercano>): void {
	Mapa.obtenerTile(actor.posicion).actor = null;
	tile.actor = actor;
}

/** Un encargo de la aldea del este, de ese tipo, con lo que se le cambie. */
export function unEncargo<T extends Encargo['tipo']>(tipo: T, cambio: Partial<Encargo> = {}): Extract<Encargo, { tipo: T }> {
	const modelos = { traer: 'bring_supplies', cazar: 'hunt_predators', despejar: 'clear_place', llevar: 'deliver_parcel' };
	return { id: `${ tipo } de prueba`, modelo: modelos[tipo], tipo, aldea: ALDEA_DEL_ESTE, semana: 0, nivel: 1, ...cambio } as Extract<Encargo, { tipo: T }>;
}

/** Le da al actor el encargo ya tomado, con ese plazo en días. */
export function conEncargo(actor: Actor, encargo: Encargo, dias = 7): EncargoActivo {
	const activo = { ...encargo, vence: Tiempo.obtenerTranscurrido() + (dias * MS_POR_DIA_DE_JUEGO), progreso: 0 } as EncargoActivo;
	actor.encargos = [...actor.encargos, activo];
	return activo;
}

/** El primer encargo de ese tipo que ofrece la aldea del este, buscando de semana en semana. */
export function ofrecido<T extends Encargo['tipo']>(tipo: T, actor?: Entidad): Extract<Encargo, { tipo: T }> | undefined {
	for (let semana = 0; semana < 40; semana++) {
		const encontrado = encargosDeLaAldea(ALDEA_DEL_ESTE, semana, actor).find((encargo) => encargo.tipo === tipo);
		if (encontrado) return encontrado as Extract<Encargo, { tipo: T }>;
	}
	return undefined;
}

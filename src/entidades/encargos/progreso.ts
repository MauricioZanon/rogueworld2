import { ChunkPos, toString } from '../../mapa/Posicion';
import { claveDeRegion, RegionPos } from '../../mapa/locaciones/regiones';
import { RegionesConstruidas } from '../../mapa/regionesConstruidas';
import { RegistroDeFauna } from '../../mapa/registroDeFauna';
import { EventManager } from '../../utils/event-manager/eventManager';
import { Eventos } from '../../utils/eventos/Eventos';
import type Entidad from '../Entidad';
import { paquetesDe } from './paquete';
import { RegistroDeEncargos } from './RegistroDeEncargos';
import type { EncargoActivo } from './tipos';

/**
 * Cuánto se hizo de cada encargo (spec `specs/archivo/59-encargos.md`, ENX-1). Los de matar cuentan a los vivos en el `EventManager` (activos
 * y dormidos), así que no cargan chunks. No importa `locaciones.ts`: lo usan `Morir` y el `EventManager`.
 */

/** Cómo va un encargo: cuánto se hizo de cuánto y si está cumplido. */
export type ProgresoDeEncargo = {
	hechos: number,
	/** Sin el campo, no se sabe: nadie se acercó todavía a la locación. */
	total?: number,
	hecho: boolean,
};

function vivos(cumple: (actor: Entidad) => boolean): number {
	return EventManager.obtenerActores().filter((actor) => actor.aiComp?.estaActivo && cumple(actor)).length;
}

/** Cuántos quedan vivos, de esa facción, del grupo de fauna del chunk, o `undefined` si el chunk todavía no se pobló. */
export function vivosDelGrupo(chunk: ChunkPos, faccion: string): number | undefined {
	if (!RegistroDeFauna.estaPoblado(chunk)) return undefined;
	const origen = toString(chunk);
	return vivos((actor) => actor.origen === origen && actor.faccion === faccion);
}

/** Cuántos quedan vivos de los enemigos que puso la fábrica de la locación de la región (ENG-3), o `undefined` si no se construyó. */
export function vivosDeLaLocacion(region: RegionPos): number | undefined {
	if (!RegionesConstruidas.estaConstruida(region)) return undefined;
	return vivos((actor) => esDeLaRegion(actor, region));
}

function esDeLaRegion({ locacion }: Entidad, region: RegionPos): boolean {
	return !!locacion && claveDeRegion(locacion) === claveDeRegion(region);
}

/** Las pilas del item que cuentan para un encargo de traer: las que lleva en el inventario, sin lo podrido. */
export function pilasPara(actor: Entidad, id: string): NonNullable<Entidad['inventarioComp']>['items'] {
	return (actor.inventarioComp?.items ?? []).filter((item) => item.id === id && !item.podrido);
}

/** Cómo va el encargo (ENX-1). */
export function progresoDe(actor: Entidad, encargo: EncargoActivo): ProgresoDeEncargo {
	switch (encargo.tipo) {
		case 'traer': {
			const { item, cantidad: total } = encargo.objetivo;
			const lleva = pilasPara(actor, item).reduce((suma, { cantidad }) => suma + cantidad, 0);
			return { hechos: Math.min(lleva, total), total, hecho: lleva >= total };
		}
		case 'cazar': {
			const { chunk, cantidad } = encargo.objetivo;
			return deMatar(encargo, vivosDelGrupo(chunk, faccionDe(encargo)), cantidad);
		}
		case 'despejar':
			return deMatar(encargo, vivosDeLaLocacion(encargo.objetivo.region));
		case 'llevar': {
			const lleva = paquetesDe(actor).length > 0;
			return { hechos: lleva ? 1 : 0, total: 1, hecho: lleva };
		}
	}
}

/** El de un encargo de matar, con cuántos quedan vivos (`undefined` si todavía no aparecieron: serán `esperados`, si se sabe). */
function deMatar({ progreso, hecho }: EncargoActivo, quedan: number | undefined, esperados?: number): ProgresoDeEncargo {
	if (hecho || quedan === 0) return { hechos: progreso, total: progreso, hecho: true };
	const total = quedan ?? esperados;
	return { hechos: progreso, ...(total === undefined ? {} : { total: progreso + total }), hecho: false };
}

function faccionDe({ modelo }: EncargoActivo): string {
	const datos = RegistroDeEncargos.obtener(modelo);
	return datos.tipo === 'cazar' ? datos.faccionObjetivo : '';
}

/** Si el jugador tiene muertes sin revisar: evita contar a los vivos en cada turno. */
let hayMuertesSinRevisar = false;

/** Suma la muerte a los encargos del jugador que la piden (la llama `Morir`). El aviso, si con ella se cumplió uno, es de `avisarEncargosHechos`. */
export function anotarMuerte(muerto: Entidad): void {
	if (muerto.origen === undefined && !muerto.locacion) return;
	(EventManager.obtenerJugador()?.encargos ?? []).forEach((encargo) => {
		const esSuyo = (encargo.tipo === 'cazar' && muerto.origen === toString(encargo.objetivo.chunk) && muerto.faccion === faccionDe(encargo))
			|| (encargo.tipo === 'despejar' && esDeLaRegion(muerto, encargo.objetivo.region));
		if (!esSuyo) return;
		encargo.progreso++;
		hayMuertesSinRevisar = true;
	});
}

/**
 * Marca los encargos de matar del jugador que se cumplieron y lo avisa (`encargoHecho`). La llama el `EventManager` al terminar cada turno
 * del jugador, y no `Morir`, para que el aviso quede después del de la muerte.
 */
export function avisarEncargosHechos(jugador: Entidad): void {
	if (!hayMuertesSinRevisar) return;
	hayMuertesSinRevisar = false;
	(jugador.encargos ?? []).forEach((encargo) => {
		if (encargo.hecho || (encargo.tipo !== 'cazar' && encargo.tipo !== 'despejar') || !progresoDe(jugador, encargo).hecho) return;
		encargo.hecho = true;
		Eventos.emitir('encargoHecho', { actor: jugador, encargo });
	});
}

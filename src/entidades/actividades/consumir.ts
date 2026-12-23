import Mapa from '../../mapa/Mapa';
import { distanciaEntre } from '../../mapa/Posicion';
import { consumir, enfermarPorElAgua, motivoParaNoUsar } from '../acciones/Usar';
import { Agua, aguaDe, motivoPorElAgua } from '../agua';
import type Entidad from '../Entidad';
import type Item from '../Item';
import { Necesidades } from '../necesidades/Necesidades';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, OpcionesDeActividad, Progreso } from './Actividades';

/**
 * Comer y beber (spec `specs/archivo/15-necesidades.md`, punto 3): dos actividades cortas. Con un item (`item`, su
 * `idInstancia`), duran su `usoComp.tiempo` y lo gastan al terminar (`consumir`, con el evento `usar`). Beber también
 * se puede del agua (`origen`, un tile con agua, `aguaDe`, en el que está el actor o al lado): baja la sed hasta 0 y, si está sucia, puede
 * enfermar desde el primer trago (HRV-2 de `specs/archivo/55-agricultura-y-conservacion.md`). No importa
 * `Actividades` (sería un ciclo): solo sus tipos.
 */

/** Minutos de sed que baja cada segundo de juego bebiendo del agua (COM-3). */
export const SED_POR_SEGUNDO = 10;

const MS_POR_SEGUNDO = 1000;

/** El item del inventario del actor con ese id de instancia, o `undefined`. */
export function itemDelInventario(actor: Entidad, idInstancia: number | undefined): Item | undefined {
	if (idInstancia === undefined) return undefined;
	return actor.inventarioComp?.items.find((item) => item.idInstancia === idInstancia);
}

/** La actividad con que se consume despacio un item: `beber` si se bebe; si no, `comer`. */
export function actividadParaConsumir(item: Item): 'comer' | 'beber' {
	return item.usoComp?.verbo === 'beber' ? 'beber' : 'comer';
}

/** Por qué no puede comer o beber el item (no lo lleva, no le haría nada), o nada. */
function motivoParaElItem(actor: Entidad, idInstancia: number): string | undefined {
	const item = itemDelInventario(actor, idInstancia);
	if (!item) return 'You aren\'t carrying it.';
	return motivoParaNoUsar(actor, item);
}

/** El agua del tile de esa posición, si tiene y está debajo del actor o al lado; si no, `null`. */
function aguaAlAlcance(actor: Entidad, origen: Actividad['origen']): Agua | null {
	if (!origen || !actor.posicion) return null;
	if (distanciaEntre(actor.posicion, origen) > 1) return null;
	return aguaDe(Mapa.obtenerTile(origen));
}

/** Por qué no puede beber del agua ahora: no tiene sed (o no le da sed), el agua no está a su alcance, es salada o está helada. */
export function motivoParaNoBeberAgua(actor: Entidad, origen: Actividad['origen']): string | undefined {
	const sed = Necesidades.carencia(actor, 'thirst');
	if (sed === undefined) return 'You don\'t get thirsty.';
	const agua = aguaAlAlcance(actor, origen);
	// La del mar, con o sin sed (HRV-1 de `specs/archivo/55-agricultura-y-conservacion.md`).
	if (agua?.salada) return motivoPorElAgua(agua);
	if (sed <= 0) return 'You aren\'t thirsty.';
	return agua ? motivoPorElAgua(agua) : 'The water is too far away.';
}

function duracionDelItem(actor: Entidad, { item }: OpcionesDeActividad): number | undefined {
	const tiempo = itemDelInventario(actor, item)?.usoComp?.tiempo;
	return tiempo === undefined ? undefined : tiempo * MS_POR_SEGUNDO;
}

/** Al terminar: gasta una unidad del item, si todavía lo lleva. */
function gastarElItem(actor: Entidad, actividad: Actividad): void {
	const item = itemDelInventario(actor, actividad.item);
	if (item) consumir(actor, item);
}

/**
 * El tiempo que pasa bebiendo del agua de un tile: baja la sed y, con el primer trago, tira si enferma (HRV-2). Una sola vez por bebida: interrumpirla
 * no evita el riesgo, y retomarla no lo repite.
 */
function beberDelAgua(actor: Entidad, actividad: Actividad, milisegundos: number): void {
	if (actividad.item !== undefined || milisegundos <= 0) return;
	const esElPrimerTrago = actividad.transcurrido <= milisegundos;
	Necesidades.aliviar(actor, 'thirst', SED_POR_SEGUNDO * (milisegundos / MS_POR_SEGUNDO));
	if (esElPrimerTrago && actividad.origen) enfermarPorElAgua(actor, aguaDe(Mapa.obtenerTile(actividad.origen))?.suciedad ?? 0);
}

export const COMER: DefinicionDeActividad = {
	id: 'comer',
	verbo: 'eat',
	gerundio: 'Eating',
	motivoParaNoHacer: (actor, { item }) => (item === undefined ? 'There\'s nothing to eat.' : motivoParaElItem(actor, item)),
	duracionDe: duracionDelItem,
	alTerminar: gastarElItem,
	silenciosaAlTerminar: true,
};

export const BEBER: DefinicionDeActividad = {
	id: 'beber',
	verbo: 'drink',
	gerundio: 'Drinking',
	motivoParaNoHacer: (actor, { item, origen }) => {
		if (item !== undefined) return motivoParaElItem(actor, item);
		if (origen === undefined) return 'There\'s nothing to drink.';
		return motivoParaNoBeberAgua(actor, origen);
	},
	duracionDe: duracionDelItem,
	// Del agua, sin duración: hasta no tener sed.
	terminada: (actor) => (Necesidades.carencia(actor, 'thirst') ?? 0) <= 0,
	progreso: (actor, actividad): Progreso => {
		const restante = ((Necesidades.carencia(actor, 'thirst') ?? 0) / SED_POR_SEGUNDO) * MS_POR_SEGUNDO;
		const total = actividad.transcurrido + restante;
		return { tipo: 'tiempo', fraccion: total > 0 ? actividad.transcurrido / total : 1, transcurrido: actividad.transcurrido, total };
	},
	pasaElTiempo: beberDelAgua,
	alTerminar: gastarElItem,
	silenciosaAlTerminar: true,
};

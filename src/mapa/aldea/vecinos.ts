import Actor, { OpcionesDeActor } from '../../entidades/Actor';
import { nombreAlAzar } from '../../entidades/creacion/creacion';
import EntidadFactory from '../../entidades/EntidadFactory';
import { agregarAlInventario } from '../../entidades/inventario';
import { prepararReposicion } from '../../entidades/reposicion';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { botin } from '../locaciones/botin';
import { Plano } from '../locaciones/plano';
import Tile from '../Tile';

/**
 * Las casas y los vecinos de una aldea (spec `specs/archivo/32-aldeas-npc-y-comercio.md`) y de un pueblo (LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`).
 */

/** Una casa: el rectángulo de sus paredes (los extremos incluidos) y su puerta, en una de ellas. */
export type Casa = { x0: number, y0: number, x1: number, y1: number, puerta: [number, number] };

/** Un vecino: quién es, dónde trabaja y su cama (su hogar): sin ella (el que está siempre en su puesto), ninguna. */
export type Vecino = { id: IdEntidad, cama?: [number, number], trabajo: [number, number] };

/** Las monedas por nivel de quien comercia (ALD-3): las que vuelve a tener cada semana (`reponer`). */
const MONEDAS_POR_NIVEL: Partial<Record<IdEntidad, number>> = {
	merchant: 30, blacksmith: 15, healer: 15, master_blacksmith: 40, librarian: 30, alchemist: 30, innkeeper: 10,
};

/** Las monedas por nivel que reponen en una semana, entre todos, esos vecinos: lo más que paga el lugar por lo que se le vende. */
export function topeSemanalDe(vecinos: readonly Vecino[]): number {
	return vecinos.reduce((total, { id }) => total + (MONEDAS_POR_NIVEL[id] ?? 0), 0);
}

/** Las razas de los aldeanos, con su chance (ALD-2): casi siempre humanos. */
const RAZAS: [string, number][] = [['human', 0.7], ['dwarf', 0.1], ['elf', 0.1], ['half_elf', 0.1]];

/** Una casa de madera con su puerta: devuelve el tile del medio y el de la puerta. */
export function construirCasa(p: Plano, { x0, y0, x1, y1, puerta }: Casa): { tile: Tile, puerta: Tile } {
	p.rectangulo(x0, y0, x1, y1, 'wooden_wall', 'wooden_floor');
	const tile = p.terreno(...puerta, 'closed_door');
	return { tile: p.tile(Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2)), puerta: tile };
}

/**
 * Pone al vecino en su trabajo (o en el tile libre más cercano), con su raza, su nombre y su cama de hogar; a los que comercian, con las
 * monedas de su nivel, y al mercader, con mercadería de la tabla. `null` si no hay lugar.
 */
export function ponerVecino(p: Plano, { id, cama, trabajo }: Vecino, nivel: number, tabla: string): Actor | null {
	const raza = razaAlAzar();
	const opciones: OpcionesDeActor = { raza, nombre: nombreAlAzar(raza, (n) => RNG.getRandomHasta(n)) };
	const vecino = p.actor(...trabajo, id, 0, 3, (tile) => !tile.feature, opciones);
	if (!vecino) return null;
	if (cama) vecino.aiComp.hogar = p.posicion(...cama);
	vecino.aiComp.trabajo = p.posicion(...trabajo);
	const monedas = (MONEDAS_POR_NIVEL[id] ?? 0) * nivel;
	if (monedas > 0) agregarAlInventario(vecino, EntidadFactory.crearItem('coin', monedas));
	if (id === 'merchant') {
		botin(tabla, nivel, 1 + nivel).forEach(({ id: item, cantidad }) => agregarAlInventario(vecino, EntidadFactory.crearItem(item, cantidad)));
	}
	// Lo que repone cada semana: lo de sus datos y las monedas de su nivel, no el botín (RNM-1 de `specs/archivo/53-renovacion-del-mundo.md`).
	if (vecino.comercio) prepararReposicion(vecino, monedas);
	return vecino;
}

/** Una raza de `RAZAS` por su chance, con el `RNG`. */
function razaAlAzar(): string {
	let valor = RNG.getRandom();
	for (const [raza, chance] of RAZAS) {
		if (valor < chance) return raza;
		valor -= chance;
	}
	return RAZAS[0][0];
}

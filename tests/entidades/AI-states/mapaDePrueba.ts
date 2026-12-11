import Actor from '../../../src/entidades/Actor';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal, obtenerGlobal, obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { IdEntidad } from '../../../src/types/types';

/** Un mapa de prueba en `z = 1`, donde todo es pared salvo lo que se excava (como en `MeleeCombatAI.test.ts`). */

export function tile(x: number, y: number, z = 1): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

export function local(x: number, y: number, z = 1): PosicionLocal {
	return obtenerLocal({ x, y, z });
}

export function excavarArea(x0: number, y0: number, x1: number, y1: number, z = 1): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			tile(x, y, z).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y, z).actor = null;
		}
	}
}

export function levantarPared(x: number, y0: number, y1: number): void {
	for (let y = y0; y <= y1; y++) {
		tile(x, y).terreno = EntidadFactory.obtenerDefinicion('pared_tierra');
	}
}

export function actorEn(id: IdEntidad, x: number, y: number, z = 1): Actor {
	const actor = EntidadFactory.crearEntidad(id);
	tile(x, y, z).actor = actor;
	return actor;
}

/** Distancia de Chebyshev entre dos actores. */
export function distancia(a: Entidad, b: Entidad): number {
	const globalA = obtenerGlobal(a.posicion);
	const globalB = obtenerGlobal(b.posicion);
	return Math.max(Math.abs(globalA.x - globalB.x), Math.abs(globalA.y - globalB.y));
}

/** La posición global de un actor, para comparar. */
export function dondeEsta(actor: Entidad): { x: number, y: number } {
	const { x, y } = obtenerGlobal(actor.posicion);
	return { x, y };
}

/** Un turno del actor con su estado actual, como lo hace el `EventManager`. */
export function turno(actor: Entidad): boolean {
	const { estadoActual, estados } = actor.aiComp;
	return estados[estadoActual].actuar(actor);
}

/** Le deja la vida en `vida`. */
export function conVida<T extends Entidad>(actor: T, vida: number): T {
	actor.statsComp.salud.actual = vida;
	return actor;
}

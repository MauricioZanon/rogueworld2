import type Actor from '../../entidades/Actor';
import { nombreAlAzar } from '../../entidades/creacion/creacion';
import type { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { obtenerGlobal, type PosicionLocal } from '../Posicion';
import type Tile from '../Tile';
import type { Plano } from './plano';

/**
 * Quién puede acompañar al jugador en cada locación (spec `specs/archivo/66-seguidores.md`, punto 5). Si hay alguien, quién es, su raza y su nombre
 * salen del centro de la locación y de `CANAL_DE_SEGUIDORES`: no consumen el `RNG`, y son los mismos con la misma semilla.
 */

/** El canal de `RNG.getAleatorioDePosicion` de los seguidores. */
export const CANAL_DE_SEGUIDORES = 18;
/** Una aldea de cada dos tiene un escudero, y un campamento o una fortaleza goblin de cada dos, un cautivo (SEC-1). */
export const CHANCE_DE_COMPAÑIA = 0.5;
/** Desde este nivel, el mercenario de un pueblo es un veterano (SEC-2). */
export const NIVEL_DEL_VETERANO = 5;
/** Las tiradas que usa cada uno: la primera, si está; la segunda, su raza; las demás, su nombre. */
const TIRADAS = 10;
/** Sus razas, con su chance: las de los aldeanos. */
const RAZAS: readonly [string, number][] = [['human', 0.7], ['dwarf', 0.1], ['elf', 0.1], ['half_elf', 0.1]];

/** Quién se ofrece en una locación: la primera vez, `cual` es 0; cuando se lo contrata o muere, el siguiente es 1. */
export type Recluta = {
	/** Qué actor es (`squire`, `mercenary`). */
	quien: string,
	/** Dónde se lo encuentra. */
	lugar: PosicionLocal,
	cual: number,
	/** El `idInstancia` del que se ofrece ahora, y desde cuándo no hay nadie, en ms de juego. */
	instancia?: number,
	vacanteDesde?: number,
};

function tirada(centro: PosicionLocal, cual: number, numero: number): number {
	const { x, y } = obtenerGlobal(centro);
	return RNG.getAleatorioDePosicion(x, y, (cual * TIRADAS) + numero, CANAL_DE_SEGUIDORES);
}

/** Si en la locación de ese centro hay alguien (un escudero, un cautivo). */
export function hayCompañia(centro: PosicionLocal): boolean {
	return tirada(centro, 0, 0) < CHANCE_DE_COMPAÑIA;
}

/** La raza y el nombre del número `cual` de los que aparecen ahí. */
export function quienEs(centro: PosicionLocal, cual = 0): { raza: string, nombre: string } {
	let valor = tirada(centro, cual, 1);
	const raza = (RAZAS.find(([, chance]) => {
		valor -= chance;
		return valor < 0;
	}) ?? RAZAS[0])[0];
	let numero = 2;
	return { raza, nombre: nombreAlAzar(raza, (n) => Math.floor(tirada(centro, cual, numero++) * n)) };
}

/** Quién se contrata en un pueblo de ese nivel (SEC-2). */
export function mercenarioDelNivel(nivel: number): IdEntidad {
	return nivel >= NIVEL_DEL_VETERANO ? 'veteran_mercenary' : 'mercenary';
}

/** Crea a alguien sin tocar el azar de la región: lo que se construye después no cambia porque haya un acompañante. */
export function ponerAcompañante(
	p: Plano, id: IdEntidad, [dx, dy]: readonly [number, number], { dz = 0, radio = 3, aceptar = (tile: Tile) => !tile.feature } = {}
): Actor | null {
	const centro = p.posicion(0, 0);
	const { x, y } = obtenerGlobal(centro);
	return RNG.conSecuencia(`seguidor ${ x },${ y }`, () => p.actor(dx, dy, id, dz, radio, aceptar, quienEs(centro)));
}

/** Un cautivo atado en el fondo de un campamento o una fortaleza (SEC-5), si le tocó a esa locación. */
export function ponerCautivo(p: Plano, lugar: readonly [number, number], opciones: { dz?: number, radio?: number, aceptar?: (tile: Tile) => boolean } = {}): Actor | null {
	if (!hayCompañia(p.posicion(0, 0))) return null;
	const cautivo = ponerAcompañante(p, 'captive', lugar, opciones);
	if (cautivo) cautivo.atado = true;
	return cautivo;
}

/** El que se ofrece en una aldea o un pueblo: se queda en ese lugar, y `encargado` (un vecino) recuerda quién es, para reemplazarlo (SEC-2). */
export function ponerRecluta(p: Plano, quien: IdEntidad, lugar: readonly [number, number], encargado: Actor | undefined): Actor | null {
	const recluta = ponerAcompañante(p, quien, lugar);
	if (!recluta) return null;
	recluta.aiComp.trabajo = p.posicion(...lugar);
	if (encargado) encargado.recluta = { quien, lugar: p.posicion(...lugar), cual: 0, instancia: recluta.idInstancia };
	return recluta;
}

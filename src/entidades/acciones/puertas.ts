import { DatosCerradura, LadoDeTranca } from '../../datos/esquemas/componentes';
import type { Direccion } from '../../mapa/Direcciones';
import { PosicionLocal, obtenerGlobal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import Entidad from '../Entidad';
import type Item from '../Item';

/**
 * Las reglas de las puertas que la IA necesita para decidir por dónde pasar (spec `specs/archivo/20-cerraduras-y-barreras.md`, IAB-1).
 * Sin dependencias de `Acciones` (solo tipos y posiciones) para que la IA y el A* las usen sin crear ciclos de imports.
 */

/** Cómo pasa un actor por un terreno que no se puede atravesar sin hacer algo antes. */
export type FormaDeAtravesar = 'abrir' | 'abrirConLlave' | 'destrabar' | 'romper';

/** Si el actor puede abrir la puerta cerrada del tile (un terreno con `abrir`). */
export function puedeAbrir(actor: Entidad, tile: Tile): boolean {
	return !!tile.terreno?.abrir && actor.flags.has('ABRE_PUERTAS');
}

/** El item con ese id que lleva el actor (en el inventario o puesto), o `null`. Una llave sirve sin empuñarla. */
export function itemQueLleva(actor: Entidad, id: string): Item | null {
	const inventario = actor.inventarioComp;
	if (!inventario) return null;
	const puestos = Object.values(inventario.equipo ?? {}) as Item[];
	return [...(inventario.items ?? []), ...puestos].find((item) => item?.id === id) ?? null;
}

/** Una cerradura del tile: la de la feature (un cofre) o la del terreno (una puerta), con su definición. */
export type CerraduraDelTile = { parte: 'feature' | 'terreno'; definicion: Entidad; cerradura: DatosCerradura };

/**
 * La cerradura del tile (CTC-1 de `specs/archivo/24-contenedores.md`): la de un cofre cerrado con llave o, si no hay, la de una
 * puerta. `null` si no hay.
 */
export function cerraduraDe(tile: Tile): CerraduraDelTile | null {
	if (tile.feature?.cerradura) return { parte: 'feature', definicion: tile.feature, cerradura: tile.feature.cerradura };
	if (tile.terreno?.cerradura) return { parte: 'terreno', definicion: tile.terreno, cerradura: tile.terreno.cerradura };
	return null;
}

/**
 * La llave que abre la cerradura del tile, si el actor la lleva (CER-1); si no, si no hay cerradura o si no tiene llave
 * (CTD-3 de `specs/archivo/24-contenedores.md`), `null`.
 */
export function llaveDe(actor: Entidad, tile: Tile): Item | null {
	const llave = cerraduraDe(tile)?.cerradura.llave;
	return llave ? itemQueLleva(actor, llave) : null;
}

/** Si el actor puede abrir la cerradura del tile con su llave: lo que pide abrir una puerta, y la llave. */
export function puedeAbrirConLlave(actor: Entidad, tile: Tile): boolean {
	return actor.flags.has('ABRE_PUERTAS') && !!llaveDe(actor, tile);
}

/** Hacia dónde está cada lado de una tranca, desde la puerta. */
const DIRECCION_DEL_LADO: Record<LadoDeTranca, { eje: 'x' | 'y'; signo: -1 | 1 }> = {
	norte: { eje: 'y', signo: -1 },
	sur: { eje: 'y', signo: 1 },
	oeste: { eje: 'x', signo: -1 },
	este: { eje: 'x', signo: 1 },
};

/** Los lados de la puerta del tile en que está la posición, el del norte o el sur primero: uno o, en diagonal, dos. */
export function ladosDe(posicion: PosicionLocal, tile: Tile): LadoDeTranca[] {
	const desde = obtenerGlobal(posicion);
	const puerta = obtenerGlobal(tile.posicion);
	return (Object.keys(DIRECCION_DEL_LADO) as LadoDeTranca[]).filter((lado) => {
		const { eje, signo } = DIRECCION_DEL_LADO[lado];
		return Math.sign(desde[eje] - puerta[eje]) === signo;
	});
}

/** Hacia dónde está ese lado, desde la puerta. */
export function direccionDelLado(lado: LadoDeTranca): Direccion {
	const { eje, signo } = DIRECCION_DEL_LADO[lado];
	return eje === 'x' ? { x: signo, y: 0 } : { x: 0, y: signo };
}

/**
 * Si la posición está del lado de la tranca de la puerta del tile (TRA-1): con la tranca al norte, una `y` menor que
 * la de la puerta (también en diagonal). Sin tranca, `false`.
 */
export function delLadoDeLaTranca(posicion: PosicionLocal, tile: Tile): boolean {
	const tranca = tile.terreno?.tranca;
	if (!tranca || !posicion) return false;
	return ladosDe(posicion, tile).includes(tranca.lado);
}

/** Si el actor, desde `desde` (sin ella, desde donde está), puede destrabar la puerta del tile. */
export function puedeDestrabar(actor: Entidad, tile: Tile, desde: PosicionLocal = actor.posicion): boolean {
	return actor.flags.has('ABRE_PUERTAS') && delLadoDeLaTranca(desde, tile);
}

/**
 * Cómo pasa el actor por el terreno del tile (IAB-1), viniendo de `desde` (sin ella, de donde está): abre una puerta
 * cerrada, abre la cerradura con su llave, destraba la tranca de su lado o, si rompe puertas, la rompe. `null` si no
 * puede, o si no hay nada que hacer (un terreno transitable o una pared, también de madera: `aguantaGolpes`, MUR-3 de
 * `specs/archivo/56-refugio-y-base.md`).
 */
export function comoAtravesar(actor: Entidad, tile: Tile, desde?: PosicionLocal): FormaDeAtravesar | null {
	const terreno = tile.terreno;
	if (!terreno) return null;
	if (puedeAbrir(actor, tile)) return 'abrir';
	if (terreno.cerradura && puedeAbrirConLlave(actor, tile)) return 'abrirConLlave';
	if (terreno.tranca && puedeDestrabar(actor, tile, desde)) return 'destrabar';
	if (terreno.romper && !terreno.romper.aguantaGolpes && terreno.flags.has('INTRANSITABLE') && actor.flags.has('ROMPE_PUERTAS')) return 'romper';
	return null;
}

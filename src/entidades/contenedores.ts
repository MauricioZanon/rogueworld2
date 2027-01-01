import Mapa from '../mapa/Mapa';
import { Direcciones } from '../mapa/Direcciones';
import { distanciaEntre } from '../mapa/Posicion';
import type Tile from '../mapa/Tile';
import type Entidad from './Entidad';
import type Item from './Item';

/**
 * Los contenedores (spec `specs/archivo/24-contenedores.md`, punto 2): una feature con `contenedor` (un cofre, un barril, un
 * sarcófago) tiene adentro los items de su tile. No agregan estado: los items del tile ya se guardan con el chunk. Lo de
 * adentro no se ve (`Tile.itemsVisibles`) y, si el contenedor está cerrado con llave, tampoco se toca (`itemsAccesibles`).
 * La capacidad limita solo lo que se guarda a propósito (`motivoParaNoGuardar`): lo que cae adentro (lo que deja quien
 * muere encima, una flecha) cae aunque no entre.
 */

/** Un margen para los errores de redondeo de sumar decimales (0.1 + 0.2...). */
const MARGEN = 1e-9;

const LEJOS = 'It\'s too far away.';

/** La feature contenedora del tile (CTN-1), o `null`. */
export function contenedorDe(tile: Tile): Entidad | null {
	return tile.feature?.contenedor ? tile.feature : null;
}

/** Si el tile tiene un contenedor cerrado con llave (CTC-1). */
export function estaCerradoConLlave(tile: Tile): boolean {
	return !!contenedorDe(tile)?.cerradura;
}

/** Los items del tile que se pueden tocar (CTN-2): los del suelo o los de un contenedor que no está cerrado con llave. */
export function itemsAccesibles(tile: Tile): readonly Item[] {
	return estaCerradoConLlave(tile) ? [] : tile.items;
}

/** Lo que pesan los items del tile, en kg. */
export function pesoGuardado(tile: Tile): number {
	return tile.items.reduce((total, item) => total + item.peso, 0);
}

/** Cuánto más se puede guardar a propósito en el tile, en kg: en el suelo, todo (`Infinity`); en un contenedor lleno, 0. */
export function capacidadLibre(tile: Tile): number {
	const contenedor = contenedorDe(tile);
	if (!contenedor) return Infinity;
	return Math.max(0, contenedor.contenedor.capacidad - pesoGuardado(tile));
}

/** Cuántas unidades de la pila entran en el tile por peso (CTN-2): de 0 a toda la pila. */
export function cantidadQueEntra(tile: Tile, item: Item): number {
	const libre = capacidadLibre(tile);
	if (libre === Infinity || item.pesoUnitario === 0) return item.cantidad;
	return Math.max(0, Math.min(item.cantidad, Math.floor((libre / item.pesoUnitario) + MARGEN)));
}

/** El nombre de lo que tiene los items del tile: el del contenedor (`wooden chest`) o `ground`. */
export function nombreDelLugar(tile: Tile): string {
	return contenedorDe(tile)?.nombreComp?.nombre ?? 'ground';
}

/**
 * Por qué el actor no puede tocar los items del tile (CTN-3), o `undefined`: lejos (sirve el propio o uno al lado), un
 * terreno que no se pisa (salvo lo que lleva una balsa), una nasa atrapada en el hielo (NAS-3 de `specs/archivo/67-pesca-y-botes.md`), otro actor
 * encima o un contenedor cerrado con llave.
 */
export function motivoParaNoAlcanzar(actor: Entidad, tile: Tile): string | undefined {
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) > 1) return LEJOS;
	if (tile.terrenoEfectivo?.flags.has('INTRANSITABLE') && !tile.feature?.bote) return 'You can\'t reach there.';
	if (tile.feature?.nasa && tile.terrenoEfectivo?.flags.has('HIELO')) return `The ${ nombreDelLugar(tile) } is stuck in the ice.`;
	if (tile.actor && tile.actor !== actor) return `The ${ tile.actor.nombreComp?.nombre ?? tile.actor.id } is in the way.`;
	if (estaCerradoConLlave(tile)) return `The ${ nombreDelLugar(tile) } is locked.`;
	return undefined;
}

/**
 * Por qué el actor no puede dejar esa cantidad del item en el tile (CTN-5), o `undefined`: el de `motivoParaNoAlcanzar`
 * o, en un contenedor, que no entra (`The wooden chest is full.`) o que de él solo se saca (la nasa).
 */
export function motivoParaNoGuardar(actor: Entidad, tile: Tile, item: Item, cantidad = item.cantidad): string | undefined {
	const motivo = motivoParaNoAlcanzar(actor, tile);
	if (motivo) return motivo;
	if (contenedorDe(tile)?.contenedor.soloSacar) return `You can only take things out of the ${ nombreDelLugar(tile) }.`;
	return cantidadQueEntra(tile, item) < cantidad ? `The ${ nombreDelLugar(tile) } is full.` : undefined;
}

/**
 * Los tiles cuyos items el actor puede querer tocar (CTN-6), en orden: el propio y los de al lado (en el orden de
 * `Direcciones.TODAS`) que tienen un contenedor (también cerrado con llave) o items a la vista. No mira si los alcanza:
 * eso lo dice `motivoParaNoAlcanzar`.
 */
export function lugaresCercanos(actor: Entidad): Tile[] {
	if (!actor.posicion) return [];
	const vecinos = Direcciones.TODAS
		.map((direccion) => Mapa.obtenerTile(actor.posicion, direccion))
		.filter((tile) => contenedorDe(tile) || tile.itemsVisibles.length > 0);
	return [Mapa.obtenerTile(actor.posicion), ...vecinos];
}

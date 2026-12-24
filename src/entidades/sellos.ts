import Mapa from '../mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../mapa/Posicion';
import type Tile from '../mapa/Tile';
import { motivoParaNoTratar, nombreDe } from './comercio';
import type Entidad from './Entidad';
import { reputacionCon } from './reputacion';

/** Los terrenos sellados que abre quien puede (`abreSellos`), y en qué quedan: lo mismo que con el hechizo `break_seal`. */
export const SELLOS: Readonly<Record<string, string>> = { sealed_door: 'closed_door', sealed_portcullis: 'portcullis' };

/**
 * Los tiles sellados que el hechicero puede abrir (LPC-3 de `specs/archivo/62-locaciones-por-nivel.md`): los que están a `abreSellos.radio` o menos de su lugar de trabajo (o de donde
 * está, si no tiene), en su nivel.
 */
export function sellosDe(actor: Entidad): Tile[] {
	const centro = actor.aiComp?.trabajo ?? actor.posicion;
	if (!actor.abreSellos || !centro) return [];
	const { radio } = actor.abreSellos;
	const { x, y, z } = obtenerGlobal(centro);
	const sellos: Tile[] = [];
	for (let dx = -radio; dx <= radio; dx++) {
		for (let dy = -radio; dy <= radio; dy++) {
			const tile = Mapa.obtenerTile(obtenerLocal({ x: x + dx, y: y + dy, z }));
			if (tile.terreno && tile.terreno.id in SELLOS) sellos.push(tile);
		}
	}
	return sellos;
}

/** Por qué no le abre los sellos al actor (LPC-3), o `undefined`: no puede, no queda ninguno, no se puede tratar con él o no confía. */
export function motivoParaNoAbrirSello(actor: Entidad, dueño: Entidad): string | undefined {
	const nombre = nombreDe(dueño);
	if (!dueño.abreSellos) return `The ${ nombre } can't open seals.`;
	const motivo = motivoParaNoTratar(actor, dueño, 'let you in');
	if (motivo) return motivo;
	if (!sellosDe(dueño).length) return 'Nothing is sealed here any more.';
	return confiaEn(actor, dueño) ? undefined : `The ${ nombre } doesn't trust you enough yet. Learn from them first.`;
}

function confiaEn(actor: Entidad, dueño: Entidad): boolean {
	return dueño.faccion !== undefined && reputacionCon(actor, dueño.faccion) >= dueño.abreSellos.reputacion;
}

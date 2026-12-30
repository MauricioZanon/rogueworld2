import Actor from '../../src/entidades/Actor';
import Morir from '../../src/entidades/acciones/Morir';
import { contenedorDe } from '../../src/entidades/contenedores';
import { itemsEquipados } from '../../src/entidades/equipo';
import { Facciones } from '../../src/entidades/Facciones';
import Item from '../../src/entidades/Item';
import { construirRegion, Locacion, locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import Mapa from '../../src/mapa/Mapa';
import { CHUNKS_POR_NIVEL } from '../../src/mapa/nivelDelMundo';
import { TAMAÑO_REGION } from '../../src/mapa/locaciones/regiones';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';

/** Lo que se saca de una locación despejándola: lo de sus contenedores y lo que llevan sus enemigos. */
export type BotinDeLocacion = { tipo: string, cofres: Item[], enemigos: Item[] };

/** Donde vive gente que comercia o enseña: no se saquean. */
const HABITADAS: readonly string[] = ['aldea', 'ermita', 'pueblo', 'torre_del_hechicero'];
/** De cada mundo se usan a lo sumo estas de cada nivel, para que el promedio no dependa de uno solo. */
const POR_MUNDO = 5;

const conocidos = new Map<number, BotinDeLocacion[]>();

/** Las primeras `cuantas` locaciones de la superficie de ese nivel que no están habitadas, de varios mundos, con lo que dan. */
export function botinDeLocaciones(nivel: number, cuantas = 100): BotinDeLocacion[] {
	const suyas = conocidos.get(nivel) ?? [];
	for (let mundo = 0; suyas.length < cuantas; mundo++) {
		RNG.setSemilla(`botin ${ nivel } ${ mundo }`);
		Mapa.reiniciar();
		EventManager.reiniciar();
		Tiempo.reiniciar();
		locacionesDelNivel(nivel).slice(0, Math.min(POR_MUNDO, cuantas - suyas.length)).forEach((locacion) => suyas.push(saquear(locacion)));
	}
	conocidos.set(nivel, suyas);
	return suyas.slice(0, cuantas);
}

/** Las del mundo en curso, en un orden que no las junta de un solo lado. */
function locacionesDelNivel(nivel: number): Locacion[] {
	const lado = Math.ceil((CHUNKS_POR_NIVEL * nivel) / TAMAÑO_REGION) + 1;
	const encontradas: Locacion[] = [];
	for (let rx = -lado; rx <= lado; rx++) {
		for (let ry = -lado; ry <= lado; ry++) {
			if (Math.max(Math.abs(rx), Math.abs(ry)) < lado - 4) continue;
			const locacion = locacionDeLaRegion({ rx, ry });
			if (locacion && locacion.nivel === nivel && !HABITADAS.includes(locacion.tipo.fabrica)) encontradas.push(locacion);
		}
	}
	const orden = new Map(encontradas.map((locacion) => [locacion, RNG.getAleatorioDePosicion(locacion.region.rx, locacion.region.ry, 0, 99)]));
	return encontradas.sort((a, b) => orden.get(a) - orden.get(b));
}

function saquear({ region, tipo }: Locacion): BotinDeLocacion {
	Mapa.reiniciar();
	EventManager.reiniciar();
	construirRegion(region);
	const cofres: Item[] = [];
	const enemigos: Item[] = [];
	Mapa.obtenerChunksGenerados().forEach((chunk) => chunk.obtenerTiles().forEach((tile) => {
		if (contenedorDe(tile)) cofres.push(...tile.items);
		const actor = tile.actor as Actor | null;
		if (actor && Facciones.relacion(actor.faccion, 'player') === 'hostil') {
			enemigos.push(...(actor.inventarioComp?.items ?? []), ...itemsEquipados(actor));
			Morir(actor);
		}
	}));
	return { tipo: tipo.id, cofres, enemigos };
}

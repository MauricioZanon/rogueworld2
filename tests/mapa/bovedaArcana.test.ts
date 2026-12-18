import { Direcciones } from '../../src/mapa/Direcciones';
import BovedaArcanaFactory from '../../src/mapa/boveda/BovedaArcanaFactory';
import { OBJETOS_MAGICOS } from '../../src/mapa/locaciones/botin';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';

/** La bóveda arcana (spec `specs/archivo/38-contenido-magico.md`, punto 4). */

const CENTRO: PosicionLocal = { cx: 60, cy: 60, cz: 0, tx: 12, ty: 12 };
const SEMILLAS = ['v1', 'v2', 'v3', 'v4', 'v5'];
const AREA = 40;

function construir(semilla: string, nivel = 4): BovedaArcanaFactory {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
	const boveda = new BovedaArcanaFactory({ centro: { ...CENTRO }, nivel });
	boveda.construir();
	return boveda;
}

/** Los tiles alcanzables desde `desde` en 8 direcciones, en su nivel y a `AREA` tiles o menos del centro, pasando por los que cumplen `pasa`. */
function alcanzables(desde: Tile, pasa: (tile: Tile) => boolean): Set<Tile> {
	const centro = obtenerGlobal(CENTRO);
	const vistos = new Set<Tile>([desde]);
	const pendientes = [desde];
	while (pendientes.length) {
		const { x, y, z } = obtenerGlobal(pendientes.pop().posicion);
		Direcciones.TODAS.forEach((d) => {
			const vecino = Mapa.obtenerTile(obtenerLocal({ x: x + d.x, y: y + d.y, z }));
			const global = obtenerGlobal(vecino.posicion);
			if (Math.max(Math.abs(global.x - centro.x), Math.abs(global.y - centro.y)) > AREA) return;
			if (!vistos.has(vecino) && pasa(vecino)) {
				vistos.add(vecino);
				pendientes.push(vecino);
			}
		});
	}
	return vistos;
}

const transitable = (tile: Tile): boolean => !tile.terreno.flags.has('INTRANSITABLE');

beforeEach(() => {
	Eventos.reiniciar();
});

describe('la bóveda arcana (MAGL-1, MAGL-2)', () => {

	test.each(SEMILLAS)('semilla %s | a la escalera no se llega sin romper el sello', (semilla) => {
		const boveda = construir(semilla);
		const afuera = Mapa.obtenerTile(obtenerLocal({ ...obtenerGlobal(CENTRO), y: obtenerGlobal(CENTRO).y + 4 }));

		expect(boveda.sello.terreno.id).toBe('sealed_door');
		expect(alcanzables(afuera, transitable).has(boveda.escalera)).toBe(false);
		expect(alcanzables(afuera, (tile) => transitable(tile) || tile === boveda.sello).has(boveda.escalera)).toBe(true);
	});

	test.each(SEMILLAS)('semilla %s | a la cámara no se llega sin pasar la roca viva y el pasaje inundado', (semilla) => {
		const boveda = construir(semilla);
		const roca = new Set(boveda.rocaViva);
		const agua = new Set(boveda.pasaje);

		expect(boveda.rocaViva).toHaveLength(2);
		expect(boveda.pasaje).toHaveLength(6);
		boveda.pasaje.forEach((tile) => expect(tile.terreno.id).toBe('flooded_passage'));
		const sinRoca = alcanzables(boveda.subida, (tile) => transitable(tile) || agua.has(tile));
		const sinAgua = alcanzables(boveda.subida, (tile) => transitable(tile) || roca.has(tile));
		const conTodo = alcanzables(boveda.subida, (tile) => transitable(tile) || roca.has(tile) || agua.has(tile));
		expect(sinRoca.has(boveda.cofre)).toBe(false);
		expect(sinAgua.has(boveda.cofre)).toBe(false);
		expect(conTodo.has(boveda.cofre)).toBe(true);
	});

	test.each(SEMILLAS)('semilla %s | el nigromante, los esqueletos y un objeto mágico en el cofre de la cámara', (semilla) => {
		const boveda = construir(semilla, 5);

		expect(boveda.nigromante?.id).toBe('necromancer');
		expect(boveda.esqueletos).toHaveLength(3);
		const magicos = new Set<string>(OBJETOS_MAGICOS.map(({ id }) => id));
		expect(boveda.cofre.feature.id).toBe('wooden_chest');
		expect(boveda.cofre.items.some((item) => magicos.has(item.idDefinicion))).toBe(true);
	});

});

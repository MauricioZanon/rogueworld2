import EntidadFactory from '../../../src/entidades/EntidadFactory';
import Mapa from '../../../src/mapa/Mapa';
import { PERGAMINOS_INICIALES, crearDungeon, crearMundoInicial } from '../../../src/mapa/builder/WorldBuilder';
import { botin } from '../../../src/mapa/locaciones/botin';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import RNG from '../../../src/utils/RNG/RNG';

/** Dónde están los pergaminos (spec `specs/archivo/mana-y-hechizos.md`, PERG-4). */

beforeEach(() => {
	RNG.setSemilla('pergaminos');
	Mapa.reiniciar();
	EventManager.reiniciar();
});

test('en el claro del inicio | un pergamino de luz y uno de dardo de fuego', () => {
	crearMundoInicial(EntidadFactory.crearEntidad('jugador'));

	const ids = PERGAMINOS_INICIALES.flatMap(({ tx, ty }) => Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx, ty }).items.map((item) => item.idDefinicion));

	expect(ids).toEqual(['pergamino_luz', 'pergamino_dardo_de_fuego']);
});

test('en el dungeon | al menos un pergamino, en el suelo de una habitación', () => {
	const dungeon = crearDungeon({ cx: 0, cy: 4, cz: 0, tx: 12, ty: 12 });

	expect(dungeon.pergaminos.length).toBeGreaterThan(0);
	dungeon.pergaminos.forEach((tile) => expect(tile.items.some((item) => item.pergaminoComp)).toBe(true));
});

test('en el botín | aparecen pergaminos desde el nivel 1', () => {
	const ids = new Set(Array.from({ length: 40 }, () => botin(1, 3)).flat().map(({ id }) => id));

	expect([...ids].some((id) => id.startsWith('pergamino_'))).toBe(true);
});

test('el mercader | vende pergaminos', () => {
	const mercader = EntidadFactory.crearEntidad('mercader');

	expect(mercader.inventarioComp.items.some((item) => item.pergaminoComp)).toBe(true);
});

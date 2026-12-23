import { contenedorDe } from '../../src/entidades/contenedores';
import { completarCrafteo, motivoParaNoCraftear } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { COFRE_INICIAL, crearCueva, crearMundoInicial } from '../../src/mapa/builder/WorldBuilder';
import CementerioFactory from '../../src/mapa/cementerio/CementerioFactory';
import { aplicarContenido } from '../../src/mapa/locaciones/aplicarContenido';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';
import DungeonFactory from '../../src/mapa/dungeon/DungeonFactory';
import Mapa from '../../src/mapa/Mapa';
import { toString } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';

/** Dónde aparecen los contenedores (spec `specs/archivo/24-contenedores.md`, punto 5: CTX-4 a CTX-7). */

const ENTRADA = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };
const SEMILLAS = Array.from({ length: 10 }, (_, i) => `contenedores${ i }`);

function reiniciar(semilla: string): void {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
}

function crearDungeon(semilla: string): DungeonFactory {
	reiniciar(semilla);
	const factory = new DungeonFactory({
		posicionEntrada: { ...ENTRADA },
		preferenciasHabitacion: { minimo: 12, maximo: 20 },
	});
	factory.crearDungeon();
	return factory;
}

function contenido(tile: Tile): string[] {
	return tile.items.map((item) => item.id);
}

describe('el dungeon (CTX-4)', () => {

	test.each(SEMILLAS)('semilla %s | un cofre cerrado con llave junto al manual, con la mochila de cuero adentro', (semilla) => {
		const factory = crearDungeon(semilla);

		const cofre = factory.cofreCerrado;
		expect(cofre).not.toBeNull();
		expect(cofre.feature.id).toBe('locked_wooden_chest');
		expect(contenido(cofre)).toEqual(['leather_backpack', 'healing_potion', 'coin']);
		const manual = factory.tilesConItems.find((tile) => contenido(tile).includes('fletchers_handbook'));
		const habitacion = factory.habitaciones.find(({ pisos }) => pisos.has(manual));
		expect(habitacion.pisos.has(cofre)).toBe(true);
	});

	test.each(SEMILLAS)('semilla %s | el item de una de cada dos habitaciones con item está en un cofre', (semilla) => {
		const factory = crearDungeon(semilla);

		expect(factory.cofres.length).toBeGreaterThan(0);
		factory.cofres.forEach((cofre) => {
			expect(cofre.feature.id).toBe('wooden_chest');
			expect(cofre.items.length).toBeGreaterThan(0);
		});
		const sueltos = factory.tilesConItems.filter((tile) => !contenedorDe(tile));
		expect(Math.abs(sueltos.length - factory.cofres.length)).toBeLessThanOrEqual(2);
	});

	test('la misma semilla | los mismos cofres en los mismos lugares', () => {
		const lugares = (factory: DungeonFactory): string[] => [...factory.cofres, factory.cofreCerrado].map((tile) => toString(tile.posicion));

		expect(lugares(crearDungeon('repetir'))).toEqual(lugares(crearDungeon('repetir')));
	});

});

describe('la cueva y la cripta (CTX-5, CTX-6)', () => {

	test.each(SEMILLAS)('semilla %s | la cueva de goblins tiene barriles con algo adentro, sin actores encima', (semilla) => {
		reiniciar(semilla);

		const cueva = crearCueva({ ...ENTRADA }).estructura();
		aplicarContenido(cueva, RegistroDeLocaciones.obtener('cave').variantes.find(({ id }) => id === 'goblin_cave'), 1);
		const barriles = cueva.pisos.filter(({ feature }) => feature?.id === 'barrel');

		expect(barriles).toHaveLength(4);
		barriles.forEach((barril) => {
			expect(barril.feature.id).toBe('barrel');
			expect(barril.items.length).toBeGreaterThan(0);
			expect(barril.actor).toBeNull();
		});
		expect(barriles.flatMap(contenido)).toEqual(expect.arrayContaining(['bread', 'berry', 'arrow']));
	});

	test.each(SEMILLAS)('semilla %s | uno de cada tres sarcófagos de la cripta guarda algo', (semilla) => {
		reiniciar(semilla);
		const cementerio = new CementerioFactory({
			posicionEntrada: { ...ENTRADA },
			celdasCripta: { minimo: 16, maximo: 24 },
			gruposErrantes: 6,
			chanceDeGuardianEnNicho: 0.3,
		});

		cementerio.crearCementerio();

		const conAlgo = cementerio.nichos.filter((nicho) => nicho.items.length > 0);
		expect(conAlgo).toHaveLength(Math.ceil(cementerio.nichos.length / 3));
		conAlgo.forEach((nicho) => expect(contenedorDe(nicho)?.id).toBe('sarcophagus'));
	});

});

describe('el claro inicial (CTX-7)', () => {

	test('el cofre del claro | tiene fibra para la bolsa, que se hace con una aguja de hueso, y el hacha del suelo sirve para hacerla', () => {
		reiniciar('claro');
		const jugador = EntidadFactory.crearEntidad('player');
		crearMundoInicial(jugador);
		const cofre = Mapa.obtenerTile({ ...ENTRADA, tx: COFRE_INICIAL.tx, ty: COFRE_INICIAL.ty });
		// El hacha está en el suelo del claro, en (10, 12) (`HERRAMIENTAS_INICIALES`).
		const hacha = Mapa.obtenerTile({ ...ENTRADA, tx: 10, ty: 12 }).items.find((item) => item.id === 'axe');

		expect(cofre.feature.id).toBe('wooden_chest');
		expect(cofre.items.map((item) => [item.id, item.cantidad])).toEqual([['plant_fiber', 8]]);

		cofre.quitarItem(cofre.items[0]);
		agregarAlInventario(jugador, EntidadFactory.crearItem('plant_fiber' as never, 8));
		agregarAlInventario(jugador, hacha);

		// La aguja (CUAL-2 de `specs/archivo/60-materiales-y-equipo.md`): un hueso y algo que corte.
		agregarAlInventario(jugador, EntidadFactory.crearItem('bone' as never));
		const aguja = RegistroDeRecetas.obtener('bone_needle');
		expect(motivoParaNoCraftear(jugador, aguja)).toBeUndefined();
		completarCrafteo(jugador, aguja);

		expect(motivoParaNoCraftear(jugador, RegistroDeRecetas.obtener('fiber_sack'))).toBeUndefined();
	});

});

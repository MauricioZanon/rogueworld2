import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { completarRecoleccion, motivoParaNoRecolectar } from '../../src/entidades/recoleccion';
import { puedePisar } from '../../src/entidades/transitabilidad';
import { biomaDelTile } from '../../src/mapa/biomas/biomas';
import { contenidoNatural } from '../../src/mapa/builder/ChunkFactory';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Las vetas y los recursos del subsuelo profundo (spec `specs/archivo/63-subsuelo-profundo.md`, punto 3). */

function definicion(id: string): ReturnType<typeof EntidadFactory.obtenerDefinicion> {
	return EntidadFactory.obtenerDefinicion(id as IdEntidad);
}

/** Lo que hay (terrenos y features) en cada bioma de ese nivel, en una muestra de tiles. */
function loDelNivel(z: number): Record<string, Set<string>> {
	const encontrado: Record<string, Set<string>> = {};
	for (let x = -1500; x < 1500; x += 11) {
		for (let y = -1500; y < 1500; y += 13) {
			const posicion = obtenerLocal({ x, y, z });
			const { terreno, feature } = contenidoNatural(posicion);
			const ids = encontrado[biomaDelTile(posicion).id] ??= new Set();
			ids.add(terreno.id);
			if (feature) ids.add(feature.id);
		}
	}
	return encontrado;
}

function vetas(ids: Set<string> | undefined): string[] {
	return [...ids ?? []].filter((id) => id.endsWith('_vein')).sort();
}

describe('las vetas (SUV-1)', () => {

	beforeAll(() => RNG.setSemilla('vetas'));

	test('subsuelo 2 | plata y mithril en el lago, plata en los hongos; ni oricalco ni adamantino', () => {
		const nivel = loDelNivel(2);

		expect(vetas(nivel.fungal_caverns)).toEqual(['iron_vein', 'silver_vein']);
		expect(vetas(nivel.underground_lake)).toEqual(['mithril_vein', 'silver_vein']);
	});

	test('subsuelo 3 | mithril también en los hongos; en las grietas, solo hierro', () => {
		const nivel = loDelNivel(3);

		expect(vetas(nivel.fungal_caverns)).toEqual(['iron_vein', 'mithril_vein', 'silver_vein']);
		expect(vetas(nivel.chasms)).toEqual(['iron_vein']);
	});

	test('las grietas | oricalco desde el 4 y adamantino en el 5', () => {
		expect(vetas(loDelNivel(4).chasms)).toEqual(['iron_vein', 'orichalcum_vein']);
		expect(vetas(loDelNivel(5).chasms)).toEqual(['adamantine_vein', 'iron_vein', 'orichalcum_vein']);
	});

	test('las cavernas de hongos | tienen los comestibles, los luminosos y los gigantes', () => {
		expect([...loDelNivel(2).fungal_caverns]).toEqual(expect.arrayContaining(['cave_mushroom_patch', 'glowcap_cluster', 'giant_mushroom']));
	});

});

describe('recolectar (SUV-1, SUV-2)', () => {

	let jugador: Actor;

	beforeEach(() => {
		RNG.setSemilla('recolectar abajo');
		Mapa.reiniciar();
		EventManager.reiniciar();
		excavarArea(0, 0, 20, 20, 3);
		jugador = actorEn('player', 10, 10, 3);
		jugador.inventarioComp.items.length = 0;
	});

	function conHerramienta(id: string): void {
		ponerEquipo(jugador, agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad)));
	}

	function cuantos(id: string): number {
		const enElSuelo = [tile(10, 10, 3), tile(11, 10, 3)].flatMap(({ items }) => items);
		return [...jugador.inventarioComp.items, ...enElSuelo].filter((item) => item.id === id).reduce((total, { cantidad }) => total + cantidad, 0);
	}

	test('una veta de mithril | con el pico de acero y no con el de hierro', () => {
		const veta = tile(11, 10, 3);
		veta.terreno = definicion('mithril_vein');
		conHerramienta('pickaxe');
		expect(motivoParaNoRecolectar(jugador, veta)).toBeDefined();

		conHerramienta('steel_pickaxe');
		expect(motivoParaNoRecolectar(jugador, veta)).toBeUndefined();
		completarRecoleccion(jugador, veta, 'terreno');
		expect(cuantos('chunk_of_mithril_ore')).toBeGreaterThan(0);
	});

	test('un hongo gigante | se tala y da madera de hongo', () => {
		const hongo = tile(11, 10, 3);
		hongo.terreno = definicion('giant_mushroom');
		expect(puedePisar(jugador, hongo.terreno)).toBe(false);
		expect(motivoParaNoRecolectar(jugador, hongo)).toBeDefined();

		conHerramienta('axe');
		expect(motivoParaNoRecolectar(jugador, hongo)).toBeUndefined();
		completarRecoleccion(jugador, hongo, 'terreno');

		expect(cuantos('mushroom_wood')).toBeGreaterThan(0);
		expect(puedePisar(jugador, hongo.terreno)).toBe(true);
	});

	test('los hongos comestibles | se juntan con las manos y vuelven a los 7 días', () => {
		const hongos = tile(11, 10, 3);
		hongos.feature = definicion('cave_mushroom_patch');
		completarRecoleccion(jugador, hongos, 'feature');

		expect(cuantos('cave_mushroom')).toBeGreaterThan(0);
		expect(hongos.feature?.id).toBe('picked_cave_mushroom_patch');
		expect(definicion('picked_cave_mushroom_patch').rebrota).toMatchObject({ dias: 7 });
	});

	test('el pez ciego | vive solo en el agua', () => {
		const pez = definicion('blind_fish');

		expect(puedePisar(pez, definicion('deep_water'))).toBe(true);
		expect(puedePisar(pez, definicion('stone_floor'))).toBe(false);
	});

});

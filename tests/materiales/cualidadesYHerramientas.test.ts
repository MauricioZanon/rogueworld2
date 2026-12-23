import Actor from '../../src/entidades/Actor';
import { conoceReceta } from '../../src/entidades/crafteo/conocimiento';
import { duracionDeCrafteo, faltantes } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import { CUALIDADES, Cualidad } from '../../src/entidades/cualidades';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { RITMO_POR_NIVEL_DE_CUALIDAD } from '../../src/entidades/herramientas';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { duracionDeRecoleccion, motivoParaNoRecolectar, recursoDe } from '../../src/entidades/recoleccion';
import { Skills } from '../../src/entidades/skills/Skills';
import Mapa from '../../src/mapa/Mapa';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Las cualidades nuevas y las herramientas (spec `specs/archivo/60-materiales-y-equipo.md`, punto 2). */

const definicion = (id: string): ReturnType<typeof EntidadFactory.obtenerDefinicion> => EntidadFactory.obtenerDefinicion(id as IdEntidad);

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function soltarTodo(): void {
	jugador.inventarioComp.items.length = 0;
}

let jugador: Actor;
let ciervo: Tile;

beforeEach(() => {
	RNG.setSemilla('cualidades');
	Mapa.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 20, 20);
	jugador = actorEn('player', 10, 10);
	soltarTodo();
	ciervo = tile(11, 10);
	ciervo.agregarItem(EntidadFactory.crearItem('deer_corpse' as IdEntidad));
});

describe('las cualidades (CUAL-1, CUAL-4, CUAL-5)', () => {

	test('CARNEAR, COSER y ASERRAR | tienen su verbo y su herramienta', () => {
		expect(CUALIDADES).toMatchObject({
			CARNEAR: { verbo: 'butcher', herramienta: 'a butchering knife' },
			COSER: { verbo: 'sew', herramienta: 'a needle' },
			ASERRAR: { verbo: 'saw', herramienta: 'a saw' },
		});
	});

	test.each([
		['bone_needle', { COSER: 1 }],
		['skinning_knife', { CORTAR: 1, CARNEAR: 2 }],
		['bronze_axe', { TALAR: 2, CORTAR: 1 }],
		['bronze_pickaxe', { CAVAR: 2 }],
		['iron_saw', { ASERRAR: 1 }],
		['steel_needle', { COSER: 2 }],
		['steel_saw', { ASERRAR: 2 }],
		['butchers_cleaver', { CORTAR: 1, CARNEAR: 3 }],
		['smithing_hammer', { MARTILLAR: 3 }],
		['steel_pickaxe', { CAVAR: 3 }],
		['felling_axe', { TALAR: 3, CORTAR: 1 }],
	] as [string, Partial<Record<Cualidad, number>>][])('%s | tiene sus cualidades y su receta', (id, cualidades) => {
		expect(definicion(id).cualidades).toEqual(cualidades);
		expect(RegistroDeRecetas.existe(id)).toBe(true);
	});

	test('los cuchillos, las dagas y las espadas cortas | carnean; las hachas y las espadas largas, no', () => {
		['rusty_dagger', 'stone_knife', 'short_sword', 'venom_dagger', 'frost_blade'].forEach((id) => {
			expect([id, definicion(id).cualidades.CARNEAR]).toEqual([id, 1]);
		});
		['axe', 'stone_axe', 'long_sword', 'flame_sword', 'felling_axe'].forEach((id) => {
			expect([id, definicion(id).cualidades.CARNEAR]).toEqual([id, undefined]);
		});
	});

});

describe('carnear (CUAL-2, CUAL-3)', () => {

	const tardaCon = (id: string): number => {
		soltarTodo();
		darle(id);
		return duracionDeRecoleccion(jugador, recursoDe(ciervo).recoleccion);
	};

	test('con la daga oxidada | se puede; con el hacha, no', () => {
		darle('axe');
		expect(motivoParaNoRecolectar(jugador, ciervo)).toBe('You need something to butcher with, like a rusty dagger.');

		darle('rusty_dagger');
		expect(motivoParaNoRecolectar(jugador, ciervo)).toBeUndefined();
	});

	test('cada nivel de más | trabaja un 25 % más rápido', () => {
		const base = tardaCon('rusty_dagger');

		expect(RITMO_POR_NIVEL_DE_CUALIDAD).toBe(0.25);
		expect(tardaCon('skinning_knife')).toBe(Math.round(base / 1.25));
		expect(tardaCon('butchers_cleaver')).toBe(Math.round(base / 1.5));
	});

	test('de los animales grandes | sale tendón; del conejo, no', () => {
		const da = (id: string): string[] => definicion(id).recoleccion.da.map((entrada: { id: string }) => entrada.id);

		['deer_corpse', 'boar_corpse', 'wolf_corpse', 'bear_corpse'].forEach((id) => expect(da(id)).toContain('sinew'));
		expect(da('rabbit_corpse')).not.toContain('sinew');
	});

});

describe('coser y aserrar (CUAL-2, CUAL-3)', () => {

	test('la armadura de cuero | pide una aguja', () => {
		Skills.subirHasta(jugador, 'tailoring', 1);
		darle('hide', 3);
		darle('plant_fiber', 4);
		darle('stone_knife');
		const receta = RegistroDeRecetas.obtener('leather_armor');
		expect(faltantes(jugador, receta)).toEqual(['a tool to sew (like a bone needle)']);

		darle('bone_needle');
		expect(faltantes(jugador, receta)).toEqual([]);
	});

	test('la aguja de hueso | el jugador la sabe hacer desde el principio, con un hueso y algo que corte', () => {
		const receta = RegistroDeRecetas.obtener('bone_needle');

		expect(conoceReceta(EntidadFactory.crearEntidad('player'), receta)).toBe(true);
		expect(receta).toMatchObject({ componentes: [[{ id: 'bone' }]], herramientas: [{ cualidad: 'CORTAR' }] });
		expect(receta.nivel ?? 0).toBe(0);
	});

	test('ninguna receta de sastrería | pide cortar', () => {
		const queCortan = RegistroDeRecetas.todas()
			.filter(({ skill, herramientas }) => skill === 'tailoring' && herramientas?.some(({ cualidad }) => cualidad === 'CORTAR'))
			.map(({ id }) => id);

		expect(queCortan).toEqual([]);
	});

	test.each(['planks', 'wooden_chest', 'loom'])('%s | pide una sierra', (id) => {
		expect(RegistroDeRecetas.obtener(id).herramientas.map(({ cualidad }) => cualidad)).toContain('ASERRAR');
	});

	test('con una aguja mejor | la receta va un 25 % más rápido, y usa la mejor aunque haya otra', () => {
		const receta = RegistroDeRecetas.obtener('leather_cap');
		const aguja = darle('bone_needle');
		const conHueso = duracionDeCrafteo(jugador, receta);

		darle('steel_needle');
		expect(duracionDeCrafteo(jugador, receta)).toBe(Math.round(conHueso / 1.25));
		expect(aguja.durabilidad).toBeUndefined();
	});

	test('con varias herramientas | manda la más lenta', () => {
		// La puerta pide martillar y cortar: con el martillo de hierro (2) y un cuchillo (1), el cuchillo no la apura.
		const receta = RegistroDeRecetas.obtener('closed_door');
		darle('stone_knife');
		darle('stone_hammer');
		const base = duracionDeCrafteo(jugador, receta);

		darle('hammer');
		expect(duracionDeCrafteo(jugador, receta)).toBe(base);
	});

});

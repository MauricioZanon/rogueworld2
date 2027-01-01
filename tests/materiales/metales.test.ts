import Actor from '../../src/entidades/Actor';
import { conoceReceta } from '../../src/entidades/crafteo/conocimiento';
import { completarCrafteo, faltantes, motivoParaNoCraftear } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import { MULTIPLICADOR_CONTRA_NO_MUERTOS, ataqueADistancia, ataqueArrojando, ataqueDe, dañoEsperado, resolverAtaque } from '../../src/entidades/combate';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { completarRecoleccion, motivoParaNoRecolectar } from '../../src/entidades/recoleccion';
import { Skills } from '../../src/entidades/skills/Skills';
import { biomaDelTile } from '../../src/mapa/biomas/biomas';
import { contenidoNatural } from '../../src/mapa/builder/ChunkFactory';
import MinaFactory from '../../src/mapa/mina/MinaFactory';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { dadosFijos } from '../dadosFijos';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';

conTodoIluminado();

/** Los metales y los talleres (spec `specs/archivo/60-materiales-y-equipo.md`, punto 1). En `z = 1`, todo pared salvo lo excavado. */

const definicion = (id: string): ReturnType<typeof EntidadFactory.obtenerDefinicion> => EntidadFactory.obtenerDefinicion(id as IdEntidad);

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function cuantos(id: string): number {
	return jugador.inventarioComp.items.filter((item) => item.id === id).reduce((total, { cantidad }) => total + cantidad, 0);
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('metales');
	Mapa.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 20, 20);
	jugador = actorEn('player', 10, 10);
	jugador.inventarioComp.items.length = 0;
	conociendoTodasLasRecetas(jugador);
});

/** Mineral, veta, el pico que alcanza y el que no, el lingote, el taller y la herrería que pide. */
const METALES: [string, string, string, string, string, string, number][] = [
	['chunk_of_copper_ore', 'copper_vein', 'pickaxe', 'shovel', 'copper_ingot', 'furnace', 0],
	['chunk_of_tin_ore', 'tin_vein', 'bronze_pickaxe', 'shovel', 'tin_ingot', 'furnace', 0],
	['chunk_of_silver_ore', 'silver_vein', 'pickaxe', 'shovel', 'silver_ingot', 'furnace', 3],
	['chunk_of_mithril_ore', 'mithril_vein', 'steel_pickaxe', 'pickaxe', 'mithril_ingot', 'forge', 7],
	['chunk_of_orichalcum_ore', 'orichalcum_vein', 'steel_pickaxe', 'pickaxe', 'orichalcum_ingot', 'forge', 7],
	['chunk_of_adamantine_ore', 'adamantine_vein', 'steel_pickaxe', 'pickaxe', 'adamantine_ingot', 'forge', 8],
];

describe('los minerales y las vetas (MTL-1)', () => {

	test.each(METALES)('%s | sale de %s con %s y no con %s', (mineral, veta, alcanza, noAlcanza) => {
		const elTile = tile(11, 10);
		elTile.terreno = definicion(veta);
		darle(noAlcanza);
		expect(motivoParaNoRecolectar(jugador, elTile)).toContain('to dig');

		darle(alcanza);
		expect(motivoParaNoRecolectar(jugador, elTile)).toBeUndefined();
		completarRecoleccion(jugador, elTile, 'terreno');

		expect(cuantos(mineral)).toBeGreaterThan(0);
		expect(elTile.terreno.id).toBe('stone_floor');
	});

	test('la veta de adamantino | lleva el doble de tiempo que las demás', () => {
		expect(definicion('adamantine_vein').recoleccion.tiempo).toBe(2 * definicion('mithril_vein').recoleccion.tiempo);
	});

	test('las colinas y las montañas | tienen cobre, y solo las montañas, estaño', () => {
		RNG.setSemilla('terrenos');
		const vetas: Record<string, Set<string>> = {};
		for (let x = 3000; x < 9000; x += 9) {
			for (let y = -3000; y < 3000; y += 9) {
				const posicion = obtenerLocal({ x, y, z: 0 });
				const { id } = contenidoNatural(posicion).terreno;
				if (id.endsWith('_vein')) (vetas[biomaDelTile(posicion).id] ??= new Set()).add(id);
			}
		}

		expect(Object.keys(vetas).sort()).toEqual(['hills', 'mountains']);
		expect([...vetas.hills].sort()).toEqual(['copper_vein', 'iron_vein']);
		expect([...vetas.mountains].sort()).toEqual(['copper_vein', 'iron_vein', 'tin_vein']);
	});

	test('la plata | aparece en el subsuelo desde el 2, no en el 1', () => {
		const hay = (z: number): Set<string> => {
			const ids = new Set<string>();
			for (let x = 0; x < 300; x++) {
				for (let y = 0; y < 300; y++) ids.add(contenidoNatural(obtenerLocal({ x, y, z })).terreno.id);
			}
			return ids;
		};

		expect(hay(1).has('silver_vein')).toBe(false);
		const segundo = hay(2);
		expect(segundo.has('silver_vein')).toBe(true);
		// Los de las grietas, más abajo (SUV-1 de `specs/archivo/63-subsuelo-profundo.md`).
		['orichalcum_vein', 'adamantine_vein'].forEach((id) => expect(segundo.has(id)).toBe(false));
	});

	test('la mina | tiene cobre, estaño y hierro, y plata recién desde el nivel 4', () => {
		const vetasDeNivel = (nivel: number): Set<string> => {
			const ids = new Set<string>();
			for (let i = 0; i < 8; i++) {
				RNG.setSemilla(`mina ${ i }`);
				Mapa.reiniciar();
				const mina = new MinaFactory({ centro: { cx: 40, cy: 40, cz: 0, tx: 12, ty: 12 }, nivel });
				mina.construir();
				mina.vetas.forEach(({ terreno }) => ids.add(terreno.id));
			}
			return ids;
		};

		expect([...vetasDeNivel(3)].sort()).toEqual(['copper_vein', 'iron_vein', 'tin_vein']);
		expect([...vetasDeNivel(4)].sort()).toEqual(['copper_vein', 'iron_vein', 'silver_vein', 'tin_vein']);
	});

});

describe('fundir (MTL-1, MTL-3)', () => {

	test('con el horno, 2 de cobre y 1 de estaño | dan un lingote de bronce; sin estaño, no', () => {
		const bronce = RegistroDeRecetas.obtener('bronze_ingot');
		Skills.subirHasta(jugador, 'smithing', 1);
		tile(11, 10).feature = definicion('furnace');
		darle('copper_ingot', 2);
		expect(motivoParaNoCraftear(jugador, bronce)).toBe('Missing: a tin ingot.');

		darle('tin_ingot');
		expect(motivoParaNoCraftear(jugador, bronce)).toBeUndefined();
		completarCrafteo(jugador, bronce);

		expect([cuantos('bronze_ingot'), cuantos('copper_ingot'), cuantos('tin_ingot')]).toEqual([1, 0, 0]);
	});

	test.each(METALES)('%s (de %s) | se funde en su taller, con la herrería que pide', (mineral, _veta, _si, _no, lingote, taller, nivel) => {
		const receta = RegistroDeRecetas.obtener(lingote);

		expect(receta).toMatchObject({ cerca: [taller], skill: 'smithing' });
		expect(receta.nivel ?? 0).toBe(nivel);
		expect(receta.componentes.flat().map(({ id }) => id)).toEqual(taller === 'forge' ? [mineral, 'charcoal'] : [mineral]);
		if (taller === 'forge') expect(receta.componentes[1]).toEqual([{ id: 'charcoal', cantidad: 2 }]);
	});

	test('el acero | 2 de hierro y 2 de carbón en la forja, con herrería 4', () => {
		expect(RegistroDeRecetas.obtener('steel_ingot')).toMatchObject({
			componentes: [[{ id: 'iron_ingot', cantidad: 2 }], [{ id: 'charcoal', cantidad: 2 }]], cerca: ['forge'], skill: 'smithing', nivel: 4,
		});
	});

});

describe('los talleres (MTL-2)', () => {

	test.each([
		['charcoal_kiln', [['stone', 20]], undefined],
		['forge', [['stone', 30], ['iron_ingot', 4]], ['smithing', 3]],
		['loom', [['log', 8], ['nail', 10]], ['woodworking', 2]],
		['tanning_rack', [['branch', 6], ['log', 2]], undefined],
	] as [string, [string, number][], [string, number] | undefined][])('%s | se construye con lo suyo y se desarma', (id, componentes, skill) => {
		const receta = RegistroDeRecetas.obtener(id);

		expect(receta.componentes).toEqual(componentes.map(([componente, cantidad]) => (
			// La madera de hongo sirve como los troncos (SUV-1 de `specs/archivo/63-subsuelo-profundo.md`).
			[componente, ...(componente === 'log' ? ['mushroom_wood'] : [])].map((uno) => ({ id: uno, cantidad }))
		)));
		expect([receta.skill, receta.nivel]).toEqual(skill ?? [undefined, undefined]);
		expect(definicion(id).desarmar).toBeDefined();
	});

	test('el carbón, la tela y el cuero curtido | piden su taller', () => {
		expect(RegistroDeRecetas.obtener('charcoal')).toMatchObject({ componentes: [[{ id: 'log', cantidad: 4 }, { id: 'mushroom_wood', cantidad: 4 }]], cerca: ['charcoal_kiln'], tiempo: 8 * 3600 });
		expect(RegistroDeRecetas.obtener('bolt_of_cloth')).toMatchObject({ componentes: [[{ id: 'plant_fiber', cantidad: 6 }, { id: 'wool', cantidad: 4 }]], cerca: ['loom'] });
		const curtir = RegistroDeRecetas.obtener('tanned_leather');
		expect(curtir).toMatchObject({ cerca: ['tanning_rack'], tiempo: 24 * 3600 });
		expect(curtir.componentes[0][0].id).toBe('hide');
		expect(curtir.componentes[1].map(({ id }) => id)).toEqual(['willow_bark', 'salt']);
	});

	test('sin la forja al lado | falta', () => {
		Skills.subirHasta(jugador, 'smithing', 4);
		darle('iron_ingot', 2);
		darle('charcoal', 2);

		expect(faltantes(jugador, RegistroDeRecetas.obtener('steel_ingot'))).toEqual(['to be near a forge']);
	});

	test('lo de las recetas de los escalones III y IV que se forja | gasta carbón', () => {
		const sinCarbon = RegistroDeRecetas.todas()
			.filter(({ cerca }) => cerca?.length === 1 && cerca[0] === 'forge')
			.filter(({ componentes }) => !componentes.flat().some(({ id }) => id === 'charcoal'))
			.map(({ id }) => id);

		expect(sinCarbon).toEqual([]);
	});

	test('un jugador nuevo | sabe hacer carbón, tablas y cuero curtido: sin skill no se aprenden practicando', () => {
		const nuevo = EntidadFactory.crearEntidad('player');

		['charcoal_kiln', 'charcoal', 'tanning_rack', 'tanned_leather', 'plank'].forEach((id) => {
			const receta = RegistroDeRecetas.todas().find(({ resultado }) => resultado.id === id);
			expect([id, conoceReceta(nuevo, receta)]).toEqual([id, true]);
		});
	});

});

describe('la plata (MTL-4)', () => {

	function dañoA(id: IdEntidad, arma: string): number {
		const enemigo = actorEn(id, 11, 10);
		ponerEquipo(jugador, EntidadFactory.crearItem(arma as IdEntidad));
		const { daño } = resolverAtaque(jugador, enemigo, dadosFijos({ tirada: 6 }));
		tile(11, 10).actor = null;
		return daño;
	}

	test('una daga de plata | hace 1,5 veces el daño a un zombi y a un esqueleto, y el mismo a un bandido', () => {
		const contraUnBandido = dañoA('bandit', 'silver_dagger');
		expect(contraUnBandido).toBe(dañoA('bandit', 'steel_dagger'));

		(['zombie', 'skeleton'] as const).forEach((id) => {
			// El esqueleto resiste el corte (CRR-7 de `specs/archivo/61-criaturas.md`).
			const resistencia = id === 'skeleton' ? 0.5 : 1;
			const armadura = (6 * resistencia) - dañoA(id, 'steel_dagger');
			expect(dañoA(id, 'silver_dagger')).toBe(Math.round(6 * MULTIPLICADOR_CONTRA_NO_MUERTOS * resistencia) - armadura);
		});
		expect(MULTIPLICADOR_CONTRA_NO_MUERTOS).toBe(1.5);
	});

	test('el daño esperado | también cuenta la plata', () => {
		const zombi = actorEn('zombie', 11, 10);
		ponerEquipo(jugador, EntidadFactory.crearItem('silver_sword' as IdEntidad));
		const { plata, ...comun } = ataqueDe(jugador);

		expect(plata).toBe(true);
		expect(dañoEsperado(jugador, zombi)).toBeGreaterThan(dañoEsperado(jugador, zombi, { ataque: comun }) * 1.4);
	});

	test('una flecha de plata y un item de plata arrojado | también; una flecha común, no', () => {
		ponerEquipo(jugador, EntidadFactory.crearItem('short_bow'));
		const conPlata = ataqueADistancia(jugador, EntidadFactory.crearItem('silver_arrow' as IdEntidad));
		const comun = ataqueADistancia(jugador, EntidadFactory.crearItem('arrow'));
		const zombi = actorEn('zombie', 11, 10);
		const daño = (ataque: typeof comun): number => resolverAtaque(jugador, zombi, dadosFijos({ tirada: 6 }), { ataque }).daño;

		expect(daño(conPlata) - daño(comun)).toBe(3);
		expect(ataqueArrojando(EntidadFactory.crearItem('silver_dagger' as IdEntidad)).plata).toBe(true);
	});

	test('los no muertos | tienen el flag; el nigromante, que está vivo, no', () => {
		expect(definicion('zombie').flags.has('NO_MUERTO')).toBe(true);
		expect(definicion('skeleton').flags.has('NO_MUERTO')).toBe(true);
		expect(definicion('necromancer').flags.has('NO_MUERTO')).toBe(false);
		expect(Definiciones.todas().filter(({ flags }) => flags.has('PLATA')).map(({ id }) => id).sort()).toEqual(['silver_arrow', 'silver_dagger', 'silver_sword']);
	});

});

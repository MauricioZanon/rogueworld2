import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import { botin } from '../../src/mapa/locaciones/botin';
import RNG from '../../src/utils/RNG/RNG';
import { idsDeLaTabla } from '../botinDePrueba';

/** Los datos del contenido mágico (spec `specs/archivo/38-contenido-magico.md`). */

const LUZ = { id: 'magic_light', nombre: 'magic light', descripcion: 'Luz.', duracion: 600, luz: { radio: 4 } };
const VENENO = { id: 'poisoned', nombre: 'poisoned', descripcion: 'Veneno.', perjudicial: true, duracion: 20, periodico: { cada: 2, daño: 1 } };
const FUERZA = { id: 'fuerza', nombre: 'strong', descripcion: 'Fuerza.', duracion: 60, modificadores: [{ stat: 'STR', tipo: 'suma', valor: 4 }] };
const REGENERACION = { id: 'regenerating', nombre: 'regenerating', descripcion: 'Cura.', duracion: 30, periodico: { cada: 3, curacion: 1 } };

function anillo(concede: string[]): Record<string, unknown> {
	return {
		id: 'anillo', tipo: 'ITEM', nombreComp: { nombre: 'ring' }, renderComp: { simbolo: '=', colorSimbolo: '#ffffff' }, peso: 0.05,
		armaduraComp: { ranura: 'anillo', concede },
	};
}

function actor(extra: Record<string, unknown>): Record<string, unknown> {
	return { id: 'mago', tipo: 'ACTOR', nombreComp: { nombre: 'mage' }, renderComp: { simbolo: 'm', colorSimbolo: '#ffffff' }, ...extra };
}

function cargar(items: unknown[] = [], actores: unknown[] = []) {
	return cargarDefiniciones([
		{ ruta: 'efectos.json', datos: [LUZ, VENENO, FUERZA, REGENERACION] },
		{ ruta: 'items.json', datos: items },
		{ ruta: 'actores.json', datos: actores },
	]);
}

function errorAlCargar(items: unknown[] = [], actores: unknown[] = []): string {
	try {
		cargar(items, actores);
	} catch (error) {
		return (error as Error).message;
	}
	throw new Error('se esperaba un error al cargar');
}

describe('los hechizos de un NPC (MAGN-1)', () => {

	test('un hechizo que no existe | no carga, y el error nombra archivo, id y campo', () => {
		expect(errorAlCargar([], [actor({ hechizosIniciales: ['bola_de_nieve'] })])).toContain('actores.json: mago: hechizosIniciales.0: no existe el hechizo: bola_de_nieve');
	});

	test('un hechizo repetido | no carga', () => {
		expect(errorAlCargar([], [actor({ hechizosIniciales: ['light', 'light'] })])).toContain('un hechizo repetido');
	});

	test('el chamán y el nigromante | sus hechizos, en orden, y el estado mago', () => {
		const chaman = Definiciones.obtener('goblin_shaman');
		const nigromante = Definiciones.obtener('necromancer');

		expect(chaman.hechizosIniciales).toEqual(['fire_dart', 'mend_wounds']);
		expect(nigromante.hechizosIniciales).toEqual(['enfeeble', 'blight', 'withering_touch']);
		[chaman, nigromante].forEach((definicion) => {
			expect((definicion as unknown as { aiComp: Record<string, unknown> }).aiComp.combat).toBe('mago');
		});
	});

});

describe('lo que concede un item puesto (MAGI-2)', () => {

	test('un efecto sin modificadores ni daño | carga', () => {
		const { definiciones } = cargar([anillo(['magic_light'])]);

		expect(definiciones[0]).toMatchObject({ armaduraComp: { ranura: 'anillo', concede: ['magic_light'] } });
	});

	test.each([
		['que no existe', 'shadow', 'no existe el efecto: shadow'],
		['perjudicial', 'poisoned', 'no se concede un efecto perjudicial: poisoned'],
		['con modificadores', 'fuerza', 'no se concede un efecto con modificadores'],
		['periódico', 'regenerating', 'no se concede un efecto periódico: regenerating'],
	])('un efecto %s | no carga', (_, id, mensaje) => {
		expect(errorAlCargar([anillo([id])])).toContain(`items.json: anillo: armaduraComp.concede.0: ${ mensaje }`);
	});

	test('los items mágicos | sus ranuras y lo que dan', () => {
		const ranura = (id: string): string | undefined => Definiciones.obtener(id).armaduraComp?.ranura;
		['ring_of_the_depths', 'ring_of_strength', 'ring_of_protection'].forEach((id) => expect([id, ranura(id)]).toEqual([id, 'anillo']));
		['arcane_amulet', 'owl_amulet', 'amulet_of_warmth'].forEach((id) => expect([id, ranura(id)]).toEqual([id, 'cuello']));
		expect(Definiciones.obtener('ring_of_the_depths').armaduraComp.concede).toEqual(['water_breathing']);
		expect(Definiciones.obtener('flame_sword').armaComp.concede).toEqual(['magic_light']);
		expect(Definiciones.obtener('frost_blade').armaComp.alGolpear).toContainEqual({ chance: 35, efectos: ['frost_chilled'] });
		expect(Definiciones.obtener('venom_dagger').armaComp.alGolpear).toContainEqual({ chance: 30, efectos: ['poisoned'] });
		expect(Definiciones.obtener('arcane_staff').armaComp.dosManos).toBe(true);
		expect(Definiciones.obtener('runic_pickaxe').cualidades).toEqual({ CAVAR: 3 });
	});

});

describe('alquimia (MAGA-1 a MAGA-6)', () => {

	const POCIONES = ['healing_potion', 'antidote', 'poppy_tincture', 'bitter_tonic', 'mana_potion', 'warming_draught', 'water_breathing_potion'];

	test('una poción que solo recupera maná | carga', () => {
		const { definiciones } = cargar([{
			id: 'elixir', tipo: 'ITEM', nombreComp: { nombre: 'elixir' }, renderComp: { simbolo: '!', colorSimbolo: '#ffffff' }, peso: 0.3,
			usoComp: { verbo: 'beber', mana: 5 },
		}]);

		expect(definiciones[0]).toMatchObject({ usoComp: { mana: 5 } });
	});

	test('las recetas de alquimia | de herbolaria, cerca de la mesa, con un frasco de agua', () => {
		POCIONES.forEach((id) => {
			const receta = RegistroDeRecetas.obtener(id);
			expect([id, receta.categoria, receta.skill, receta.cerca]).toEqual([id, 'alquimia', 'herbalism', ['alchemy_bench']]);
			expect(receta.componentes[0]).toEqual([{ id: 'flask_of_water' }]);
		});
		expect(RegistroDeRecetas.obtener('warming_draught').nivel).toBe(1);
		expect(RegistroDeRecetas.obtener('water_breathing_potion').nivel).toBe(2);
	});

	test('cada receta de alquimia y la mesa | se aprenden de algún lado (un libro, un maestro o el trasfondo)', () => {
		const { definiciones, trasfondos } = cargarDefiniciones(ARCHIVOS_DE_DATOS);
		const fuentes = new Set<string>([
			...definiciones.flatMap((definicion) => ('lecturaComp' in definicion ? definicion.lecturaComp?.recetas ?? [] : [])),
			...definiciones.flatMap((definicion) => ('maestro' in definicion ? definicion.maestro?.recetas ?? [] : [])),
			...trasfondos.flatMap(({ recetas }) => recetas ?? []),
		]);
		['alchemy_bench', ...POCIONES].forEach((id) => expect([id, fuentes.has(id)]).toEqual([id, true]));
		expect(Definiciones.obtener('alchemists_notes').lecturaComp.recetas).toEqual(['alchemy_bench', ...POCIONES]);
	});

	test('cada hierba nueva | crece en algún bioma y su planta se recolecta sin herramienta', () => {
		const plantas = ['glowcap_cluster', 'bitterroot_plant', 'waterweed', 'frostbloom_plant'];
		const enLosBiomas = new Set(RegistroDeBiomas.todos().flatMap((bioma) => Object.values(bioma.recursos ?? {}).flat().map((recurso) => recurso.feature)));
		plantas.forEach((id) => {
			expect([id, enLosBiomas.has(id)]).toEqual([id, true]);
			expect([id, Definiciones.obtener(id).recoleccion.herramienta]).toEqual([id, undefined]);
		});
	});

});

describe('el botín (MAGI-5, MAGL-2)', () => {

	const MAGICOS = new Set<string>(idsDeLaTabla('magic', 8));

	test('el botín de nivel 2 | no tiene objetos mágicos; el de nivel 4 puede tenerlos todos', () => {
		RNG.setSemilla('botin magico');
		const nivel2 = new Set<string>(Array.from({ length: 50 }, () => botin('general', 2, 5)).flat().map(({ id }) => id));
		const nivel4 = new Set<string>(Array.from({ length: 200 }, () => botin('general', 4, 5)).flat().map(({ id }) => id));

		expect([...nivel2].filter((id) => MAGICOS.has(id))).toEqual([]);
		expect([...MAGICOS].filter((id) => !nivel4.has(id))).toEqual([]);
	});

	test('la tabla magia | uno de los objetos mágicos de su nivel', () => {
		RNG.setSemilla('objeto magico');
		const nivel3 = new Set(Array.from({ length: 100 }, () => botin('magic', 3, 1)[0].id));

		expect([...nivel3].sort()).toEqual(['amulet_of_warmth', 'owl_amulet', 'ring_of_protection', 'ring_of_strength', 'venom_dagger']);
		expect(MAGICOS.has(botin('magic', 5, 1)[0].id)).toBe(true);
	});

});

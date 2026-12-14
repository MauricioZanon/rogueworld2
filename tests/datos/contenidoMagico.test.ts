import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import { botin, OBJETOS_MAGICOS, objetoMagico } from '../../src/mapa/locaciones/botin';
import RNG from '../../src/utils/RNG/RNG';

/** Los datos del contenido mágico (spec `specs/archivo/contenido-magico.md`). */

const LUZ = { id: 'luz_magica', nombre: 'magic light', descripcion: 'Luz.', duracion: 600, luz: { radio: 4 } };
const VENENO = { id: 'veneno', nombre: 'poisoned', descripcion: 'Veneno.', perjudicial: true, duracion: 20, periodico: { cada: 2, daño: 1 } };
const FUERZA = { id: 'fuerza', nombre: 'strong', descripcion: 'Fuerza.', duracion: 60, modificadores: [{ stat: 'STR', tipo: 'suma', valor: 4 }] };
const REGENERACION = { id: 'regeneracion', nombre: 'regenerating', descripcion: 'Cura.', duracion: 30, periodico: { cada: 3, curacion: 1 } };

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
		expect(errorAlCargar([], [actor({ hechizosIniciales: ['luz', 'luz'] })])).toContain('un hechizo repetido');
	});

	test('el chamán y el nigromante | sus hechizos, en orden, y el estado mago', () => {
		const chaman = Definiciones.obtener('goblin_chaman');
		const nigromante = Definiciones.obtener('nigromante');

		expect(chaman.hechizosIniciales).toEqual(['dardo_de_fuego', 'curar_heridas']);
		expect(nigromante.hechizosIniciales).toEqual(['debilitar', 'plaga', 'toque_marchito']);
		[chaman, nigromante].forEach((definicion) => {
			expect((definicion as unknown as { aiComp: Record<string, unknown> }).aiComp.combat).toBe('mago');
		});
	});

});

describe('lo que concede un item puesto (MAGI-2)', () => {

	test('un efecto sin modificadores ni daño | carga', () => {
		const { definiciones } = cargar([anillo(['luz_magica'])]);

		expect(definiciones[0]).toMatchObject({ armaduraComp: { ranura: 'anillo', concede: ['luz_magica'] } });
	});

	test.each([
		['que no existe', 'sombra', 'no existe el efecto: sombra'],
		['perjudicial', 'veneno', 'no se concede un efecto perjudicial: veneno'],
		['con modificadores', 'fuerza', 'no se concede un efecto con modificadores'],
		['periódico', 'regeneracion', 'no se concede un efecto periódico: regeneracion'],
	])('un efecto %s | no carga', (_, id, mensaje) => {
		expect(errorAlCargar([anillo([id])])).toContain(`items.json: anillo: armaduraComp.concede.0: ${ mensaje }`);
	});

	test('los items mágicos | sus ranuras y lo que dan', () => {
		const ranura = (id: string): string | undefined => Definiciones.obtener(id).armaduraComp?.ranura;
		['anillo_profundidades', 'anillo_fuerza', 'anillo_proteccion'].forEach((id) => expect([id, ranura(id)]).toEqual([id, 'anillo']));
		['amuleto_arcano', 'amuleto_buho', 'amuleto_calor'].forEach((id) => expect([id, ranura(id)]).toEqual([id, 'cuello']));
		expect(Definiciones.obtener('anillo_profundidades').armaduraComp.concede).toEqual(['respirar_agua']);
		expect(Definiciones.obtener('espada_llameante').armaComp.concede).toEqual(['luz_magica']);
		expect(Definiciones.obtener('espada_escarcha').armaComp.alGolpear).toContainEqual({ chance: 35, efectos: ['helado'] });
		expect(Definiciones.obtener('daga_venenosa').armaComp.alGolpear).toContainEqual({ chance: 30, efectos: ['veneno'] });
		expect(Definiciones.obtener('baston_arcano').armaComp.dosManos).toBe(true);
		expect(Definiciones.obtener('pico_runico').cualidades).toEqual({ CAVAR: 3 });
	});

});

describe('alquimia (MAGA-1 a MAGA-6)', () => {

	const POCIONES = ['pocion_curacion', 'antidoto', 'tonico_amargo', 'pocion_mana', 'pocion_calor', 'pocion_respirar_agua'];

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
			expect([id, receta.categoria, receta.skill, receta.cerca]).toEqual([id, 'alquimia', 'herbolaria', ['mesa_alquimia']]);
			expect(receta.componentes[0]).toEqual([{ id: 'frasco_agua' }]);
		});
		expect(RegistroDeRecetas.obtener('pocion_calor').nivel).toBe(1);
		expect(RegistroDeRecetas.obtener('pocion_respirar_agua').nivel).toBe(2);
	});

	test('cada receta de alquimia y la mesa | se aprenden de algún lado (un libro, un maestro o el trasfondo)', () => {
		const { definiciones, trasfondos } = cargarDefiniciones(ARCHIVOS_DE_DATOS);
		const fuentes = new Set<string>([
			...definiciones.flatMap((definicion) => ('lecturaComp' in definicion ? definicion.lecturaComp?.recetas ?? [] : [])),
			...definiciones.flatMap((definicion) => ('maestro' in definicion ? definicion.maestro?.recetas ?? [] : [])),
			...trasfondos.flatMap(({ recetas }) => recetas ?? []),
		]);
		['mesa_alquimia', ...POCIONES].forEach((id) => expect([id, fuentes.has(id)]).toEqual([id, true]));
		expect(Definiciones.obtener('notas_alquimista').lecturaComp.recetas).toEqual(['mesa_alquimia', ...POCIONES]);
	});

	test('cada hierba nueva | crece en algún bioma y su planta se recolecta sin herramienta', () => {
		const plantas = ['hongos_luminosos', 'planta_raiz_amarga', 'algas', 'planta_flor_escarcha'];
		const enLosBiomas = new Set(RegistroDeBiomas.todos().flatMap((bioma) => Object.values(bioma.recursos ?? {}).flat().map((recurso) => recurso.feature)));
		plantas.forEach((id) => {
			expect([id, enLosBiomas.has(id)]).toEqual([id, true]);
			expect([id, Definiciones.obtener(id).recoleccion.herramienta]).toEqual([id, undefined]);
		});
	});

});

describe('el botín (MAGI-5, MAGL-2)', () => {

	const MAGICOS = new Set<string>(OBJETOS_MAGICOS.map(({ id }) => id));

	test('el botín de nivel 2 | no tiene objetos mágicos; el de nivel 4 puede tenerlos todos', () => {
		RNG.setSemilla('botin magico');
		const nivel2 = new Set<string>(Array.from({ length: 50 }, () => botin(2, 5)).flat().map(({ id }) => id));
		const nivel4 = new Set<string>(Array.from({ length: 200 }, () => botin(4, 5)).flat().map(({ id }) => id));

		expect([...nivel2].filter((id) => MAGICOS.has(id))).toEqual([]);
		expect([...MAGICOS].filter((id) => !nivel4.has(id))).toEqual([]);
	});

	test('objetoMagico | uno de los objetos mágicos de su nivel', () => {
		RNG.setSemilla('objeto magico');
		const nivel3 = new Set(Array.from({ length: 100 }, () => objetoMagico(3).id));

		expect([...nivel3].every((id) => OBJETOS_MAGICOS.find((objeto) => objeto.id === id).desde <= 3)).toBe(true);
		expect(MAGICOS.has(objetoMagico(5).id)).toBe(true);
	});

});

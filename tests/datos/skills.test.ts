import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Entidad from '../../src/entidades/Entidad';
import Definiciones from '../../src/entidades/Definiciones';
import { IDS_SKILLS, RegistroDeSkills } from '../../src/entidades/skills/RegistroDeSkills';

/** Los datos de las skills (spec `specs/archivo/12-skills-y-practica.md`, punto 1). */

const SKILLS = [
	{ id: 'short_blades', nombre: 'armas cortas', descripcion: 'Dagas.', aplica: 'ataque', porNivel: [{ stat: 'punteria', valor: 1 }] },
	{ id: 'shields', nombre: 'escudos', descripcion: 'Escudos.', aplica: 'equipo', porNivel: [{ stat: 'esquiva', valor: 1 }] },
	{ id: 'dodge', nombre: 'esquiva', descripcion: 'Esquivar.', aplica: 'siempre', porNivel: [{ stat: 'esquiva', valor: 1 }] },
];

function cargar(skills: unknown[], items: Record<string, unknown>[] = []): { skills: unknown[], definiciones: Entidad[] } {
	return cargarDefiniciones([
		{ ruta: 'skills.json', datos: skills },
		{ ruta: 'items.json', datos: items as unknown[] },
	]);
}

function item(id: string, extra: Record<string, unknown>): Record<string, unknown> {
	return { id, tipo: 'ITEM', nombreComp: { nombre: id }, renderComp: { simbolo: ')', colorSimbolo: '#fff' }, peso: 1, ...extra };
}

describe('skills.json (SKD-1)', () => {

	test('skills válidas | las devuelve en orden', () => {
		const { skills } = cargar(SKILLS);

		expect(skills).toEqual(SKILLS);
	});

	test.each([
		['un aplica desconocido', { aplica: 'aveces' }, /porNivel|aplica/],
		['sin porNivel', { porNivel: undefined }, /porNivel/],
		['con porNivel vacío', { porNivel: [] }, /porNivel/],
		['un stat desconocido', { porNivel: [{ stat: 'suerte', valor: 1 }] }, /porNivel\.0\.stat/],
		['un valor 0', { porNivel: [{ stat: 'esquiva', valor: 0 }] }, /porNivel\.0\.valor/],
		['un campo desconocido', { nivelMaximo: 5 }, /dodge: /],
		['una descripción vacía', { descripcion: ' ' }, /descripcion/],
	])('%s | error de carga con su campo', (_caso, cambio, campo) => {
		const rara = { ...SKILLS[2], ...cambio };

		expect(() => cargar([rara])).toThrow(/skills\.json: dodge: /);
		expect(() => cargar([rara])).toThrow(campo);
	});

	test('un id repetido | error que lo nombra', () => {
		expect(() => cargar([SKILLS[2], SKILLS[2]])).toThrow(/dodge: id repetido/);
	});

});

describe('la skill de las armas y las armaduras (SKD-2)', () => {

	test('un arma y un escudo con su skill | los acepta', () => {
		const { definiciones } = cargar(SKILLS, [
			item('daga', { armaComp: { daño: { min: 1, max: 2 }, skill: 'short_blades' } }),
			item('escudo', { armaduraComp: { ranura: 'manoSecundaria', skill: 'shields' } }),
		]);

		expect(definiciones[0].armaComp.skill).toBe('short_blades');
		expect(definiciones[1].armaduraComp.skill).toBe('shields');
	});

	test('un arma sin skill | error con el campo', () => {
		expect(() => cargar(SKILLS, [item('daga', { armaComp: { daño: { min: 1, max: 2 } } })]))
			.toThrow(/items\.json: daga: armaComp\.skill/);
	});

	test('un arma con una skill que no existe | error que la nombra', () => {
		expect(() => cargar(SKILLS, [item('daga', { armaComp: { daño: { min: 1, max: 2 }, skill: 'cuchillos' } })]))
			.toThrow(/items\.json: daga: armaComp\.skill: no existe la skill: cuchillos/);
	});

	test('un arma con una skill que no es de ataque | error que lo explica', () => {
		expect(() => cargar(SKILLS, [item('daga', { armaComp: { daño: { min: 1, max: 2 }, skill: 'dodge' } })]))
			.toThrow(/items\.json: daga: armaComp\.skill: dodge no es una skill de ataque/);
	});

	test('una armadura con una skill de ataque | error que lo explica', () => {
		expect(() => cargar(SKILLS, [item('escudo', { armaduraComp: { ranura: 'manoSecundaria', skill: 'short_blades' } })]))
			.toThrow(/items\.json: escudo: armaduraComp\.skill: short_blades no es una skill de equipo/);
	});

});

describe('los datos del juego (SKD-3, SKD-4)', () => {

	const cargados = cargarDefiniciones(ARCHIVOS_DE_DATOS);

	// Las carga en el registro, como al arrancar.
	beforeAll(() => Definiciones.recargar());

	test('cada arma tiene una skill de ataque', () => {
		const armas = cargados.definiciones.filter((definicion) => definicion.armaComp);

		expect(armas.length).toBeGreaterThan(0);
		armas.forEach((arma) => {
			expect(RegistroDeSkills.obtener(arma.armaComp.skill).aplica).toBe('ataque');
		});
	});

	test('las skills que usa el código existen, con el aplica que espera', () => {
		expect(RegistroDeSkills.obtener(IDS_SKILLS.desarmado).aplica).toBe('ataque');
		expect(RegistroDeSkills.obtener(IDS_SKILLS.esquiva).aplica).toBe('siempre');
	});

	test('el registro las tiene en el orden de los datos, congeladas', () => {
		const ids = RegistroDeSkills.todas().map(({ id }) => id);

		expect(ids).toEqual(cargados.skills.map(({ id }) => id));
		expect(ids).toEqual(['unarmed', 'short_blades', 'long_blades', 'axes', 'blunt_weapons', 'spears', 'bows', 'throwing', 'shields', 'dodge', 'gathering', 'fishing', 'lockpicking', 'stealth', 'woodworking', 'tailoring', 'cooking', 'herbalism', 'smithing', 'elements', 'life', 'mind', 'earth', 'shadow', 'speechcraft', 'animal_handling']);
		expect(Object.isFrozen(RegistroDeSkills.obtener('dodge').porNivel[0])).toBe(true);
	});

	test('una skill que no existe | Skill desconocida', () => {
		expect(() => RegistroDeSkills.obtener('volar')).toThrow('Skill desconocida: volar');
	});

});

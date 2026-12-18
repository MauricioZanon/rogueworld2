import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import { IDS_EFECTOS } from '../../src/entidades/efectos/RegistroDeEfectos';

/** Los datos de las heridas y las enfermedades (spec `specs/archivo/19-heridas-y-enfermedades.md`, punto 1). */

const SANGRADO = { id: 'bleeding', nombre: 'bleeding', descripcion: 'Sangras.', perjudicial: true, duracion: 180, periodico: { cada: 20, daño: 1 } };
const INFECCION = { id: 'infected', nombre: 'infected', descripcion: 'Infectado.', perjudicial: true };

function efecto(extra: Record<string, unknown> = {}): Record<string, unknown> {
	return { id: 'wounded', nombre: 'wounded', descripcion: 'Herido.', perjudicial: true, duracion: 3600, alVencer: 'infected', ...extra };
}

function arma(alGolpear: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: 'cuchillo',
		tipo: 'ITEM',
		nombreComp: { nombre: 'knife' },
		renderComp: { simbolo: '/', colorSimbolo: '#fff' },
		peso: 0.5,
		armaComp: { daño: { min: 1, max: 3 }, skill: 'short_blades', alGolpear },
		...extra,
	};
}

const SKILLS = [{ id: 'short_blades', nombre: 'short blades', descripcion: 'Dagas.', aplica: 'ataque', porNivel: [{ stat: 'punteria', valor: 1 }] }];

function cargar({ efectos = [SANGRADO, INFECCION, efecto()], items = [] as unknown[], actores = [] as unknown[] } = {}) {
	return cargarDefiniciones([
		{ ruta: 'efectos.json', datos: efectos },
		{ ruta: 'skills.json', datos: SKILLS },
		{ ruta: 'items.json', datos: items },
		{ ruta: 'actores.json', datos: actores },
	]);
}

function errorAlCargar(opciones: Parameters<typeof cargar>[0]): string {
	try {
		cargar(opciones);
	} catch (error) {
		return (error as Error).message;
	}
	throw new Error('se esperaba un error al cargar');
}

describe('efectos que evolucionan (HERD-1)', () => {

	test('un efecto con alVencer y duración | carga', () => {
		const { efectos } = cargar();

		expect(efectos.find(({ id }) => id === 'wounded')?.alVencer).toBe('infected');
	});

	test('alVencer sin duración | no carga, y el error nombra archivo, id y campo', () => {
		const { duracion: _, ...sinDuracion } = efecto();

		expect(errorAlCargar({ efectos: [SANGRADO, INFECCION, sinDuracion] })).toContain('efectos.json: wounded: alVencer: alVencer pide duracion');
	});

	test('alVencer con un efecto que no existe | no carga', () => {
		expect(errorAlCargar({ efectos: [SANGRADO, efecto()] })).toContain('efectos.json: wounded: alVencer: no existe el efecto: infected');
	});

});

describe('ataques que hieren (HERD-2)', () => {

	test('un arma con alGolpear válido | carga', () => {
		const { definiciones } = cargar({ items: [arma([{ chance: 20, efectos: ['bleeding', 'wounded'] }])] });

		expect(definiciones[0]).toMatchObject({ armaComp: { alGolpear: [{ chance: 20, efectos: ['bleeding', 'wounded'] }] } });
	});

	test.each([
		['una chance de 0', [{ chance: 0, efectos: ['bleeding'] }], 'armaComp.alGolpear.0.chance'],
		['una chance de más de 100', [{ chance: 101, efectos: ['bleeding'] }], 'armaComp.alGolpear.0.chance'],
		['sin efectos', [{ chance: 10, efectos: [] }], 'armaComp.alGolpear.0.efectos: tiene que tener al menos un efecto'],
		['un efecto que no existe', [{ chance: 10, efectos: ['bleeding', 'peste'] }], 'armaComp.alGolpear.0.efectos.1: no existe el efecto: peste'],
	])('un arma con %s | no carga', (_, alGolpear, mensaje) => {
		expect(errorAlCargar({ items: [arma(alGolpear)] })).toContain(`items.json: cuchillo: ${ mensaje }`);
	});

	test('el disparo, el arrojado y el ataque natural | validan sus efectos', () => {
		const mal = [{ chance: 10, efectos: ['peste'] }];
		const arco = arma(undefined, {
			id: 'arco',
			armaComp: { daño: { min: 1, max: 2 }, skill: 'short_blades', disparo: { daño: { min: 1, max: 3 }, alcance: 5, municion: ['arrow'], alGolpear: mal } },
		});
		const flecha = { id: 'arrow', tipo: 'ITEM', nombreComp: { nombre: 'arrow' }, renderComp: { simbolo: '/', colorSimbolo: '#fff' }, peso: 0.1, apilable: true };
		const lanza = arma(undefined, { id: 'spear', arrojadizoComp: { daño: { min: 1, max: 3 }, alGolpear: mal } });
		const lobo = {
			id: 'wolf', tipo: 'ACTOR', nombreComp: { nombre: 'wolf' }, renderComp: { simbolo: 'w', colorSimbolo: '#fff' },
			combateComp: { dañoDesarmado: { min: 1, max: 3 }, alGolpear: mal },
		};

		const error = errorAlCargar({ items: [arco, flecha, lanza], actores: [lobo] });

		expect(error).toContain('items.json: arco: armaComp.disparo.alGolpear.0.efectos.0: no existe el efecto: peste');
		expect(error).toContain('items.json: spear: arrojadizoComp.alGolpear.0.efectos.0: no existe el efecto: peste');
		expect(error).toContain('actores.json: wolf: combateComp.alGolpear.0.efectos.0: no existe el efecto: peste');
	});

});

describe('comida perecedera (HERD-3)', () => {

	test('un item perecedero | carga', () => {
		const pan = { id: 'bread', tipo: 'ITEM', nombreComp: { nombre: 'bread' }, renderComp: { simbolo: '%', colorSimbolo: '#fff' }, peso: 0.3, perecedero: 60 };

		expect(cargar({ items: [pan] }).definiciones[0]).toMatchObject({ perecedero: 60 });
	});

	test('una luz perecedera | no carga', () => {
		const antorcha = {
			id: 'torch', tipo: 'ITEM', nombreComp: { nombre: 'torch' }, renderComp: { simbolo: '/', colorSimbolo: '#fff' }, peso: 0.5,
			luzComp: { radio: 4, duracion: 3600 }, perecedero: 60,
		};

		expect(errorAlCargar({ items: [antorcha] })).toContain('items.json: torch: perecedero: un item de luz no puede ser perecedero');
	});

});

describe('los datos del juego (HERD-4, HERI-7)', () => {

	const { efectos, definiciones } = cargarDefiniciones(ARCHIVOS_DE_DATOS);
	const efectoDe = (id: string) => efectos.find((efecto) => efecto.id === id);
	const definicion = (id: string) => definiciones.find((d) => d.id === id) as Record<string, any>;

	test('tienen los estados nuevos, todos perjudiciales | la herida vence en la infección y la infección en la septicemia', () => {
		['bleeding', 'wounded', 'infected', 'septic', 'sick', 'feverish'].forEach((id) => {
			expect(efectoDe(id)?.perjudicial).toBe(true);
		});
		expect(efectoDe('wounded')?.alVencer).toBe('infected');
		expect(efectoDe('infected')?.alVencer).toBe('septic');
		expect(efectoDe('septic')?.duracion).toBeUndefined();
	});

	test('los ids que usa el código | existen en los datos', () => {
		Object.values(IDS_EFECTOS).forEach((id) => expect(efectoDe(id)).toBeDefined());
	});

	test('la venda quita el sangrado y la milenrama, la herida, la infección, la septicemia y la fiebre', () => {
		expect(definicion('bandage').usoComp.quitaEfectos).toEqual(['bleeding']);
		expect(definicion('sprig_of_yarrow').usoComp.quitaEfectos).toEqual(['wounded', 'infected', 'septic', 'feverish']);
		expect(definicion('antidote').usoComp.quitaEfectos).toContain('sick');
	});

	test('las armas con filo y el arco hieren; el garrote, no | el zombi contagia la fiebre', () => {
		['rusty_dagger', 'short_sword', 'long_sword', 'axe', 'spear'].forEach((id) => {
			expect(definicion(id).armaComp.alGolpear[0].efectos).toEqual(['bleeding', 'wounded']);
		});
		expect(definicion('short_bow').armaComp.disparo.alGolpear[0].efectos).toEqual(['bleeding', 'wounded']);
		expect(definicion('club').armaComp.alGolpear).toBeUndefined();
		expect(definicion('zombie').combateComp.alGolpear[0].efectos).toEqual(['feverish']);
	});

	test('la comida y los cadáveres son perecederos', () => {
		['bread', 'berry', 'chunk_of_raw_meat', 'sprig_of_yarrow', 'deer_corpse', 'goblin_corpse'].forEach((id) => {
			expect(definicion(id).perecedero).toBeGreaterThan(0);
		});
		expect(definicion('flask_of_water').perecedero).toBeUndefined();
	});

});

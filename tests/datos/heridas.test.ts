import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import { IDS_EFECTOS } from '../../src/entidades/efectos/RegistroDeEfectos';

/** Los datos de las heridas y las enfermedades (spec `specs/archivo/heridas-y-enfermedades.md`, punto 1). */

const SANGRADO = { id: 'sangrado', nombre: 'bleeding', descripcion: 'Sangras.', perjudicial: true, duracion: 180, periodico: { cada: 20, daño: 1 } };
const INFECCION = { id: 'infeccion', nombre: 'infected', descripcion: 'Infectado.', perjudicial: true };

function efecto(extra: Record<string, unknown> = {}): Record<string, unknown> {
	return { id: 'herida', nombre: 'wounded', descripcion: 'Herido.', perjudicial: true, duracion: 3600, alVencer: 'infeccion', ...extra };
}

function arma(alGolpear: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: 'cuchillo',
		tipo: 'ITEM',
		nombreComp: { nombre: 'knife' },
		renderComp: { simbolo: '/', colorSimbolo: '#fff' },
		peso: 0.5,
		armaComp: { daño: { min: 1, max: 3 }, skill: 'armas_cortas', alGolpear },
		...extra,
	};
}

const SKILLS = [{ id: 'armas_cortas', nombre: 'short blades', descripcion: 'Dagas.', aplica: 'ataque', porNivel: [{ stat: 'punteria', valor: 1 }] }];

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

		expect(efectos.find(({ id }) => id === 'herida')?.alVencer).toBe('infeccion');
	});

	test('alVencer sin duración | no carga, y el error nombra archivo, id y campo', () => {
		const { duracion: _, ...sinDuracion } = efecto();

		expect(errorAlCargar({ efectos: [SANGRADO, INFECCION, sinDuracion] })).toContain('efectos.json: herida: alVencer: alVencer pide duracion');
	});

	test('alVencer con un efecto que no existe | no carga', () => {
		expect(errorAlCargar({ efectos: [SANGRADO, efecto()] })).toContain('efectos.json: herida: alVencer: no existe el efecto: infeccion');
	});

});

describe('ataques que hieren (HERD-2)', () => {

	test('un arma con alGolpear válido | carga', () => {
		const { definiciones } = cargar({ items: [arma([{ chance: 20, efectos: ['sangrado', 'herida'] }])] });

		expect(definiciones[0]).toMatchObject({ armaComp: { alGolpear: [{ chance: 20, efectos: ['sangrado', 'herida'] }] } });
	});

	test.each([
		['una chance de 0', [{ chance: 0, efectos: ['sangrado'] }], 'armaComp.alGolpear.0.chance'],
		['una chance de más de 100', [{ chance: 101, efectos: ['sangrado'] }], 'armaComp.alGolpear.0.chance'],
		['sin efectos', [{ chance: 10, efectos: [] }], 'armaComp.alGolpear.0.efectos: tiene que tener al menos un efecto'],
		['un efecto que no existe', [{ chance: 10, efectos: ['sangrado', 'peste'] }], 'armaComp.alGolpear.0.efectos.1: no existe el efecto: peste'],
	])('un arma con %s | no carga', (_, alGolpear, mensaje) => {
		expect(errorAlCargar({ items: [arma(alGolpear)] })).toContain(`items.json: cuchillo: ${ mensaje }`);
	});

	test('el disparo, el arrojado y el ataque natural | validan sus efectos', () => {
		const mal = [{ chance: 10, efectos: ['peste'] }];
		const arco = arma(undefined, {
			id: 'arco',
			armaComp: { daño: { min: 1, max: 2 }, skill: 'armas_cortas', disparo: { daño: { min: 1, max: 3 }, alcance: 5, municion: ['flecha'], alGolpear: mal } },
		});
		const flecha = { id: 'flecha', tipo: 'ITEM', nombreComp: { nombre: 'arrow' }, renderComp: { simbolo: '/', colorSimbolo: '#fff' }, peso: 0.1, apilable: true };
		const lanza = arma(undefined, { id: 'lanza', arrojadizoComp: { daño: { min: 1, max: 3 }, alGolpear: mal } });
		const lobo = {
			id: 'lobo', tipo: 'ACTOR', nombreComp: { nombre: 'wolf' }, renderComp: { simbolo: 'w', colorSimbolo: '#fff' },
			combateComp: { dañoDesarmado: { min: 1, max: 3 }, alGolpear: mal },
		};

		const error = errorAlCargar({ items: [arco, flecha, lanza], actores: [lobo] });

		expect(error).toContain('items.json: arco: armaComp.disparo.alGolpear.0.efectos.0: no existe el efecto: peste');
		expect(error).toContain('items.json: lanza: arrojadizoComp.alGolpear.0.efectos.0: no existe el efecto: peste');
		expect(error).toContain('actores.json: lobo: combateComp.alGolpear.0.efectos.0: no existe el efecto: peste');
	});

});

describe('comida perecedera (HERD-3)', () => {

	test('un item perecedero | carga', () => {
		const pan = { id: 'pan', tipo: 'ITEM', nombreComp: { nombre: 'bread' }, renderComp: { simbolo: '%', colorSimbolo: '#fff' }, peso: 0.3, perecedero: 60 };

		expect(cargar({ items: [pan] }).definiciones[0]).toMatchObject({ perecedero: 60 });
	});

	test('una luz perecedera | no carga', () => {
		const antorcha = {
			id: 'antorcha', tipo: 'ITEM', nombreComp: { nombre: 'torch' }, renderComp: { simbolo: '/', colorSimbolo: '#fff' }, peso: 0.5,
			luzComp: { radio: 4, duracion: 3600 }, perecedero: 60,
		};

		expect(errorAlCargar({ items: [antorcha] })).toContain('items.json: antorcha: perecedero: un item de luz no puede ser perecedero');
	});

});

describe('los datos del juego (HERD-4, HERI-7)', () => {

	const { efectos, definiciones } = cargarDefiniciones(ARCHIVOS_DE_DATOS);
	const efectoDe = (id: string) => efectos.find((efecto) => efecto.id === id);
	const definicion = (id: string) => definiciones.find((d) => d.id === id) as Record<string, any>;

	test('tienen los estados nuevos, todos perjudiciales | la herida vence en la infección y la infección en la septicemia', () => {
		['sangrado', 'herida', 'infeccion', 'septicemia', 'intoxicacion', 'fiebre_de_tumba'].forEach((id) => {
			expect(efectoDe(id)?.perjudicial).toBe(true);
		});
		expect(efectoDe('herida')?.alVencer).toBe('infeccion');
		expect(efectoDe('infeccion')?.alVencer).toBe('septicemia');
		expect(efectoDe('septicemia')?.duracion).toBeUndefined();
	});

	test('los ids que usa el código | existen en los datos', () => {
		Object.values(IDS_EFECTOS).forEach((id) => expect(efectoDe(id)).toBeDefined());
	});

	test('la venda quita el sangrado y la milenrama, la herida, la infección, la septicemia y la fiebre', () => {
		expect(definicion('venda').usoComp.quitaEfectos).toEqual(['sangrado']);
		expect(definicion('milenrama').usoComp.quitaEfectos).toEqual(['herida', 'infeccion', 'septicemia', 'fiebre_de_tumba']);
		expect(definicion('antidoto').usoComp.quitaEfectos).toContain('intoxicacion');
	});

	test('las armas con filo y el arco hieren; el garrote, no | el zombi contagia la fiebre', () => {
		['daga_oxidada', 'espada_corta', 'espada_larga', 'hacha', 'lanza'].forEach((id) => {
			expect(definicion(id).armaComp.alGolpear[0].efectos).toEqual(['sangrado', 'herida']);
		});
		expect(definicion('arco_corto').armaComp.disparo.alGolpear[0].efectos).toEqual(['sangrado', 'herida']);
		expect(definicion('garrote').armaComp.alGolpear).toBeUndefined();
		expect(definicion('zombi').combateComp.alGolpear[0].efectos).toEqual(['fiebre_de_tumba']);
	});

	test('la comida y los cadáveres son perecederos', () => {
		['pan', 'baya', 'carne_cruda', 'milenrama', 'cadaver_ciervo', 'cadaver_goblin'].forEach((id) => {
			expect(definicion(id).perecedero).toBeGreaterThan(0);
		});
		expect(definicion('frasco_agua').perecedero).toBeUndefined();
	});

});

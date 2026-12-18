import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import Entidad from '../../src/entidades/Entidad';

// Spec `specs/archivo/25-ayuda-en-el-juego.md`, sección 1 (AYD-1 y AYD-2): la descripción opcional de las definiciones.

const GOBLIN = {
	id: 'goblin',
	tipo: 'ACTOR',
	nombreComp: { nombre: 'goblin' },
	renderComp: { simbolo: 'g', colorSimbolo: '#963955' },
	flags: [],
};

const PALO = {
	id: 'branch',
	tipo: 'ITEM',
	nombreComp: { nombre: 'branch' },
	renderComp: { simbolo: '/', colorSimbolo: '#8a5a2b' },
	peso: 0.5,
};

function porId(definiciones: Entidad[]): Map<string, Entidad> {
	return new Map(definiciones.map((definicion) => [definicion.id, definicion]));
}

describe('la descripción de las definiciones', () => {

	test('un actor con descripción | carga y la conserva', () => {
		const { definiciones } = cargarDefiniciones([{ ruta: 'actores.json', datos: [{ ...GOBLIN, descripcion: 'A small, cunning humanoid.' }] }]);

		expect(definiciones[0].descripcion).toBe('A small, cunning humanoid.');
	});

	test('una descripción vacía | es un error que nombra el archivo, el id y el campo', () => {
		expect(() => cargarDefiniciones([{ ruta: 'actores.json', datos: [{ ...GOBLIN, descripcion: '' }] }]))
			.toThrow(/actores\.json: goblin: descripcion/);
	});

	test('terrenos, features e items | también la aceptan', () => {
		const pasto = { id: 'grass', tipo: 'TERRENO', nombreComp: { nombre: 'grass' }, renderComp: { simbolo: '.', colorSimbolo: '#0f0' }, flags: ['PISO'], descripcion: 'Soft grass.' };
		const arbusto = { id: 'bush', tipo: 'FEATURE', nombreComp: { nombre: 'bush' }, renderComp: { simbolo: '"', colorSimbolo: '#0f0' }, descripcion: 'A bush.' };
		const { definiciones } = cargarDefiniciones([
			{ ruta: 'terrenos.json', datos: [pasto] },
			{ ruta: 'features.json', datos: [arbusto] },
			{ ruta: 'items.json', datos: [{ ...PALO, descripcion: 'A dry branch.' }] },
		]);

		expect(definiciones.map((definicion) => definicion.descripcion)).toEqual(['Soft grass.', 'A bush.', 'A dry branch.']);
	});

	test('un item que hereda de otro con descripción y no define la suya | tiene la del padre', () => {
		const hijo = { id: 'stick', copiaDe: 'branch', nombreComp: { nombre: 'stick' } };
		const { definiciones } = cargarDefiniciones([{ ruta: 'items.json', datos: [{ ...PALO, descripcion: 'A dry branch.' }, hijo] }]);

		expect(porId(definiciones).get('stick').descripcion).toBe('A dry branch.');
	});

	test('una abstracta con descripción | la heredan las hijas que no definen la propia', () => {
		const humanoide = { id: 'humanoid', abstracto: true, tipo: 'ACTOR', descripcion: 'Walks on two legs.' };
		const conPropia = { ...GOBLIN, id: 'orc', copiaDe: 'humanoid', descripcion: 'A big brute.' };
		const { definiciones } = cargarDefiniciones([{ ruta: 'actores.json', datos: [humanoide, { ...GOBLIN, copiaDe: 'humanoid' }, conPropia] }]);

		expect(porId(definiciones).get('goblin').descripcion).toBe('Walks on two legs.');
		expect(porId(definiciones).get('orc').descripcion).toBe('A big brute.');
	});

	test('sin descripción | carga igual', () => {
		const { definiciones } = cargarDefiniciones([{ ruta: 'actores.json', datos: [GOBLIN] }]);

		expect(definiciones[0].descripcion).toBeUndefined();
	});

});

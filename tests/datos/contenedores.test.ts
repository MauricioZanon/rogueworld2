import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import { conoceReceta } from '../../src/entidades/crafteo/conocimiento';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import EntidadFactory from '../../src/entidades/EntidadFactory';

/** Los datos de los contenedores, las cerraduras de los cofres y las mochilas (spec `specs/archivo/24-contenedores.md`, puntos 1 y 5). */

const ITEM = { id: 'llave', tipo: 'ITEM', nombreComp: { nombre: 'key' }, renderComp: { simbolo: '-', colorSimbolo: '#fff' }, peso: 0.1 };
const PISO = {
	id: 'floor', tipo: 'TERRENO', nombreComp: { nombre: 'floor' }, renderComp: { simbolo: '.', colorSimbolo: '#fff' }, flags: ['PISO'],
};

function feature(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return { id, tipo: 'FEATURE', nombreComp: { nombre: id }, renderComp: { simbolo: '=', colorSimbolo: '#fff' }, ...extra };
}

const COFRE = feature('wooden_chest', { contenedor: { capacidad: 60 } });

function cerrado(cerradura: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return feature('cerrado', { contenedor: { capacidad: 60 }, cerradura: { dificultad: 20, queda: 'wooden_chest', ...cerradura }, ...extra });
}

function cargar(features: unknown[]) {
	return cargarDefiniciones([
		{ ruta: 'terrenos.json', datos: [PISO] },
		{ ruta: 'features.json', datos: [COFRE, ...features] },
		{ ruta: 'items.json', datos: [ITEM] },
	]);
}

function errorAlCargar(features: unknown[]): string {
	try {
		cargar(features);
	} catch (error) {
		return (error as Error).message;
	}
	throw new Error('se esperaba un error al cargar');
}

describe('los datos (CTD-1, CTD-2, CTD-3)', () => {

	test('un contenedor, uno cerrado con llave y uno cerrado sin llave | cargan', () => {
		const { definiciones } = cargar([cerrado({ llave: 'llave', rota: 'wooden_chest' }), feature('sin_llave', { contenedor: { capacidad: 5 }, cerradura: { dificultad: 50, queda: 'wooden_chest' } })]);

		expect(definiciones.map(({ id }) => id)).toEqual(expect.arrayContaining(['wooden_chest', 'cerrado', 'sin_llave']));
	});

	test.each([
		['un contenedor con capacidad 0', feature('vacio', { contenedor: { capacidad: 0 } }), 'features.json: vacio: contenedor.capacidad'],
		['una cerradura en algo que no es un contenedor', feature('cerrado', { cerradura: { dificultad: 20, queda: 'wooden_chest' } }), 'features.json: cerrado: cerradura: solo un contenedor'],
	])('%s | no carga', (_, definicion, mensaje) => {
		expect(errorAlCargar([definicion])).toContain(mensaje);
	});

	test('una cerradura de cofre que queda en algo que no es un contenedor, o en otro cerrado | no carga', () => {
		const banco = feature('banco');
		const otro = cerrado({ queda: 'banco' }, { id: 'otro' });
		const enCadena = cerrado({ queda: 'otro_mas' });
		const otroMas = cerrado({}, { id: 'otro_mas' });

		const error = errorAlCargar([banco, otro, enCadena, otroMas]);

		expect(error).toContain('features.json: otro: cerradura.queda: banco no es un contenedor sin cerradura');
		expect(error).toContain('features.json: cerrado: cerradura.queda: otro_mas no es un contenedor sin cerradura');
	});

	test('una llave de cofre que no es un item | no carga', () => {
		expect(errorAlCargar([cerrado({ llave: 'floor' })])).toContain('features.json: cerrado: cerradura.llave: floor no es un item');
	});

});

describe('el contenido (CTX-1, CTX-2, CTX-3)', () => {

	test('los datos del juego | cargan', () => {
		expect(() => cargarDefiniciones(ARCHIVOS_DE_DATOS)).not.toThrow();
	});

	test('el cofre, el cofre cerrado, el roto, el barril y el sarcófago | son contenedores; el cerrado no tiene llave', () => {
		const capacidad = (id: string): number | undefined => EntidadFactory.obtenerDefinicion(id as never).contenedor?.capacidad;

		expect(capacidad('wooden_chest')).toBe(60);
		expect(capacidad('locked_wooden_chest')).toBe(60);
		expect(capacidad('broken_chest')).toBe(60);
		expect(capacidad('barrel')).toBe(40);
		expect(capacidad('sarcophagus')).toBe(50);
		const cerradura = EntidadFactory.obtenerDefinicion('locked_wooden_chest').cerradura;
		expect(cerradura.llave).toBeUndefined();
		expect(cerradura).toMatchObject({ dificultad: 20, queda: 'wooden_chest', rota: 'broken_chest' });
	});

	test('la bolsa y la mochila | van en la espalda y suben el peso máximo', () => {
		const bolsa = EntidadFactory.crearItem('fiber_sack');
		const mochila = EntidadFactory.crearItem('leather_backpack');

		expect(bolsa.armaduraComp.ranura).toBe('espalda');
		expect(bolsa.armaduraComp.modificadores).toEqual([expect.objectContaining({ stat: 'pesoMaximo', tipo: 'suma', valor: 6 })]);
		expect(mochila.armaduraComp.modificadores).toEqual([expect.objectContaining({ stat: 'pesoMaximo', tipo: 'suma', valor: 15 })]);
	});

	test('las recetas | el cofre y la bolsa se conocen al empezar; la mochila, con la práctica de sastrería', () => {
		const jugador = EntidadFactory.crearEntidad('player');

		expect(conoceReceta(jugador, RegistroDeRecetas.obtener('wooden_chest'))).toBe(true);
		expect(conoceReceta(jugador, RegistroDeRecetas.obtener('fiber_sack'))).toBe(true);
		expect(conoceReceta(jugador, RegistroDeRecetas.obtener('leather_backpack'))).toBe(false);
		expect(RegistroDeRecetas.obtener('leather_backpack')).toMatchObject({ skill: 'tailoring', nivel: 1, conPractica: 1 });
		expect(RegistroDeRecetas.obtener('wooden_chest')).toMatchObject({ categoria: 'muebles', resultado: { id: 'wooden_chest' } });
	});

});

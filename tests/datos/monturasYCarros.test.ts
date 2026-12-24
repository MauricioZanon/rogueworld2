import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';

/** Los datos de las monturas, el carro y los pasos estrechos (spec `specs/archivo/43-monturas-y-carros.md`, punto 1). */

const PISO = {
	id: 'floor', tipo: 'TERRENO', nombreComp: { nombre: 'floor' }, renderComp: { simbolo: '.', colorSimbolo: '#fff' }, flags: ['PISO'],
};
const STATS = { base: { STR: 10, DEX: 10, INT: 10, CUN: 10, WIS: 10, CON: 10 } };

function actor(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return { id, tipo: 'ACTOR', nombreComp: { nombre: id }, renderComp: { simbolo: 'h', colorSimbolo: '#fff' }, statsComp: STATS, ...extra };
}

function feature(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return { id, tipo: 'FEATURE', nombreComp: { nombre: id }, renderComp: { simbolo: '=', colorSimbolo: '#fff' }, ...extra };
}

const MONTURA = { velocidad: 0.5, carga: 20, valor: 150 };

function errorAlCargar(actores: unknown[], features: unknown[] = []): string {
	try {
		cargarDefiniciones([
			{ ruta: 'terrenos.json', datos: [PISO] },
			{ ruta: 'actores.json', datos: actores },
			{ ruta: 'features.json', datos: features },
			{ ruta: 'items.json', datos: [{ id: 'coin', tipo: 'ITEM', nombreComp: { nombre: 'coin' }, renderComp: { simbolo: '$', colorSimbolo: '#fff' }, peso: 0 }] },
		]);
	} catch (error) {
		return (error as Error).message;
	}
	return '';
}

describe('los esquemas (MOND-2 a MOND-4)', () => {

	test('una montura y un mercader que la vende | cargan', () => {
		expect(errorAlCargar([
			actor('caballo', { montura: MONTURA }),
			actor('mercader', { comercio: { venta: 1.5, compra: 0.4, monturas: ['caballo'] }, inventarioComp: {} }),
		])).toBe('');
	});

	test('una velocidad mayor que 1 | no carga', () => {
		expect(errorAlCargar([actor('caballo', { montura: { ...MONTURA, velocidad: 1.5 } })])).toContain('montura');
	});

	test('vender como montura a un actor que no se monta | no carga', () => {
		const error = errorAlCargar([
			actor('perro'),
			actor('mercader', { comercio: { venta: 1.5, compra: 0.4, monturas: ['perro'] }, inventarioComp: {} }),
		]);
		expect(error).toContain('comercio.monturas.0: perro no es una montura');
	});

	test('un carro que no es un contenedor | no carga', () => {
		expect(errorAlCargar([], [feature('carro', { carro: true })])).toContain('un carro tiene que ser un contenedor');
		expect(errorAlCargar([], [feature('carro', { carro: true, contenedor: { capacidad: 200 } })])).toBe('');
	});

});

describe('el contenido (MOND-1 a MOND-4)', () => {

	test('las puertas, abiertas, cerradas o rotas, y los rastrillos | son pasos estrechos; el piso, no', () => {
		['closed_door', 'open_door', 'broken_door', 'locked_mausoleum_door', 'open_mausoleum_door', 'barred_door_north', 'raised_portcullis', 'portcullis']
			.forEach((id) => expect([id, Definiciones.obtener(id).flags.has('ESTRECHO')]).toEqual([id, true]));
		expect(EntidadFactory.obtenerDefinicion('grass_floor').flags.has('ESTRECHO')).toBe(false);
	});

	test('el caballo y la mula | son animales que se montan, y se quedan quietos', () => {
		expect(Definiciones.obtener('horse')).toMatchObject({ montura: { velocidad: 0.5, carga: 20, valor: 150 }, faccion: 'animals' });
		expect(Definiciones.obtener('mule')).toMatchObject({ montura: { velocidad: 0.75, carga: 50, valor: 80 }, faccion: 'animals' });
		['horse', 'mule'].forEach((id) => {
			expect(Definiciones.obtener(id).flags).toContain('ANIMAL');
			expect(Definiciones.obtener(id).aiComp).toMatchObject({ idle: 'quieto', combat: 'huir' });
		});
	});

	test('el carro de madera | es un contenedor de 200 kg que se arrastra, y se construye con troncos y clavos', () => {
		expect(Definiciones.obtener('wooden_cart')).toMatchObject({ carro: true, contenedor: { capacidad: 200 } });
		expect(RegistroDeRecetas.obtener('wooden_cart')).toMatchObject({
			categoria: 'muebles', resultado: { id: 'wooden_cart' }, componentes: [[{ id: 'log', cantidad: 6 }, { id: 'mushroom_wood', cantidad: 6 }], [{ id: 'nail', cantidad: 20 }]],
		});
	});

});

import EntidadFactory from '../../src/entidades/EntidadFactory';
import Item from '../../src/entidades/Item';
import CementerioFactory from '../../src/mapa/cementerio/CementerioFactory';
import { Plano } from '../../src/mapa/locaciones/plano';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import RNG from '../../src/utils/RNG/RNG';

const centro = obtenerLocal({ x: 500, y: 500, z: 0 });
const bayas = () => EntidadFactory.obtenerDefinicion('berry_bush');

beforeEach(() => {
	RNG.setSemilla('rejas');
	Mapa.reiniciar();
});

test('el cementerio no deja vegetación natural sobre la cerca, adentro ni en su margen', () => {
	const p = new Plano(centro);
	for (let dx = -12; dx <= 12; dx++) {
		for (let dy = -8; dy <= 11; dy++) p.tile(dx, dy).feature = bayas();
	}

	new CementerioFactory({ posicionEntrada: centro, celdasCripta: { minimo: 5, maximo: 5 }, gruposErrantes: 0, chanceDeGuardianEnNicho: 0 }).crearCementerio();

	for (let dx = -12; dx <= 12; dx++) {
		for (let dy = -8; dy <= 11; dy++) expect(p.tile(dx, dy).feature?.id).not.toBe('berry_bush');
	}
});

test('un plano que pone un terreno intransitable quita la feature', () => {
	const p = new Plano(centro);
	p.tile(0, 0).feature = bayas();
	p.tile(1, 0).feature = bayas();

	p.terreno(0, 0, 'stone_wall');
	p.terreno(1, 0, 'stone_floor');

	expect(p.tile(0, 0).feature).toBeNull();
	expect(p.tile(1, 0).feature?.id).toBe('berry_bush');
});

test('las ramas que generó el bioma | no quedan bajo una pared ni un mueble; lo que dejó alguien, sí', () => {
	const p = new Plano(centro);
	[0, 1, 2].forEach((dx) => {
		p.tile(dx, 0).items.slice().forEach((item) => p.tile(dx, 0).quitarItem(item));
		p.tile(dx, 0).agregarItem(new Item('branch', -1 - dx, 2));
		p.tile(dx, 0).agregarItem(EntidadFactory.crearItem('stone'));
	});

	p.terreno(0, 0, 'stone_wall');
	p.feature(1, 0, 'wooden_chest');
	p.terreno(2, 0, 'dirt_floor');

	const ids = (dx: number): string[] => p.tile(dx, 0).items.map(({ id }) => id);
	expect(ids(0)).toEqual(['stone']);
	expect(ids(1)).toEqual(['stone']);
	expect(ids(2)).toEqual(['branch', 'stone']);
});

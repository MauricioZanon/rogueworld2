import EntidadFactory from '../../src/entidades/EntidadFactory';
import CementerioFactory from '../../src/mapa/cementerio/CementerioFactory';
import { Plano } from '../../src/mapa/locaciones/plano';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import RNG from '../../src/utils/RNG/RNG';

const centro = obtenerLocal({ x: 500, y: 500, z: 0 });
const bayas = () => EntidadFactory.obtenerDefinicion('arbusto_bayas');

beforeEach(() => {
	RNG.setSemilla('rejas');
	Mapa.reiniciar();
});

test('el cementerio no deja vegetación natural sobre la cerca, adentro ni en su margen', () => {
	const p = new Plano(centro);
	for (let dx = -12; dx <= 12; dx++) {
		for (let dy = -8; dy <= 11; dy++) p.tile(dx, dy).feature = bayas();
	}

	new CementerioFactory({ posicionEntrada: centro, celdasCripta: { minimo: 5, maximo: 5 }, cantidadZombis: 0, chanceEsqueletoEnNicho: 0 }).crearCementerio();

	for (let dx = -12; dx <= 12; dx++) {
		for (let dy = -8; dy <= 11; dy++) expect(p.tile(dx, dy).feature?.id).not.toBe('arbusto_bayas');
	}
});

test('un plano que pone un terreno intransitable quita la feature', () => {
	const p = new Plano(centro);
	p.tile(0, 0).feature = bayas();
	p.tile(1, 0).feature = bayas();

	p.terreno(0, 0, 'pared_piedra');
	p.terreno(1, 0, 'piso_piedra');

	expect(p.tile(0, 0).feature).toBeNull();
	expect(p.tile(1, 0).feature?.id).toBe('arbusto_bayas');
});

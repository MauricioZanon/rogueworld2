import Entidad from '../../../src/entidades/Entidad';
import Tile from '../../../src/mapa/Tile';
import { Eventos } from '../../../src/utils/eventos/Eventos';

const muerte = { atacante: new Entidad('atacante_prueba'), objetivo: new Entidad('objetivo_prueba'), tile: new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 }) };

beforeEach(() => {
	Eventos.reiniciar();
});

describe('Eventos', () => {

	test('un oyente suscripto | recibe los datos del evento emitido', () => {
		const oyente = jest.fn();
		Eventos.suscribir('muerte', oyente);

		Eventos.emitir('muerte', muerte);

		expect(oyente).toHaveBeenCalledWith(muerte);
	});

	test('dos oyentes del mismo evento | los dos lo reciben', () => {
		const primero = jest.fn();
		const segundo = jest.fn();
		Eventos.suscribir('muerte', primero);
		Eventos.suscribir('muerte', segundo);

		Eventos.emitir('muerte', muerte);

		expect(primero).toHaveBeenCalledTimes(1);
		expect(segundo).toHaveBeenCalledTimes(1);
	});

	test('un oyente de otro evento | no lo recibe', () => {
		const oyente = jest.fn();
		Eventos.suscribir('ataque', oyente);

		Eventos.emitir('muerte', muerte);

		expect(oyente).not.toHaveBeenCalled();
	});

	test('después de desuscribirse | no recibe más eventos', () => {
		const oyente = jest.fn();
		const desuscribir = Eventos.suscribir('muerte', oyente);

		desuscribir();
		Eventos.emitir('muerte', muerte);

		expect(oyente).not.toHaveBeenCalled();
	});

	test('emitir sin oyentes | no hace nada', () => {
		expect(() => Eventos.emitir('muerte', muerte)).not.toThrow();
	});

	test('reiniciar | quita todos los oyentes', () => {
		const oyente = jest.fn();
		Eventos.suscribir('muerte', oyente);

		Eventos.reiniciar();
		Eventos.emitir('muerte', muerte);

		expect(oyente).not.toHaveBeenCalled();
	});

});

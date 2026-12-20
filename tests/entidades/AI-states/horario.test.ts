import Actor from '../../../src/entidades/Actor';
import { RADIO_DE_REFUGIO, estaEnSuHorario, estaEscondido } from '../../../src/entidades/AI-states/horario';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { sonEnemigos } from '../../../src/entidades/Facciones';
import Mapa from '../../../src/mapa/Mapa';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { usarLuzNatural } from '../../../src/utils/FOV/luz';
import RNG from '../../../src/utils/RNG/RNG';
import { actorEn, dondeEsta, excavarArea, tile, turno } from './mapaDePrueba';

/** Los nocturnos (spec `specs/archivo/51-ia-tactica.md`, punto 5), en la superficie (z = 0). */

/** La luz natural de la superficie. */
let luz = 1;

/** Un murciélago en la superficie, en una llanura de tierra. */
function murcielago(x: number, y: number): Actor {
	return actorEn('giant_bat', x, y, 0);
}

function techar(x: number, y: number): void {
	tile(x, y, 0).terreno = EntidadFactory.obtenerDefinicion('wooden_floor');
}

beforeEach(() => {
	RNG.setSemilla('horario');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	luz = 1;
	usarLuzNatural((z) => (z > 0 ? 0 : luz));
	excavarArea(0, 0, 44, 20, 0);
});

afterAll(() => {
	usarLuzNatural(null);
});

describe('estaEnSuHorario (IAN-1)', () => {

	test('un murciélago | de noche sí, de día no; bajo tierra, siempre', () => {
		const actor = murcielago(5, 5);
		expect(estaEnSuHorario(actor)).toBe(false);

		luz = 0.1;
		expect(estaEnSuHorario(actor)).toBe(true);

		luz = 1;
		excavarArea(0, 0, 5, 5, 1);
		expect(estaEnSuHorario(actorEn('giant_bat', 2, 2, 1))).toBe(true);
	});

	test('sin horario | siempre', () => {
		expect(estaEnSuHorario(actorEn('wolf', 5, 5, 0))).toBe(true);
	});

});

describe('refugiarse (IAN-2)', () => {

	test('de día | va al tile techado más cercano y se queda quieto', () => {
		techar(12, 5);
		techar(20, 5);
		const actor = murcielago(5, 5);

		for (let i = 0; i < 7; i++) turno(actor);
		expect(dondeEsta(actor)).toEqual({ x: 12, y: 5 });
		expect(estaEscondido(actor)).toBe(true);

		for (let i = 0; i < 10; i++) expect(turno(actor)).toBe(true);
		expect(dondeEsta(actor)).toEqual({ x: 12, y: 5 });
	});

	test('de noche | sale a deambular', () => {
		techar(12, 5);
		const actor = murcielago(12, 5);
		luz = 0;
		expect(estaEscondido(actor)).toBe(false);

		const lugares = new Set<string>();
		for (let i = 0; i < 30; i++) {
			turno(actor);
			lugares.add(JSON.stringify(dondeEsta(actor)));
		}

		expect(lugares.size).toBeGreaterThan(3);
	});

	test('con el refugio más cercano ocupado | va a otro', () => {
		techar(8, 5);
		techar(12, 5);
		actorEn('giant_rat', 8, 5, 0);
		const actor = murcielago(5, 5);

		for (let i = 0; i < 10; i++) turno(actor);

		expect(dondeEsta(actor)).toEqual({ x: 12, y: 5 });
	});

	test(`sin refugio a ${ RADIO_DE_REFUGIO } tiles | se queda quieto, sin estar escondido`, () => {
		techar(5 + RADIO_DE_REFUGIO + 1, 5);
		const actor = murcielago(5, 5);
		const buscados = jest.spyOn(Mapa, 'obtenerTile');

		turno(actor);
		const primero = buscados.mock.calls.length;
		buscados.mockClear();
		turno(actor);

		expect(dondeEsta(actor)).toEqual({ x: 5, y: 5 });
		expect(estaEscondido(actor)).toBe(false);
		// No vuelve a recorrer los alrededores en cada turno.
		expect(buscados.mock.calls.length).toBeLessThan(primero / 10);
		buscados.mockRestore();
	});

	test('si ve a un enemigo | pelea igual', () => {
		techar(12, 5);
		const actor = murcielago(12, 5);
		const goblin = actorEn('goblin', 13, 5, 0);
		expect(sonEnemigos(actor, goblin)).toBe(true);

		turno(actor);

		expect(actor.aiComp.estadoActual).toBe('combat');
	});

});

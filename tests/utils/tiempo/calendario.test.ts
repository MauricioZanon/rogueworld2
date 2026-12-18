import { DIAS_POR_ESTACION, fechaDelJuego, momentoDelDia, textoDeLaFecha } from '../../../src/utils/tiempo/calendario';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';

/** El calendario y las estaciones (spec `specs/archivo/31-clima-y-temperatura.md`, punto 1). */

const HORA = 3_600_000;
const DIA = 24 * HORA;

beforeEach(() => {
	Tiempo.reiniciar();
});

describe('la fecha del juego (CAL-1, CAL-2)', () => {

	test('al empezar | es primavera, día 15, año 1', () => {
		expect(fechaDelJuego()).toEqual({ año: 1, estacion: 'primavera', dia: 15 });
	});

	test('a las 12 h de juego | es medianoche: el día 16', () => {
		expect(fechaDelJuego(12 * HORA - 1)).toEqual({ año: 1, estacion: 'primavera', dia: 15 });
		expect(fechaDelJuego(12 * HORA)).toEqual({ año: 1, estacion: 'primavera', dia: 16 });
	});

	test('a los 16 días | es el primer día del verano', () => {
		expect(fechaDelJuego(16 * DIA)).toEqual({ año: 1, estacion: 'verano', dia: 1 });
	});

	test('el reloj | da la fecha del momento', () => {
		Tiempo.avanzar(16 * DIA);
		expect(fechaDelJuego().estacion).toBe('verano');
	});

	test('después del invierno | vuelve la primavera del año 2', () => {
		const finDelInvierno = (16 + (3 * DIAS_POR_ESTACION) - 1) * DIA;
		expect(fechaDelJuego(finDelInvierno)).toEqual({ año: 1, estacion: 'invierno', dia: 30 });
		expect(fechaDelJuego(finDelInvierno + DIA)).toEqual({ año: 2, estacion: 'primavera', dia: 1 });
	});

});

describe('el texto de la fecha (CAL-3)', () => {

	test('el primer año | sin el año', () => {
		expect(textoDeLaFecha({ año: 1, estacion: 'primavera', dia: 15 })).toBe('Spring, day 15');
	});

	test('desde el segundo año | con el año', () => {
		expect(textoDeLaFecha({ año: 2, estacion: 'invierno', dia: 3 })).toBe('Winter, day 3, year 2');
	});

});

describe('el momento del día (sidebar)', () => {

	test('cada tramo | noche, amanecer, mañana, tarde y atardecer, como la luz natural', () => {
		expect(momentoDelDia(0)).toBe('Night');
		expect(momentoDelDia(4.99)).toBe('Night');
		expect(momentoDelDia(5)).toBe('Dawn');
		expect(momentoDelDia(8)).toBe('Morning');
		expect(momentoDelDia(12)).toBe('Afternoon');
		expect(momentoDelDia(18)).toBe('Dusk');
		expect(momentoDelDia(21)).toBe('Night');
		expect(momentoDelDia(23.99)).toBe('Night');
	});

	test('el reloj | al empezar es la tarde; nueve horas después, de noche', () => {
		expect(momentoDelDia()).toBe('Afternoon');

		Tiempo.avanzar(9 * HORA);

		expect(momentoDelDia()).toBe('Night');
	});

});

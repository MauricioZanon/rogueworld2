import Actor from '../../src/entidades/Actor';
import { dejarConVida, estaFracturada, estadoDeParte, resistenciaDeParte } from '../../src/entidades/cuerpo';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { regenerar } from '../../src/entidades/regeneracion';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';

/** Cuánto tardan en curarse las heridas (punto 4 de `specs/archivo/65-balance-de-supervivencia.md`): despierto 16 horas y durmiendo 8. */

const PASO = 10 * 60_000;
const PASOS_POR_DIA = 24 * 6;
const PASOS_DESPIERTO = 16 * 6;
const PIERNA = 'left_leg';

let jugador: Actor;

/** Pasan los días hasta que se cumple la condición (o se muere), y devuelve cuántos: con `cuidado`, lo que hace cada mañana. */
function diasHasta(listo: () => boolean, cuidado: () => void = () => undefined, tope = 30): number {
	let pasos = 0;
	while (!listo() && jugador.statsComp.salud.actual > 0 && pasos < tope * PASOS_POR_DIA) {
		const hora = pasos % PASOS_POR_DIA;
		if (hora === 0) cuidado();
		// Con algo que le saca vida no puede dormir.
		const duerme = hora >= PASOS_DESPIERTO && !Efectos.tiene(jugador, 'septic');
		jugador.actividad = duerme ? { id: 'dormir', transcurrido: 0 } : undefined;
		Efectos.avanzar(jugador, PASO);
		if (jugador.statsComp.salud.actual > 0) regenerar(jugador, PASO);
		pasos++;
	}
	return pasos / PASOS_POR_DIA;
}

function lastimar(fraccion: number): void {
	jugador.partes = { [PIERNA]: resistenciaDeParte(jugador, PIERNA) * fraccion };
}

const sana = () => !jugador.partes?.[PIERNA];
const vendarse = () => Efectos.aplicar(jugador, 'tended', { parte: PIERNA });

beforeEach(() => {
	RNG.setSemilla('curacion');
	Mapa.reiniciar();
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player') as Actor;
});

describe('una parte malherida (BSH-1)', () => {

	test.each([0.75, 0.99])('con el %d de daño, sin tratar | tarda de 4 a 6 días en sanar', (fraccion) => {
		lastimar(fraccion);
		expect(estadoDeParte(jugador, PIERNA)).toBe('malherida');

		const dias = diasHasta(sana);

		expect(dias).toBeGreaterThanOrEqual(4);
		expect(dias).toBeLessThanOrEqual(6);
	});

	test('vendada cada mañana | tarda un tercio menos', () => {
		lastimar(0.99);
		const sinTratar = diasHasta(sana);

		lastimar(0.99);
		const tratada = diasHasta(sana, vendarse);

		expect(tratada / sinTratar).toBeCloseTo(2 / 3, 1);
		expect(tratada).toBeGreaterThan(3);
	});

});

describe('una fractura (BSH-1)', () => {

	beforeEach(() => {
		lastimar(0.99);
		Efectos.aplicar(jugador, 'fractured', { parte: PIERNA });
	});

	test('entablillada | tarda de 10 a 14 días en sanar', () => {
		Efectos.convertir(jugador, 'fractured', 'splinted', { parte: PIERNA });

		const dias = diasHasta(() => sana() && Efectos.activos(jugador).length === 0);

		expect(dias).toBeGreaterThanOrEqual(10);
		expect(dias).toBeLessThanOrEqual(14);
		expect(estadoDeParte(jugador, PIERNA)).toBe('sana');
	});

	test('sin entablillar | no sana nunca, aunque se vende', () => {
		expect(diasHasta(sana, vendarse)).toBe(30);
		expect(estaFracturada(jugador, PIERNA)).toBe(true);
	});

});

describe('una herida sin limpiar (BSH-1)', () => {

	const vida = () => jugador.statsComp.salud.actual / Stats.valor(jugador, 'saludMaxima');

	beforeEach(() => {
		dejarConVida(jugador, 1);
		Efectos.aplicar(jugador, 'wounded', { parte: PIERNA });
	});

	test('sin tratar | al día y medio es una infección, y a los 2 días lo pone en peligro de muerte', () => {
		let pasaron = 0;
		diasHasta(() => pasaron++ >= 1.5 * PASOS_POR_DIA);
		expect(Efectos.tiene(jugador, 'infected')).toBe(true);
		expect(vida()).toBe(1);

		const mas = diasHasta(() => vida() < 0.35);
		expect(1.5 + mas).toBeGreaterThan(1.7);
		expect(1.5 + mas).toBeLessThanOrEqual(2.1);

		// Y no se detiene: en menos de un día más lo mata.
		expect(diasHasta(() => jugador.statsComp.salud.actual <= 1)).toBeLessThan(1);
	});

	test('limpia con milenrama el primer día | no le hace nada', () => {
		diasHasta(() => false, () => { Efectos.quitar(jugador, 'wounded'); }, 5);

		expect(vida()).toBe(1);
		expect(Efectos.activos(jugador)).toEqual([]);
	});

});

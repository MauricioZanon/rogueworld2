import Actor from '../../../src/entidades/Actor';
import { monedasDe } from '../../../src/entidades/comercio';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { itemEn } from '../../../src/entidades/equipo';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import { cambiarLealtad } from '../../../src/entidades/seguidores';
import { cobrarYComer } from '../../../src/entidades/sustento';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../../luzDePrueba';
import { turno } from '../AI-states/mapaDePrueba';
import { conMonedas, mundoConJugador, seguidorEn } from './grupoDePrueba';

conTodoIluminado();

/** El sueldo, la comida, la lealtad y el equipo (punto 4 de `specs/archivo/66-seguidores.md`). */

const DIA = 24 * 3_600_000;
let jugador: Actor;

const vaciar = (actor: Actor): void => {
	actor.inventarioComp.items = [];
};
const darPan = (actor: Actor, cuantos: number): void => {
	for (let i = 0; i < cuantos; i++) agregarAlInventario(actor, EntidadFactory.crearItem('bread'));
};
const pasarDias = (actor: Actor, dias = 1): void => {
	for (let i = 0; i < dias; i++) {
		Tiempo.avanzar(DIA);
		cobrarYComer(actor);
	}
};

beforeEach(() => {
	jugador = mundoConJugador();
	vaciar(jugador);
});

it('sin las monedas del sueldo la lealtad baja 20, y a la tercera mañana se va (SEL-1, SEL-4)', () => {
	conMonedas(jugador, 5);
	const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
	vaciar(mercenario);
	darPan(mercenario, 6);
	const seFue = jest.fn();
	Eventos.suscribir('seguidorSeFue', seFue);
	pasarDias(mercenario);
	expect(mercenario.seguidor.lealtad).toBe(30);
	expect(monedasDe(jugador)).toBe(5);
	pasarDias(mercenario);
	expect(mercenario.seguidor.lealtad).toBe(10);
	pasarDias(mercenario);
	expect(mercenario.seguidor).toBeUndefined();
	expect(seFue).toHaveBeenCalledWith({ actor: mercenario, jefe: jugador, motivo: 'lealtad' });
	expect(itemEn(mercenario, 'manoPrincipal')).toBeDefined();
});

it('con pan en la mochila del jugador, el escudero cobra, come y la lealtad sube 1 (SEL-2, SEL-3)', () => {
	conMonedas(jugador, 100);
	const escudero = seguidorEn(jugador, 'squire', 6, 5);
	vaciar(escudero);
	darPan(jugador, 3);
	const { lealtad } = escudero.seguidor;
	pasarDias(escudero);
	expect(escudero.seguidor.lealtad).toBe(lealtad + 1);
	expect(monedasDe(jugador)).toBe(96);
	expect(jugador.inventarioComp.items.filter(({ id }) => id === 'bread')).toHaveLength(1);
});

it('sin comida la lealtad baja 10 y queda con hambre hasta que come', () => {
	const cautivo = seguidorEn(jugador, 'captive', 6, 5);
	vaciar(cautivo);
	pasarDias(cautivo);
	expect(cautivo.seguidor.lealtad).toBe(60);
	expect(Efectos.tiene(cautivo, 'hungry')).toBe(true);
	darPan(cautivo, 2);
	pasarDias(cautivo);
	expect(Efectos.tiene(cautivo, 'hungry')).toBe(false);
});

it('el sabueso come carne cruda y practica animal_handling', () => {
	const sabueso = seguidorEn(jugador, 'hound', 6, 5);
	agregarAlInventario(jugador, EntidadFactory.crearItem('chunk_of_raw_meat', 6));
	const antes = jugador.skills.animal_handling;
	pasarDias(sabueso);
	expect(sabueso.seguidor.lealtad).toBe(61);
	expect(jugador.skills.animal_handling).toBeGreaterThan(antes);
	expect(jugador.inventarioComp.items.find(({ id }) => id === 'chunk_of_raw_meat').cantidad).toBe(1);
});

it('los días en que durmió lejos se cobran al volver, y el hambre pesa una sola vez (SEM-5)', () => {
	conMonedas(jugador, 100);
	const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
	vaciar(mercenario);
	Tiempo.avanzar(3 * DIA);
	expect(monedasDe(jugador)).toBe(100);
	cobrarYComer(mercenario, { ausente: true });
	expect(monedasDe(jugador)).toBe(70);
	expect(mercenario.seguidor.lealtad).toBe(40);
});

it('el día en que se une ya está pago', () => {
	conMonedas(jugador, 100);
	const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
	cobrarYComer(mercenario);
	expect(monedasDe(jugador)).toBe(100);
});

describe('se equipa solo (SEL-6)', () => {
	it('el escudero se pone la cota de malla que le dan', () => {
		const escudero = seguidorEn(jugador, 'squire', 6, 5);
		agregarAlInventario(escudero, EntidadFactory.crearItem('chain_mail'));
		turno(escudero);
		expect(itemEn(escudero, 'torso').id).toBe('chain_mail');
	});

	it('se queda con el arma mejor y no cambia dos veces', () => {
		const escudero = seguidorEn(jugador, 'squire', 6, 5);
		agregarAlInventario(escudero, EntidadFactory.crearItem('short_sword'));
		turno(escudero);
		expect(itemEn(escudero, 'manoPrincipal').id).toBe('short_sword');
		turno(escudero);
		expect(itemEn(escudero, 'manoPrincipal').id).toBe('short_sword');
	});

	it('un animal no usa equipo', () => {
		const sabueso = seguidorEn(jugador, 'hound', 6, 5);
		agregarAlInventario(sabueso, EntidadFactory.crearItem('chain_mail'));
		turno(sabueso);
		expect(itemEn(sabueso, 'torso')).toBeUndefined();
	});
});

it('la lealtad no pasa de 100', () => {
	const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
	cambiarLealtad(mercenario, 500);
	expect(mercenario.seguidor.lealtad).toBe(100);
});

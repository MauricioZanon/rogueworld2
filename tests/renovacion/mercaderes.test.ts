import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { mercanciasDe, monedasDe } from '../../src/entidades/comercio';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { DIAS_PARA_DESCARTAR, DIAS_PARA_REPONER, mercanciaDeLosDatos, prepararReposicion, reponer } from '../../src/entidades/reposicion';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { actorEn, excavarArea } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Los mercaderes reponen (spec `specs/archivo/53-renovacion-del-mundo.md`, punto 3). */

const DIA = 24 * 3_600_000;
/** Las monedas de su nivel que le da la fábrica. */
const MONEDAS = 100;

let jugador: Actor;
let mercader: Actor;

function cuantos(actor: Actor, id: string): number {
	return actor.inventarioComp.items.filter((item) => item.id === id).reduce((total, item) => total + item.cantidad, 0);
}

beforeEach(() => {
	RNG.setSemilla('reponer');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	excavarArea(0, 0, 20, 10);
	jugador = actorEn('player', 5, 5);
	mercader = actorEn('merchant', 6, 5);
	EventManager.quitar(mercader);
	agregarAlInventario(mercader, EntidadFactory.crearItem('coin', MONEDAS));
	prepararReposicion(mercader, MONEDAS);
	agregarAlInventario(jugador, EntidadFactory.crearItem('coin', 500));
});

afterAll(() => Tiempo.reiniciar());

describe('lo que repone (RNM-1)', () => {

	test('la fábrica | anota lo de sus datos y las monedas de su nivel, y la fecha', () => {
		expect(mercader.mercanciaInicial).toEqual(mercanciaDeLosDatos(mercader, MONEDAS));
		expect(mercader.mercanciaInicial.bread).toBe(3);
		expect(mercader.mercanciaInicial.coin).toBe(MONEDAS);
		expect(mercader.repuestoEn).toBe(0);
	});

	test('el mercader de la aldea | no repone lo del botín', () => {
		agregarAlInventario(mercader, EntidadFactory.crearItem('short_sword'));

		expect(mercader.mercanciaInicial.short_sword).toBeUndefined();
	});

	test('guardar y cargar | conserva repuestoEn, mercanciaInicial y lo comprado', () => {
		const cueros = agregarAlInventario(jugador, EntidadFactory.crearItem('hide', 20));
		Tiempo.avanzar(DIA);
		Acciones.vender(jugador, mercader, cueros);

		const cargado = deserializar(JSON.parse(JSON.stringify(serializar(mercader))));

		expect(cargado.repuestoEn).toBe(0);
		expect(cargado.mercanciaInicial).toEqual(mercader.mercanciaInicial);
		expect(cargado.inventarioComp.items.find((item) => item.id === 'hide').compradoEn).toBe(DIA);
	});

});

describe('reponer (RNM-2)', () => {

	test('comprarle todo el pan y volver a los 7 días | tiene el pan de nuevo', () => {
		mercanciasDe(mercader).filter((item) => item.id === 'bread').forEach((pan) => Acciones.comprar(jugador, mercader, pan));
		expect(cuantos(mercader, 'bread')).toBe(0);

		Tiempo.avanzar(DIAS_PARA_REPONER * DIA);

		expect(reponer(mercader)).toBe(true);
		expect(cuantos(mercader, 'bread')).toBe(3);
		expect(mercader.repuestoEn).toBe(DIAS_PARA_REPONER * DIA);
	});

	test('antes de los 7 días | no repone', () => {
		mercanciasDe(mercader).filter((item) => item.id === 'bread').forEach((pan) => Acciones.comprar(jugador, mercader, pan));

		Tiempo.avanzar((DIAS_PARA_REPONER * DIA) - 60_000);

		expect(reponer(mercader)).toBe(false);
		expect(cuantos(mercader, 'bread')).toBe(0);
	});

	test('lo que todavía tiene | no se duplica', () => {
		const antes = cuantos(mercader, 'torch');
		Tiempo.avanzar(DIAS_PARA_REPONER * DIA);

		reponer(mercader);

		expect(cuantos(mercader, 'torch')).toBe(antes);
		expect(cuantos(mercader, 'arrow')).toBe(30);
	});

	test('venderle 20 cueros y volver a los 15 días | ya no los tiene', () => {
		const cueros = agregarAlInventario(jugador, EntidadFactory.crearItem('hide', 20));
		Acciones.vender(jugador, mercader, cueros);
		expect(cuantos(mercader, 'hide')).toBe(20);

		Tiempo.avanzar((DIAS_PARA_DESCARTAR + 1) * DIA);
		reponer(mercader);

		expect(cuantos(mercader, 'hide')).toBe(0);
	});

	test('lo vendido hace menos de 14 días | sigue ahí después de reponer', () => {
		Tiempo.avanzar(3 * DIA);
		const cueros = agregarAlInventario(jugador, EntidadFactory.crearItem('hide', 5));
		Acciones.vender(jugador, mercader, cueros);

		Tiempo.avanzar(DIAS_PARA_REPONER * DIA);
		reponer(mercader);

		expect(cuantos(mercader, 'hide')).toBe(5);
	});

	test('pan que le vendió el jugador | no cuenta como el de sus datos ni se junta con él', () => {
		mercanciasDe(mercader).filter((item) => item.id === 'bread').forEach((pan) => Acciones.comprar(jugador, mercader, pan));
		const pan = agregarAlInventario(jugador, EntidadFactory.crearItem('bread'));
		Acciones.vender(jugador, mercader, pan);

		Tiempo.avanzar(DIAS_PARA_REPONER * DIA);
		reponer(mercader);

		// El que le vendieron se pudrió y se descartó; el de sus datos volvió.
		expect(mercader.inventarioComp.items.filter((item) => item.id === 'bread' && item.compradoEn === undefined)).toHaveLength(3);
	});

	test('lo que compra el jugador | ya no está marcado como comprado por el mercader', () => {
		const cueros = agregarAlInventario(jugador, EntidadFactory.crearItem('hide', 4));
		Acciones.vender(jugador, mercader, cueros);
		const delMercader = mercanciasDe(mercader).find((item) => item.id === 'hide');

		Acciones.comprar(jugador, mercader, delMercader, 2);

		expect(jugador.inventarioComp.items.find((item) => item.id === 'hide').compradoEn).toBeUndefined();
	});

	test('con menos monedas que las de su nivel | sube hasta ellas', () => {
		const cueros = agregarAlInventario(jugador, EntidadFactory.crearItem('hide', 10));
		Acciones.vender(jugador, mercader, cueros);
		expect(monedasDe(mercader)).toBeLessThan(MONEDAS);

		Tiempo.avanzar(DIAS_PARA_REPONER * DIA);
		reponer(mercader);

		expect(monedasDe(mercader)).toBe(MONEDAS);
	});

	test('con más monedas que las de su nivel | se las queda', () => {
		const pan = mercanciasDe(mercader).find((item) => item.id === 'bread');
		Acciones.comprar(jugador, mercader, pan);
		const monedas = monedasDe(mercader);

		Tiempo.avanzar(DIAS_PARA_REPONER * DIA);
		reponer(mercader);

		expect(monedasDe(mercader)).toBe(monedas);
	});

	test('al reponer | emite reponer', () => {
		const avisos: unknown[] = [];
		Eventos.suscribir('reponer', ({ mercader: quien }) => avisos.push(quien));
		Tiempo.avanzar(DIAS_PARA_REPONER * DIA);

		reponer(mercader);

		expect(avisos).toEqual([mercader]);
	});

	test('uno sin preparar (de una partida de antes) | se prepara con las monedas que tiene, sin reponer', () => {
		mercader.repuestoEn = undefined;
		mercader.mercanciaInicial = undefined;
		Tiempo.avanzar(30 * DIA);

		expect(reponer(mercader)).toBe(false);
		expect(mercader.repuestoEn).toBe(30 * DIA);
		expect(mercader.mercanciaInicial.coin).toBe(MONEDAS);
	});

	test('quien no comercia | no repone', () => {
		const aldeano = actorEn('villager', 7, 5);

		expect(reponer(aldeano)).toBe(false);
		expect(aldeano.repuestoEn).toBeUndefined();
	});

});

import Acciones from '../../src/entidades/acciones/Acciones';
import { motivoParaNoAtacar } from '../../src/entidades/acciones/motivoParaNoAtacar';
import { amenazasALaVista } from '../../src/entidades/AI-states/percepcion';
import type Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import {
	confianzaDe, distanciaDeHuidaAnte, GANADO_QUE_SIGUE, motivoParaNoDarleDeComer, motivoParaNoLlevarlo, volverAVerlo
} from '../../src/entidades/domar';
import { jefeDe, seguidoresDe } from '../../src/entidades/registroDeSeguidores';
import { ordenar } from '../../src/entidades/seguidores';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { distanciaEntre } from '../../src/mapa/Posicion';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { yaLoDescubrio } from '../sigiloDePrueba';
import { animalEn, campo, cuantos, darle, dejar, DIA, HORA, mansoEn, soltarElTiempo, tile } from './corralDePrueba';

/** La confianza y el ganado que sigue (spec `specs/archivo/68-domar-y-criar.md`, punto 1). */

let jugador: Actor;

beforeAll(() => Definiciones.recargar());
beforeEach(() => {
	jugador = campo();
});
afterEach(soltarElTiempo);

function confiar(animal: Actor, valor: number): void {
	animal.confianza = { de: jugador.idInstancia, valor, vistoEn: Tiempo.obtenerTranscurrido() };
}

function turno(actor: Actor): boolean {
	return actor.aiComp.estados[actor.aiComp.estadoActual].actuar(actor);
}

describe('la comida (DOM-3, DOM-4)', () => {

	test('cuatro comidas del suelo y cinco de la mano, cada 8 horas, amansan a una cabra', () => {
		const amansados = jest.fn();
		Eventos.suscribir('amansado', amansados);
		const cabra = animalEn('goat', 13, 12);
		for (let i = 0; i < 4; i++) {
			dejar(13, 13, 'turnip');
			expect(Acciones.comerDelSuelo(cabra, tile(13, 13), jugador)).toBe(true);
			Tiempo.avanzar(8 * HORA);
		}
		expect(confianzaDe(cabra, jugador)).toBe(30);
		darle(jugador, 'turnip', 5);
		for (let i = 0; i < 5; i++) {
			expect(jefeDe(cabra)).toBeUndefined();
			expect(motivoParaNoDarleDeComer(jugador, cabra)).toBeUndefined();
			expect(Acciones.alimentar(jugador, cabra)).toBe(true);
			Tiempo.avanzar(8 * HORA);
		}
		expect(jefeDe(cabra)).toBe(jugador);
		expect(cabra.seguidor.orden).toBe('esperar');
		expect(amansados).toHaveBeenCalledTimes(1);
		expect(cuantos(jugador.inventarioComp, 'turnip')).toBe(0);
		// No ocupa el cupo de los que lo acompañan.
		expect(seguidoresDe(jugador)).toEqual([]);
	});

	test('todo junto suma una sola vez', () => {
		const cabra = animalEn('goat', 13, 12);
		dejar(13, 13, 'turnip', 9);
		for (let i = 0; i < 9; i++) Acciones.comerDelSuelo(cabra, tile(13, 13), jugador);
		expect(confianzaDe(cabra, jugador)).toBe(7.5);

		confiar(cabra, 50);
		darle(jugador, 'turnip', 5);
		expect(Acciones.alimentar(jugador, cabra)).toBe(true);
		expect(Acciones.alimentar(jugador, cabra)).toBe(false);
		expect(confianzaDe(cabra, jugador)).toBe(65);
		expect(cuantos(jugador.inventarioComp, 'turnip')).toBe(4);
	});

	test('sin confianza no come de la mano, y solo come lo que le gusta', () => {
		const cabra = animalEn('goat', 13, 12);
		darle(jugador, 'turnip');
		expect(motivoParaNoDarleDeComer(jugador, cabra)).toMatch(/won't eat from your hand yet/);
		confiar(cabra, 40);
		jugador.inventarioComp.items.length = 0;
		darle(jugador, 'chunk_of_raw_meat');
		expect(motivoParaNoDarleDeComer(jugador, cabra)).toBe('You have nothing the goat likes.');
	});

	test('pierde 5 por cada día sin verlo, y deja de perder al verlo', () => {
		const cabra = animalEn('goat', 13, 12);
		confiar(cabra, 50);
		Tiempo.avanzar(3 * DIA);
		expect(confianzaDe(cabra, jugador)).toBe(35);
		volverAVerlo(cabra, jugador);
		expect(confianzaDe(cabra, jugador)).toBe(35);
		Tiempo.avanzar(20 * DIA);
		expect(confianzaDe(cabra, jugador)).toBe(0);
	});

	test('un golpe del jugador se la quita toda', () => {
		const cabra = animalEn('goat', 13, 12);
		confiar(cabra, 90);
		Acciones.atacar(jugador, tile(13, 12));
		expect(confianzaDe(cabra, jugador)).toBe(0);
	});

	test('un animal tranquilo va a comer lo que le dejaron a 6 tiles; no se acerca con el jugador al lado', () => {
		const cabra = animalEn('goat', 2, 2);
		dejar(7, 2, 'turnip');
		for (let i = 0; i < 30 && cuantos(tile(7, 2), 'turnip'); i++) turno(cabra);
		expect(cuantos(tile(7, 2), 'turnip')).toBe(0);
		expect(confianzaDe(cabra, jugador)).toBe(7.5);

		Tiempo.avanzar(8 * HORA);
		const otra = animalEn('goat', 18, 12);
		dejar(13, 12, 'turnip');
		yaLoDescubrio(otra);
		for (let i = 0; i < 15; i++) turno(otra);
		expect(cuantos(tile(13, 12), 'turnip')).toBe(1);
	});

	test('guardar y cargar conserva la confianza y lo del corral', () => {
		const cabra = mansoEn(jugador, 'goat', 13, 12);
		Object.assign(cabra.corral, { listo: 2, sinComer: 3, racion: 0.5, cria: 7 });
		cabra.nacioEn = 1234;
		const otra = deserializar(JSON.parse(JSON.stringify(serializar(cabra)))) as Actor;
		expect(otra.confianza).toEqual(cabra.confianza);
		expect(otra.corral).toEqual(cabra.corral);
		expect(otra.nacioEn).toBe(1234);
		expect(otra.aiComp.idle).toBe('ganado');
	});
});

describe('huir (DOM-5, DOM-7)', () => {

	test('con 50 de confianza deja acercarse a la mitad; de un lobo huye igual', () => {
		const cabra = animalEn('goat', 20, 20);
		const lobo = animalEn('wolf', 2, 2);
		const antes = distanciaDeHuidaAnte(cabra, jugador);
		expect(antes).toBe(5);
		confiar(cabra, 50);
		expect(distanciaDeHuidaAnte(cabra, jugador)).toBe(antes / 2);
		expect(distanciaDeHuidaAnte(cabra, lobo)).toBe(antes);
		confiar(cabra, 100);
		expect(distanciaDeHuidaAnte(cabra, jugador)).toBe(0);
	});

	test('manso, no le huye a su dueño y sí a un lobo que se acerca; después vuelve', () => {
		const cabra = mansoEn(jugador, 'goat', 13, 12);
		yaLoDescubrio(cabra);
		expect(amenazasALaVista(cabra)).toEqual([]);
		const lobo = animalEn('wolf', 17, 12);
		expect(amenazasALaVista(cabra)).toEqual([lobo]);
		for (let i = 0; i < 4; i++) turno(cabra);
		expect(cabra.aiComp.estadoActual).toBe('flee');
		expect(distanciaEntre(cabra.posicion, lobo.posicion)).toBeGreaterThan(4);
		tile(17, 12).actor = null;
		EventManager.quitar(lobo);
		for (let i = 0; i < 60; i++) turno(cabra);
		expect(cabra.aiComp.estadoActual).toBe('idle');
		expect(distanciaEntre(cabra.posicion, tile(13, 12).posicion)).toBeLessThanOrEqual(3);
	});
});

describe('llevarlo (DOM-7)', () => {

	test('con tres ovejas siguiendo, a la cuarta no se la puede llevar', () => {
		const ovejas = [[11, 11], [12, 11], [13, 11], [13, 12]].map(([x, y]) => mansoEn(jugador, 'sheep', x, y));
		ovejas.slice(0, GANADO_QUE_SIGUE).forEach((oveja) => {
			expect(motivoParaNoLlevarlo(jugador, oveja)).toBeUndefined();
			ordenar(oveja, 'seguir');
		});
		expect(motivoParaNoLlevarlo(jugador, ovejas[3])).toBe('You can\'t lead more than 3 animals at once.');
	});

	test('la que sigue va detrás del jugador; la que espera, no', () => {
		const sigue = mansoEn(jugador, 'sheep', 11, 11);
		const espera = mansoEn(jugador, 'sheep', 11, 13);
		ordenar(sigue, 'seguir');
		tile(12, 12).actor = null;
		tile(22, 12).actor = jugador;
		calcularFOV(jugador);
		for (let i = 0; i < 20; i++) {
			turno(sigue);
			turno(espera);
		}
		expect(distanciaEntre(sigue.posicion, jugador.posicion)).toBeLessThanOrEqual(3);
		expect(distanciaEntre(espera.posicion, tile(11, 13).posicion)).toBeLessThanOrEqual(3);
	});
});

describe('pegarle y comprarlo (DOM-6, DOM-8)', () => {

	test('se puede atacar a uno propio: deja de ser suyo y espanta a los que están a 6 tiles', () => {
		const victima = mansoEn(jugador, 'sheep', 13, 12);
		const cerca = mansoEn(jugador, 'sheep', 16, 12);
		const lejos = mansoEn(jugador, 'sheep', 22, 22);
		expect(motivoParaNoAtacar(jugador, victima)).toBeUndefined();
		Acciones.atacar(jugador, tile(13, 12));
		expect(jefeDe(victima)).toBeUndefined();
		expect(confianzaDe(cerca, jugador)).toBe(70);
		expect(confianzaDe(lejos, jugador)).toBe(100);
		// Hasta que vuelva a confiar, no se deja manejar.
		tile(16, 12).actor = null;
		tile(11, 12).actor = cerca;
		expect(motivoParaNoLlevarlo(jugador, cerca)).toMatch(/scared of you/);
	});

	test('faenarlo deja el cadáver y no espanta a los demás', () => {
		const oveja = mansoEn(jugador, 'sheep', 13, 12);
		const otra = mansoEn(jugador, 'sheep', 13, 13);
		expect(Acciones.faenar(jugador, oveja)).toBe(true);
		expect(tile(13, 12).actor).toBeFalsy();
		expect(cuantos(tile(13, 12), 'sheep_corpse')).toBe(1);
		expect(confianzaDe(otra, jugador)).toBe(100);
	});

	test('solo se amansan la cabra, la oveja y la gallina (DOM-2)', () => {
		expect(Definiciones.todas().filter(({ domable }) => domable).map(({ id }) => id).sort()).toEqual(['goat', 'hen', 'sheep']);
	});

	test('comprado, ya es manso', () => {
		const mercader = animalEn('merchant', 13, 12);
		darle(jugador, 'coin', 50);
		expect(Acciones.comprarGanado(jugador, mercader, 'goat')).toBe(true);
		expect(cuantos(jugador.inventarioComp, 'coin')).toBe(5);
		const cabra = EventManager.obtenerCola().find(({ id }) => id === 'goat');
		expect(jefeDe(cabra)).toBe(jugador);
		expect(confianzaDe(cabra, jugador)).toBe(100);
		expect(Acciones.comprarGanado(jugador, mercader, 'goat')).toBe(false);
	});
});

import { yaLoDescubrio } from '../../sigiloDePrueba';
import Actor from '../../../src/entidades/Actor';
import { CHANCE_DE_DAR_UN_PASO } from '../../../src/entidades/AI-states/DeambularAI';
import { amenazasALaVista } from '../../../src/entidades/AI-states/percepcion';
import Mapa from '../../../src/mapa/Mapa';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { conTodoIluminado } from '../../luzDePrueba';
import { actorEn, distancia, dondeEsta, excavarArea, turno } from './mapaDePrueba';

conTodoIluminado();

/** La IA de los animales (spec `specs/archivo/fauna-y-caza.md`, punto 4). Una sala de 21 × 11 en `z = 1`. */

function escuchar<T extends keyof EventosDeJuego>(evento: T): EventosDeJuego[T][] {
	const recibidos: EventosDeJuego[T][] = [];
	Eventos.suscribir(evento, (datos) => recibidos.push(datos));
	return recibidos;
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('fauna');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 20, 10);
});

function jugadorEn(x: number, y: number): Actor {
	jugador = actorEn('jugador', x, y);
	calcularFOV(jugador);
	return jugador;
}

describe('las amenazas (FAI-1)', () => {

	test('un ciervo | el jugador cerca es una amenaza; lejos, no', () => {
		jugadorEn(2, 5);
		const cerca = yaLoDescubrio(actorEn('ciervo', 7, 5));
		const lejos = yaLoDescubrio(actorEn('ciervo', 12, 5));

		expect(amenazasALaVista(cerca)).toEqual([jugador]);
		expect(amenazasALaVista(lejos)).toEqual([]);
	});

	test('un ciervo | un lobo cerca lo asusta; otro ciervo, no', () => {
		const ciervo = actorEn('ciervo', 10, 5);
		const lobo = actorEn('lobo', 14, 5);
		actorEn('ciervo', 11, 5);

		expect(amenazasALaVista(ciervo)).toEqual([lobo]);
	});

	test('un jabalí | sin distancia de huida, solo sus enemigos (ninguno)', () => {
		jugadorEn(2, 5);
		const jabali = actorEn('jabali', 4, 5);

		expect(amenazasALaVista(jabali)).toEqual([]);
	});

});

describe('deambular (FAI-2)', () => {

	test('un ciervo que ve al jugador a 5 tiles | huye y se aleja', () => {
		jugadorEn(2, 5);
		const ciervo = yaLoDescubrio(actorEn('ciervo', 7, 5));

		turno(ciervo);

		expect(ciervo.aiComp.estadoActual).toBe('flee');
		expect(distancia(ciervo, jugador)).toBe(6);
	});

	test('un ciervo que ve al jugador a 8 tiles | sigue deambulando', () => {
		jugadorEn(2, 5);
		const ciervo = yaLoDescubrio(actorEn('ciervo', 10, 5));

		turno(ciervo);

		expect(ciervo.aiComp.estadoActual).toBe('idle');
	});

	test('solo | da un paso uno de cada tres turnos, más o menos', () => {
		const ciervo = actorEn('ciervo', 10, 5);
		let pasos = 0;
		for (let i = 0; i < 300; i++) {
			const antes = dondeEsta(ciervo);
			turno(ciervo);
			const despues = dondeEsta(ciervo);
			if (antes.x !== despues.x || antes.y !== despues.y) pasos++;
		}

		expect(pasos / 300).toBeGreaterThan(CHANCE_DE_DAR_UN_PASO - 0.1);
		expect(pasos / 300).toBeLessThan(CHANCE_DE_DAR_UN_PASO + 0.1);
	});

	test('un jabalí | no huye del jugador', () => {
		jugadorEn(2, 5);
		const jabali = actorEn('jabali', 4, 5);

		turno(jabali);

		expect(jabali.aiComp.estadoActual).toBe('idle');
	});

	test('un jabalí atacado | pelea: va hacia el jugador y lo ataca', () => {
		jugadorEn(2, 5);
		const jabali = yaLoDescubrio(actorEn('jabali', 4, 5));
		jabali.aiComp.agresores = [jugador.idInstancia];
		const ataques = escuchar('ataque');

		turno(jabali);
		expect(jabali.aiComp.estadoActual).toBe('combat');
		expect(distancia(jabali, jugador)).toBe(1);
		turno(jabali);

		expect(ataques.map(({ atacante }) => atacante)).toEqual([jabali]);
	});

	test('un lobo que ve al jugador | entra en combate y avisa a la manada', () => {
		jugadorEn(2, 5);
		const lobo = yaLoDescubrio(actorEn('lobo', 8, 5));
		const otro = actorEn('lobo', 16, 5);
		const avisos = escuchar('aviso');

		turno(lobo);

		expect(lobo.aiComp.estadoActual).toBe('combat');
		expect(otro.aiComp.estadoActual).toBe('combat');
		expect(avisos).toHaveLength(1);
	});

});

describe('huir de las amenazas (FAI-3)', () => {

	test('un ciervo asustado | sin amenazas a la vista, vuelve a idle', () => {
		jugadorEn(2, 5);
		const ciervo = yaLoDescubrio(actorEn('ciervo', 7, 5));
		turno(ciervo);
		expect(ciervo.aiComp.estadoActual).toBe('flee');
		for (let i = 0; i < 5 && ciervo.aiComp.estadoActual === 'flee'; i++) turno(ciervo);

		expect(ciervo.aiComp.estadoActual).toBe('idle');
		expect(distancia(ciervo, jugador)).toBeGreaterThan(6);
	});

	test('un ciervo acorralado sin provocar | espera', () => {
		jugadorEn(1, 1);
		const ciervo = actorEn('ciervo', 0, 0);
		const ataques = escuchar('ataque');
		ciervo.aiComp.estadoActual = 'flee';

		expect(turno(ciervo)).toBe(true);

		expect(ataques).toHaveLength(0);
		expect(dondeEsta(ciervo)).toEqual({ x: 0, y: 0 });
	});

	test('un ciervo acorralado y provocado | patea', () => {
		jugadorEn(1, 1);
		const ciervo = actorEn('ciervo', 0, 0);
		ciervo.aiComp.agresores = [jugador.idInstancia];
		ciervo.aiComp.estadoActual = 'combat';
		const ataques = escuchar('ataque');

		turno(ciervo);

		expect(ataques.map(({ atacante, objetivo }) => [atacante, objetivo])).toEqual([[ciervo, jugador]]);
	});

	test('un ciervo provocado | huye del jugador aunque esté lejos', () => {
		jugadorEn(2, 5);
		const ciervo = yaLoDescubrio(actorEn('ciervo', 12, 5));
		ciervo.aiComp.agresores = [jugador.idInstancia];

		turno(ciervo);

		expect(ciervo.aiComp.estadoActual).toBe('combat');
		expect(distancia(ciervo, jugador)).toBe(11);
	});

});

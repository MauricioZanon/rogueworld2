import Acciones from '../../../src/entidades/acciones/Acciones';
import { caminoConocido } from '../../../src/entidades/acciones/accionesPosibles';
import Actor from '../../../src/entidades/Actor';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { ordenar } from '../../../src/entidades/seguidores';
import { ESTE, OESTE } from '../../../src/mapa/Direcciones';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { conTodoIluminado } from '../../luzDePrueba';
import { distancia, dondeEsta, excavarArea, tile } from '../AI-states/mapaDePrueba';
import { alguienEn, hacer, mundoConJugador, seguidorEn } from './grupoDePrueba';

conTodoIluminado();

/** Moverse en grupo (punto 3 de `specs/archivo/66-seguidores.md`). */

let jugador: Actor;

describe('cambiar de lugar (SEM-1)', () => {
	it.each(['seguir', 'esperar', 'proteger'] as const)('en un pasillo, el jugador cambia con su seguidor (%s), también con un enemigo a la vista', (orden) => {
		jugador = mundoConJugador(0);
		excavarArea(3, 5, 14, 5);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		ordenar(mercenario, orden);
		alguienEn('goblin', 14, 5);
		const { proximoTurno } = mercenario.aiComp;
		expect(EventManager.accionDelJugador((actor) => Acciones.bump(actor, ESTE))).toBe(true);
		expect(dondeEsta(jugador)).toEqual({ x: 6, y: 5 });
		expect(dondeEsta(mercenario)).toEqual({ x: 5, y: 5 });
		expect(mercenario.aiComp.proximoTurno).toBe(proximoTurno);
	});

	it('sale de un pasillo sin salida con tres seguidores detrás, y los tres lo siguen', () => {
		jugador = mundoConJugador(0);
		excavarArea(5, 5, 14, 5);
		excavarArea(14, 1, 24, 9);
		const grupo = ['squire', 'mercenary', 'hound'].map((id, i) => seguidorEn(jugador, id, 6 + i, 5));
		for (let i = 0; i < 40 && dondeEsta(jugador).x < 20; i++) hacer((actor) => Acciones.bump(actor, ESTE));
		expect(dondeEsta(jugador).x).toBe(20);
		for (let i = 0; i < 5; i++) hacer((actor) => Acciones.esperar(actor));
		grupo.forEach((seguidor) => expect(distancia(seguidor, jugador)).toBeLessThanOrEqual(3));
	});

	it('el seguidor no le cambia el lugar a su jefe', () => {
		jugador = mundoConJugador();
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		expect(Acciones.bump(mercenario, OESTE)).toBe(false);
	});

	it('entre seguidores, un par no se cambia dos veces en el mismo turno, ni con uno que pelea', () => {
		jugador = mundoConJugador();
		const uno = seguidorEn(jugador, 'mercenary', 8, 5);
		const otro = seguidorEn(jugador, 'squire', 9, 5);
		expect(Acciones.bump(uno, ESTE)).toBe(true);
		expect(Acciones.bump(uno, OESTE)).toBe(false);
		expect(Acciones.bump(otro, ESTE)).toBe(false);
		alguienEn('goblin', 7, 5);
		hacer((actor) => Acciones.esperar(actor));
	});

	it('el camino del clic pasa por encima de él', () => {
		jugador = mundoConJugador(0);
		excavarArea(3, 5, 12, 5);
		Acciones.bump(jugador, OESTE);
		Acciones.bump(jugador, ESTE);
		const mercenario = seguidorEn(jugador, 'mercenary', 7, 5);
		ordenar(mercenario, 'esperar');
		const camino = caminoConocido(jugador, tile(10, 5));
		expect(camino).not.toBeNull();
		jugador.movimientoComp.path = camino;
		for (let i = 0; i < 8; i++) EventManager.avanzar();
		expect(dondeEsta(jugador)).toEqual({ x: 10, y: 5 });
	});
});

describe('las escaleras (SEM-2)', () => {
	beforeEach(() => {
		jugador = mundoConJugador();
		excavarArea(0, 0, 10, 10, 2);
		tile(5, 5).feature = EntidadFactory.obtenerDefinicion("downstairs");
	});

	it('baja con el mercenario que está cerca', () => {
		const mercenario = seguidorEn(jugador, 'mercenary', 7, 5);
		expect(hacer((actor) => Acciones.descender(actor))).toBe(true);
		expect(mercenario.posicion.cz).toBe(jugador.posicion.cz);
		expect(distancia(mercenario, jugador)).toBeLessThanOrEqual(2);
		expect(mercenario.seguidor.orden).toBe('seguir');
	});

	it('el que está lejos se queda y espera', () => {
		const mercenario = seguidorEn(jugador, 'mercenary', 15, 5);
		const seQueda = jest.fn();
		Eventos.suscribir('seguidorSeQueda', seQueda);
		expect(hacer((actor) => Acciones.descender(actor))).toBe(true);
		expect(mercenario.posicion.cz).not.toBe(jugador.posicion.cz);
		expect(mercenario.seguidor.orden).toBe('esperar');
		expect(seQueda).toHaveBeenCalledTimes(1);
	});

	it('el que tiene un enemigo al lado, también', () => {
		const mercenario = seguidorEn(jugador, 'mercenary', 7, 5);
		alguienEn('goblin', 8, 5);
		Acciones.descender(jugador);
		expect(mercenario.seguidor.orden).toBe('esperar');
	});
});

describe('esperar a los que quedan atrás (SEM-4)', () => {
	it('el camino del clic se corta una vez, y retomarlo lo deja atrás', () => {
		jugador = mundoConJugador(40, 10);
		const escudero = seguidorEn(jugador, 'squire', 5, 6);
		escudero.aiComp.estados.idle = { actuar: (actor) => Acciones.esperar(actor) };
		const interrumpido = jest.fn();
		Eventos.suscribir('caminoInterrumpido', interrumpido);
		jugador.movimientoComp.path = Array.from({ length: 11 }, (_, i) => tile(6 + i, 5));
		for (let i = 0; i < 12; i++) EventManager.avanzar();
		expect(dondeEsta(jugador).x).toBe(14);
		expect(interrumpido).toHaveBeenCalledWith({ actor: jugador, rezagado: escudero });
		jugador.movimientoComp.path = [tile(15, 5), tile(16, 5)];
		for (let i = 0; i < 3; i++) EventManager.avanzar();
		expect(dondeEsta(jugador).x).toBe(16);
		expect(interrumpido).toHaveBeenCalledTimes(1);
	});
});

it('el que queda a más de dos chunks se duerme y espera (SEM-5)', () => {
	jugador = mundoConJugador(10, 10);
	const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
	tile(5, 5).actor = null;
	excavarArea(120, 0, 125, 5);
	tile(122, 2).actor = jugador;
	hacer((actor) => Acciones.esperar(actor));
	expect(EventManager.estaDormido(mercenario)).toBe(true);
	expect(mercenario.seguidor.orden).toBe('esperar');
});

describe('pelear al lado del jefe', () => {
	it('con su jefe entre él y el enemigo, da la vuelta para pegarle en lugar de esperar detrás', () => {
		jugador = mundoConJugador();
		const mercenario = seguidorEn(jugador, 'mercenary', 4, 5);
		const goblin = alguienEn('goblin', 6, 5);
		let distanciaMinima = Infinity;
		for (let i = 0; i < 4 && goblin.aiComp.estaActivo; i++) {
			hacer((actor) => Acciones.esperar(actor));
			if (goblin.posicion) distanciaMinima = Math.min(distanciaMinima, distancia(mercenario, goblin));
		}
		expect(distanciaMinima).toBe(1);
	});
});

import PlayerAI from '../../../src/entidades/AI-states/PlayerAI';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionGlobal, PosicionLocal, obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import Acciones from '../../../src/entidades/acciones/Acciones';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { Stats } from '../../../src/entidades/stats/stats';
import { dadosFijos } from '../../dadosFijos';
import { conTodoIluminado } from '../../luzDePrueba';

conTodoIluminado();

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function excavarArea(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
}

function local({ x, y }: Omit<PosicionGlobal, 'z'>): PosicionLocal {
	return obtenerLocal({ x, y, z: 1 });
}

let jugador: Entidad;
const playerAI = new PlayerAI();

beforeEach(() => {
	RNG.setSemilla('player ai');
	Mapa.reiniciar();
	excavarArea(0, 0, 6, 6);
	jugador = EntidadFactory.crearEntidad('jugador');
	tile(2, 2).actor = jugador;
});

describe('PlayerAI siguiendo un camino (ASTAR-7)', () => {

	test('siguiente paso libre | da el paso y consume el turno', () => {
		jugador.movimientoComp.path = [tile(3, 2), tile(4, 2)];

		expect(playerAI.actuar(jugador)).toBe(true);

		expect(jugador.posicion).toEqual(local({ x: 3, y: 2 }));
		expect(jugador.movimientoComp.path).toEqual([tile(4, 2)]);
	});

	test('siguiente paso ocupado por un goblin | no lo ataca, descarta el camino y no consume el turno', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(3, 2).actor = goblin;
		jugador.movimientoComp.path = [tile(3, 2), tile(4, 2)];

		expect(playerAI.actuar(jugador)).toBe(false);

		expect(goblin.statsComp.salud.actual).toBe(Stats.valor(goblin, 'saludMaxima'));
		expect(jugador.posicion).toEqual(local({ x: 2, y: 2 }));
		expect(jugador.movimientoComp.path).toEqual([]);
	});

	test('siguiente paso intransitable | descarta el camino y no consume el turno', () => {
		tile(3, 2).terreno = EntidadFactory.obtenerDefinicion('pared_piedra');
		jugador.movimientoComp.path = [tile(3, 2)];

		expect(playerAI.actuar(jugador)).toBe(false);

		expect(jugador.posicion).toEqual(local({ x: 2, y: 2 }));
		expect(jugador.movimientoComp.path).toEqual([]);
	});

	test('siguiente paso no adyacente | descarta el camino y no consume el turno', () => {
		jugador.movimientoComp.path = [tile(5, 5)];

		expect(playerAI.actuar(jugador)).toBe(false);

		expect(jugador.posicion).toEqual(local({ x: 2, y: 2 }));
		expect(jugador.movimientoComp.path).toEqual([]);
	});

	test('camino que solo contiene el propio tile | espera (consume el turno sin moverse)', () => {
		jugador.movimientoComp.path = [tile(2, 2)];

		expect(playerAI.actuar(jugador)).toBe(true);

		expect(jugador.posicion).toEqual(local({ x: 2, y: 2 }));
	});

});

describe('interrumpir el camino', () => {

	/** Un goblin quieto en el tile: su IA no actúa en estos tests. */
	function ponerGoblin(x: number, y: number): Entidad {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(x, y).actor = goblin;
		return goblin;
	}

	beforeEach(() => {
		// La habitación (0..6, 0..6) se ve entera; el tile (30, 30) está lejos y no se ve.
		excavarArea(30, 30, 30, 30);
		calcularFOV(jugador);
		jugador.movimientoComp.path = [tile(3, 2), tile(4, 2), tile(5, 2)];
	});

	test('aparece un goblin a la vista | descarta el camino sin moverse ni consumir el turno', () => {
		playerAI.actuar(jugador);

		ponerGoblin(6, 6);

		expect(playerAI.actuar(jugador)).toBe(false);
		expect(jugador.posicion).toEqual(local({ x: 3, y: 2 }));
		expect(jugador.movimientoComp.path).toEqual([]);
	});

	test('el goblin ya estaba a la vista al empezar | sigue caminando', () => {
		ponerGoblin(6, 6);

		expect(playerAI.actuar(jugador)).toBe(true);
		expect(playerAI.actuar(jugador)).toBe(true);
		expect(jugador.posicion).toEqual(local({ x: 4, y: 2 }));
	});

	test('un goblin a la vista se mueve sin salir de ella | sigue caminando', () => {
		const goblin = ponerGoblin(6, 6);
		playerAI.actuar(jugador);

		Acciones.avanzar(goblin, tile(6, 6), tile(6, 5));

		expect(playerAI.actuar(jugador)).toBe(true);
	});

	test('aparece un goblin donde el jugador no ve | sigue caminando', () => {
		playerAI.actuar(jugador);

		ponerGoblin(30, 30);

		expect(playerAI.actuar(jugador)).toBe(true);
	});

	test('el goblin sale de la vista y vuelve a entrar | descarta el camino', () => {
		const goblin = ponerGoblin(6, 6);
		playerAI.actuar(jugador);
		tile(6, 6).actor = null;
		tile(30, 30).actor = goblin;
		expect(playerAI.actuar(jugador)).toBe(true);

		tile(30, 30).actor = null;
		tile(6, 6).actor = goblin;

		expect(playerAI.actuar(jugador)).toBe(false);
		expect(jugador.movimientoComp.path).toEqual([]);
	});

	test('el jugador recibe daño | descarta el camino sin moverse ni consumir el turno', () => {
		// A la vista desde el principio: lo único que cambia es la vida.
		const goblin = ponerGoblin(4, 3);
		playerAI.actuar(jugador);

		Acciones.atacar(goblin, tile(3, 2), dadosFijos());

		expect(playerAI.actuar(jugador)).toBe(false);
		expect(jugador.posicion).toEqual(local({ x: 3, y: 2 }));
		expect(jugador.movimientoComp.path).toEqual([]);
	});

	test('después de una interrupción, un camino nuevo con el goblin a la vista | camina', () => {
		playerAI.actuar(jugador);
		ponerGoblin(6, 6);
		playerAI.actuar(jugador);

		jugador.movimientoComp.path = [tile(4, 2)];

		expect(playerAI.actuar(jugador)).toBe(true);
		expect(jugador.posicion).toEqual(local({ x: 4, y: 2 }));
	});

});

describe('avisar por qué se interrumpe el camino', () => {

	let eventos: EventosDeJuego['caminoInterrumpido'][];

	function ponerGoblin(x: number, y: number): Entidad {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(x, y).actor = goblin;
		return goblin;
	}

	beforeEach(() => {
		Eventos.reiniciar();
		eventos = [];
		Eventos.suscribir('caminoInterrumpido', (datos) => eventos.push(datos));
		calcularFOV(jugador);
		jugador.movimientoComp.path = [tile(3, 2), tile(4, 2), tile(5, 2)];
	});

	test('aparecen dos goblins | emite caminoInterrumpido con el más cercano', () => {
		playerAI.actuar(jugador);
		ponerGoblin(6, 6);
		const cercano = ponerGoblin(5, 3);

		playerAI.actuar(jugador);

		expect(eventos).toEqual([{ actor: jugador, enemigo: cercano }]);
	});

	test('el jugador recibe daño | emite caminoInterrumpido sin enemigo', () => {
		const goblin = ponerGoblin(4, 3);
		playerAI.actuar(jugador);
		Acciones.atacar(goblin, tile(3, 2), dadosFijos());

		playerAI.actuar(jugador);

		expect(eventos).toEqual([{ actor: jugador }]);
	});

	test('el camino choca con una pared | no emite nada', () => {
		jugador.movimientoComp.path = [tile(2, 7)];

		playerAI.actuar(jugador);

		expect(eventos).toEqual([]);
	});

});

import MeleeCombatAI from '../../../src/entidades/AI-states/MeleeCombatAI';
import QuietoAI from '../../../src/entidades/AI-states/QuietoAI';
import RandomWalkAI from '../../../src/entidades/AI-states/RandomWalkAI';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal, obtenerGlobal, obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { conTodoIluminado } from '../../luzDePrueba';
import { yaLoDescubrio } from '../../sigiloDePrueba';

conTodoIluminado();

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function local(x: number, y: number): PosicionLocal {
	return obtenerLocal({ x, y, z: 1 });
}

function esqueletoEn(x: number, y: number): Entidad {
	const esqueleto = EntidadFactory.crearEntidad('esqueleto');
	tile(x, y).actor = esqueleto;
	return esqueleto;
}

/** Un turno con el estado actual, como lo hace el `EventManager`. */
function turno(actor: Entidad): boolean {
	const { estadoActual, estados } = actor.aiComp;
	return estados[estadoActual].actuar(actor);
}

let jugador: Entidad;

beforeEach(() => {
	RNG.setSemilla('quieto');
	Mapa.reiniciar();
	EventManager.reiniciar();
	// Una sala de 21 × 7 con el jugador en (2, 3).
	for (let x = 0; x <= 20; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_piedra');
		}
	}
	jugador = EntidadFactory.crearEntidad('jugador');
	tile(2, 3).actor = jugador;
});

describe('QuietoAI', () => {

	test('el esqueleto | espera con quieto y pelea con meleeCombat; el zombi deambula', () => {
		const esqueleto = esqueletoEn(10, 3);
		const zombi = EntidadFactory.crearEntidad('zombi');

		expect(esqueleto.aiComp.estados.idle).toBeInstanceOf(QuietoAI);
		expect(esqueleto.aiComp.estados.combat).toBeInstanceOf(MeleeCombatAI);
		expect(zombi.aiComp.estados.idle).toBeInstanceOf(RandomWalkAI);
		expect(zombi.aiComp.estados.combat).toBeInstanceOf(MeleeCombatAI);
	});

	test('sin ver al jugador | no se mueve, pero consume el turno', () => {
		const esqueleto = esqueletoEn(15, 3);
		calcularFOV(jugador);

		for (let i = 0; i < 10; i++) {
			expect(turno(esqueleto)).toBe(true);
		}

		expect(esqueleto.posicion).toEqual(local(15, 3));
		expect(esqueleto.aiComp.estadoActual).toBe('idle');
	});

	test('ve al jugador | pasa a combate y da un paso hacia él en el mismo turno', () => {
		const esqueleto = yaLoDescubrio(esqueletoEn(7, 3));
		calcularFOV(jugador);

		expect(turno(esqueleto)).toBe(true);

		expect(esqueleto.aiComp.estadoActual).toBe('combat');
		const { x, y } = obtenerGlobal(esqueleto.posicion);
		// A 5 pasos del jugador antes de moverse; a 4 después (A* puede dar el paso en diagonal).
		expect(Math.max(Math.abs(x - 2), Math.abs(y - 3))).toBe(4);
	});

	test('detrás de una pared | no lo ve y sigue quieto', () => {
		for (let y = 0; y <= 6; y++) {
			tile(5, y).terreno = EntidadFactory.obtenerDefinicion('pared_piedra');
		}
		const esqueleto = esqueletoEn(7, 3);
		calcularFOV(jugador);

		turno(esqueleto);

		expect(esqueleto.aiComp.estadoActual).toBe('idle');
		expect(esqueleto.posicion).toEqual(local(7, 3));
	});

});

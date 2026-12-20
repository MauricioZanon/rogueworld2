import { yaLoDescubrio } from '../../sigiloDePrueba';
import BuscandoAI, { RADIO_DE_BUSQUEDA, TURNOS_DE_BUSQUEDA } from '../../../src/entidades/AI-states/BuscandoAI';
import Actor from '../../../src/entidades/Actor';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal, distanciaEntre, obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function local(x: number, y: number): PosicionLocal {
	return obtenerLocal({ x, y, z: 1 });
}

function excavarArea(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
}

/** Un turno del goblin con su estado actual, como lo hace el `EventManager`. */
function turno(goblin: Entidad): boolean {
	const { estadoActual, estados } = goblin.aiComp;
	return estados[estadoActual].actuar(goblin);
}

let goblin: Actor;

beforeEach(() => {
	RNG.setSemilla('buscando');
	Mapa.reiniciar();
	EventManager.reiniciar();
	// Una sala grande (40 × 40): el goblin podría alejarse más que el radio si no lo respetara.
	excavarArea(0, 0, 39, 39);
	goblin = EntidadFactory.crearEntidad('goblin');
	tile(20, 20).actor = goblin;
	goblin.aiComp.estadoActual = 'searching';
	goblin.aiComp.busqueda = { centro: local(20, 20), turnosRestantes: TURNOS_DE_BUSQUEDA };
});

describe('searching (BuscandoAI)', () => {

	test('el goblin | usa BuscandoAI como estado de búsqueda', () => {
		expect(goblin.aiComp.estados.searching).toBeInstanceOf(BuscandoAI);
	});

	test('busca | camina sin alejarse más del radio del lugar donde perdió al enemigo', () => {
		for (let i = 0; i < TURNOS_DE_BUSQUEDA; i++) {
			expect(turno(goblin)).toBe(true);
			expect(distanciaEntre(goblin.posicion, local(20, 20))).toBeLessThanOrEqual(RADIO_DE_BUSQUEDA);
		}
		expect(goblin.aiComp.estadoActual).toBe('searching');
	});

	test('se le acaban los turnos | vuelve a idle y olvida la búsqueda', () => {
		for (let i = 0; i < TURNOS_DE_BUSQUEDA; i++) turno(goblin);

		turno(goblin);

		expect(goblin.aiComp.estadoActual).toBe('idle');
		expect(goblin.aiComp.busqueda).toBeUndefined();
	});

	test('ve al jugador | pasa a combate en el mismo turno y olvida la búsqueda', () => {
		const jugador = EntidadFactory.crearEntidad('player');
		tile(23, 20).actor = jugador;
		calcularFOV(jugador);
		yaLoDescubrio(goblin);

		turno(goblin);

		expect(goblin.aiComp.estadoActual).toBe('combat');
		expect(goblin.aiComp.busqueda).toBeUndefined();
		expect(goblin.aiComp.ultimaPosicionVista).toEqual(jugador.posicion);
	});

	test('sin búsqueda en curso | busca alrededor de donde está', () => {
		goblin.aiComp.busqueda = undefined;

		turno(goblin);

		expect(goblin.aiComp.busqueda).toEqual({ centro: local(20, 20), turnosRestantes: TURNOS_DE_BUSQUEDA - 1, llego: true });
	});

	test('encerrado | espera', () => {
		Mapa.reiniciar();
		excavarArea(20, 20, 20, 20);
		tile(20, 20).actor = goblin;

		expect(turno(goblin)).toBe(true);
		expect(goblin.posicion).toEqual(local(20, 20));
	});

	test('deserializar(serializar(goblin)) | conserva la búsqueda', () => {
		goblin.aiComp.busqueda.turnosRestantes = 7;

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(goblin))));

		expect(copia.aiComp.estadoActual).toBe('searching');
		expect(copia.aiComp.busqueda).toEqual({ centro: local(20, 20), turnosRestantes: 7 });
	});

});

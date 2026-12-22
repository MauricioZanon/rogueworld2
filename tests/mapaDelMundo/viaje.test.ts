import { caminoConocido } from '../../src/entidades/acciones/accionesPosibles';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { MAX_NODOS_DE_VIAJE, destinoEnElChunk, motivoParaViajar, viajarA } from '../../src/entidades/mapaDelMundo/viaje';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import Mapa from '../../src/mapa/Mapa';
import { ChunkPos, obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { describirActividad } from '../../src/vistas/gamescreen/utils/describirActividad';
import { conTodoIluminado } from '../luzDePrueba';
import { MemoriaDeTiles } from '../../src/entidades/vision/memoria';

conTodoIluminado();

/**
 * Viajar (spec `specs/archivo/33-mapa-del-mundo.md`, punto 4). En `z = 1` (todo pared salvo lo que se excava), un pasillo recordado en
 * `y = 0` de `x = 0` a `x = FIN` (más de cinco chunks); el jugador empieza en (2, 0). El chunk 5,0 tiene el centro en (137, 12).
 */

const FIN = 145;
const DESTINO: ChunkPos = { cx: 5, cy: 0, cz: 1 };

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function poner(x: number, y: number, terreno: IdEntidad, recordado = true): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	if (recordado) jugador.visionComp.memoria.set(elTile, '.');
	return elTile;
}

/** Un actor quieto en el tile, fuera de la cola de turnos: no actúa. */
function ponerActor(id: IdEntidad, x: number, y: number): Entidad {
	const actor = EntidadFactory.crearEntidad(id);
	EventManager.quitar(actor);
	tile(x, y).actor = actor;
	return actor;
}

/** Como el game loop: avanza mientras el jugador viaja (con un tope). */
function avanzarMientrasViaja(): void {
	for (let i = 0; i < 500 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

function posicionDelJugador(): { x: number, y: number } {
	const { x, y } = obtenerGlobal(jugador.posicion);
	return { x, y };
}

let jugador: Actor;
let terminadas: EventosDeJuego['actividadTerminada'][];
let interrumpidas: EventosDeJuego['actividadInterrumpida'][];

beforeEach(() => {
	RNG.setSemilla('viajar');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	terminadas = [];
	interrumpidas = [];
	Eventos.suscribir('actividadTerminada', (datos) => terminadas.push(datos));
	Eventos.suscribir('actividadInterrumpida', (datos) => interrumpidas.push(datos));
	jugador = EntidadFactory.crearEntidad('player');
	jugador.visionComp.memoria = new MemoriaDeTiles();
	for (let x = 0; x <= FIN; x++) poner(x, 0, 'dirt_floor');
	tile(2, 0).actor = jugador;
	calcularFOV(jugador);
});

describe('el destino y los motivos (MAPV-1, MAPV-3)', () => {

	test('el destino | el tile recordado y transitable más cercano al centro del chunk', () => {
		expect(destinoEnElChunk(jugador, DESTINO)).toEqual(tile(137, 0).posicion);
	});

	test('un chunk lejano del pasillo | se puede', () => {
		expect(motivoParaViajar(jugador, DESTINO)).toBeUndefined();
	});

	test('un chunk que no exploró | You haven\'t been there.', () => {
		expect(motivoParaViajar(jugador, { cx: 9, cy: 0, cz: 1 })).toBe('You haven\'t been there.');
	});

	test('el chunk en que está | You are already there.', () => {
		expect(motivoParaViajar(jugador, { cx: 0, cy: 0, cz: 1 })).toBe('You are already there.');
	});

	test('un chunk en que solo recuerda paredes | You haven\'t seen anywhere to stand there.', () => {
		jugador.visionComp.memoria.set(tile(10, 60), '#');

		expect(motivoParaViajar(jugador, { cx: 0, cy: 2, cz: 1 })).toBe('You haven\'t seen anywhere to stand there.');
	});

	test('un piso recordado sin camino conocido | You don\'t know a way there.', () => {
		poner(10, 60, 'dirt_floor');

		expect(motivoParaViajar(jugador, { cx: 0, cy: 2, cz: 1 })).toBe('You don\'t know a way there.');
	});

	test('una pared en el medio del pasillo | You don\'t know a way there.', () => {
		poner(70, 0, 'dirt_wall');

		expect(motivoParaViajar(jugador, DESTINO)).toBe('You don\'t know a way there.');
		expect(viajarA(jugador, DESTINO)).toBe(false);
		expect(jugador.actividad).toBeUndefined();
	});

	test('con un enemigo a la vista | no empieza', () => {
		poner(3, 1, 'dirt_floor');
		ponerActor('goblin', 3, 1);
		calcularFOV(jugador);

		expect(viajarA(jugador, DESTINO)).toBe(false);
		expect(Actividades.motivoParaEmpezar(jugador, 'viajar', { origen: tile(137, 0).posicion })).toBe('There are enemies in sight.');
	});

});

describe('viajar (MAPV-4, MAPV-5)', () => {

	test('por el pasillo | llega al destino y termina', () => {
		expect(viajarA(jugador, DESTINO)).toBe(true);

		avanzarMientrasViaja();

		expect(posicionDelJugador()).toEqual({ x: 137, y: 0 });
		expect(jugador.actividad).toBeUndefined();
		expect(terminadas.map(({ actividad }) => actividad.id)).toEqual(['viajar']);
	});

	test('el progreso | crece mientras viaja y el panel dice cuántos pasos faltan', () => {
		viajarA(jugador, DESTINO);
		expect(Actividades.progreso(jugador)).toMatchObject({ tipo: 'camino', fraccion: 0, restante: 135, total: 135 });

		EventManager.avanzar({ pasosDeActividad: 20 });

		const progreso = Actividades.progreso(jugador);
		expect(progreso.fraccion).toBeGreaterThan(0);
		expect(progreso.fraccion).toBeLessThan(1);
		expect(describirActividad(jugador).detalle).toMatch(/^\d+ steps left$/);
	});

	test.each([4, 20, 100])('con %s pasos de actividad por llamada | da un paso por llamada, como el camino del clic', (pasosDeActividad) => {
		viajarA(jugador, DESTINO);

		EventManager.avanzar({ pasosDeActividad });
		expect(posicionDelJugador()).toEqual({ x: 3, y: 0 });
		EventManager.avanzar({ pasosDeActividad });
		expect(posicionDelJugador()).toEqual({ x: 4, y: 0 });
	});

	test('el camino del clic | también da un paso por llamada', () => {
		jugador.movimientoComp.path = [tile(3, 0), tile(4, 0), tile(5, 0)];

		EventManager.avanzar({ pasosDeActividad: 20 });

		expect(posicionDelJugador()).toEqual({ x: 3, y: 0 });
	});

	test('una puerta cerrada en el pasillo | la abre y sigue', () => {
		poner(50, 0, 'closed_door');
		viajarA(jugador, DESTINO);

		avanzarMientrasViaja();

		expect(tile(50, 0).terreno.id).toBe('open_door');
		expect(posicionDelJugador()).toEqual({ x: 137, y: 0 });
	});

	test('un neutral en el pasillo, sin lugar para pasar | se pausa: the way is blocked', () => {
		ponerActor('rabbit', 30, 0);
		viajarA(jugador, DESTINO);

		avanzarMientrasViaja();

		expect(posicionDelJugador()).toEqual({ x: 29, y: 0 });
		expect(jugador.actividad.pausa).toBe('the way is blocked');
	});

	test('un neutral en el pasillo, con lugar para rodearlo | lo rodea y llega', () => {
		ponerActor('rabbit', 30, 0);
		[29, 30, 31].forEach((x) => poner(x, 1, 'dirt_floor'));
		viajarA(jugador, DESTINO);

		avanzarMientrasViaja();

		expect(posicionDelJugador()).toEqual({ x: 137, y: 0 });
	});

	test('el destino ocupado | termina al lado', () => {
		ponerActor('rabbit', 137, 0);
		viajarA(jugador, DESTINO);

		avanzarMientrasViaja();

		expect(posicionDelJugador()).toEqual({ x: 136, y: 0 });
		expect(jugador.actividad).toBeUndefined();
	});

	test('no genera chunks para buscar el camino', () => {
		const antes = Mapa.obtenerChunksGenerados().length;

		caminoConocido(jugador, tile(137, 0), MAX_NODOS_DE_VIAJE);

		expect(Mapa.obtenerChunksGenerados().length).toBe(antes);
	});

});

describe('interrumpir, retomar, guardar y cargar (MAPV-6)', () => {

	test('un enemigo que aparece a la vista | la pausa; sin él, retomar sigue hasta el destino', () => {
		poner(60, 1, 'dirt_floor');
		const goblin = ponerActor('goblin', 60, 1);
		viajarA(jugador, DESTINO);

		avanzarMientrasViaja();

		expect(jugador.actividad.pausa).toBe('you see a goblin');
		expect(posicionDelJugador().x).toBeLessThan(60);

		tile(60, 1).actor = null;
		EventManager.quitar(goblin);
		calcularFOV(jugador);
		expect(Actividades.retomar(jugador)).toBe(true);
		avanzarMientrasViaja();

		expect(posicionDelJugador()).toEqual({ x: 137, y: 0 });
	});

	test('guardar a mitad del viaje y cargar | la actividad sigue, sin el camino, y llega al mismo destino', () => {
		viajarA(jugador, DESTINO);
		EventManager.avanzar({ pasosDeActividad: 20 });
		const datos = JSON.parse(JSON.stringify(serializar(jugador)));

		expect(datos.actividad).toEqual({
			id: 'viajar', transcurrido: expect.any(Number), origen: { ...tile(137, 0).posicion }, total: 135,
		});

		const posicion = jugador.posicion;
		EventManager.quitar(jugador);
		Mapa.obtenerTile(posicion).actor = null;
		jugador = deserializar(datos) as Actor;
		Mapa.obtenerTile(posicion).actor = jugador;
		EventManager.agregar(jugador);
		calcularFOV(jugador);
		avanzarMientrasViaja();

		expect(posicionDelJugador()).toEqual({ x: 137, y: 0 });
	});

});

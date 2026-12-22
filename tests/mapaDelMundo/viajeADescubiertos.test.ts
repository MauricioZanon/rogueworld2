import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { estaDescubierto } from '../../src/entidades/mapaDelMundo/descubiertos';
import { destinoEnElChunk, motivoParaViajar, viajarA } from '../../src/entidades/mapaDelMundo/viaje';
import { TAMAÑO_CHUNK } from '../../src/mapa/Chunk';
import Mapa from '../../src/mapa/Mapa';
import { ChunkPos, obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { motivoParaViajarDesdeElMapa } from '../../src/vistas/gamescreen/controllers/controlMapa';
import { conTodoIluminado } from '../luzDePrueba';
import { MemoriaDeTiles } from '../../src/entidades/vision/memoria';

conTodoIluminado();

/**
 * Viajar a los chunks que el mapa muestra aunque no se vieron (los descubiertos alrededor del jugador): el camino supone
 * transitable lo que no vio y se recalcula a medida que lo ve. En la superficie, los chunks de `cx` −1 a 7 y `cy` −1 a 1
 * aplanados (todo piso, sin features ni actores); el jugador empieza en (12, 12), el centro del chunk 0,0. El chunk 5,0
 * (descubierto, a 5 del suyo, y lejos de su vista) tiene el centro en (137, 12).
 */

const DESTINO: ChunkPos = { cx: 5, cy: 0, cz: 0 };
const CENTRO_DEL_DESTINO = { x: 137, y: 12 };

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 0 }));
}

function poner(x: number, y: number, terreno: IdEntidad): void {
	tile(x, y).terreno = EntidadFactory.obtenerDefinicion(terreno);
}

/** Todo piso, sin features ni actores (los que puso la generación salen de la cola). */
function aplanar(cxDesde: number, cxHasta: number): void {
	for (let cx = cxDesde; cx <= cxHasta; cx++) {
		for (let cy = -1; cy <= 1; cy++) {
			Mapa.obtenerChunk({ cx, cy, cz: 0 }).obtenerTiles().forEach((elTile) => {
				elTile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
				elTile.feature = null;
				if (elTile.actor && elTile.actor !== jugador) {
					EventManager.quitar(elTile.actor);
					elTile.actor = null;
				}
			});
		}
	}
}

function avanzarMientrasViaja(): void {
	for (let i = 0; i < 1000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

function posicionDelJugador(): { x: number, y: number } {
	const { x, y } = obtenerGlobal(jugador.posicion);
	return { x, y };
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('viajar a lo descubierto');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	jugador.visionComp.memoria = new MemoriaDeTiles();
});

/** Aplana los chunks del camino, ubica al jugador y calcula lo que ve (y lo que descubre). */
function prepararElMundo(cxHasta = 7): void {
	aplanar(-1, cxHasta);
	tile(12, 12).actor = jugador;
	calcularFOV(jugador);
}

describe('el destino y los motivos', () => {

	test('un chunk descubierto que no vio | se puede viajar, al centro del chunk', () => {
		prepararElMundo();

		expect(estaDescubierto(jugador, DESTINO)).toBe(true);
		expect(Mapa.existeChunk({ cx: 4, cy: 0, cz: 0 })).toBe(true);
		expect(jugador.visionComp.memoria.has(tile(137, 12))).toBe(false);
		expect(motivoParaViajar(jugador, DESTINO)).toBeUndefined();
		expect(motivoParaViajarDesdeElMapa(jugador, DESTINO)).toBeUndefined();
		expect(destinoEnElChunk(jugador, DESTINO)).toEqual(obtenerLocal({ ...CENTRO_DEL_DESTINO, z: 0 }));
	});

	test('no genera chunks para saber si se puede ni para el camino', () => {
		prepararElMundo(1);
		const generados = Mapa.obtenerChunksGenerados().length;

		expect(motivoParaViajarDesdeElMapa(jugador, DESTINO)).toBeUndefined();

		expect(Mapa.obtenerChunksGenerados().length).toBe(generados);
		expect(Mapa.existeChunk(DESTINO)).toBe(false);
	});

	test('un chunk que solo vio en parte | sigue pudiendo ir a lo que no vio', () => {
		prepararElMundo();
		const vecino: ChunkPos = { cx: 1, cy: 0, cz: 0 };

		expect(motivoParaViajar(jugador, vecino)).toBeUndefined();
		expect(destinoEnElChunk(jugador, vecino)).toEqual(obtenerLocal({ x: TAMAÑO_CHUNK + 12, y: 12, z: 0 }));
	});

});

describe('viajar', () => {

	test('por lo que no vio | llega al centro del chunk', () => {
		prepararElMundo();

		expect(viajarA(jugador, DESTINO)).toBe(true);
		avanzarMientrasViaja();

		expect(posicionDelJugador()).toEqual(CENTRO_DEL_DESTINO);
		expect(jugador.actividad).toBeUndefined();
	});

	test('una pared que aparece en el camino | la rodea y llega', () => {
		prepararElMundo();
		for (let y = -20; y <= 40; y++) poner(70, y, 'dirt_wall');

		viajarA(jugador, DESTINO);
		avanzarMientrasViaja();

		expect(posicionDelJugador()).toEqual(CENTRO_DEL_DESTINO);
	});

	test('el centro es agua profunda | llega al lugar más cercano que puede pisar', () => {
		prepararElMundo();
		for (let x = CENTRO_DEL_DESTINO.x - 2; x <= CENTRO_DEL_DESTINO.x + 2; x++) {
			for (let y = CENTRO_DEL_DESTINO.y - 2; y <= CENTRO_DEL_DESTINO.y + 2; y++) poner(x, y, 'deep_water' as IdEntidad);
		}

		viajarA(jugador, DESTINO);
		avanzarMientrasViaja();

		const { x, y } = posicionDelJugador();
		expect(jugador.actividad).toBeUndefined();
		expect(((x - CENTRO_DEL_DESTINO.x) ** 2) + ((y - CENTRO_DEL_DESTINO.y) ** 2)).toBe(9);
	});

	test('un destino rodeado de paredes | se pausa: no conoce un camino', () => {
		prepararElMundo();
		for (let d = -3; d <= 3; d++) {
			poner(CENTRO_DEL_DESTINO.x + d, CENTRO_DEL_DESTINO.y - 3, 'dirt_wall');
			poner(CENTRO_DEL_DESTINO.x + d, CENTRO_DEL_DESTINO.y + 3, 'dirt_wall');
			poner(CENTRO_DEL_DESTINO.x - 3, CENTRO_DEL_DESTINO.y + d, 'dirt_wall');
			poner(CENTRO_DEL_DESTINO.x + 3, CENTRO_DEL_DESTINO.y + d, 'dirt_wall');
		}

		viajarA(jugador, DESTINO);
		avanzarMientrasViaja();

		expect(jugador.actividad?.pausa).toBe('you don\'t know a way there');
		expect(posicionDelJugador().x).toBeGreaterThan(100);
	});

});

import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import {
	RADIO_PARA_DESCUBRIR, chunksExplorados, estaExplorado, fueVisitada, locacionesConocidas
} from '../../src/entidades/mapaDelMundo/conocimiento';
import { MAXIMO_DE_LETRAS_DE_NOTA, borrarNota, escribirNota, notaEn } from '../../src/entidades/mapaDelMundo/notas';
import { escucharRumor, locacionDelRumor, rumorPara } from '../../src/entidades/rumores';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Locacion, locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { MemoriaDeTiles } from '../../src/entidades/vision/memoria';

/** Lo que el jugador conoce del mundo y sus notas (spec `specs/archivo/33-mapa-del-mundo.md`, puntos 2 y 3). */

let jugador: Actor;

/** Que el jugador recuerde el tile en la posición global. */
function recordar(x: number, y: number, z = 0): void {
	jugador.visionComp.memoria.set(Mapa.obtenerTile(obtenerLocal({ x, y, z })), '.');
}

/** La cueva de los goblins: la locación fija de la región 0,−1, con su centro en el chunk 0,−4 (tile 0,0). */
function cueva(): Locacion {
	return locacionDeLaRegion({ rx: 0, ry: -1 });
}

function idaYVuelta(actor: Actor): Actor {
	return deserializar(JSON.parse(JSON.stringify(serializar(actor))));
}

beforeEach(() => {
	RNG.setSemilla('conocimiento del mundo');
	Mapa.reiniciar();
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	jugador.visionComp.memoria = new MemoriaDeTiles();
});

describe('los chunks explorados (MAPC-1)', () => {

	test('sin memoria | ninguno', () => {
		jugador.visionComp.memoria = undefined;

		expect(chunksExplorados(jugador, 0).size).toBe(0);
	});

	test('con tiles recordados | sus chunks, con cuántos, y solo los de ese nivel', () => {
		recordar((3 * 25) + 4, -25 + 2);
		recordar((3 * 25) + 5, -25 + 2);
		recordar(10, 10, 1);

		const explorados = chunksExplorados(jugador, 0);

		expect([...explorados.keys()]).toEqual(['3,-1']);
		expect(explorados.get('3,-1')).toBe(2);
		expect(estaExplorado(jugador, { cx: 3, cy: -1, cz: 0 })).toBe(true);
		expect(estaExplorado(jugador, { cx: 3, cy: -1, cz: 1 })).toBe(false);
		expect(estaExplorado(jugador, { cx: 0, cy: 0, cz: 1 })).toBe(true);
	});

});

describe('las locaciones visitadas (MAPC-2)', () => {

	test(`a ${ RADIO_PARA_DESCUBRIR } tiles del centro | visitada; a uno más, no`, () => {
		const centro = obtenerGlobal(cueva().centro);

		recordar(centro.x + RADIO_PARA_DESCUBRIR + 1, centro.y);
		expect(fueVisitada(jugador, cueva())).toBe(false);

		recordar(centro.x + RADIO_PARA_DESCUBRIR, centro.y - RADIO_PARA_DESCUBRIR);
		expect(fueVisitada(jugador, cueva())).toBe(true);
	});

	test('un tile recordado bajo tierra | no la descubre', () => {
		const centro = obtenerGlobal(cueva().centro);
		recordar(centro.x, centro.y, 1);

		expect(fueVisitada(jugador, cueva())).toBe(false);
	});

	test('no genera chunks', () => {
		const antes = Mapa.obtenerChunksGenerados().length;

		fueVisitada(jugador, cueva());

		expect(Mapa.obtenerChunksGenerados().length).toBe(antes);
	});

	test('locacionesConocidas | la visitada, como visitada', () => {
		const centro = obtenerGlobal(cueva().centro);
		recordar(centro.x, centro.y);

		expect(locacionesConocidas(jugador)).toEqual([{ locacion: cueva(), estado: 'visitada' }]);
	});

});

describe('los rumores (MAPC-3, MAPC-4)', () => {

	/** Un aldeano en el claro del inicio, fuera de la cola. */
	function aldeano(): Actor {
		const npc = EntidadFactory.crearEntidad('villager');
		EventManager.quitar(npc);
		const tile = Mapa.buscarTileLibreCercano({ cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 });
		tile.actor = npc;
		return npc;
	}

	test('escucharRumor | el texto del NPC; la locación queda entre los rumores, una vez', () => {
		const npc = aldeano();
		const locacion = locacionDelRumor(npc);

		const primero = escucharRumor(jugador, npc);
		const segundo = escucharRumor(jugador, npc);

		expect(primero).toEqual({ texto: rumorPara(npc), locacion, nueva: true });
		expect(segundo.nueva).toBe(false);
		expect(jugador.rumores).toEqual([locacion.region]);
		expect(locacionesConocidas(jugador)).toEqual([{ locacion, estado: 'rumor' }]);
	});

	test('después de visitarla | visitada, una sola vez', () => {
		const npc = aldeano();
		const { locacion } = escucharRumor(jugador, npc);
		const centro = obtenerGlobal(locacion.centro);
		recordar(centro.x, centro.y);

		expect(locacionesConocidas(jugador)).toEqual([{ locacion, estado: 'visitada' }]);
	});

	test('una locación ya visitada | el rumor no es nuevo', () => {
		const npc = aldeano();
		const locacion = locacionDelRumor(npc);
		const centro = obtenerGlobal(locacion.centro);
		recordar(centro.x, centro.y);

		expect(escucharRumor(jugador, npc).nueva).toBe(false);
	});

	test('guardar y cargar | conserva los rumores', () => {
		jugador.rumores = [{ rx: 0, ry: -1 }, { rx: 2, ry: 3 }];

		expect(idaYVuelta(jugador).rumores).toEqual([{ rx: 0, ry: -1 }, { rx: 2, ry: 3 }]);
		expect(serializar(EntidadFactory.crearEntidad('player')).rumores).toBeUndefined();
	});

});

describe('las notas (MAPN-1)', () => {

	const CHUNK = { cx: 2, cy: -3, cz: 0 };

	test('escribir y leer; otra en el mismo chunk la reemplaza', () => {
		escribirNota(jugador, CHUNK, '  Wolves here  ');
		escribirNota(jugador, { ...CHUNK, cz: 1 }, 'Iron');

		expect(notaEn(jugador, CHUNK)).toBe('Wolves here');
		expect(notaEn(jugador, { ...CHUNK, cz: 1 })).toBe('Iron');

		escribirNota(jugador, CHUNK, 'Bears here');

		expect(notaEn(jugador, CHUNK)).toBe('Bears here');
		expect(jugador.notas).toHaveLength(2);
	});

	test('un texto vacío o borrarla | la quita', () => {
		escribirNota(jugador, CHUNK, 'Camp');
		escribirNota(jugador, CHUNK, '   ');
		expect(notaEn(jugador, CHUNK)).toBeNull();

		escribirNota(jugador, CHUNK, 'Camp');
		borrarNota(jugador, CHUNK);
		expect(notaEn(jugador, CHUNK)).toBeNull();
		expect(jugador.notas).toEqual([]);
	});

	test('un texto largo | queda recortado', () => {
		escribirNota(jugador, CHUNK, 'x'.repeat(MAXIMO_DE_LETRAS_DE_NOTA + 20));

		expect(notaEn(jugador, CHUNK)).toHaveLength(MAXIMO_DE_LETRAS_DE_NOTA);
	});

	test('guardar y cargar | conserva las notas', () => {
		escribirNota(jugador, CHUNK, 'Wolves here');

		expect(notaEn(idaYVuelta(jugador), CHUNK)).toBe('Wolves here');
		expect(serializar(EntidadFactory.crearEntidad('player')).notas).toBeUndefined();
	});

});

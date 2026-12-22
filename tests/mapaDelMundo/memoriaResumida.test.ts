import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { chunksExplorados, estaExplorado, fueVisitada, locacionesConocidas, resumirMemoria } from '../../src/entidades/mapaDelMundo/conocimiento';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { DIAS_PARA_RESUMIR_MEMORIA, MemoriaDeTiles } from '../../src/entidades/vision/memoria';
import { Locacion, locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import Mapa from '../../src/mapa/Mapa';
import { PosicionLocal, obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { migrarDe5 } from '../../src/utils/partida/guardado';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';

/** Spec `specs/archivo/52-partidas-largas.md`, punto 2: lo explorado sin el chunk y la memoria resumida. */

const DIA = 24 * 60 * 60 * 1000;

let jugador: Actor;

/** Que el jugador recuerde el chunk entero, visto ahora. */
function recordarChunk(cx: number, cy: number, cz = 0): void {
	for (let tx = 0; tx < 25; tx++) for (let ty = 0; ty < 25; ty++) jugador.visionComp.memoria.set({ cx, cy, cz, tx, ty }, '.');
}

function idaYVuelta(actor: Actor): Actor {
	return deserializar(JSON.parse(JSON.stringify(serializar(actor))));
}

/** La cueva de los goblins: la locación de la región 0,−1, con su centro en el chunk 0,−4. */
function cueva(): Locacion {
	return locacionDeLaRegion({ rx: 0, ry: -1 });
}

beforeEach(() => {
	RNG.setSemilla('memoria resumida');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Tiempo.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	jugador.posicion = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };
	jugador.visionComp.memoria = new MemoriaDeTiles();
});

afterAll(() => {
	Tiempo.reiniciar();
});

describe('la memoria por posición (PLE-1)', () => {

	test('recordar, leer y olvidar | por tile o por posición, sin generar el chunk', () => {
		const memoria = new MemoriaDeTiles();
		const posicion: PosicionLocal = { cx: 30, cy: -2, cz: 1, tx: 4, ty: 24 };

		memoria.set(posicion, '#');

		expect(memoria.has(posicion)).toBe(true);
		expect(memoria.get({ ...posicion })).toBe('#');
		expect(memoria.size).toBe(1);
		expect(Mapa.existeChunk(posicion)).toBe(false);
		expect(memoria.has(Mapa.obtenerTile(posicion))).toBe(true);
		expect(memoria.delete(posicion)).toBe(true);
		expect(memoria.size).toBe(0);
		expect(memoria.recuerdaElChunk(posicion)).toBe(false);
	});

	test('forEach | cada tile con su posición', () => {
		const memoria = new MemoriaDeTiles([[{ cx: 1, cy: 2, cz: 0, tx: 3, ty: 4 }, 'a'], [{ cx: 1, cy: 2, cz: 0, tx: 24, ty: 0 }, 'b']]);
		const vistos: [string, PosicionLocal][] = [];

		memoria.forEach((simbolo, posicion) => vistos.push([simbolo, posicion]));

		expect(vistos).toEqual([['a', { cx: 1, cy: 2, cz: 0, tx: 3, ty: 4 }], ['b', { cx: 1, cy: 2, cz: 0, tx: 24, ty: 0 }]]);
	});

	test('un chunk explorado y descargado | sigue explorado en el mapa del mundo', () => {
		recordarChunk(9, 0);
		Mapa.obtenerChunk({ cx: 9, cy: 0, cz: 0 });
		Mapa.descargarLejanos({ cx: 0, cy: 0, cz: 0 });
		expect(Mapa.existeChunk({ cx: 9, cy: 0, cz: 0 })).toBe(false);

		expect(estaExplorado(jugador, { cx: 9, cy: 0, cz: 0 })).toBe(true);
		expect(chunksExplorados(jugador, 0).get('9,0')).toBe(625);
	});

	test('guardar y cargar | la memoria se reconstruye sin generar los chunks', () => {
		recordarChunk(9, 0);
		recordarChunk(-3, 5, 2);

		const cargado = idaYVuelta(jugador);

		expect(cargado.visionComp.memoria.size).toBe(1250);
		expect(cargado.visionComp.memoria.get({ cx: -3, cy: 5, cz: 2, tx: 24, ty: 24 })).toBe('.');
		expect(Mapa.existeChunk({ cx: 9, cy: 0, cz: 0 })).toBe(false);
	});

});

describe('la memoria resumida (PLE-2, PLE-3)', () => {

	test(`pasados ${ DIAS_PARA_RESUMIR_MEMORIA } días sin verlo | el chunk queda resumido, el mapa lo muestra igual y el guardado es más chico`, () => {
		recordarChunk(9, 0);
		const explorados = chunksExplorados(jugador, 0);
		const tamañoAntes = JSON.stringify(serializar(jugador)).length;

		Tiempo.avanzar(DIAS_PARA_RESUMIR_MEMORIA * DIA);
		expect(resumirMemoria(jugador)).toBe(1);

		expect(jugador.visionComp.memoria.recuerdaElChunk({ cx: 9, cy: 0, cz: 0 })).toBe(false);
		expect(estaExplorado(jugador, { cx: 9, cy: 0, cz: 0 })).toBe(true);
		expect(chunksExplorados(jugador, 0)).toEqual(explorados);
		expect(JSON.stringify(serializar(jugador)).length).toBeLessThan(tamañoAntes / 4);
	});

	test('un día menos | no se resume', () => {
		recordarChunk(9, 0);

		Tiempo.avanzar((DIAS_PARA_RESUMIR_MEMORIA - 1) * DIA);

		expect(resumirMemoria(jugador)).toBe(0);
		expect(jugador.visionComp.memoria.recuerdaElChunk({ cx: 9, cy: 0, cz: 0 })).toBe(true);
	});

	test(`un chunk a RADIO_DE_CARGA (${ Mapa.RADIO_DE_CARGA }) o menos del jugador | no se resume aunque no lo vea hace mucho`, () => {
		recordarChunk(Mapa.RADIO_DE_CARGA, 0);
		recordarChunk(Mapa.RADIO_DE_CARGA + 1, 0);

		Tiempo.avanzar(DIAS_PARA_RESUMIR_MEMORIA * DIA);

		expect(resumirMemoria(jugador)).toBe(1);
		expect(jugador.visionComp.memoria.recuerdaElChunk({ cx: Mapa.RADIO_DE_CARGA, cy: 0, cz: 0 })).toBe(true);
	});

	test('volver a ver un tile del chunk resumido | lo vuelve a recordar tile a tile y deja de estar resumido', () => {
		jugador.visionComp.memoria = new MemoriaDeTiles();
		// El jugador está en (0,0); lo que ve está en su chunk: que lo tenga resumido.
		Mapa.obtenerTile(jugador.posicion).actor = jugador;
		recordarChunk(0, 0);
		jugador.posicion = { cx: 20, cy: 0, cz: 0, tx: 12, ty: 12 };
		Tiempo.avanzar(DIAS_PARA_RESUMIR_MEMORIA * DIA);
		resumirMemoria(jugador);
		expect(jugador.visionComp.resumen.chunks.has('0-0-0')).toBe(true);
		jugador.posicion = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };

		calcularFOV(jugador);

		expect(jugador.visionComp.resumen.chunks.has('0-0-0')).toBe(false);
		expect(jugador.visionComp.memoria.has(jugador.posicion)).toBe(true);
		expect(estaExplorado(jugador, { cx: 0, cy: 0, cz: 0 })).toBe(true);
	});

	test('una locación visitada en un chunk resumido | sigue visitada', () => {
		const centro = obtenerGlobal(cueva().centro);
		const { cx, cy } = obtenerLocal({ ...centro, z: 0 });
		recordarChunk(cx, cy);
		expect(fueVisitada(jugador, cueva())).toBe(true);
		jugador.posicion = { cx: 40, cy: 0, cz: 0, tx: 12, ty: 12 };

		Tiempo.avanzar(DIAS_PARA_RESUMIR_MEMORIA * DIA);
		resumirMemoria(jugador);

		expect(jugador.visionComp.memoria.size).toBe(0);
		expect(fueVisitada(jugador, cueva())).toBe(true);
		expect(locacionesConocidas(jugador).map(({ locacion, estado }) => [locacion.region, estado])).toContainEqual([cueva().region, 'visitada']);
	});

	test('guardar y cargar | conserva el resumen y las locaciones visitadas (PLE-4)', () => {
		const centro = obtenerGlobal(cueva().centro);
		const { cx, cy } = obtenerLocal({ ...centro, z: 0 });
		recordarChunk(cx, cy);
		recordarChunk(9, 0);
		jugador.posicion = { cx: 40, cy: 0, cz: 0, tx: 12, ty: 12 };
		Tiempo.avanzar(DIAS_PARA_RESUMIR_MEMORIA * DIA);
		resumirMemoria(jugador);
		expect(jugador.visionComp.resumen.visitadas.size).toBe(1);

		const cargado = idaYVuelta(jugador);

		expect(chunksExplorados(cargado, 0)).toEqual(chunksExplorados(jugador, 0));
		expect(fueVisitada(cargado, cueva())).toBe(true);
	});

});

describe('las partidas de la versión 5 (migrarDe5)', () => {

	test('la memoria como lista de tiles | pasa a una por chunk, vista al guardar', () => {
		const v5 = {
			version: 5,
			transcurrido: 1234,
			actores: [
				{ definicion: 'player', memoria: [[{ cx: 1, cy: 0, cz: 0, tx: 0, ty: 2 }, '#'], [{ cx: 1, cy: 0, cz: 0, tx: 0, ty: 0 }, '.']] },
				{ definicion: 'goblin' },
			],
		};

		const v6 = migrarDe5(v5) as { version: number, actores: { memoria?: unknown }[] };

		expect(v6.version).toBe(6);
		expect(v6.actores[0].memoria).toEqual([{ cx: 1, cy: 0, cz: 0, visto: 1234, simbolos: ['.', '', '#'] }]);
		expect(v6.actores[1].memoria).toBeUndefined();
		// No cambia lo que recibe.
		expect(v5.version).toBe(5);
	});

});

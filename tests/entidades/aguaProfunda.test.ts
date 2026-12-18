import Acciones from '../../src/entidades/acciones/Acciones';
import { caminoConocido } from '../../src/entidades/acciones/accionesPosibles';
import Actor from '../../src/entidades/Actor';
import { teletransportar } from '../../src/entidades/debug/mundo';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { caminoDelViaje, destinoCercaDe } from '../../src/entidades/mapaDelMundo/caminoDelViaje';
import { esPeligroso } from '../../src/entidades/transitabilidad';
import { Direccion, ESTE, OESTE } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, PosicionLocal } from '../../src/mapa/Posicion';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from './AI-states/mapaDePrueba';

conTodoIluminado();

/** Cruzar el agua profunda conteniendo la respiración (spec `specs/archivo/47-variantes-de-locaciones.md`, punto 2). En `z = 1`. */

/** Agua de `x = 2` a `x = 8` en todas las filas de 0 a `hasta`, con piso a los dos lados. */
function lago(id: string, hasta = 2): void {
	excavarArea(0, 0, 10, hasta);
	for (let x = 2; x <= 8; x++) {
		for (let y = 0; y <= hasta; y++) tile(x, y).terreno = EntidadFactory.obtenerDefinicion(id as IdEntidad);
	}
}

function jugadorEn(x: number, y: number, traits: string[] = []): Actor {
	const actor = EntidadFactory.crearEntidad('player', { traits });
	tile(x, y).actor = actor;
	EventManager.agregar(actor);
	return actor;
}

function vida(actor: Actor): number {
	return actor.statsComp.salud.actual;
}

function jugar(accion: (jugador: Actor) => boolean): void {
	EventManager.avanzar();
	EventManager.accionDelJugador((jugador) => accion(jugador as Actor));
}

function pasos(cantidad: number, direccion: Direccion): void {
	for (let i = 0; i < cantidad; i++) jugar((jugador) => Acciones.bump(jugador, direccion));
}

beforeEach(() => {
	EventManager.reiniciar();
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	RNG.setSemilla('agua profunda');
});

describe('contener la respiración (AGU-2)', () => {

	test('tres tiles gratis, 8 de vida en el cuarto y otros 8 en el séptimo; al salir, vuelve a tener los 10 segundos', () => {
		lago('deep_water');
		const jugador = jugadorEn(1, 1);
		const inicial = vida(jugador);

		pasos(3, ESTE);
		expect(inicial - vida(jugador)).toBeLessThan(1);
		pasos(1, ESTE);
		expect(Math.round(inicial - vida(jugador))).toBe(8);
		pasos(3, ESTE);
		expect(Math.round(inicial - vida(jugador))).toBe(16);

		pasos(1, ESTE);
		expect(tile(9, 1).actor).toBe(jugador);
		for (let i = 0; i < 4; i++) jugar((actor) => Acciones.esperar(actor));
		expect(Efectos.tiene(jugador, 'drowning')).toBe(false);
		expect(Efectos.tiene(jugador, 'wet')).toBe(true);
		const afuera = vida(jugador);
		pasos(3, OESTE);
		expect(afuera - vida(jugador)).toBeLessThan(1);
	});

	test('si se queda en el agua | muere ahogado', () => {
		lago('deep_water');
		const jugador = jugadorEn(2, 1);
		const muertes: EventosDeJuego['muerte'][] = [];
		Eventos.suscribir('muerte', (datos) => muertes.push(datos));

		for (let i = 0; i < 200 && !EventManager.partidaTerminada(); i++) jugar((actor) => Acciones.esperar(actor));

		expect(muertes).toEqual([expect.objectContaining({ objetivo: jugador, causa: 'drowning' })]);
	});

	test.each([
		['el trait swimmer', ['swimmer'], false],
		['respirar bajo el agua', [], true],
	])('con %s | cruza sin daño, no es peligroso para él y sale mojado', (_, traits, respira) => {
		lago('deep_water');
		const jugador = jugadorEn(1, 1, traits);
		if (respira) Efectos.aplicar(jugador, 'water_breathing');
		const inicial = vida(jugador);

		expect(esPeligroso(jugador, tile(2, 1))).toBe(false);
		pasos(8, ESTE);

		expect(tile(9, 1).actor).toBe(jugador);
		expect(vida(jugador)).toBeGreaterThanOrEqual(inicial);
		expect(Efectos.tiene(jugador, 'drowning')).toBe(false);
		expect(Efectos.tiene(jugador, 'wet')).toBe(true);
	});

	test('en el pasaje inundado | uno que nada y uno que no pierden lo mismo (AGU-4)', () => {
		const perdida = (traits: string[]): number => {
			EventManager.reiniciar();
			Mapa.reiniciar();
			RNG.setSemilla('pasaje');
			lago('flooded_passage');
			const jugador = jugadorEn(1, 1, traits);
			const inicial = vida(jugador);
			pasos(8, ESTE);
			expect(tile(9, 1).actor).toBe(jugador);
			return Math.round(inicial - vida(jugador));
		};

		expect(perdida([])).toBe(16);
		expect(perdida(['swimmer'])).toBe(16);
	});

	test('un goblin y un conejo no entran; un lobo y un pez, sí (AGU-1)', () => {
		lago('deep_water');
		const entra = (id: string): boolean => {
			tile(1, 1).actor = null;
			const actor = actorEn(id as IdEntidad, 1, 1);
			tile(1, 1).terreno = EntidadFactory.obtenerDefinicion('shallow_water');
			const entro = Acciones.avanzar(actor, tile(1, 1), tile(2, 1));
			Mapa.obtenerTile(actor.posicion).actor = null;
			return entro;
		};

		expect(['goblin', 'rabbit', 'wolf', 'fish'].map(entra)).toEqual([false, false, true, true]);
	});

	test('guardar y cargar en medio del agua | conserva cuánto lleva conteniendo la respiración', () => {
		lago('deep_water');
		const jugador = jugadorEn(1, 1);
		pasos(2, ESTE);
		const antes = Efectos.activos(jugador).find(({ id }) => id === 'drowning');

		const cargado = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(tile(3, 1).actor).toBe(cargado);
		expect(antes.desdeElPulso).toBeGreaterThan(0);
		expect(Efectos.activos(cargado).find(({ id }) => id === 'drowning')).toEqual(antes);
	});

});

describe('los caminos no cruzan el agua que ahoga (AGU-5)', () => {

	/** Un lago de las filas 0 a 8, con un borde de piso en la fila 9 para rodearlo. */
	function conRodeo(traits: string[]): Actor {
		lago('deep_water', 8);
		excavarArea(0, 9, 10, 9);
		const jugador = jugadorEn(1, 1, traits);
		calcularFOV(jugador);
		return jugador;
	}

	function pasaPorElAgua(camino: PosicionLocal[]): boolean {
		return camino.some((posicion) => Mapa.obtenerTile(posicion).terreno.id === 'deep_water');
	}

	test.each([
		['viéndolo', false],
		['recordándolo sin verlo', true],
	])('quien no nada lo rodea %s; un nadador lo cruza', (_, sinVerlo) => {
		const caminos = ([[], ['swimmer']] as string[][]).map((traits) => {
			EventManager.reiniciar();
			Mapa.reiniciar();
			const jugador = conRodeo(traits);
			if (sinVerlo) jugador.visionComp.tilesVisibles = new Set();
			return [
				caminoConocido(jugador, tile(9, 1)).map(({ posicion }) => posicion),
				caminoDelViaje(jugador, tile(9, 1).posicion),
			].map(pasaPorElAgua);
		});

		expect(caminos).toEqual([[false, false], [true, true]]);
	});

	test('el destino del clic puede ser el agua; el de un viaje, no', () => {
		const jugador = conRodeo([]);

		expect(caminoConocido(jugador, tile(2, 1))).toEqual([tile(2, 1)]);
		expect(Mapa.obtenerTile(destinoCercaDe(jugador, tile(3, 4).posicion)).terreno.id).toBe('dirt_floor');
	});

	test('teletransportarse a un lado ocupado del lago | queda en la orilla, no en el agua (menú de debug)', () => {
		const jugador = conRodeo([]);
		tile(1, 4).terreno = EntidadFactory.obtenerDefinicion('dirt_wall');

		expect(teletransportar(jugador, tile(1, 4).posicion).terreno.id).toBe('dirt_floor');
		expect(obtenerGlobal(teletransportar(jugador, tile(4, 4).posicion).posicion)).toEqual({ x: 4, y: 4, z: 1 });
	});

});

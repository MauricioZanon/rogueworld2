import { Actividades } from '../../../src/entidades/actividades/Actividades';
import Actor from '../../../src/entidades/Actor';
import { crearActor } from '../../../src/entidades/debug/actores';
import {
	RADIO_DE_REVELAR, adelantarHastaLaHora, adelantarHoras, cambiarDeNivel, dondeEsta, irALaLocacion, locacionesCercanas, nombreReal, revelarMapa, sePuedeElegirLaVariante, teletransportar
} from '../../../src/entidades/debug/mundo';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { chunksExplorados } from '../../../src/entidades/mapaDelMundo/conocimiento';
import { Necesidades } from '../../../src/entidades/necesidades/Necesidades';
import { Locacion, locacionDeLaRegion } from '../../../src/mapa/locaciones/locaciones';
import { RegistroDeLocaciones } from '../../../src/mapa/locaciones/RegistroDeLocaciones';
import Mapa from '../../../src/mapa/Mapa';
import { RegionesConstruidas } from '../../../src/mapa/regionesConstruidas';
import { forzarTiempo, tiempoEn } from '../../../src/mapa/meteorologia/meteorologia';
import { TAMAÑO_CHUNK } from '../../../src/mapa/Chunk';
import { PosicionLocal, distanciaEntre } from '../../../src/mapa/Posicion';
import { useStore } from '../../../src/store/store';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../../src/utils/partida/nuevaPartida';
import RNG from '../../../src/utils/RNG/RNG';
import { horaDelDia } from '../../../src/utils/tiempo/calendario';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';

const HORA = 60 * 60 * 1000;

let jugador: Actor;

function lejos(cx = 40, cy = 40): PosicionLocal {
	return { cx, cy, cz: 0, tx: 12, ty: 12 };
}

/** Las locaciones lejanas que todavía no se construyeron. */
function regionesSinConstruir(): Locacion[] {
	const lista: Locacion[] = [];
	for (let rx = -12; rx <= 12; rx++) {
		for (let ry = -12; ry <= 12; ry++) {
			const locacion = locacionDeLaRegion({ rx, ry });
			if (locacion && !RegionesConstruidas.estaConstruida(locacion.region)) lista.push(locacion);
		}
	}
	return lista;
}

function buscarSinConstruir(tipo: string): Locacion {
	return regionesSinConstruir().find((locacion) => locacion.tipo.id === tipo);
}

function guardarYCargar(): Actor {
	return restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));
}

beforeEach(() => {
	Eventos.reiniciar();
	RNG.setSemilla('debug del mundo');
	comenzarNuevaPartida();
	jugador = useStore.getState().player as Actor;
});

afterEach(() => {
	forzarTiempo(null);
});

describe('Teleport (DBGM-2)', () => {

	test('a un chunk que no existe: lo genera, deja vacío el origen y despierta la zona nueva', () => {
		const origen = Mapa.obtenerTile(jugador.posicion);
		const cercaDelOrigen = crearActor('goblin', { ...jugador.posicion, tx: 2, ty: 2 });
		expect(Mapa.existeChunk(lejos())).toBe(false);
		const delDestino = crearActor('goblin', { ...lejos(), tx: 4, ty: 4 });
		expect(EventManager.estaDormido(delDestino)).toBe(true);

		const tile = teletransportar(jugador, lejos());

		expect(tile.actor).toBe(jugador);
		expect(Mapa.obtenerTile(jugador.posicion)).toBe(tile);
		expect(origen.actor).not.toBe(jugador);
		expect(EventManager.estaDormido(delDestino)).toBe(false);
		expect(EventManager.estaDormido(cercaDelOrigen)).toBe(true);
		expect(jugador.visionComp.tilesVisibles.has(tile)).toBe(true);
	});

	test('a una pared: queda en el tile libre más cercano', () => {
		const pared = Mapa.obtenerTile(lejos());
		pared.terreno = EntidadFactory.obtenerDefinicion('stone_wall');
		const tile = teletransportar(jugador, lejos());
		expect(tile).not.toBe(pared);
		expect(tile.estaLibre()).toBe(false);
		expect(jugador.posicion.cx).toBe(40);
	});

	test('descarta el camino y la actividad', () => {
		jugador.movimientoComp.path = [Mapa.obtenerTile({ ...jugador.posicion, tx: 13 })];
		Actividades.empezar(jugador, 'descansar', { duracion: HORA });
		teletransportar(jugador, lejos());
		expect(jugador.movimientoComp.path).toHaveLength(0);
		expect(jugador.actividad).toBeUndefined();
	});

	test('a una locación que no se construyó: la construye y lo deja en su centro', () => {
		const { locacion } = locacionesCercanas(jugador).find(({ locacion: otra }) => !RegionesConstruidas.estaConstruida(otra.region));
		irALaLocacion(jugador, locacion);
		expect(RegionesConstruidas.estaConstruida(locacion.region)).toBe(true);
		// En el centro o, si está ocupado o es una pared, en el tile libre más cercano.
		expect(distanciaEntre(jugador.posicion, locacion.centro)).toBeLessThanOrEqual(TAMAÑO_CHUNK);
		expect(jugador.posicion.cz).toBe(locacion.centro.cz);
	});

	test('en el subsuelo 3 | las locaciones de ese nivel; ir a una deja ahí al jugador', () => {
		[1, 1, 1].forEach(() => cambiarDeNivel(jugador, 1));
		expect(jugador.posicion.cz).toBe(3);
		const cercanas = locacionesCercanas(jugador);

		expect(cercanas.length).toBeGreaterThan(0);
		cercanas.forEach(({ locacion }) => expect(locacion.region.cz).toBe(3));
		irALaLocacion(jugador, cercanas[0].locacion);
		expect(jugador.posicion.cz).toBe(3);
		[1, 1].forEach(() => cambiarDeNivel(jugador, -1));
		expect(locacionesCercanas(jugador).every(({ locacion }) => locacion.centro.cz === 0)).toBe(true);
	});

	const VARIANTES = RegistroDeLocaciones.todos().flatMap(({ id, variantes }) => (variantes ?? []).map((variante) => [id, variante.id] as const));

	test.each(VARIANTES)('%s | se puede construir %s, Where am I la nombra, y guardar y cargar la conserva', (tipo, id) => {
		const { locacion } = locacionesCercanas(jugador).find(({ locacion: otra }) => otra.tipo.id === tipo && sePuedeElegirLaVariante(otra))
			?? { locacion: buscarSinConstruir(tipo) };

		irALaLocacion(jugador, locacion, id);

		const construida = locacionDeLaRegion(locacion.region);
		expect(construida.variante.id).toBe(id);
		expect(sePuedeElegirLaVariante(construida)).toBe(false);
		expect(dondeEsta(jugador).join('\n')).toContain(`location: ${ nombreReal(construida) } (level`);
		guardarYCargar();
		expect(locacionDeLaRegion(locacion.region).variante.id).toBe(id);
	});

	test('con null | la normal; sin decir cuál, la sorteada', () => {
		const conVariante = regionesSinConstruir().filter(({ variante }) => variante);
		irALaLocacion(jugador, conVariante[0], null);
		irALaLocacion(jugador, conVariante[1]);

		expect(nombreReal(locacionDeLaRegion(conVariante[0].region))).toBe(conVariante[0].tipo.nombre);
		expect(nombreReal(locacionDeLaRegion(conVariante[1].region))).toBe(conVariante[1].variante.nombre);
	});

	test('las locaciones cercanas van de la más cercana a la más lejana', () => {
		const distancias = locacionesCercanas(jugador).map(({ distancia }) => distancia);
		expect(distancias.length).toBeGreaterThan(0);
		expect(distancias).toEqual([...distancias].sort((a, b) => a - b));
	});

	test('un nivel abajo: en cz 1, en la misma columna, en un tile transitable; arriba de la superficie, no', () => {
		const { cx, cy } = jugador.posicion;
		const tile = cambiarDeNivel(jugador, 1);
		expect(jugador.posicion).toMatchObject({ cx, cy, cz: 1 });
		expect(tile.actor).toBe(jugador);
		cambiarDeNivel(jugador, -1);
		expect(jugador.posicion.cz).toBe(0);
		expect(cambiarDeNivel(jugador, -1)).toBeNull();
	});

});

describe('Reveal map (DBGM-3)', () => {

	test('el mapa del mundo ve explorados los 25 chunks alrededor', () => {
		revelarMapa(jugador);
		const explorados = chunksExplorados(jugador, 0);
		const { cx, cy } = jugador.posicion;
		for (let dx = -RADIO_DE_REVELAR; dx <= RADIO_DE_REVELAR; dx++) {
			for (let dy = -RADIO_DE_REVELAR; dy <= RADIO_DE_REVELAR; dy++) {
				expect(explorados.has(`${ cx + dx },${ cy + dy }`)).toBe(true);
			}
		}
	});

});

describe('Advance time (DBGM-5)', () => {

	test('5 horas: el reloj avanza 5 horas y las carencias no cambian', () => {
		const antes = Tiempo.obtenerTranscurrido();
		const carencias = Necesidades.carencia(jugador, 'hunger');
		adelantarHoras(5);
		expect(Tiempo.obtenerTranscurrido() - antes).toBe(5 * HORA);
		expect(Necesidades.carencia(jugador, 'hunger')).toBe(carencias);
	});

	test('hasta las 3: es esa hora en punto, y si ya lo es, al día siguiente', () => {
		adelantarHastaLaHora(3);
		expect(horaDelDia()).toBeCloseTo(3);
		const antes = Tiempo.obtenerTranscurrido();
		adelantarHastaLaHora(3);
		expect(Tiempo.obtenerTranscurrido() - antes).toBe(24 * HORA);
	});

});

describe('Weather (DBGM-6)', () => {

	test('forzado en la superficie; Natural vuelve al de la semilla; cargar lo quita', () => {
		const natural = tiempoEn(jugador.posicion);
		forzarTiempo('tormenta');
		expect(tiempoEn(jugador.posicion)).toBe('tormenta');
		expect(tiempoEn({ ...jugador.posicion, cz: 1 })).toBeNull();
		forzarTiempo(null);
		expect(tiempoEn(jugador.posicion)).toBe(natural);

		forzarTiempo('tormenta');
		guardarYCargar();
		expect(tiempoEn(jugador.posicion)).toBe(natural);
	});

});

describe('Where am I (DBGM-7)', () => {

	test('dice la posición, la región, el bioma y la semilla', () => {
		const lineas = dondeEsta(jugador);
		expect(lineas.join(' ')).toMatch(/Chunk 0, 0, level 0/);
		expect(lineas.join(' ')).toMatch(/Seed: debug del mundo/);
	});

});

describe('Guardar y cargar', () => {

	test('conserva la posición, la memoria revelada y la hora adelantada', () => {
		teletransportar(jugador, lejos());
		revelarMapa(jugador);
		adelantarHoras(7);
		const posicion = { ...jugador.posicion };
		const memoria = jugador.visionComp.memoria.size;
		const transcurrido = Tiempo.obtenerTranscurrido();

		const cargado = guardarYCargar();

		expect(cargado.posicion).toEqual(posicion);
		expect(cargado.visionComp.memoria.size).toBeGreaterThanOrEqual(memoria);
		expect(Tiempo.obtenerTranscurrido()).toBe(transcurrido);
	});

});

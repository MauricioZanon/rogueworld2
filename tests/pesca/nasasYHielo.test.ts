import { accionesPosibles, accionPorDefecto, buscarAccion } from '../../src/entidades/acciones/accionesPosibles';
import Actor from '../../src/entidades/Actor';
import { motivoParaConstruirEn } from '../../src/entidades/crafteo/crafteo';
import { motivoParaNoBeberAgua } from '../../src/entidades/actividades/consumir';
import { motivoParaNoAlcanzar, motivoParaNoGuardar } from '../../src/entidades/contenedores';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { motivoParaNoPescar } from '../../src/entidades/pesca';
import { revisar } from '../../src/entidades/perecedero';
import { completarRecoleccion, motivoParaNoRecolectar } from '../../src/entidades/recoleccion';
import Mapa from '../../src/mapa/Mapa';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { DIAS_DEL_HOYO, revisarElHielo } from '../../src/mapa/pesca/hielo';
import { avisarDeLasNasas, revisarNasasCargadas } from '../../src/mapa/pesca/nasas';
import { peces, poblacionEntera, sacarPez } from '../../src/mapa/pesca/pesca';
import { ChunkPos } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';
import { chunkCon, DIA, HORA, irA, jugadorEn, pintarLago, reiniciar, tileDe } from './aguaDePrueba';

conTodoIluminado();

/** La nasa y el hielo (spec `specs/archivo/67-pesca-y-botes.md`, punto 3). */

let lago: ChunkPos;
let jugador: Actor;

beforeEach(() => {
	reiniciar();
	lago = chunkCon('lake');
	pintarLago(lago);
	jugador = jugadorEn(tileDe(lago, 4, 12));
	conociendoTodasLasRecetas(jugador);
});

afterEach(() => {
	usarTiempo(null);
	jest.restoreAllMocks();
});

function nasaEn(chunk: ChunkPos, x = 5, y = 12): Tile {
	const tile = tileDe(chunk, x, y);
	tile.feature = Definiciones.obtener('fish_trap');
	return tile;
}

function loQueTiene(tile: Tile): string[] {
	return tile.items.map(({ id }) => id);
}

function dar(id: string, cantidad = 1): void {
	agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function lejos(): ChunkPos {
	return { cx: lago.cx + 50, cy: lago.cy, cz: 0 };
}

function descargar(): void {
	for (let i = 0; i < 20 && Mapa.descargarLejanos(lejos()) > 0; i++);
}

describe('la nasa (NAS-1 a NAS-3)', () => {

	test('tres días al lado o lejos | los mismos peces, y salieron de la población', () => {
		irA('verano');
		tileDe(lago, 4, 12).actor = null;
		const inicio = Tiempo.obtenerTranscurrido();
		const probar = (alLado: boolean): { items: string[][]; quedan: number } => {
			reiniciar();
			lago = chunkCon('lake');
			pintarLago(lago);
			Tiempo.avanzar(inicio - Tiempo.obtenerTranscurrido());
			nasaEn(lago, 5, 12);
			nasaEn(lago, 5, 14);
			if (!alLado) descargar();
			for (let i = 0; i < 72; i++) {
				Tiempo.avanzar(HORA);
				if (alLado) revisarNasasCargadas();
			}
			return { items: [loQueTiene(tileDe(lago, 5, 12)), loQueTiene(tileDe(lago, 5, 14))], quedan: peces(lago) };
		};
		const alLado = probar(true);

		expect(probar(false)).toEqual(alLado);
		expect(alLado.items.flat().length).toBeGreaterThan(0);
		expect(alLado.quedan).toBeLessThanOrEqual(poblacionEntera(lago));
	});

	test('sin peces en el chunk | no atrapa nada', () => {
		irA('verano');
		while (sacarPez(lago));
		const nasa = nasaEn(lago);
		// Medio día: todavía no volvió ninguno.
		Tiempo.avanzar(12 * HORA);
		revisarNasasCargadas();

		expect(nasa.items).toHaveLength(0);
	});

	test('con tres adentro | no atrapa más; vaciarla la deja andando y no se pudren', () => {
		irA('verano');
		const nasa = nasaEn(lago);
		Tiempo.avanzar(20 * DIA);
		revisarNasasCargadas();
		expect(nasa.items).toHaveLength(3);
		Tiempo.avanzar(5 * DIA);
		revisarNasasCargadas();
		expect(nasa.items).toHaveLength(3);
		nasa.items.forEach((item) => {
			revisar(item);
			expect(item.podredumbre).toBe(0);
		});
		expect(motivoParaNoGuardar(jugador, nasa, EntidadFactory.crearItem('stone' as IdEntidad))).toBe('You can only take things out of the fish trap.');

		[...nasa.items].forEach((item) => nasa.quitarItem(item));
		expect(nasa.feature.id).toBe('fish_trap');
		Tiempo.avanzar(10 * DIA);
		revisarNasasCargadas();
		expect(nasa.items.length).toBeGreaterThan(0);
	});

	test('en invierno | no atrapa, ni en el lago ni en el pantano; en primavera sigue', () => {
		irA('invierno', 2);
		const pantano = chunkCon('swamp');
		pintarLago(pantano);
		const nasas = [nasaEn(lago), nasaEn(pantano)];
		Tiempo.avanzar(20 * DIA);
		revisarNasasCargadas();
		nasas.forEach((nasa) => expect(nasa.items).toHaveLength(0));
		expect(motivoParaNoAlcanzar(jugador, nasas[0])).toBe('The fish trap is stuck in the ice.');

		irA('primavera', 20);
		revisarNasasCargadas();
		nasas.forEach((nasa) => expect(nasa.items.length).toBeGreaterThan(0));
	});

	test('el aviso | una vez por lo que cayó', () => {
		irA('verano');
		const nasa = nasaEn(lago);
		const aviso = jest.fn();
		Eventos.suscribir('nasaConPeces', aviso);
		avisarDeLasNasas(jugador);
		expect(aviso).not.toHaveBeenCalled();
		nasa.agregarItem(EntidadFactory.crearItem('trout' as IdEntidad));
		nasa.agregarItem(EntidadFactory.crearItem('eel' as IdEntidad));
		avisarDeLasNasas(jugador);
		avisarDeLasNasas(jugador);
		expect(aviso).toHaveBeenCalledTimes(1);
		expect(aviso).toHaveBeenCalledWith({ tile: nasa, cuantos: 2 });
	});

	test('se construye en el agua poco profunda | no en la profunda ni en la tierra', () => {
		irA('verano');
		const motivo = (x: number): string | undefined => motivoParaConstruirEn(jugador, tileDe(lago, x, 12), RegistroDeRecetas.obtener('fish_trap'));
		expect(motivo(5)).toBeUndefined();
		tileDe(lago, 5, 12).terreno = Definiciones.obtener('deep_water');
		expect(motivo(5)).toBeDefined();
		expect(motivo(3)).toBeDefined();
	});

});

describe('el hielo de los lagos (HIE-1)', () => {

	test.each([
		['invierno', 1, true], ['invierno', 30, true], ['otono', 30, false], ['primavera', 1, false],
	])('%s, día %d | helado: %s', (estacion, dia, helado) => {
		irA(estacion, dia);
		for (let x = 5; x < 25; x++) {
			for (let y = 0; y < 25; y++) expect(tileDe(lago, x, y).terrenoEfectivo.flags.has('HIELO')).toBe(helado);
		}
	});

});

describe('el hoyo (HIE-2 a HIE-5)', () => {

	/** Cava el hoyo del tile, como la actividad al terminar. */
	function cavar(tile: Tile): void {
		completarRecoleccion(jugador, tile, 'terreno');
	}

	beforeEach(() => irA('invierno', 10));

	test('sin con qué cavar | no se puede, y el motivo lo dice', () => {
		const hielo = tileDe(lago, 5, 12);
		expect(motivoParaNoRecolectar(jugador, hielo)).toMatch(/dig/i);
		dar('shovel');
		expect(motivoParaNoRecolectar(jugador, hielo)).toBeUndefined();
		calcularFOV(jugador);
		expect(accionPorDefecto(accionesPosibles(jugador, hielo)).id).toBe('caminar');
	});

	test('se cava, se pesca y al otro día se cerró', () => {
		dar('shovel');
		dar('fishing_rod');
		const hielo = tileDe(lago, 5, 12);
		cavar(hielo);
		expect(hielo.feature?.id).toBe('ice_hole');
		expect(hielo.terreno.id).toBe('shallow_water');
		expect(motivoParaNoPescar(jugador, hielo)).toBeUndefined();
		expect(motivoParaNoRecolectar(jugador, hielo)).toBeDefined();

		const cerrado = jest.fn();
		Eventos.suscribir('hoyoCerrado', cerrado);
		jugador.visionComp.tilesVisibles = new Set([hielo]);
		Tiempo.avanzar((DIAS_DEL_HOYO * DIA) - HORA);
		revisarElHielo();
		expect(hielo.feature?.id).toBe('ice_hole');
		Tiempo.avanzar(HORA);
		revisarElHielo();
		expect(hielo.feature).toBeNull();
		expect(cerrado).toHaveBeenCalledWith({ tile: hielo });
	});

	test('un tile que cambia cuando ya se heló | se dibuja con el fondo del hielo', () => {
		irA('otono', 30);
		const nasa = nasaEn(lago);
		const agua = nasa.colorFondo;
		irA('invierno', 1);
		// Antes de que `Mapa.refrescarInvierno` pase por él.
		nasa.agregarItem(EntidadFactory.crearItem('trout' as IdEntidad));
		expect(nasa.terrenoEfectivo.id).toBe('ice');
		expect(nasa.colorFondo).not.toBe(agua);
	});

	test('el primer día de la primavera | no está y es agua otra vez', () => {
		irA('invierno', 30, 23);
		dar('shovel');
		const hielo = tileDe(lago, 5, 12);
		cavar(hielo);
		Tiempo.avanzar(2 * HORA);
		revisarElHielo();
		expect(hielo.feature).toBeNull();
		expect(hielo.terrenoEfectivo.id).toBe('shallow_water');
	});

	test('del hoyo se bebe; del hielo de al lado, no', () => {
		dar('shovel');
		cavar(tileDe(lago, 5, 12));
		jugador.carencias.thirst = 600;
		expect(motivoParaNoBeberAgua(jugador, tileDe(lago, 5, 12).posicion)).toBeUndefined();
		expect(motivoParaNoBeberAgua(jugador, tileDe(lago, 5, 13).posicion)).toBe('The water is frozen.');
		calcularFOV(jugador);
		expect(buscarAccion(jugador, tileDe(lago, 5, 12), 'beber').motivo).toBeUndefined();
	});

	test('guardar y cargar, o descargar | conserva el hoyo y lo que le falta', () => {
		dar('shovel');
		cavar(tileDe(lago, 5, 12));
		Tiempo.avanzar(20 * HORA);
		EventManager.reiniciar();
		EventManager.agregar(jugador);

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		const hielo = tileDe(lago, 5, 12);
		expect(hielo.feature?.id).toBe('ice_hole');
		Tiempo.avanzar(3 * HORA);
		revisarElHielo();
		expect(hielo.feature?.id).toBe('ice_hole');
		Tiempo.avanzar(HORA);
		revisarElHielo();
		expect(hielo.feature).toBeNull();
	});

});

describe('los peces que se ven (HIE-6)', () => {

	test('al helarse el agua | salen del mapa y de la cola', () => {
		irA('otono', 30);
		revisarElHielo();
		const pez = EntidadFactory.crearEntidad('fish' as IdEntidad);
		tileDe(lago, 15, 12).actor = pez;
		revisarElHielo();
		expect(tileDe(lago, 15, 12).actor).toBe(pez);

		irA('invierno', 1);
		revisarElHielo();
		expect(tileDe(lago, 15, 12).actor).toBeNull();
		expect(EventManager.obtenerActores()).not.toContain(pez);
	});

	test('al volver a un chunk que se heló | tampoco están', () => {
		irA('otono', 30);
		const pez = EntidadFactory.crearEntidad('fish' as IdEntidad);
		tileDe(lago, 15, 12).actor = pez;
		descargar();
		irA('invierno', 5);
		expect(tileDe(lago, 15, 12).actor).toBeNull();
		expect(EventManager.obtenerActores()).not.toContain(pez);
	});

});

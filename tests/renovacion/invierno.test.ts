import Acciones from '../../src/entidades/acciones/Acciones';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import { motivoParaNoBeberAgua } from '../../src/entidades/actividades/consumir';
import Actor from '../../src/entidades/Actor';
import { motivoParaConstruirEn } from '../../src/entidades/crafteo/crafteo';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { motivoParaNoRecolectar } from '../../src/entidades/recoleccion';
import { puedePisar } from '../../src/entidades/transitabilidad';
import { ESTE } from '../../src/mapa/Direcciones';
import { terrenoEfectivoEn, UMBRAL_DE_HIELO, UMBRAL_DE_NIEVE, usarMediaDePrueba } from '../../src/mapa/invierno';
import Mapa from '../../src/mapa/Mapa';
import { temperaturaMediaDelDia, usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import { serializarChunks } from '../../src/mapa/serializacionMapa';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { aStar } from '../../src/utils/path-finding/AStar';
import RNG from '../../src/utils/RNG/RNG';
import { fechaDelJuego } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { VisionComp } from '../../src/entidades/componentes/VisionComp';
import { conTodoIluminado } from '../luzDePrueba';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';

conTodoIluminado();

/** El invierno en el terreno (spec `specs/archivo/53-renovacion-del-mundo.md`, punto 4). En la superficie, salvo que se diga otra cosa. */

const DIA = 24 * 3_600_000;

function tile(x: number, y: number, z = 0): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

function poner(x: number, y: number, terreno: string, z = 0): Tile {
	const elTile = tile(x, y, z);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno as IdEntidad);
	elTile.feature = null;
	elTile.quitarItemsNaturales();
	return elTile;
}

/** Lo que dice la descripción del tile, viéndolo, en minúsculas. */
function descripcion(elTile: Tile, jugadorQueMira?: Actor): string {
	const vision = { rango: 10, tilesVisibles: new Set([elTile]) } as unknown as VisionComp;
	return describirTile(elTile, vision, jugadorQueMira).join(' ').toLowerCase();
}

function irA(estacion: string, dia = 15): void {
	for (let i = 0; i < 400 && !(fechaDelJuego().estacion === estacion && fechaDelJuego().dia === dia); i++) Tiempo.avanzar(DIA);
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('invierno');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	usarTiempo('despejado');
	for (let x = 0; x <= 12; x++) {
		for (let y = 0; y <= 12; y++) {
			poner(x, y, 'grass_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	tile(5, 5).actor = jugador;
});

afterEach(() => {
	usarMediaDePrueba(null);
	usarTiempo(null);
});

describe('el terreno efectivo (RNI-1, RNI-2)', () => {

	test('los datos | el pasto, la tierra, la hojarasca y la arena nievan; el agua se hiela', () => {
		['grass_floor', 'dirt_floor', 'forest_floor', 'sand'].forEach((id) => expect(Definiciones.obtener(id).enInvierno).toBe('snow'));
		['shallow_water', 'deep_water'].forEach((id) => expect(Definiciones.obtener(id).alHelarse).toBe('ice'));
		const hielo = Definiciones.obtener('ice');
		expect(hielo.flags.has('HIELO')).toBe(true);
		expect(hielo.flags.has('AGUA')).toBe(false);
		expect(hielo.flags.has('INTRANSITABLE')).toBe(false);
		expect(hielo.costoMovimiento).toBe(1.5);
	});

	test.each([
		[5, 'grass_floor', 'grass_floor'],
		[UMBRAL_DE_NIEVE - 1, 'grass_floor', 'snow'],
		[UMBRAL_DE_NIEVE - 1, 'deep_water', 'deep_water'],
		[UMBRAL_DE_HIELO - 1, 'deep_water', 'ice'],
		[UMBRAL_DE_HIELO - 1, 'grass_floor', 'snow'],
		[UMBRAL_DE_HIELO - 1, 'stone_floor', 'stone_floor'],
	])('con media %d °C | %s es %s', (media, terreno, efectivo) => {
		usarMediaDePrueba(media);

		expect(poner(3, 3, terreno).terrenoEfectivo.id).toBe(efectivo);
	});

	test('bajo tierra | nunca cambia', () => {
		usarMediaDePrueba(-20);

		expect(poner(3, 3, 'grass_floor', 1).terrenoEfectivo.id).toBe('grass_floor');
	});

	test('la media del día | no cambia con la hora', () => {
		const posicion = tile(3, 3).posicion;
		const aLaMañana = temperaturaMediaDelDia(posicion, (2 * DIA) - (5 * 3_600_000));
		const aLaTarde = temperaturaMediaDelDia(posicion, (2 * DIA) + (3 * 3_600_000));

		expect(aLaTarde).toBe(aLaMañana);
	});

});

describe('el pasto nevado (criterio de aceptación)', () => {

	/** Un lugar de la superficie con media bajo 0 °C en invierno y sobre 0 °C en primavera, en el clima de la semilla. */
	function lugarConInvierno(): PosicionLocal {
		// El medio del invierno: el principio es el día 15 de la primavera.
		const invierno = 91 * DIA;
		const primavera = 0;
		for (let x = -2000; x <= 2000; x += 25) {
			for (let y = -2000; y <= 2000; y += 25) {
				const posicion = obtenerLocal({ x, y, z: 0 });
				if (temperaturaMediaDelDia(posicion, invierno) < UMBRAL_DE_NIEVE && temperaturaMediaDelDia(posicion, primavera) > UMBRAL_DE_NIEVE + 2) {
					return posicion;
				}
			}
		}
		throw new Error('No hay un lugar con invierno');
	}

	test('en invierno, con media bajo 0 | se dibuja y describe como nieve; en primavera vuelve a ser pasto, sin modificar el chunk', () => {
		const posicion = lugarConInvierno();
		const pasto = Mapa.obtenerTile(posicion);
		pasto.terreno = Definiciones.obtener('grass_floor');
		pasto.feature = null;
		pasto.quitarItemsNaturales();
		pasto.actor = null;
		const diferencia = (): unknown => serializarChunks().find((chunk) => chunk.cx === posicion.cx && chunk.cy === posicion.cy);
		const antes = diferencia();
		const nieve = Definiciones.obtener('snow');

		irA('invierno');
		Mapa.refrescarInvierno();

		expect(pasto.terreno.id).toBe('grass_floor');
		expect(pasto.terrenoEfectivo).toBe(nieve);
		expect(pasto.simbolo).toBe(nieve.renderComp.simbolo);
		expect(descripcion(pasto)).toContain('snow');
		expect(diferencia()).toEqual(antes);

		irA('primavera');
		Mapa.refrescarInvierno();

		expect(pasto.terrenoEfectivo.id).toBe('grass_floor');
		expect(pasto.simbolo).toBe(Definiciones.obtener('grass_floor').renderComp.simbolo);
		expect(descripcion(pasto)).toContain(Definiciones.obtener('grass_floor').nombreComp.nombre);
		expect(descripcion(pasto)).not.toContain('snow');
		expect(diferencia()).toEqual(antes);
	});

	test('el EventManager | redibuja el terreno al pasar el día', () => {
		usarMediaDePrueba((_posicion, transcurrido) => (transcurrido >= 3 * DIA ? -10 : 10));
		const pasto = tile(3, 3);
		expect(pasto.terrenoEfectivo.id).toBe('grass_floor');
		EventManager.agregar(jugador);
		EventManager.avanzar();
		EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
		jugador.aiComp.proximoTurno += 4 * DIA;

		EventManager.avanzar();

		expect(pasto.simbolo).toBe(Definiciones.obtener('snow').renderComp.simbolo);
	});

	test('bajo la nieve | no se corta el pasto', () => {
		agregarAlInventario(jugador, EntidadFactory.crearItem('stone_knife' as IdEntidad));
		const pasto = tile(6, 5);
		expect(motivoParaNoRecolectar(jugador, pasto)).toBeUndefined();

		usarMediaDePrueba(-3);

		expect(motivoParaNoRecolectar(jugador, pasto)).toBe('There\'s nothing to gather there.');
	});

});

describe('el lago helado (criterio de aceptación)', () => {

	beforeEach(() => {
		for (let x = 6; x <= 9; x++) {
			for (let y = 3; y <= 7; y++) poner(x, y, 'deep_water');
		}
	});

	test('con media bajo -5 | quien no nada lo cruza caminando sobre el hielo', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		tile(5, 4).actor = goblin;
		const agua = tile(6, 5);
		expect(agua.estaLibre(goblin)).toBe(false);
		const camino = (): number => aStar(obtenerGlobal(tile(5, 5).posicion), obtenerGlobal(tile(10, 5).posicion), { actor: goblin })?.length ?? Infinity;
		expect(camino()).toBeGreaterThan(5);

		usarMediaDePrueba(UMBRAL_DE_HIELO - 1);

		expect(agua.estaLibre(goblin)).toBe(true);
		expect(camino()).toBe(5);
	});

	test('con media bajo -5 | el jugador camina sobre el hielo sin mojarse', () => {
		const agua = tile(6, 5);
		usarMediaDePrueba(UMBRAL_DE_HIELO - 1);

		expect(Acciones.bump(jugador, ESTE)).toBe(true);
		expect(jugador.posicion).toEqual(agua.posicion);
		// El hielo no moja ni cuesta como el agua: 1,5.
		expect(jugador.aiComp.multiplicadorDeCosto).toBeCloseTo(1.5);
		expect(jugador.efectos.some(({ id }) => id === 'wet')).toBe(false);
	});

	test('con media bajo -5 | no se bebe de él', () => {
		jugador.carencias.thirst = 600;
		expect(motivoParaNoBeberAgua(jugador, tile(6, 5).posicion)).toBeUndefined();

		usarMediaDePrueba(UMBRAL_DE_HIELO - 1);

		expect(motivoParaNoBeberAgua(jugador, tile(6, 5).posicion)).toBe('The water is frozen.');
		expect(Actividades.motivoParaEmpezar(jugador, 'beber', { origen: tile(6, 5).posicion })).toBe('The water is frozen.');
	});

	test('si se derrite con alguien encima que no nada | queda donde está', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		usarMediaDePrueba(UMBRAL_DE_HIELO - 1);
		tile(7, 5).actor = goblin;

		usarMediaDePrueba(5);

		expect(tile(7, 5).actor).toBe(goblin);
		expect(puedePisar(goblin, tile(7, 5).terrenoEfectivo)).toBe(false);
	});

	test('si se derrite con el jugador encima | la descripción avisa que no sabe nadar', () => {
		usarMediaDePrueba(UMBRAL_DE_HIELO - 1);
		Acciones.bump(jugador, ESTE);
		const debajo = Mapa.obtenerTile(jugador.posicion);
		expect(descripcion(debajo, jugador)).toContain('ice');

		usarMediaDePrueba(5);

		expect(debajo.actor).toBe(jugador);
		expect(descripcion(debajo, jugador)).toContain('you can\'t swim: you\'ll have to hold your breath.');
	});

	test('sin cargar el chunk | el terreno efectivo también se hiela', () => {
		usarMediaDePrueba(UMBRAL_DE_HIELO - 1);

		expect(terrenoEfectivoEn(Definiciones.obtener('deep_water'), tile(6, 5).posicion).id).toBe('ice');
		expect(Mapa.esTransitableSinCargar(tile(6, 5).posicion)).toBe(true);
	});

});

describe('construir y cavar usan el terreno de verdad (RNI-3)', () => {

	test('construir un muro sobre el pasto nevado | deja el muro', () => {
		usarMediaDePrueba(-3);
		conociendoTodasLasRecetas(jugador);
		const lugar = tile(6, 5);
		expect(lugar.terrenoEfectivo.id).toBe('snow');
		expect(motivoParaConstruirEn(jugador, lugar)).toBeUndefined();

		lugar.terreno = Definiciones.obtener('wooden_wall');

		expect(lugar.terreno.id).toBe('wooden_wall');
		expect(lugar.terrenoEfectivo.id).toBe('wooden_wall');
		expect(lugar.simbolo).toBe(Definiciones.obtener('wooden_wall').renderComp.simbolo);
	});

	test('sobre el lago helado | no se construye: es agua', () => {
		poner(6, 5, 'shallow_water');
		usarMediaDePrueba(UMBRAL_DE_HIELO - 1);

		expect(motivoParaConstruirEn(jugador, tile(6, 5))).toBe('You can\'t build on the shallow water.');
	});

});

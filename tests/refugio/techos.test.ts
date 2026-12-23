import { ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import Avanzar from '../../src/entidades/acciones/Avanzar';
import { motivoParaNoIncendiar } from '../../src/entidades/acciones/Incendiar';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { desarmableDe, nombreDelDesarmable } from '../../src/entidades/construccion/desarmar';
import {
	accionDeLaReceta, completarCrafteo, gerundioDeLaReceta, loQueHaceLaReceta, motivoParaConstruirEn, motivoParaNoCraftear, nombreDeLaReceta,
} from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Fuego } from '../../src/entidades/fuego/Fuego';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { EFICACIA_AL_AIRE_LIBRE, Necesidades } from '../../src/entidades/necesidades/Necesidades';
import {
	ABRIGO_BAJO_TECHO, avanzarTemperatura, calorCercano, EFECTO_MOJADO, partesDeLaSensacion, sensacionTermica,
} from '../../src/entidades/temperatura/temperatura';
import { estaTechado, habitacionDe, TAMAÑO_MAXIMO_DE_HABITACION, tieneApoyo } from '../../src/mapa/habitaciones';
import Mapa from '../../src/mapa/Mapa';
import {
	temperaturaDelAire, temperaturaSinElTiempo, tiempoDelCieloEn, tiempoEn, usarTiempo,
} from '../../src/mapa/meteorologia/meteorologia';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { alcanceDeLaVista, calcularFOV } from '../../src/utils/FOV/FOV';
import { luzNaturalEn } from '../../src/utils/FOV/luz';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';

/**
 * Los techos y las habitaciones cerradas (spec `specs/archivo/56-refugio-y-base.md`, punto 1), en la superficie del chunk del inicio, con el
 * jugador en (10, 10) y todo tierra alrededor.
 */

const MINUTO = 60_000;

function tile(x: number, y: number, z = 0): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

function poner(x: number, y: number, terreno: string, feature: string | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno as IdEntidad);
	elTile.feature = feature ? EntidadFactory.obtenerDefinicion(feature as IdEntidad) : null;
	return elTile;
}

function darle(id: string, cantidad = 1): void {
	agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function cuantos(id: string): number {
	return jugador.inventarioComp.items.filter((item) => item.id === id).reduce((total, item) => total + item.cantidad, 0);
}

function receta(id: string): ReturnType<typeof RegistroDeRecetas.obtener> {
	return RegistroDeRecetas.obtener(id);
}

/** Una cabaña de 3 × 3 (los pisos, de `x` a `x + 2`) con paredes de madera y, en el medio de la pared del este, lo que diga `puerta`. */
function cabaña(x: number, y: number, puerta = 'closed_door'): void {
	for (let i = x - 1; i <= x + 3; i++) {
		for (let j = y - 1; j <= y + 3; j++) {
			const adentro = i >= x && i < x + 3 && j >= y && j < y + 3;
			poner(i, j, adentro ? 'roofed_dirt_floor' : 'wooden_wall');
		}
	}
	poner(x + 3, y + 1, puerta);
}

/** Pone al jugador en ese tile (lo saca de donde estaba). */
function mover(x: number, y: number): void {
	Mapa.obtenerTile(jugador.posicion).actor = null;
	tile(x, y).actor = jugador;
}

let jugador: Actor;
let crafteos: EventosDeJuego['craftear'][];

beforeAll(() => Definiciones.recargar());

beforeEach(() => {
	RNG.setSemilla('techos');
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	EventManager.usarPasosGrandes(false);
	usarTiempo('despejado');
	for (let x = 0; x <= 24; x++) {
		for (let y = 0; y <= 24; y++) {
			tile(x, y).actor = null;
			poner(x, y, 'dirt_floor');
			[...tile(x, y).items].forEach((item) => tile(x, y).quitarItem(item));
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	conociendoTodasLasRecetas(jugador);
	tile(10, 10).actor = jugador;
	crafteos = [];
	Eventos.suscribir('craftear', (datos) => crafteos.push(datos));
});

afterEach(() => {
	usarTiempo(null);
	EventManager.usarPasosGrandes(true);
});

describe('qué está techado y qué sostiene un techo (TCH-1, TCH-2)', () => {

	test('estaTechado | los pisos techados y todo el subsuelo', () => {
		expect(estaTechado(poner(5, 5, 'wooden_floor'))).toBe(true);
		expect(estaTechado(poner(5, 5, 'brick_floor'))).toBe(true);
		expect(estaTechado(poner(5, 5, 'roofed_dirt_floor'))).toBe(true);
		expect(estaTechado(poner(5, 5, 'plank_floor'))).toBe(false);
		expect(estaTechado(poner(5, 5, 'dirt_floor'))).toBe(false);
		expect(estaTechado(tile(5, 5, 1))).toBe(true);
	});

	test('tieneApoyo | un muro o un techo a 3 tiles o menos, en línea recta', () => {
		const lugar = tile(5, 5);
		expect(tieneApoyo(lugar)).toBe(false);

		poner(8, 5, 'wooden_wall');
		expect(tieneApoyo(lugar)).toBe(true);
		poner(8, 5, 'dirt_floor');
		poner(9, 5, 'wooden_wall');
		expect(tieneApoyo(lugar)).toBe(false);
		// En diagonal no.
		poner(6, 6, 'wooden_wall');
		expect(tieneApoyo(lugar)).toBe(false);
		poner(5, 3, 'roofed_dirt_floor');
		expect(tieneApoyo(lugar)).toBe(true);
	});

	test('una reja o una puerta | no sostienen un techo', () => {
		poner(6, 5, 'iron_fence');
		poner(4, 5, 'closed_door');

		expect(tieneApoyo(tile(5, 5))).toBe(false);
	});

});

describe('techar (TCH-3)', () => {

	test('con un muro a 2 tiles | queda techado; a 5, no se puede', () => {
		poner(13, 10, 'wooden_wall');
		expect(motivoParaConstruirEn(jugador, tile(11, 10), receta('roof'))).toBeUndefined();
		expect(motivoParaConstruirEn(jugador, tile(9, 9), receta('roof'))).toBe('There\'s nothing to hold up a roof here.');

		completarConMateriales('roof', tile(11, 10));

		expect(tile(11, 10).terreno.id).toBe('roofed_dirt_floor');
		expect(crafteos[0].tile).toBe(tile(11, 10));
		poner(11, 10, 'dirt_floor');
		poner(13, 10, 'dirt_floor');
		poner(16, 10, 'wooden_wall');
		expect(motivoParaConstruirEn(jugador, tile(11, 10), receta('roof'))).toBe('There\'s nothing to hold up a roof here.');
	});

	test('con la actividad | gasta 2 troncos y 4 ramas en media hora', () => {
		poner(12, 10, 'wooden_wall');
		darle('log', 2);
		darle('branch', 4);
		expect(motivoParaNoCraftear(jugador, receta('roof'), tile(11, 10).posicion)).toMatch(/hammer/);
		darle('stone_hammer');
		expect(receta('roof').tiempo).toBe(1800);

		EventManager.avanzar();
		expect(Actividades.empezar(jugador, 'craftear', { receta: 'roof', origen: tile(11, 10).posicion })).toBe(true);
		avanzarMientrasHaga();

		expect(tile(11, 10).terreno.id).toBe('roofed_dirt_floor');
		expect([cuantos('log'), cuantos('branch')]).toEqual([0, 0]);
	});

	test.each([
		['grass_floor', 'roofed_dirt_floor'],
		['dirt_floor', 'roofed_dirt_floor'],
		['plank_floor', 'wooden_floor'],
	])('sobre %s | queda %s', (antes, despues) => {
		poner(12, 10, 'wooden_wall');
		poner(11, 10, antes);

		completarConMateriales('roof', tile(11, 10));

		expect(tile(11, 10).terreno.id).toBe(despues);
	});

	test('lo que no se techa | lo dice', () => {
		poner(12, 10, 'wooden_wall');
		const motivo = (terreno: string): string => motivoParaConstruirEn(jugador, poner(11, 10, terreno), receta('roof'));

		expect(motivo('stone_floor')).toBe('You can\'t roof the stone floor.');
		expect(motivo('roofed_dirt_floor')).toBe('There\'s already a roof there.');
		expect(motivo('wooden_wall')).toBe('You can\'t roof the wooden wall.');
	});

	test('sobre un mueble y sobre items | se puede techar', () => {
		poner(12, 10, 'wooden_wall');
		const conCama = poner(11, 10, 'dirt_floor', 'straw_bed');
		conCama.agregarItem(EntidadFactory.crearItem('stone'));

		expect(motivoParaConstruirEn(jugador, conCama, receta('roof'))).toBeUndefined();
		completarConMateriales('roof', conCama);
		expect(conCama.feature.id).toBe('straw_bed');
	});

	test('los textos | la receta se llama roof, no como el piso que deja', () => {
		expect(nombreDeLaReceta(receta('roof'))).toBe('roof');
		expect(loQueHaceLaReceta(receta('roof'), { articulo: true })).toBe('a roof');
		expect(accionDeLaReceta(receta('roof'))).toBe('build a roof');
		expect(gerundioDeLaReceta(receta('roof'))).toBe('Building a roof');
	});

	test.each([
		['roofed_dirt_floor', 'dirt_floor'],
		['wooden_floor', 'plank_floor'],
	])('desarmar el techo de %s | devuelve la mitad y queda %s', (techado, sinTecho) => {
		const lugar = poner(11, 10, techado);
		darle('stone_hammer');
		expect(nombreDelDesarmable(desarmableDe(lugar).definicion.id)).toBe('roof');

		calcularFOV(jugador);
		EventManager.avanzar();
		expect(ejecutarAccion(jugador, lugar, 'desarmar')).toBe(true);
		avanzarMientrasHaga();

		expect(lugar.terreno.id).toBe(sinTecho);
		expect([cuantos('log'), cuantos('branch')]).toEqual([1, 2]);
	});

	test('el piso de madera | se construye sin techo; sobre un piso techado, queda techado', () => {
		completarConMateriales('plank_floor', tile(11, 10));
		expect(tile(11, 10).terreno.id).toBe('plank_floor');
		expect(motivoParaConstruirEn(jugador, tile(11, 10), receta('plank_floor'))).toBe('There\'s already a plank floor there.');

		completarConMateriales('plank_floor', poner(11, 11, 'roofed_dirt_floor'));
		expect(tile(11, 11).terreno.id).toBe('wooden_floor');
	});

	/** Termina la receta en ese tile, con sus materiales. */
	function completarConMateriales(id: string, lugar: Tile): void {
		receta(id).componentes.forEach(([{ id: item, cantidad = 1 }]) => darle(item, cantidad));
		completarCrafteo(jugador, receta(id), lugar.posicion);
	}

	function avanzarMientrasHaga(): void {
		for (let i = 0; i < 20000 && Actividades.enCurso(jugador); i++) EventManager.avanzar({ pasosDeActividad: 20 });
	}

});

describe('bajo techo no llega el tiempo (TCH-4, TCH-5)', () => {

	test('tiempoEn | null bajo techo; el cielo sigue siendo el mismo', () => {
		usarTiempo('tormenta');
		const techado = poner(5, 5, 'roofed_dirt_floor');

		expect(tiempoEn(techado.posicion)).toBeNull();
		expect(tiempoDelCieloEn(techado.posicion)).toBe('tormenta');
		expect(tiempoEn(tile(6, 5).posicion)).toBe('tormenta');
	});

	test('un tile de un chunk sin cargar | no lo carga', () => {
		usarTiempo('lluvia');
		const lejos = obtenerLocal({ x: 5000, y: 5000, z: 0 });

		expect(tiempoEn(lejos)).toBe('lluvia');
		expect(Mapa.existeChunk(lejos)).toBe(false);
	});

	test('con lluvia | el jugador bajo techo no se moja, y afuera sí', () => {
		usarTiempo('lluvia');
		poner(10, 10, 'roofed_dirt_floor');
		avanzarTemperatura(jugador, MINUTO);
		expect(Efectos.activos(jugador).some(({ id }) => id === EFECTO_MOJADO)).toBe(false);

		mover(11, 10);
		avanzarTemperatura(jugador, MINUTO);
		expect(Efectos.activos(jugador).some(({ id }) => id === EFECTO_MOJADO)).toBe(true);
	});

	test('con lluvia | bajo techo el fuego arde como siempre y se puede prender', () => {
		usarTiempo('lluvia');
		darle('tinderbox');
		const bajoTecho = poner(11, 10, 'wooden_floor');
		const afuera = poner(9, 10, 'grass_floor');

		expect(motivoParaNoIncendiar(jugador, bajoTecho)).toBeUndefined();
		expect(motivoParaNoIncendiar(jugador, afuera)).toBe('It\'s too wet to start a fire.');

		Fuego.prender(bajoTecho);
		Fuego.prender(afuera);
		for (let i = 0; i < 10; i++) Fuego.avanzar(1000, () => true);
		expect(Fuego.estaArdiendo(bajoTecho)).toBe(true);
		expect(Fuego.estaArdiendo(afuera)).toBe(false);
	});

	test('la niebla y la ventisca | no acortan la vista ni frenan adentro', () => {
		usarTiempo('ventisca');
		const afuera = alcanceDeLaVista(jugador);
		poner(10, 10, 'roofed_dirt_floor');

		expect(afuera).toBe(5);
		expect(alcanceDeLaVista(jugador)).toBeGreaterThan(5);

		poner(11, 10, 'roofed_dirt_floor');
		Avanzar(jugador, tile(10, 10), tile(11, 10));
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(1);
	});

	test('la luz del día | es la misma adentro que afuera', () => {
		usarTiempo('nublado');
		const techado = poner(5, 5, 'roofed_dirt_floor');

		expect(luzNaturalEn(techado.posicion)).toBe(luzNaturalEn(tile(6, 5).posicion));
	});

	test('la sensación térmica | sin lo que enfría la tormenta, y con el abrigo del techo', () => {
		usarTiempo('tormenta');
		const afuera = sensacionTermica(jugador);
		expect(partesDeLaSensacion(jugador).techo).toBe(0);
		poner(10, 10, 'roofed_dirt_floor');

		expect(temperaturaDelAire(jugador.posicion)).toBe(temperaturaSinElTiempo(jugador.posicion));
		expect(partesDeLaSensacion(jugador).techo).toBe(ABRIGO_BAJO_TECHO);
		expect(sensacionTermica(jugador)).toBeCloseTo(afuera + 4 + ABRIGO_BAJO_TECHO);
	});

	test('dormir | bajo techo descansa como siempre; al aire libre, menos', () => {
		expect(Necesidades.eficaciaDelDescanso(jugador)).toBe(EFICACIA_AL_AIRE_LIBRE);

		poner(10, 10, 'roofed_dirt_floor');
		expect(Necesidades.eficaciaDelDescanso(jugador)).toBe(1);
	});

});

describe('las habitaciones cerradas (TCH-6)', () => {

	test('una cabaña de 3 × 3 con la puerta cerrada | es una habitación cerrada de 9 tiles; abierta, no', () => {
		cabaña(4, 4);
		const habitacion = habitacionDe(tile(4, 4));
		expect(habitacion.cerrada).toBe(true);
		expect(habitacion.tiles.size).toBe(9);

		poner(7, 5, 'open_door');
		expect(habitacionDe(tile(4, 4)).cerrada).toBe(false);
		poner(7, 5, 'closed_door');
		expect(habitacionDe(tile(4, 4)).cerrada).toBe(true);
	});

	test('un tile sin techo, una pared o una puerta | no son de una habitación', () => {
		cabaña(4, 4);

		expect(habitacionDe(tile(12, 12))).toBeNull();
		expect(habitacionDe(tile(3, 4))).toBeNull();
		expect(habitacionDe(tile(7, 5))).toBeNull();
	});

	test('con un hueco en la pared o en el techo | no está cerrada', () => {
		cabaña(4, 4);
		poner(5, 5, 'dirt_floor');
		expect(habitacionDe(tile(4, 4)).cerrada).toBe(false);

		cabaña(4, 4);
		poner(4, 3, 'iron_fence');
		expect(habitacionDe(tile(4, 4)).cerrada).toBe(false);
	});

	test('más grande que el máximo | no está cerrada', () => {
		const lado = Math.ceil(Math.sqrt(TAMAÑO_MAXIMO_DE_HABITACION + 1));
		for (let x = 0; x <= lado + 1; x++) {
			for (let y = 0; y <= lado + 1; y++) {
				const borde = x === 0 || y === 0 || x === lado + 1 || y === lado + 1;
				if (x !== 10 || y !== 10) poner(x, y, borde ? 'wooden_wall' : 'roofed_dirt_floor');
			}
		}
		poner(10, 10, 'wooden_wall');

		expect(habitacionDe(tile(1, 1)).cerrada).toBe(false);
	});

	test('la chimenea en una esquina | calienta la más lejana; con la puerta abierta, solo lo que llega a su radio', () => {
		cabaña(4, 4);
		tile(4, 4).feature = EntidadFactory.obtenerDefinicion('fireplace' as IdEntidad);
		mover(6, 6);
		const { grados } = EntidadFactory.obtenerDefinicion('fireplace' as IdEntidad).calor;

		expect(calorCercano(jugador)).toBe(grados);
		expect(partesDeLaSensacion(jugador).fuego).toBe(grados);

		poner(7, 5, 'open_door');
		expect(calorCercano(jugador)).toBeLessThan(grados);
	});

	test('dos fuegos en la habitación | suman', () => {
		cabaña(4, 4);
		tile(4, 4).feature = EntidadFactory.obtenerDefinicion('fireplace' as IdEntidad);
		tile(4, 6).feature = EntidadFactory.obtenerDefinicion('brazier');
		mover(6, 5);

		expect(calorCercano(jugador)).toBe(24);
	});

	test('desde afuera, pegado a la pared | no llega el calor', () => {
		cabaña(4, 4);
		tile(4, 4).feature = EntidadFactory.obtenerDefinicion('fireplace' as IdEntidad);
		mover(2, 4);
		calcularFOV(jugador);

		expect(calorCercano(jugador)).toBe(0);
	});

});

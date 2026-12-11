import EntidadFactory from '../../../src/entidades/EntidadFactory';
import Mapa from '../../../src/mapa/Mapa';
import Tile from '../../../src/mapa/Tile';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { calcularFOV, puedeVer, veElTile } from '../../../src/utils/FOV/FOV';
import { BRILLO_EN_LA_OSCURIDAD, estaIluminado, luzNatural } from '../../../src/utils/FOV/luz';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { actorEn, excavarArea, tile } from '../../entidades/AI-states/mapaDePrueba';

/** La luz y la visión (spec `specs/archivo/luz-y-fuego.md`, punto 2). Bajo tierra (`z = 1`), donde no hay luz natural. */

const FOGATA = () => EntidadFactory.obtenerDefinicion('fogata');

/** Los tiles visibles del jugador como `x,y`, para comparar. */
function visiblesDe(tiles: Set<Tile>): string[] {
	return [...tiles].map((otro) => {
		const { cx, cy, tx, ty } = otro.posicion;
		return `${ (cx * 25) + tx },${ (cy * 25) + ty }`;
	}).sort();
}

beforeEach(() => {
	EventManager.reiniciar();
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
});

describe('la luz natural (LUZ-1)', () => {

	test('bajo tierra | no hay', () => {
		expect(luzNatural(1)).toBe(0);
	});

	test('en la superficie | la de la hora', () => {
		expect(luzNatural(0)).toBe(1);
		Tiempo.fijarTranscurrido(12 * 60 * 60 * 1000);

		expect(luzNatural(0)).toBe(0.1);
	});

});

describe('lo que ve el jugador (LUZ-3)', () => {

	/** Dos habitaciones separadas por una pared en `x = 10`, con una fogata en la de la izquierda. */
	function dosHabitaciones(): void {
		excavarArea(2, 2, 18, 18);
		for (let y = 2; y <= 18; y++) {
			tile(10, y).terreno = EntidadFactory.obtenerDefinicion('pared_tierra');
		}
		tile(7, 10).feature = FOGATA();
	}

	test('una pared iluminada del otro lado | no se ve iluminada desde este', () => {
		dosHabitaciones();
		const jugador = actorEn('jugador', 14, 10);

		calcularFOV(jugador);

		// La fogata la alcanza, pero por la cara que da a la otra habitación.
		expect(estaIluminado(tile(10, 10))).toBe(true);
		expect(jugador.visionComp.campoVisual.has(tile(10, 10))).toBe(true);
		expect(jugador.visionComp.tilesVisibles.has(tile(10, 10))).toBe(false);
		expect(jugador.visionComp.tilesVisibles.has(tile(10, 8))).toBe(false);
	});

	test('una pared iluminada de este lado | se ve iluminada, con su brillo', () => {
		dosHabitaciones();
		const jugador = actorEn('jugador', 4, 10);

		calcularFOV(jugador);

		expect(jugador.visionComp.tilesVisibles.has(tile(10, 10))).toBe(true);
		expect(jugador.visionComp.brillo.get(tile(10, 10))).toBeGreaterThan(BRILLO_EN_LA_OSCURIDAD);
	});

	test('una pared iluminada del otro lado, pero al lado del jugador | se ve como a oscuras', () => {
		dosHabitaciones();
		const jugador = actorEn('jugador', 11, 10);

		calcularFOV(jugador);

		expect(jugador.visionComp.tilesVisibles.has(tile(10, 10))).toBe(true);
		expect(jugador.visionComp.brillo.get(tile(10, 10))).toBe(BRILLO_EN_LA_OSCURIDAD);
	});

	test('una puerta cerrada iluminada del otro lado | tampoco', () => {
		dosHabitaciones();
		tile(10, 10).terreno = EntidadFactory.obtenerDefinicion('puerta_cerrada');
		const jugador = actorEn('jugador', 14, 10);

		calcularFOV(jugador);

		expect(jugador.visionComp.tilesVisibles.has(tile(10, 10))).toBe(false);
	});

	test('bajo tierra, sin luces | solo su tile y los de al lado', () => {
		excavarArea(0, 0, 20, 20);
		const jugador = actorEn('jugador', 10, 10);

		calcularFOV(jugador);

		expect(jugador.visionComp.tilesVisibles.size).toBe(9);
		expect(jugador.visionComp.tilesVisibles.has(tile(11, 11))).toBe(true);
		expect(jugador.visionComp.tilesVisibles.has(tile(12, 10))).toBe(false);
		// El campo visual es el de siempre.
		expect(jugador.visionComp.campoVisual.has(tile(15, 10))).toBe(true);
	});

	test('lo de al lado, a oscuras | se ve con poco brillo', () => {
		excavarArea(0, 0, 20, 20);
		const jugador = actorEn('jugador', 10, 10);

		calcularFOV(jugador);

		expect(jugador.visionComp.brillo.get(tile(11, 10))).toBe(BRILLO_EN_LA_OSCURIDAD);
	});

	test('una fogata a 6 tiles en un pasillo | la ve, y lo que ilumina hasta su radio', () => {
		excavarArea(0, 10, 30, 10);
		const jugador = actorEn('jugador', 2, 10);
		tile(8, 10).feature = FOGATA();

		calcularFOV(jugador);

		const visibles = jugador.visionComp.tilesVisibles;
		expect(visibles.has(tile(8, 10))).toBe(true);
		// El radio de la fogata es 6: llega hasta el tile 14 y hasta el 2.
		expect(visibles.has(tile(14, 10))).toBe(true);
		expect(visibles.has(tile(15, 10))).toBe(false);
		expect(visibles.has(tile(5, 10))).toBe(true);
		// Las paredes del pasillo que ilumina, también.
		expect(visibles.has(tile(8, 9))).toBe(true);
	});

	test('el brillo | 1 junto a la fogata y menos lejos', () => {
		excavarArea(0, 10, 30, 10);
		const jugador = actorEn('jugador', 2, 10);
		tile(8, 10).feature = FOGATA();

		calcularFOV(jugador);

		const { brillo } = jugador.visionComp;
		expect(brillo.get(tile(8, 10))).toBe(1);
		expect(brillo.get(tile(13, 10))).toBeLessThan(brillo.get(tile(9, 10)));
		expect(brillo.get(tile(14, 10))).toBeCloseTo(0.4);
	});

	test('una fogata detrás de una pared | no ilumina lo que tapa la pared', () => {
		excavarArea(0, 0, 20, 20);
		for (let y = 0; y <= 20; y++) tile(10, y).terreno = EntidadFactory.obtenerDefinicion('pared_tierra');
		tile(12, 5).feature = FOGATA();

		expect(estaIluminado(tile(14, 5))).toBe(true);
		expect(estaIluminado(tile(10, 5))).toBe(true);
		expect(estaIluminado(tile(8, 5))).toBe(false);
	});

	test('lo que no ve por la oscuridad | no lo recuerda', () => {
		excavarArea(0, 0, 20, 20);
		const jugador = actorEn('jugador', 10, 10);

		calcularFOV(jugador);

		expect(jugador.visionComp.memoria.has(tile(11, 11))).toBe(true);
		expect(jugador.visionComp.memoria.has(tile(14, 10))).toBe(false);
	});

	test('en la superficie a mediodía | ve todo su campo visual', () => {
		const jugador = EntidadFactory.crearEntidad('jugador');
		Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 }).actor = jugador;

		calcularFOV(jugador);

		expect(visiblesDe(jugador.visionComp.tilesVisibles)).toEqual(visiblesDe(jugador.visionComp.campoVisual));
	});

	test('en la superficie a medianoche | solo lo de al lado', () => {
		Tiempo.fijarTranscurrido(12 * 60 * 60 * 1000);
		const jugador = EntidadFactory.crearEntidad('jugador');
		const origen = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 });
		origen.actor = jugador;

		calcularFOV(jugador);

		expect(jugador.visionComp.tilesVisibles.size).toBeLessThanOrEqual(9);
		expect(jugador.visionComp.tilesVisibles.has(origen)).toBe(true);
	});

});

describe('los NPC y la oscuridad (LUZ-4)', () => {

	test('un goblin a 4 tiles en la oscuridad | ve al jugador, y el jugador no lo ve a él', () => {
		excavarArea(0, 10, 30, 10);
		const jugador = actorEn('jugador', 2, 10);
		const goblin = actorEn('goblin', 6, 10);
		calcularFOV(jugador);

		expect(puedeVer(goblin, jugador)).toBe(true);
		expect(puedeVer(jugador, goblin)).toBe(false);
	});

	test('un goblin a 8 tiles | ve al jugador solo si está iluminado', () => {
		excavarArea(0, 10, 30, 10);
		const jugador = actorEn('jugador', 2, 10);
		const goblin = actorEn('goblin', 10, 10);
		calcularFOV(jugador);

		expect(puedeVer(goblin, jugador)).toBe(false);

		tile(1, 10).feature = FOGATA();
		calcularFOV(jugador);

		expect(puedeVer(goblin, jugador)).toBe(true);
	});

	test('un esqueleto a 5 tiles en la oscuridad | no ve al jugador; a 4, sí', () => {
		excavarArea(0, 10, 30, 10);
		const jugador = actorEn('jugador', 2, 10);
		const esqueleto = actorEn('esqueleto', 7, 10);
		calcularFOV(jugador);

		expect(puedeVer(esqueleto, jugador)).toBe(false);

		const otro = actorEn('esqueleto', 6, 10);

		expect(puedeVer(otro, jugador)).toBe(true);
	});

	test('entre dos NPC a oscuras | el goblin ve al zombi a 4 y el zombi no lo ve a él', () => {
		excavarArea(0, 10, 30, 10);
		const goblin = actorEn('goblin', 2, 10);
		const zombi = actorEn('zombi', 6, 10);

		expect(puedeVer(goblin, zombi)).toBe(true);
		expect(puedeVer(zombi, goblin)).toBe(false);
	});

	test('veElTile de un NPC | un tile a oscuras lejos no lo ve; iluminado, sí', () => {
		excavarArea(0, 10, 30, 10);
		const goblin = actorEn('goblin', 2, 10);

		expect(veElTile(goblin, tile(9, 10))).toBe(false);

		tile(10, 10).feature = FOGATA();

		expect(veElTile(goblin, tile(9, 10))).toBe(true);
	});

});

describe('recalcular cuando cambia la luz (LUZ-5)', () => {

	test('poner una fogata en la acción del jugador | al terminarla, ve lo que ilumina', () => {
		excavarArea(0, 10, 30, 10);
		const jugador = actorEn('jugador', 2, 10);
		calcularFOV(jugador);
		EventManager.agregar(jugador);

		EventManager.accionDelJugador(() => {
			tile(8, 10).feature = FOGATA();
			return true;
		});

		expect(jugador.visionComp.tilesVisibles.has(tile(10, 10))).toBe(true);
	});

	test('quitar la fogata | al terminar la acción, deja de verlo', () => {
		excavarArea(0, 10, 30, 10);
		const jugador = actorEn('jugador', 2, 10);
		tile(8, 10).feature = FOGATA();
		calcularFOV(jugador);
		EventManager.agregar(jugador);

		EventManager.accionDelJugador(() => {
			tile(8, 10).feature = null;
			return true;
		});

		expect(jugador.visionComp.tilesVisibles.has(tile(10, 10))).toBe(false);
	});

	test('abrir una puerta | deja pasar la luz', () => {
		excavarArea(0, 10, 30, 10);
		const jugador = actorEn('jugador', 2, 10);
		tile(6, 10).terreno = EntidadFactory.obtenerDefinicion('puerta_cerrada');
		tile(9, 10).feature = FOGATA();
		calcularFOV(jugador);

		expect(jugador.visionComp.tilesVisibles.has(tile(8, 10))).toBe(false);

		EventManager.agregar(jugador);
		EventManager.accionDelJugador(() => {
			tile(6, 10).terreno = EntidadFactory.obtenerDefinicion('puerta_abierta');
			return true;
		});

		expect(jugador.visionComp.tilesVisibles.has(tile(8, 10))).toBe(true);
	});

	test('el anochecer en la superficie | al avanzar el reloj, deja de ver lo lejano', () => {
		// Un claro: el terreno de la superficie depende de la semilla, y podría taparle la vista.
		excavarArea(2, 2, 22, 22, 0);
		const jugador = actorEn('jugador', 12, 12, 0);
		calcularFOV(jugador);
		const deDia = jugador.visionComp.tilesVisibles.size;
		Tiempo.fijarTranscurrido((12 * 60 * 60 * 1000) - 2000);
		jugador.aiComp.proximoTurno = 5000;

		// El reloj avanza hasta el turno del jugador: ya es de noche.
		EventManager.avanzar();

		expect(deDia).toBeGreaterThan(9);
		expect(jugador.visionComp.tilesVisibles.size).toBeLessThanOrEqual(9);
	});

});

import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { forzarTiempo, IDS_DE_TIEMPO, IdTiempo, TIPOS_DE_TIEMPO, usarTiempo } from '../../../src/mapa/meteorologia/meteorologia';
import Mapa from '../../../src/mapa/Mapa';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { calcularFOV, refrescarVisionSiCambioLaLuz } from '../../../src/utils/FOV/FOV';
import { BRILLO_EN_LA_OSCURIDAD, estaIluminado, hayLuzNatural, luzNaturalEn, usarLuzNatural } from '../../../src/utils/FOV/luz';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { actorEn, excavarArea, tile } from '../../entidades/AI-states/mapaDePrueba';

/** La luz del sol que deja pasar cada tiempo (`docs/luz-y-fuego.md`). */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
/** La partida empieza a mediodía: las 20:00, cuando el sol todavía ilumina pero queda poca luz. */
const AL_ANOCHECER = 8 * HORA;

beforeEach(() => {
	EventManager.reiniciar();
	Mapa.reiniciar();
	Tiempo.reiniciar();
	usarTiempo('despejado');
	excavarArea(2, 2, 22, 22, 0);
});

afterEach(() => {
	usarTiempo(null);
	forzarTiempo(null);
	usarLuzNatural(null);
});

describe('la luz del sol según el tiempo', () => {

	const luzCon = (id: IdTiempo): number => {
		usarTiempo(id);
		return luzNaturalEn(tile(12, 12, 0).posicion);
	};

	test('a mediodía | despejado llega entera; con cualquier otro tiempo, algo menos, sin dejar de iluminar', () => {
		expect(luzCon('despejado')).toBe(1);
		IDS_DE_TIEMPO.filter((id) => id !== 'despejado').forEach((id) => {
			expect(luzCon(id)).toBe(TIPOS_DE_TIEMPO[id].luz);
			expect(luzCon(id)).toBeLessThan(1);
			expect(luzCon(id)).toBeGreaterThanOrEqual(0.5);
			expect(estaIluminado(tile(12, 12, 0))).toBe(true);
		});
	});

	test('cuanto más cerrado el cielo | menos luz', () => {
		expect(luzCon('nublado')).toBeGreaterThan(luzCon('lluvia'));
		expect(luzCon('lluvia')).toBeGreaterThan(luzCon('tormenta'));
		expect(luzCon('nieve')).toBeGreaterThan(luzCon('ventisca'));
	});

	test('bajo tierra | no hay, haga el tiempo que haga', () => {
		usarTiempo('tormenta');

		expect(luzNaturalEn(tile(12, 12, 1).posicion)).toBe(0);
	});

	test('con la luz fijada por el test | el tiempo no la cambia', () => {
		usarLuzNatural(() => 1);

		expect(luzCon('tormenta')).toBe(1);
	});

	test('al anochecer | con tormenta oscurece antes', () => {
		Tiempo.fijarTranscurrido(AL_ANOCHECER);
		const { posicion } = tile(12, 12, 0);

		expect(hayLuzNatural(posicion)).toBe(true);
		expect(estaIluminado(tile(12, 12, 0))).toBe(true);

		usarTiempo('tormenta');

		expect(hayLuzNatural(posicion)).toBe(false);
		expect(estaIluminado(tile(12, 12, 0))).toBe(false);
	});

});

describe('lo que ve el jugador', () => {

	test('el brillo de cada tile | es el del tiempo que hace en él', () => {
		usarTiempo(({ tx }) => (tx >= 14 ? 'tormenta' : 'despejado'));
		const jugador = actorEn('jugador', 12, 12, 0);

		calcularFOV(jugador);

		expect(jugador.visionComp.brillo.get(tile(13, 12, 0))).toBe(1);
		expect(jugador.visionComp.brillo.get(tile(14, 12, 0))).toBe(TIPOS_DE_TIEMPO.tormenta.luz);
	});

	test('al anochecer, con la tormenta más allá | no ve lo que está bajo ella', () => {
		Tiempo.fijarTranscurrido(AL_ANOCHECER);
		usarTiempo(({ tx }) => (tx >= 16 ? 'tormenta' : 'despejado'));
		const jugador = actorEn('jugador', 12, 12, 0);

		calcularFOV(jugador);

		expect(jugador.visionComp.tilesVisibles.has(tile(15, 12, 0))).toBe(true);
		expect(jugador.visionComp.tilesVisibles.has(tile(16, 12, 0))).toBe(false);
	});

	test('una fogata | ilumina igual aunque haya tormenta', () => {
		usarTiempo('tormenta');
		tile(15, 12, 0).feature = EntidadFactory.obtenerDefinicion('fogata');
		const jugador = actorEn('jugador', 12, 12, 0);

		calcularFOV(jugador);

		expect(jugador.visionComp.brillo.get(tile(15, 12, 0))).toBe(1);
	});

	test('de noche | lo de al lado se ve igual con cualquier tiempo', () => {
		Tiempo.fijarTranscurrido(12 * HORA);
		usarTiempo('tormenta');
		const jugador = actorEn('jugador', 12, 12, 0);

		calcularFOV(jugador);

		expect(jugador.visionComp.brillo.get(tile(13, 12, 0))).toBe(BRILLO_EN_LA_OSCURIDAD);
	});

});

describe('recalcular cuando cambia el tiempo', () => {

	function jugadorEnLaCola() {
		const jugador = actorEn('jugador', 12, 12, 0);
		EventManager.agregar(jugador);
		calcularFOV(jugador);
		return jugador;
	}

	test('se nubla donde está el jugador | cambia el brillo, aunque el alcance sea el mismo', () => {
		const jugador = jugadorEnLaCola();

		usarTiempo('nublado');
		refrescarVisionSiCambioLaLuz();

		expect(jugador.visionComp.brillo.get(tile(13, 12, 0))).toBe(TIPOS_DE_TIEMPO.nublado.luz);
	});

	test('el tiempo forzado por el debug | también cuenta', () => {
		usarTiempo(null);
		const jugador = jugadorEnLaCola();

		forzarTiempo('tormenta');
		refrescarVisionSiCambioLaLuz();

		expect(jugador.visionComp.brillo.get(tile(13, 12, 0))).toBe(TIPOS_DE_TIEMPO.tormenta.luz);
	});

	test('se nubla solo a lo lejos | se ve al minuto siguiente, sin que el jugador se mueva', () => {
		const jugador = jugadorEnLaCola();

		usarTiempo(({ tx }) => (tx >= 16 ? 'nublado' : 'despejado'));
		Tiempo.fijarTranscurrido(MINUTO);
		refrescarVisionSiCambioLaLuz();

		expect(jugador.visionComp.brillo.get(tile(13, 12, 0))).toBe(1);
		expect(jugador.visionComp.brillo.get(tile(16, 12, 0))).toBe(TIPOS_DE_TIEMPO.nublado.luz);
	});

	test('pasa un minuto con el mismo tiempo | no recalcula', () => {
		const jugador = jugadorEnLaCola();
		const { tilesVisibles } = jugador.visionComp;

		Tiempo.fijarTranscurrido(MINUTO);
		refrescarVisionSiCambioLaLuz();

		expect(jugador.visionComp.tilesVisibles).toBe(tilesVisibles);
	});

	test('sin ningún cambio | no recalcula', () => {
		const jugador = jugadorEnLaCola();
		const { tilesVisibles } = jugador.visionComp;

		refrescarVisionSiCambioLaLuz();

		expect(jugador.visionComp.tilesVisibles).toBe(tilesVisibles);
	});

});

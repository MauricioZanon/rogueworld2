import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { completarRecoleccion, motivoParaNoRecolectar } from '../../src/entidades/recoleccion';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import { diasDeCrecimiento, rebrotar, rebrotarCargados } from '../../src/mapa/rebrotes';
import { RegistroDeRebrotes } from '../../src/mapa/registroDeRebrotes';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { estacionEn, fechaDelJuego } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';

/** Las plantas vuelven a dar (spec `specs/archivo/53-renovacion-del-mundo.md`, punto 1). En `z = 1`, salvo el guardado. */

const DIA = 24 * 3_600_000;

function tile(x: number, y: number, z = 1): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

function poner(x: number, y: number, terreno: IdEntidad, feature: string | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	elTile.feature = feature ? Definiciones.obtener(feature) : null;
	return elTile;
}

/** Avanza el reloj hasta ese día de esa estación del año en curso (o del siguiente, si ya pasó), a mediodía. */
function irA(estacion: 'primavera' | 'verano' | 'otono' | 'invierno', dia: number): void {
	for (let i = 0; i < 400 && !(fechaDelJuego().estacion === estacion && fechaDelJuego().dia === dia); i++) {
		Tiempo.avanzar(DIA);
	}
	expect(estacionEn()).toBe(estacion);
}

let jugador: Actor;

describe('en un mapa armado a mano', () => {

	beforeEach(() => {
		RNG.setSemilla('rebrotes');
		Mapa.reiniciar();
		Tiempo.reiniciar();
		Eventos.reiniciar();
		EventManager.reiniciar();
		for (let x = 0; x <= 6; x++) {
			for (let y = 0; y <= 6; y++) poner(x, y, 'dirt_floor');
		}
		jugador = EntidadFactory.crearEntidad('player');
		tile(3, 3).actor = jugador;
	});

	describe('los días de crecimiento (RNR-3)', () => {

		test('sin estaciones | cuentan todos los días', () => {
			expect(diasDeCrecimiento(0, 45 * DIA)).toBeCloseTo(45);
		});

		test('del principio (primavera, día 15) a 50 días | 45,5 de primavera y verano', () => {
			// Quedan 15,5 días de primavera y 30 de verano; los 4,5 restantes son de otoño.
			expect(diasDeCrecimiento(0, 50 * DIA, ['primavera', 'verano'])).toBeCloseTo(45.5);
		});

		test('un año entero | 60 días de primavera y verano', () => {
			expect(diasDeCrecimiento(3 * DIA, 123 * DIA, ['primavera', 'verano'])).toBeCloseTo(60);
		});

	});

	describe('cosechar deja la feature cosechada (RNR-1, RNR-2)', () => {

		test('un arbusto de bayas en primavera | queda picked_berry_bush, con la hora en que cambió', () => {
			const arbusto = poner(4, 3, 'dirt_floor', 'berry_bush');
			Tiempo.avanzar(3 * DIA);

			completarRecoleccion(jugador, arbusto, 'feature');

			expect(arbusto.feature.id).toBe('picked_berry_bush');
			expect(arbusto.cambioEn).toBe(Tiempo.obtenerTranscurrido());
			expect(RegistroDeRebrotes.todos()).toContain(arbusto);
		});

		test.each([
			['yarrow_plant', 'picked_yarrow'],
			['glowcap_cluster', 'picked_glowcaps'],
			['bitterroot_plant', 'dug_bitterroot'],
			['waterweed', 'picked_waterweed'],
			['reeds', 'cut_reeds'],
		])('%s | queda %s, que vuelve a ser la planta', (planta, cosechada) => {
			expect(Definiciones.obtener(planta).recoleccion.queda).toBe(cosechada);
			expect(Definiciones.obtener(cosechada).rebrota.a).toBe(planta);
		});

		test('la flor de escarcha | se junta en invierno y deja picked_frostbloom', () => {
			irA('invierno', 5);
			const flor = poner(4, 3, 'dirt_floor', 'frostbloom_plant');

			expect(motivoParaNoRecolectar(jugador, flor)).toBeUndefined();
			completarRecoleccion(jugador, flor, 'feature');
			expect(flor.feature.id).toBe('picked_frostbloom');
		});

		test('poner otra feature | olvida cuándo cambió', () => {
			const arbusto = poner(4, 3, 'dirt_floor', 'berry_bush');
			completarRecoleccion(jugador, arbusto, 'feature');

			arbusto.feature = null;

			expect(arbusto.cambioEn).toBeUndefined();
			expect(RegistroDeRebrotes.todos()).not.toContain(arbusto);
		});

	});

	describe('vuelve a dar (criterios de aceptación)', () => {

		test('cosechado en primavera | a los 10 días de primavera y verano vuelve a berry_bush', () => {
			const arbusto = poner(4, 3, 'dirt_floor', 'berry_bush');
			completarRecoleccion(jugador, arbusto, 'feature');

			Tiempo.avanzar((10 * DIA) - 60_000);
			expect(rebrotar(arbusto)).toBe(false);
			expect(arbusto.feature.id).toBe('picked_berry_bush');

			Tiempo.avanzar(60_000);
			expect(rebrotar(arbusto)).toBe(true);
			expect(arbusto.feature.id).toBe('berry_bush');
			expect(arbusto.cambioEn).toBeUndefined();
		});

		test('cosechado a fines del verano | no vuelve en otoño ni en invierno, y sí a los días que faltan de la primavera', () => {
			irA('verano', 28);
			const arbusto = poner(4, 3, 'dirt_floor', 'berry_bush');
			completarRecoleccion(jugador, arbusto, 'feature');
			// Quedan 2,5 días de verano: le faltan 7,5 de la primavera siguiente.

			irA('invierno', 30);
			rebrotarCargados();
			expect(arbusto.feature.id).toBe('picked_berry_bush');

			irA('primavera', 7);
			rebrotarCargados();
			expect(arbusto.feature.id).toBe('picked_berry_bush');

			Tiempo.avanzar(DIA);
			rebrotarCargados();
			expect(arbusto.feature.id).toBe('berry_bush');
		});

		test('un árbol talado | no vuelve', () => {
			const arbol = poner(4, 3, 'tree');
			jugador.inventarioComp.items.push(EntidadFactory.crearItem('axe'));
			completarRecoleccion(jugador, arbol, 'terreno');

			Tiempo.avanzar(400 * DIA);
			rebrotarCargados();

			expect(arbol.terreno.id).toBe('grass_floor');
			expect(arbol.cambioEn).toBeUndefined();
		});

		test('con el EventManager | se revisa cada hora de juego', () => {
			const arbusto = poner(4, 3, 'dirt_floor', 'berry_bush');
			completarRecoleccion(jugador, arbusto, 'feature');
			EventManager.avanzar();
			EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
			// El próximo turno del jugador, 10 días después: el reloj salta hasta ahí.
			jugador.aiComp.proximoTurno += 10 * DIA;

			EventManager.avanzar();

			expect(arbusto.feature.id).toBe('berry_bush');
		});

	});

	describe('fuera de estación no se junta (RNR-5)', () => {

		test('bayas en otoño | There are no berries this time of year.', () => {
			irA('otono', 3);
			const arbusto = poner(4, 3, 'dirt_floor', 'berry_bush');

			expect(motivoParaNoRecolectar(jugador, arbusto)).toBe('There are no berries this time of year.');
		});

		test('bayas en verano | se juntan', () => {
			irA('verano', 3);
			const arbusto = poner(4, 3, 'dirt_floor', 'berry_bush');

			expect(motivoParaNoRecolectar(jugador, arbusto)).toBeUndefined();
		});

		test('el hongo luminoso, sin estaciones | se junta en invierno', () => {
			irA('invierno', 3);
			const hongos = poner(4, 3, 'dirt_floor', 'glowcap_cluster');

			expect(motivoParaNoRecolectar(jugador, hongos)).toBeUndefined();
		});

	});

});

describe('en una partida (guardar y cargar, descargar el chunk)', () => {

	let arbusto: Tile;

	beforeEach(() => {
		RNG.setSemilla('rebrotes');
		comenzarNuevaPartida();
		jugador = useStore.getState().player as Actor;
		arbusto = Mapa.buscarTileLibreCercano(jugador.posicion, 10, (candidato) => candidato !== Mapa.obtenerTile(jugador.posicion));
		arbusto.feature = Definiciones.obtener('berry_bush');
		completarRecoleccion(jugador, arbusto, 'feature');
	});

	test('guardar y cargar conserva el cambioEn | y el arbusto vuelve en la misma fecha', () => {
		const cambioEn = arbusto.cambioEn;
		const datos = JSON.parse(JSON.stringify(capturarPartida()));

		restaurarPartida(datos);
		const cargado = Mapa.obtenerTile(arbusto.posicion);

		expect(cargado).not.toBe(arbusto);
		expect(cargado.feature.id).toBe('picked_berry_bush');
		expect(cargado.cambioEn).toBe(cambioEn);
		Tiempo.fijarTranscurrido(cambioEn + (10 * DIA) - 60_000);
		rebrotarCargados();
		expect(cargado.feature.id).toBe('picked_berry_bush');
		Tiempo.fijarTranscurrido(cambioEn + (10 * DIA));
		rebrotarCargados();
		expect(cargado.feature.id).toBe('berry_bush');
	});

	test('un chunk descargado | vuelve a dar al cargarlo, con lo que creció mientras tanto', () => {
		const { posicion } = arbusto;
		// Lejos del chunk del arbusto: se descarga (solo hay dormidos ahí).
		const lejos = { ...posicion, cx: posicion.cx + 20 };
		for (let i = 0; i < 100 && Mapa.existeChunk(posicion); i++) Mapa.descargarLejanos(lejos);
		expect(Mapa.existeChunk(posicion)).toBe(false);

		Tiempo.avanzar(11 * DIA);
		const cargado = Mapa.obtenerTile(posicion);

		expect(cargado.feature.id).toBe('berry_bush');
	});

});

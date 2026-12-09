import Acciones from '../../../src/entidades/acciones/Acciones';
import { Actividades } from '../../../src/entidades/actividades/Actividades';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { ESTE } from '../../../src/mapa/Direcciones';
import Mapa from '../../../src/mapa/Mapa';
import { aplicarDireccion } from '../../../src/mapa/Posicion';
import { useStore } from '../../../src/store/store';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { AlmacenDePartida, almacenEnMemoria, usarAlmacen } from '../../../src/utils/partida/almacen';
import { PartidaGuardada } from '../../../src/utils/partida/guardado';
import { obtenerModo } from '../../../src/utils/partida/modo';
import { comenzarNuevaPartida } from '../../../src/utils/partida/nuevaPartida';
import { AUTOGUARDADO_CADA_MS, Partida } from '../../../src/utils/partida/Partida';
import RNG from '../../../src/utils/RNG/RNG';

let almacen: AlmacenDePartida;

async function guardada(): Promise<PartidaGuardada | null> {
	const texto = await almacen.leer();
	return texto === null ? null : JSON.parse(texto);
}

function jugador(): Entidad {
	return useStore.getState().player;
}

/** Un turno del jugador que lo lleva al nivel 1 (a la cueva). */
function bajarALaCueva(): void {
	EventManager.avanzar();
	EventManager.accionDelJugador((j) => {
		Mapa.obtenerTile(j.posicion).actor = null;
		Mapa.buscarTileLibreCercano({ cx: 0, cy: -4, cz: 1, tx: 0, ty: 0 }).actor = j;
		return true;
	});
	EventManager.avanzar();
}

function esperar(turnos = 1): void {
	for (let i = 0; i < turnos; i++) {
		EventManager.avanzar();
		EventManager.accionDelJugador((j) => Acciones.esperar(j));
	}
	EventManager.avanzar();
}

beforeEach(() => {
	almacen = almacenEnMemoria();
	usarAlmacen(almacen);
	RNG.setSemilla('partida');
	Eventos.reiniciar();
	useStore.setState({ ventana: null });
});

afterEach(() => {
	usarAlmacen(null);
});

describe('empezar y continuar (PART-3)', () => {

	test('empezar una partida | la guarda en el acto, en ese modo', async () => {
		await Partida.empezarNueva('explorador');

		expect((await guardada()).modo).toBe('explorador');
		expect(obtenerModo()).toBe('explorador');
		expect(useStore.getState().modoDePartida).toBe('explorador');
		expect(EventManager.obtenerJugador()).toBe(jugador());
	});

	test('empezar otra | reemplaza la guardada', async () => {
		await Partida.empezarNueva('explorador');

		await Partida.empezarNueva('normal');

		expect((await guardada()).modo).toBe('normal');
	});

	test('continuar | carga lo guardado: el jugador está donde estaba', async () => {
		await Partida.empezarNueva('normal');
		EventManager.accionDelJugador((j) => Acciones.bump(j, ESTE));
		const posicion = { ...jugador().posicion };
		await Partida.guardar();
		comenzarNuevaPartida();

		await Partida.continuar();

		expect(jugador().posicion).toEqual(posicion);
		expect(Mapa.obtenerTile(posicion).actor).toBe(jugador());
	});

	test('continuar sin partida guardada | error', async () => {
		await expect(Partida.continuar()).rejects.toThrow(/No hay ninguna partida guardada/);
	});

	test('continuar con una partida inválida | error que lo dice, y la guardada sigue ahí', async () => {
		await almacen.escribir('{"version": 999}');

		await expect(Partida.continuar()).rejects.toThrow(/versión/);
		expect(await almacen.leer()).toBe('{"version": 999}');
	});

});

describe('la partida guardada para el menú (PART-1)', () => {

	test('sin partida | ninguna', async () => {
		expect(await Partida.leerGuardada()).toEqual({ tipo: 'ninguna' });
	});

	test('una partida | válida', async () => {
		await Partida.empezarNueva('normal');

		expect(await Partida.leerGuardada()).toEqual({ tipo: 'valida' });
	});

	test('un texto que no es JSON o con otra versión | inválida, con el motivo', async () => {
		await almacen.escribir('{ no es json');
		const rota = await Partida.leerGuardada();
		await almacen.escribir('{"version": 999}');
		const vieja = await Partida.leerGuardada();

		expect(rota).toEqual({ tipo: 'invalida', motivo: expect.stringMatching(/no se puede leer/) });
		expect(vieja).toEqual({ tipo: 'invalida', motivo: expect.stringMatching(/versión/) });
	});

});

describe('autoguardado (PART-5)', () => {

	let inicio: number;

	beforeEach(async () => {
		await Partida.empezarNueva('normal');
		inicio = performance.now();
		await almacen.borrar();
	});

	test('recién guardada | no guarda; pasado el intervalo, sí', async () => {
		esperar();

		expect(Partida.autoguardarSiHaceFalta(inicio + 1000)).toBe(false);
		expect(Partida.autoguardarSiHaceFalta(inicio + AUTOGUARDADO_CADA_MS)).toBe(true);
		await Partida.escrituraEnCurso();
		expect(await guardada()).not.toBeNull();
		expect(Partida.autoguardarSiHaceFalta(inicio + AUTOGUARDADO_CADA_MS + 1000)).toBe(false);
	});

	test('el jugador cambió de nivel | guarda; en el mismo nivel, no otra vez', async () => {
		bajarALaCueva();

		expect(Partida.autoguardarSiHaceFalta(inicio + 1000)).toBe(true);
		await Partida.escrituraEnCurso();
		expect((await guardada()).actores.find((actor) => actor.definicion === 'jugador').posicion.cz).toBe(1);
		esperar();
		expect(Partida.autoguardarSiHaceFalta(inicio + 2000)).toBe(false);
	});

	test('con una escritura en curso | no guarda otra vez', () => {
		expect(Partida.autoguardarSiHaceFalta(inicio + AUTOGUARDADO_CADA_MS)).toBe(true);

		expect(Partida.autoguardarSiHaceFalta(inicio + (2 * AUTOGUARDADO_CADA_MS))).toBe(false);
	});

	test('con una ventana abierta, con un camino, en una actividad o con la partida terminada | no guarda', () => {
		const tarde = inicio + (10 * AUTOGUARDADO_CADA_MS);

		useStore.setState({ ventana: { tipo: 'ayuda' } });
		expect(Partida.autoguardarSiHaceFalta(tarde)).toBe(false);
		useStore.setState({ ventana: null });

		jugador().movimientoComp.path = [Mapa.obtenerTile(aplicarDireccion(jugador().posicion, ESTE))];
		expect(Partida.autoguardarSiHaceFalta(tarde)).toBe(false);
		jugador().movimientoComp.path = [];

		jugador().actividad = { id: 'descansar', transcurrido: 0, duracion: 60_000 };
		expect(Actividades.enCurso(jugador())).toBe(true);
		expect(Partida.autoguardarSiHaceFalta(tarde)).toBe(false);
		Actividades.descartar(jugador());

		Acciones.morir(jugador());
		expect(Partida.autoguardarSiHaceFalta(tarde)).toBe(false);
	});

	test('no es el turno del jugador | no guarda', () => {
		// Entra a la cola con el turno actual: actúa antes que el jugador, que acaba de esperar.
		EntidadFactory.crearEntidad('goblin');
		EventManager.accionDelJugador((j) => Acciones.esperar(j));

		expect(EventManager.esTurnoDelJugador()).toBe(false);
		expect(Partida.autoguardarSiHaceFalta(inicio + (10 * AUTOGUARDADO_CADA_MS))).toBe(false);
	});

});

describe('morir (PART-6)', () => {

	test('en el modo normal | se borra la partida guardada, y no se vuelve a guardar', async () => {
		await Partida.empezarNueva('normal');
		Acciones.morir(jugador());

		await Partida.alTerminar();
		await Partida.guardar();

		expect(await almacen.leer()).toBeNull();
	});

	test('en el explorador | se conserva, y cargarla vuelve al estado guardado', async () => {
		await Partida.empezarNueva('explorador');
		const posicion = { ...jugador().posicion };
		EventManager.accionDelJugador((j) => Acciones.bump(j, ESTE));
		const muerto = jugador();
		Acciones.morir(muerto);

		await Partida.alTerminar();
		await Partida.guardar();
		expect((await guardada()).actores.find((actor) => actor.definicion === 'jugador').posicion).toEqual(posicion);

		await Partida.continuar();

		expect(EventManager.partidaTerminada()).toBe(false);
		expect(jugador()).not.toBe(muerto);
		expect(jugador().posicion).toEqual(posicion);
		expect(useStore.getState().partidaTerminada).toBe(false);
	});

	test('la partida sigue | alTerminar no hace nada', async () => {
		await Partida.empezarNueva('normal');

		await Partida.alTerminar();

		expect(await almacen.leer()).not.toBeNull();
	});

});

describe('cerrar la ventana (PART-4)', () => {

	test('beforeunload | guarda la partida en curso', async () => {
		await Partida.empezarNueva('normal');
		await almacen.borrar();
		const soltar = Partida.guardarAlCerrar();

		window.dispatchEvent(new Event('beforeunload'));
		soltar();

		expect(await guardada()).not.toBeNull();
	});

	test('beforeunload con la partida terminada | no guarda', async () => {
		await Partida.empezarNueva('explorador');
		await almacen.borrar();
		Acciones.morir(jugador());
		const soltar = Partida.guardarAlCerrar();

		window.dispatchEvent(new Event('beforeunload'));
		soltar();

		expect(await almacen.leer()).toBeNull();
	});

	test('después de soltarlo | no guarda', async () => {
		await Partida.empezarNueva('normal');
		await almacen.borrar();
		Partida.guardarAlCerrar()();

		window.dispatchEvent(new Event('beforeunload'));

		expect(await almacen.leer()).toBeNull();
	});

});

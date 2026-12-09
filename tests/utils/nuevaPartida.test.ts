import Acciones from '../../src/entidades/acciones/Acciones';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { MensajeConsola } from '../../src/vistas/gamescreen/utils/MensajeConsola';

describe('nueva partida (B9)', () => {

	beforeEach(() => {
		RNG.setSemilla('nueva partida');
	});

	test('después de jugar y morir | empieza otra vez a la hora inicial, sin mensajes y con la partida activa', () => {
		comenzarNuevaPartida();
		const horaInicial = Tiempo.obtenerHora();
		const luzInicial = Tiempo.obtenerLuzNatural();
		const primerJugador = useStore.getState().player;
		// Se juega un rato: pasa el tiempo, hay mensajes y el jugador muere.
		Tiempo.avanzar(5, 'hour');
		useStore.getState().agregarMensajeALaConsola(new MensajeConsola());
		useStore.getState().setMirada({ posicion: { ...primerJugador.posicion }, descripcion: ['You'] });
		Acciones.morir(primerJugador);

		comenzarNuevaPartida();

		expect(useStore.getState().mirada).toBeNull();

		expect(Tiempo.obtenerHora()).toBe(horaInicial);
		expect(Tiempo.obtenerLuzNatural()).toBe(luzInicial);
		expect(useStore.getState().mensajesConsola).toEqual([]);
		expect(EventManager.partidaTerminada()).toBe(false);
		const jugador = useStore.getState().player;
		expect(jugador).not.toBe(primerJugador);
		expect(Mapa.obtenerTile(jugador.posicion).actor).toBe(jugador);
		expect(EventManager.obtenerCola()).toContain(jugador);
		expect(EventManager.obtenerCola()).not.toContain(primerJugador);
	});

	test('dos partidas seguidas | empiezan en la misma fecha', () => {
		comenzarNuevaPartida();
		const fecha = Tiempo.obtenerFecha();
		Tiempo.avanzar(3, 'day');

		comenzarNuevaPartida();

		expect(Tiempo.obtenerFecha().isSame(fecha)).toBe(true);
	});

});

describe('Tiempo.reiniciar', () => {

	test('después de avanzar | vuelve a la fecha inicial, que no depende del día real', () => {
		Tiempo.avanzar(10, 'hour');

		Tiempo.reiniciar();

		expect(Tiempo.obtenerFecha().format('YYYY-MM-DD HH:mm:ss')).toBe('2000-01-01 12:00:00');
	});

});

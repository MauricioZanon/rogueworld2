import { useStore } from '../../src/store/store';
import { MensajeConsola } from '../../src/vistas/gamescreen/utils/MensajeConsola';

function crearMensaje(texto: string): MensajeConsola {
	const mensaje = new MensajeConsola();
	mensaje.agregar({ texto });
	return mensaje;
}

beforeEach(() => {
	useStore.setState({ mensajesConsola: [] });
});

describe('agregarMensajeALaConsola', () => {

	test('agregar un mensaje | el estado anterior no cambia y el nuevo tiene otro array (CONS-1)', () => {
		useStore.getState().agregarMensajeALaConsola(crearMensaje('primero'));
		const estadoAnterior = useStore.getState();
		const mensajesAnteriores = [...estadoAnterior.mensajesConsola];

		useStore.getState().agregarMensajeALaConsola(crearMensaje('segundo'));

		expect(estadoAnterior.mensajesConsola).toEqual(mensajesAnteriores);
		expect(useStore.getState().mensajesConsola).not.toBe(estadoAnterior.mensajesConsola);
		expect(useStore.getState().mensajesConsola).toHaveLength(2);
	});

	test('agregar A y después B | B queda primero (CONS-2)', () => {
		const a = crearMensaje('A');
		const b = crearMensaje('B');

		useStore.getState().agregarMensajeALaConsola(a);
		useStore.getState().agregarMensajeALaConsola(b);

		expect(useStore.getState().mensajesConsola).toEqual([b, a]);
		expect(useStore.getState().mensajesConsola[0]).toBe(b);
	});

	test('el resto del estado se conserva', () => {
		const player = useStore.getState().player;

		useStore.getState().agregarMensajeALaConsola(crearMensaje('hola'));

		expect(useStore.getState().player).toBe(player);
		expect(typeof useStore.getState().usarComoPlayer).toBe('function');
	});

});

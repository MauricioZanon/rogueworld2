import { MAX_MENSAJES_CONSOLA, useStore } from '../../src/store/store';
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

	test('con la consola llena | descarta el mensaje más viejo', () => {
		const mensajes = Array.from({ length: MAX_MENSAJES_CONSOLA + 1 }, (_, i) => crearMensaje(String(i)));

		mensajes.forEach((mensaje) => useStore.getState().agregarMensajeALaConsola(mensaje));

		const consola = useStore.getState().mensajesConsola;
		expect(consola).toHaveLength(MAX_MENSAJES_CONSOLA);
		expect(consola[0]).toBe(mensajes[MAX_MENSAJES_CONSOLA]);
		expect(consola).not.toContain(mensajes[0]);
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

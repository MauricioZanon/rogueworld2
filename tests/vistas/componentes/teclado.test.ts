import { fireEvent } from '@testing-library/react';
import { capturarTeclado, reiniciarTeclado } from '../../../src/vistas/componentes/teclado';

function teclear(key: string): void {
	fireEvent.keyDown(window, { key });
}

beforeEach(() => {
	reiniciarTeclado();
});

describe('el teclado tiene un dueño por vez (VENT-4)', () => {

	test('un manejador | recibe los keydown de la ventana', () => {
		const juego = jest.fn();
		capturarTeclado(juego);

		teclear('g');

		expect(juego).toHaveBeenCalledTimes(1);
		expect(juego.mock.calls[0][0].key).toBe('g');
	});

	test('dos manejadores | solo el de arriba recibe la tecla', () => {
		const juego = jest.fn();
		const ventana = jest.fn();
		capturarTeclado(juego);
		capturarTeclado(ventana);

		teclear('Escape');

		expect(ventana).toHaveBeenCalledTimes(1);
		expect(juego).not.toHaveBeenCalled();
	});

	test('al soltar el de arriba | el dueño vuelve a ser el anterior', () => {
		const juego = jest.fn();
		const ventana = jest.fn();
		capturarTeclado(juego);
		const soltar = capturarTeclado(ventana);

		soltar();
		teclear('g');

		expect(juego).toHaveBeenCalledTimes(1);
		expect(ventana).not.toHaveBeenCalled();
	});

	test('el manejador de arriba se suelta mientras atiende la tecla | la tecla no llega al de abajo', () => {
		const juego = jest.fn();
		capturarTeclado(juego);
		const soltar = capturarTeclado(() => soltar());

		teclear('Escape');

		expect(juego).not.toHaveBeenCalled();
	});

	test('soltar uno que no es el de arriba | quita ese y el de arriba sigue siendo el dueño', () => {
		const juego = jest.fn();
		const ventana = jest.fn();
		const soltarJuego = capturarTeclado(juego);
		capturarTeclado(ventana);

		soltarJuego();
		teclear('g');

		expect(ventana).toHaveBeenCalledTimes(1);
		expect(juego).not.toHaveBeenCalled();
	});

	test('capturar al fondo | queda debajo de los que ya estaban', () => {
		const juego = jest.fn();
		const ventana = jest.fn();
		capturarTeclado(ventana);
		capturarTeclado(juego, { alFondo: true });

		teclear('g');

		expect(ventana).toHaveBeenCalledTimes(1);
		expect(juego).not.toHaveBeenCalled();
	});

	test('sin manejadores | nadie escucha el teclado', () => {
		const juego = jest.fn();
		capturarTeclado(juego)();

		teclear('g');

		expect(juego).not.toHaveBeenCalled();
	});

});

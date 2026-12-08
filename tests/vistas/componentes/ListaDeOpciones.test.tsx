import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import ListaDeOpciones, { Opcion } from '../../../src/vistas/componentes/ListaDeOpciones';
import { reiniciarTeclado } from '../../../src/vistas/componentes/teclado';

function teclear(key: string, code = ''): void {
	fireEvent.keyDown(window, { key, code });
}

const OPCIONES: Opcion[] = [
	{ id: 'pan', texto: 'Pan', letra: 'a' },
	{ id: 'daga', texto: 'Daga', letra: 'b' },
	{ id: 'hueso', texto: 'Hueso', letra: 'c' },
];

let alElegir: jest.Mock;

function renderizar(opciones: Opcion[] = OPCIONES): void {
	render(<ListaDeOpciones etiqueta="Items" opciones={ opciones } alElegir={ alElegir } />);
}

function resaltada(): string {
	return screen.getByRole('option', { selected: true }).textContent;
}

beforeEach(() => {
	reiniciarTeclado();
	alElegir = jest.fn();
});

describe('ListaDeOpciones (VENT-1)', () => {

	test('la flecha abajo y Enter | eligen la segunda', () => {
		renderizar();

		teclear('ArrowDown');
		teclear('Enter');

		expect(alElegir).toHaveBeenCalledTimes(1);
		expect(alElegir.mock.calls[0][0].id).toBe('daga');
	});

	test('la letra c | elige la tercera', () => {
		renderizar();

		teclear('c');

		expect(alElegir.mock.calls[0][0].id).toBe('hueso');
	});

	test('un clic | elige la primera', () => {
		renderizar();

		fireEvent.click(screen.getByRole('option', { name: /Pan/ }));

		expect(alElegir.mock.calls[0][0].id).toBe('pan');
	});

	test('muestra la letra de cada opción', () => {
		renderizar();

		expect(screen.getByRole('option', { name: /Daga/ })).toHaveTextContent('b)');
	});

	test('la resaltada empieza en la primera y sigue a las flechas, dando la vuelta', () => {
		renderizar();
		expect(resaltada()).toMatch(/Pan/);

		teclear('ArrowUp');
		expect(resaltada()).toMatch(/Hueso/);

		teclear('ArrowDown');
		expect(resaltada()).toMatch(/Pan/);
	});

	test('el 2 y el 8 del numpad | también mueven la resaltada', () => {
		renderizar();

		teclear('2', 'Numpad2');
		expect(resaltada()).toMatch(/Daga/);

		teclear('8', 'Numpad8');
		expect(resaltada()).toMatch(/Pan/);
	});

	test('la resaltada sigue al mouse', () => {
		renderizar();

		fireEvent.mouseEnter(screen.getByRole('option', { name: /Hueso/ }));

		expect(resaltada()).toMatch(/Hueso/);
	});

	test('una opción con la tecla de un comando | la muestra y se elige con ella', () => {
		renderizar([{ id: 'soltar', texto: 'Soltar', teclas: ['d'] }, { id: 'otra', texto: 'Otra' }]);

		expect(screen.getByRole('option', { name: /Soltar/ })).toHaveTextContent('(d)');

		teclear('d');

		expect(alElegir.mock.calls[0][0].id).toBe('soltar');
	});

	test('una letra o una tecla que no es de ninguna opción | no elige nada', () => {
		renderizar();

		teclear('z');
		teclear('g');

		expect(alElegir).not.toHaveBeenCalled();
	});

	describe('una opción deshabilitada', () => {

		const CON_DESHABILITADA: Opcion[] = [
			{ id: 'pan', texto: 'Pan', letra: 'a' },
			{ id: 'yunque', texto: 'Yunque', letra: 'b', motivo: 'Pesa demasiado.' },
		];

		test('se ve su motivo al lado', () => {
			renderizar(CON_DESHABILITADA);

			const opcion = screen.getByRole('option', { name: /Yunque/ });
			expect(opcion).toHaveTextContent('Pesa demasiado.');
			expect(opcion).toHaveAttribute('aria-disabled', 'true');
		});

		test('el clic no la elige y muestra su motivo', () => {
			renderizar(CON_DESHABILITADA);

			fireEvent.click(screen.getByRole('option', { name: /Yunque/ }));

			expect(alElegir).not.toHaveBeenCalled();
			expect(screen.getByRole('status')).toHaveTextContent('Pesa demasiado.');
		});

		test('la letra o Enter | no la eligen', () => {
			renderizar(CON_DESHABILITADA);

			teclear('b');
			teclear('Enter');

			expect(alElegir).not.toHaveBeenCalled();
			expect(screen.getByRole('status')).toHaveTextContent('Pesa demasiado.');
		});

	});

});

import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import ListaDeOpciones, { Opcion } from '../../../src/vistas/componentes/ListaDeOpciones';
import { reiniciarTeclado } from '../../../src/vistas/componentes/teclado';

function teclear(key: string, code = ''): void {
	fireEvent.keyDown(window, { key, code });
}

const OPCIONES: Opcion[] = [
	{ id: 'bread', texto: 'Pan', letra: 'a' },
	{ id: 'daga', texto: 'Daga', letra: 'b' },
	{ id: 'bone', texto: 'Hueso', letra: 'c' },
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

		expect(alElegir.mock.calls[0][0].id).toBe('bone');
	});

	test('un clic | elige la primera', () => {
		renderizar();

		fireEvent.click(screen.getByRole('option', { name: /Pan/ }));

		expect(alElegir.mock.calls[0][0].id).toBe('bread');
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

	test('pasar el mouse | no la resalta; un clic sí', () => {
		renderizar();

		fireEvent.mouseEnter(screen.getByRole('option', { name: /Hueso/ }));
		fireEvent.mouseOver(screen.getByRole('option', { name: /Hueso/ }));
		expect(resaltada()).toMatch(/Pan/);

		fireEvent.click(screen.getByRole('option', { name: /Hueso/ }));
		expect(resaltada()).toMatch(/Hueso/);
	});

	test('una opción con la tecla de un comando | la muestra y se elige con ella', () => {
		renderizar([{ id: 'soltar', texto: 'Drop', teclas: ['d'] }, { id: 'otra', texto: 'Otra' }]);

		expect(screen.getByRole('option', { name: /Drop/ })).toHaveTextContent('(d)');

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
			{ id: 'bread', texto: 'Pan', letra: 'a' },
			{ id: 'anvil', texto: 'Yunque', letra: 'b', motivo: 'Pesa demasiado.' },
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

describe('el detalle al lado de la lista', () => {

	const CON_DETALLE: Opcion[] = [
		{ id: 'fuerza', texto: 'Fuerza', detalle: ['Suma al daño.'] },
		{ id: 'nada', texto: 'Nada' },
		{ id: 'esquiva', texto: 'Esquiva', detalle: ['Te aparta de los golpes.', 'Esquiva 10: DEX 10'] },
	];

	function renderizarAlLado(): HTMLElement {
		const { container } = render(<ListaDeOpciones etiqueta="Stats" opciones={ CON_DETALLE } alElegir={ alElegir } detalleAlLado />);
		return container;
	}

	test('el panel del detalle siempre está, también vacío, para que el tamaño no cambie', () => {
		const container = renderizarAlLado();

		expect(container.querySelector('.lista-de-opciones.detalle-al-lado')).not.toBeNull();
		expect(container.querySelector('.lista-detalle')).toHaveTextContent('Suma al daño.');

		teclear('ArrowDown');

		expect(container.querySelector('.lista-detalle')).not.toBeNull();
		expect(container.querySelector('.lista-detalle')).toHaveTextContent('');

		fireEvent.click(screen.getByRole('option', { name: 'Esquiva' }));

		expect(container.querySelector('.lista-detalle')).toHaveTextContent('Te aparta de los golpes.Esquiva 10: DEX 10');
	});

	test('sin detalleAlLado y sin detalle | no dibuja el panel', () => {
		const { container } = render(<ListaDeOpciones etiqueta="Items" opciones={ OPCIONES } alElegir={ alElegir } />);

		expect(container.querySelector('.lista-detalle')).toBeNull();
	});

});

describe('la opción resaltada con las flechas se ve', () => {

	test('moverse con las flechas | la lleva a la vista de la lista', () => {
		// jsdom no lo tiene: sin él, la lista no lo llama.
		const original = Element.prototype.scrollIntoView;
		const scrollIntoView = jest.fn();
		Element.prototype.scrollIntoView = scrollIntoView;
		renderizar();

		teclear('ArrowDown');

		expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
		expect(scrollIntoView.mock.contexts[scrollIntoView.mock.contexts.length - 1]).toHaveTextContent('Daga');
		Element.prototype.scrollIntoView = original;
	});

});

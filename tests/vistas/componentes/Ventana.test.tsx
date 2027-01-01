import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import DialogoDeConfirmacion from '../../../src/vistas/componentes/DialogoDeConfirmacion';
import ListaDeOpciones from '../../../src/vistas/componentes/ListaDeOpciones';
import { capturarTeclado, reiniciarTeclado } from '../../../src/vistas/componentes/teclado';
import Ventana from '../../../src/vistas/componentes/Ventana';

function teclear(key: string, code = ''): void {
	fireEvent.keyDown(window, { key, code });
}

let juego: jest.Mock;

beforeEach(() => {
	reiniciarTeclado();
	juego = jest.fn();
	capturarTeclado(juego);
});

describe('Ventana (VENT-2, VENT-4)', () => {

	test('muestra el título, el contenido y el botón para cerrar con su tecla', () => {
		render(<Ventana titulo="Inventory" alCerrar={ jest.fn() }>contenido</Ventana>);

		expect(screen.getByRole('dialog', { name: 'Inventory' })).toHaveTextContent('contenido');
		expect(screen.getByRole('button', { name: /Close/ })).toHaveTextContent('× Esc');
	});

	test('Escape | la cierra y la tecla no llega al juego', () => {
		const alCerrar = jest.fn();
		render(<Ventana titulo="Inventory" alCerrar={ alCerrar }>contenido</Ventana>);

		teclear('Escape');

		expect(alCerrar).toHaveBeenCalledTimes(1);
		expect(juego).not.toHaveBeenCalled();
	});

	test('el botón | la cierra', () => {
		const alCerrar = jest.fn();
		render(<Ventana titulo="Inventory" alCerrar={ alCerrar }>contenido</Ventana>);

		fireEvent.click(screen.getByRole('button', { name: /Close/ }));

		expect(alCerrar).toHaveBeenCalledTimes(1);
	});

	test('abierta | ninguna tecla llega al juego', () => {
		render(<Ventana titulo="Inventory" alCerrar={ jest.fn() }>contenido</Ventana>);

		teclear('6', 'Numpad6');
		teclear('g');

		expect(juego).not.toHaveBeenCalled();
	});

	test('al desmontarse | el juego vuelve a recibir las teclas', () => {
		const { unmount } = render(<Ventana titulo="Inventory" alCerrar={ jest.fn() }>contenido</Ventana>);

		unmount();
		teclear('g');

		expect(juego).toHaveBeenCalledTimes(1);
	});

	test('con una lista adentro | la lista recibe las teclas y Escape cierra la ventana', () => {
		const alCerrar = jest.fn();
		const alElegir = jest.fn();
		render(
			<Ventana titulo="Inventory" alCerrar={ alCerrar }>
				<ListaDeOpciones etiqueta="Items" opciones={ [{ id: 'bread', texto: 'Pan', letra: 'a' }] } alElegir={ alElegir } />
			</Ventana>
		);

		teclear('a');
		teclear('Escape');

		expect(alElegir).toHaveBeenCalledTimes(1);
		expect(alCerrar).toHaveBeenCalledTimes(1);
		expect(juego).not.toHaveBeenCalled();
	});

	test('con dos listas | la última recibe las teclas primero y la otra, las que no usa', () => {
		const elegirItem = jest.fn();
		const elegirAccion = jest.fn();
		render(
			<Ventana titulo="Inventory" alCerrar={ jest.fn() }>
				<ListaDeOpciones etiqueta="Items" opciones={ [{ id: 'bread', texto: 'Pan', letra: 'a' }] } alElegir={ elegirItem } />
				<ListaDeOpciones etiqueta="Actions" opciones={ [{ id: 'soltar', texto: 'Drop', teclas: ['d'] }] } alElegir={ elegirAccion } />
			</Ventana>
		);

		teclear('Enter');
		teclear('a');

		expect(elegirAccion).toHaveBeenCalledTimes(1);
		expect(elegirItem).toHaveBeenCalledTimes(1);
	});

	test('un paso del contenido que usa Escape (cancelar) | lo recibe antes que la ventana, que no se cierra', () => {
		const alCerrar = jest.fn();
		const cancelar = jest.fn();
		render(
			<Ventana titulo="Options" alCerrar={ alCerrar }>
				<ListaDeOpciones etiqueta="Actions" opciones={ [{ id: 'volver', texto: 'Back', teclas: ['Escape'] }] } alElegir={ cancelar } />
			</Ventana>
		);

		teclear('Escape');

		expect(cancelar).toHaveBeenCalledTimes(1);
		expect(alCerrar).not.toHaveBeenCalled();
	});

	test('un diálogo dentro de la ventana | se queda con las teclas: no llegan a la lista de debajo', () => {
		const alElegir = jest.fn();
		const alResponder = jest.fn();
		render(
			<Ventana titulo="Options" alCerrar={ jest.fn() }>
				<ListaDeOpciones etiqueta="Items" opciones={ [{ id: 'bread', texto: 'Pan', letra: 'a' }] } alElegir={ alElegir } />
				<DialogoDeConfirmacion pregunta="¿Seguro?" alResponder={ alResponder } />
			</Ventana>
		);

		teclear('a');
		teclear('Escape');

		expect(alElegir).not.toHaveBeenCalled();
		expect(alResponder).toHaveBeenCalledWith(false);
	});

	test('las teclas que no usa ninguna lista | van a la ventana (alPresionarTecla)', () => {
		const alPresionarTecla = jest.fn(() => true);
		render(<Ventana titulo="Inventory" alCerrar={ jest.fn() } alPresionarTecla={ alPresionarTecla }>contenido</Ventana>);

		teclear('i');

		expect(alPresionarTecla).toHaveBeenCalledWith('i', expect.objectContaining({ key: 'i' }));
	});

	test('un clic fuera | la cierra', () => {
		const alCerrar = jest.fn();
		render(<Ventana titulo="Inventory" alCerrar={ alCerrar }>contenido</Ventana>);

		fireEvent.click(screen.getByTestId('fondo-de-ventana'));

		expect(alCerrar).toHaveBeenCalledTimes(1);
	});

	test('un clic adentro | no la cierra', () => {
		const alCerrar = jest.fn();
		render(<Ventana titulo="Inventory" alCerrar={ alCerrar }>contenido</Ventana>);

		fireEvent.click(screen.getByRole('dialog'));

		expect(alCerrar).not.toHaveBeenCalled();
	});

});

describe('DialogoDeConfirmacion (VENT-3)', () => {

	let alResponder: jest.Mock;

	function renderizar(): void {
		render(<DialogoDeConfirmacion pregunta="¿Abandonar la partida?" alResponder={ alResponder } />);
	}

	beforeEach(() => {
		alResponder = jest.fn();
	});

	test('muestra la pregunta y los dos botones con sus teclas', () => {
		renderizar();

		expect(screen.getByRole('alertdialog')).toHaveTextContent('¿Abandonar la partida?');
		expect(screen.getByRole('button', { name: 'Yes (Enter)' })).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'No (Esc)' })).toBeInTheDocument();
	});

	test.each([
		['el botón Sí', true, () => fireEvent.click(screen.getByRole('button', { name: /Yes/ }))],
		['Enter', true, () => teclear('Enter')],
		['el botón No', false, () => fireEvent.click(screen.getByRole('button', { name: /No/ }))],
		['Escape', false, () => teclear('Escape')],
		['un clic fuera', false, () => fireEvent.click(screen.getByTestId('fondo-de-ventana'))],
	])('%s | responde %s', (_, respuesta, accion) => {
		renderizar();

		accion();

		expect(alResponder).toHaveBeenCalledTimes(1);
		expect(alResponder).toHaveBeenCalledWith(respuesta);
		expect(juego).not.toHaveBeenCalled();
	});

	test('otras teclas | no responden ni llegan al juego', () => {
		renderizar();

		teclear('s');

		expect(alResponder).not.toHaveBeenCalled();
		expect(juego).not.toHaveBeenCalled();
	});

});

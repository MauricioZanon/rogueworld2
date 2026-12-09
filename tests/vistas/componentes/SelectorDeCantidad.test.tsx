import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import SelectorDeCantidad from '../../../src/vistas/componentes/SelectorDeCantidad';
import { reiniciarTeclado } from '../../../src/vistas/componentes/teclado';
import Ventana from '../../../src/vistas/componentes/Ventana';

function teclear(key: string, code = ''): void {
	fireEvent.keyDown(window, { key, code });
}

let alConfirmar: jest.Mock;
let alCancelar: jest.Mock;

function renderizar(props: Partial<React.ComponentProps<typeof SelectorDeCantidad>> = {}): void {
	render(<SelectorDeCantidad maximo={ 30 } alConfirmar={ alConfirmar } alCancelar={ alCancelar } { ...props } />);
}

function valor(): string {
	return (screen.getByRole('textbox', { name: 'Cantidad' }) as HTMLInputElement).value;
}

function aceptar(): HTMLElement {
	return screen.getByRole('button', { name: /Aceptar/ });
}

beforeEach(() => {
	reiniciarTeclado();
	alConfirmar = jest.fn();
	alCancelar = jest.fn();
});

describe('SelectorDeCantidad (PILI-2)', () => {

	test('empieza en el máximo y lo muestra', () => {
		renderizar();

		expect(valor()).toBe('30');
		expect(screen.getByText('de 30')).toBeInTheDocument();
	});

	test('con inicial | empieza ahí', () => {
		renderizar({ inicial: 4 });

		expect(valor()).toBe('4');
	});

	test('− y ↓ restan, sin bajar de 1', () => {
		renderizar({ inicial: 2 });

		fireEvent.click(screen.getByRole('button', { name: 'Uno menos' }));
		expect(valor()).toBe('1');
		teclear('ArrowDown');
		teclear('ArrowLeft');
		expect(valor()).toBe('1');
	});

	test('+ y ↑ suman, sin pasar del máximo', () => {
		renderizar({ inicial: 28 });

		fireEvent.click(screen.getByRole('button', { name: 'Uno más' }));
		teclear('ArrowUp');
		teclear('ArrowRight');

		expect(valor()).toBe('30');
	});

	test('escribir 1 y 2 | 12 (el primer dígito reemplaza el número)', () => {
		renderizar();

		teclear('1');
		teclear('2');

		expect(valor()).toBe('12');
	});

	test('el numpad | también escribe', () => {
		renderizar();

		teclear('7', 'Numpad7');

		expect(valor()).toBe('7');
	});

	test('escribir 99 con máximo 30 | 30', () => {
		renderizar();

		teclear('9');
		teclear('9');

		expect(valor()).toBe('30');
	});

	test('Retroceso hasta vaciarlo | Aceptar deshabilitado y Enter no hace nada', () => {
		renderizar({ inicial: 12 });

		teclear('Backspace');
		teclear('Backspace');

		expect(valor()).toBe('');
		expect(aceptar()).toBeDisabled();
		teclear('Enter');
		expect(alConfirmar).not.toHaveBeenCalled();
	});

	test('Inicio | 1; Fin y Todo | el máximo', () => {
		renderizar({ inicial: 12 });

		teclear('Home');
		expect(valor()).toBe('1');
		teclear('End');
		expect(valor()).toBe('30');
		teclear('Home');
		fireEvent.click(screen.getByRole('button', { name: 'Todo' }));
		expect(valor()).toBe('30');
	});

	test('Enter y Aceptar | confirman con la cantidad', () => {
		renderizar({ inicial: 5 });

		teclear('Enter');
		fireEvent.click(aceptar());

		expect(alConfirmar.mock.calls).toEqual([[5], [5]]);
	});

	test('Escape y Cancelar | cancelan', () => {
		renderizar();

		teclear('Escape');
		fireEvent.click(screen.getByRole('button', { name: /Cancelar/ }));

		expect(alCancelar).toHaveBeenCalledTimes(2);
		expect(alConfirmar).not.toHaveBeenCalled();
	});

	test('escribir en el campo | cambia la cantidad, sin pasar del máximo', () => {
		renderizar();

		fireEvent.change(screen.getByRole('textbox', { name: 'Cantidad' }), { target: { value: '45' } });

		expect(valor()).toBe('30');
	});

	test('el detalle | muestra lo que dice de la cantidad elegida', () => {
		renderizar({ inicial: 3, detalle: (cantidad) => `${ cantidad * 2 } kg` });

		expect(screen.getByText('6 kg')).toBeInTheDocument();
		teclear('ArrowUp');
		expect(screen.getByText('8 kg')).toBeInTheDocument();
	});

	test('dentro de una ventana | Escape cancela sin cerrar la ventana, y las letras no llegan a la ventana', () => {
		const alCerrar = jest.fn();
		const alPresionarTecla = jest.fn(() => false);
		render(
			<Ventana titulo="Prueba" alCerrar={ alCerrar } alPresionarTecla={ alPresionarTecla }>
				<SelectorDeCantidad maximo={ 30 } alConfirmar={ alConfirmar } alCancelar={ alCancelar } />
			</Ventana>
		);

		teclear('Escape');
		teclear('i');

		expect(alCancelar).toHaveBeenCalledTimes(1);
		expect(alCerrar).not.toHaveBeenCalled();
		expect(alPresionarTecla).not.toHaveBeenCalled();
	});

});

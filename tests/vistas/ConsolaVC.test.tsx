import { act, render } from '@testing-library/react';
import React from 'react';
import { useStore } from '../../src/store/store';
import ConsolaVC from '../../src/vistas/gamescreen/components/ConsolaVC';
import { MensajeConsola } from '../../src/vistas/gamescreen/utils/MensajeConsola';

function crearMensaje(texto: string): MensajeConsola {
	const mensaje = new MensajeConsola();
	mensaje.agregar({ texto });
	return mensaje;
}

function textosMostrados(contenedor: HTMLElement): string[] {
	return Array.from(contenedor.querySelectorAll('.mensaje-consola')).map((elemento) => elemento.textContent.trim());
}

beforeEach(() => {
	useStore.setState({ mensajesConsola: [] });
});

describe('consola (B4)', () => {

	test('se agregan A y después B | muestra B y después A', () => {
		const { container } = render(<ConsolaVC />);

		act(() => useStore.getState().agregarMensajeALaConsola(crearMensaje('A')));
		act(() => useStore.getState().agregarMensajeALaConsola(crearMensaje('B')));

		expect(textosMostrados(container)).toEqual(['B', 'A']);
	});

	test('tres mensajes con el mismo texto que el anterior | se ven todos, el último primero', () => {
		const { container } = render(<ConsolaVC />);

		['uno', 'dos', 'tres'].forEach((texto) => {
			act(() => useStore.getState().agregarMensajeALaConsola(crearMensaje(texto)));
		});

		expect(textosMostrados(container)).toEqual(['tres', 'dos', 'uno']);
	});

	test('cada mensaje tiene un id distinto', () => {
		expect(crearMensaje('a').id).not.toBe(crearMensaje('a').id);
	});

});

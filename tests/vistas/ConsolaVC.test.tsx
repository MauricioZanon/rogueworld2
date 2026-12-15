import { act, render } from '@testing-library/react';
import React from 'react';
import { useStore } from '../../src/store/store';
import ConsolaVC from '../../src/vistas/gamescreen/components/ConsolaVC';
import { COLORES_CONSOLA, MensajeConsola } from '../../src/vistas/gamescreen/utils/MensajeConsola';

function crearMensaje(texto: string, turno = 1): MensajeConsola {
	const mensaje = new MensajeConsola(turno);
	mensaje.agregar({ texto });
	return mensaje;
}

function textosMostrados(contenedor: HTMLElement): string[] {
	return Array.from(contenedor.querySelectorAll('.mensaje-consola')).map((elemento) => elemento.textContent.trim());
}

function agregar(mensaje: MensajeConsola): void {
	act(() => useStore.getState().agregarMensajeALaConsola(mensaje));
}

beforeEach(() => {
	useStore.setState({ mensajesConsola: [] });
});

describe('consola (B4)', () => {

	test('se agregan A y después B | muestra B y después A', () => {
		const { container } = render(<ConsolaVC />);

		agregar(crearMensaje('A'));
		agregar(crearMensaje('B'));

		expect(textosMostrados(container)).toEqual(['B', 'A']);
	});

	test('tres mensajes con el mismo texto que el anterior | se ven todos, el último primero', () => {
		const { container } = render(<ConsolaVC />);

		['uno', 'dos', 'tres'].forEach((texto) => agregar(crearMensaje(texto)));

		expect(textosMostrados(container)).toEqual(['tres', 'dos', 'uno']);
	});

	test('cada mensaje tiene un id distinto', () => {
		expect(crearMensaje('a').id).not.toBe(crearMensaje('a').id);
	});

});

describe('la consola dividida por turnos (CONT-1, CONT-2 de `specs/archivo/mejoras-de-interfaz.md`)', () => {

	function bloques(contenedor: HTMLElement): string[][] {
		return Array.from(contenedor.querySelectorAll('.turno-consola')).map((bloque) => textosMostrados(bloque as HTMLElement));
	}

	test('dos mensajes del mismo turno, en un bloque; uno de otro turno, en otro; lo nuevo primero', () => {
		const { container } = render(<ConsolaVC />);

		agregar(crearMensaje('You hit the goblin.', 1));
		agregar(crearMensaje('The goblin hits you.', 1));
		agregar(crearMensaje('You miss the goblin.', 2));

		expect(bloques(container)).toEqual([['You miss the goblin.'], ['The goblin hits you.', 'You hit the goblin.']]);
	});

	test('solo el bloque del turno más reciente no está apagado', () => {
		const { container } = render(<ConsolaVC />);

		agregar(crearMensaje('a', 1));
		agregar(crearMensaje('b', 2));
		agregar(crearMensaje('c', 3));

		const clases = Array.from(container.querySelectorAll('.turno-consola')).map((bloque) => bloque.classList.contains('turno-anterior'));
		expect(clases).toEqual([false, true, true]);
	});

	test('un mensaje nuevo | lleva el turno del jugador en curso', () => {
		expect(MensajeConsola.aviso('a').turno).toBe(new MensajeConsola().turno);
	});

});

describe('mensajes resaltados (COLC-1)', () => {

	const goblin = { texto: 'goblin', estilos: { color: COLORES_CONSOLA.enemigo } };

	test('partes con sus estilos y el mismo texto', () => {
		const mensaje = MensajeConsola.resaltado('You hit the goblin: 3 damage.', [goblin, { texto: '3 damage', estilos: { color: COLORES_CONSOLA.dañoHecho } }]);

		expect(mensaje.getMensaje().map((parte) => parte.texto)).toEqual(['You hit the ', 'goblin', ': ', '3 damage', '.']);
		expect(mensaje.getMensaje()[1].estilos.color).toBe(COLORES_CONSOLA.enemigo);
		expect(mensaje.getMensaje()[3].estilos.color).toBe(COLORES_CONSOLA.dañoHecho);
		expect(mensaje.texto()).toBe('You hit the goblin: 3 damage.');
	});

	test('no resalta dentro de otra palabra', () => {
		const mensaje = MensajeConsola.resaltado('The pirate sees a rat.', [{ texto: 'rat', estilos: { color: 'red' } }]);

		expect(mensaje.getMensaje().map((parte) => parte.texto)).toEqual(['The pirate sees a ', 'rat', '.']);
	});

	test('entre dos que se pisan, el más largo; y todas las apariciones', () => {
		const arquero = { texto: 'goblin archer', estilos: { color: 'blue' } };
		const mensaje = MensajeConsola.resaltado('The goblin archer shoots the goblin.', [goblin, arquero]);

		expect(mensaje.getMensaje().map((parte) => parte.texto)).toEqual(['The ', 'goblin archer', ' shoots the ', 'goblin', '.']);
		expect(mensaje.getMensaje()[1].estilos.color).toBe('blue');
	});

	test('sin resaltes | una sola parte', () => {
		expect(MensajeConsola.resaltado('Nothing here.', [null, undefined]).getMensaje()).toHaveLength(1);
	});

});

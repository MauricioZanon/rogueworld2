import { NORTE, SUR } from '../../src/mapa/Direcciones';
import { COMANDOS } from '../../src/vistas/gamescreen/controllers/comandos';
import {
	IDS_COMANDOS, TECLAS_POR_DEFECTO, comandoDeTecla, direccionDeTecla, teclaDeEvento, teclaVisible, teclasDe
} from '../../src/vistas/gamescreen/controllers/teclas';

describe('teclaDeEvento (TECLA-2)', () => {

	test('el numpad se reconoce por code, aunque key diga otra cosa (Bloq Num apagado)', () => {
		expect(teclaDeEvento({ key: 'ArrowUp', code: 'Numpad8', shiftKey: false })).toBe('Numpad8');
	});

	test('el resto, por key: lo que dice la tecla en el layout del usuario', () => {
		expect(teclaDeEvento({ key: '<', code: 'IntlBackslash', shiftKey: false })).toBe('<');
		expect(teclaDeEvento({ key: '<', code: 'Comma', shiftKey: true })).toBe('<');
		expect(teclaDeEvento({ key: 'ArrowUp', code: 'ArrowUp', shiftKey: false })).toBe('ArrowUp');
	});

	test('una letra sin shift es minúscula aunque esté activado Bloq Mayús', () => {
		expect(teclaDeEvento({ key: 'G', code: 'KeyG', shiftKey: false })).toBe('g');
		expect(teclaDeEvento({ key: 'G', code: 'KeyG', shiftKey: true })).toBe('G');
	});

});

describe('el mapa de teclas por defecto (TECLA-1, TECLA-3)', () => {

	test('todos los comandos del registro tienen al menos una tecla', () => {
		IDS_COMANDOS.forEach((id) => expect(teclasDe(id).length).toBeGreaterThan(0));
	});

	test('el registro y el mapa de teclas tienen los mismos comandos', () => {
		expect(Object.keys(COMANDOS).sort()).toEqual([...IDS_COMANDOS].sort());
		expect(Object.keys(TECLAS_POR_DEFECTO).sort()).toEqual([...IDS_COMANDOS].sort());
	});

	test('ninguna tecla está asignada a dos comandos', () => {
		const todas = Object.values(TECLAS_POR_DEFECTO).flat();

		expect(new Set(todas).size).toBe(todas.length);
	});

	test.each([
		['Numpad8', 'mover_norte'], ['ArrowUp', 'mover_norte'], ['k', 'mover_norte'],
		['l', 'mover_este'], ['y', 'mover_noroeste'], ['n', 'mover_sudeste'],
		['Numpad5', 'esperar'], ['s', 'esperar'],
		['<', 'subir'], [',', 'subir'], ['>', 'bajar'], ['.', 'bajar'],
		['x', 'mirar'], ['g', 'recoger'], ['i', 'inventario'], ['d', 'soltar'], ['c', 'cerrar'], ['?', 'ayuda'],
		['o', 'opciones'],
	])('%s | %s', (tecla, comando) => {
		expect(comandoDeTecla(tecla)).toBe(comando);
	});

	test('una tecla sin comando | null', () => {
		expect(comandoDeTecla('F5')).toBeNull();
	});

	test('direccionDeTecla | la dirección de las teclas de movimiento, null para las demás', () => {
		expect(direccionDeTecla('ArrowUp')).toBe(NORTE);
		expect(direccionDeTecla('j')).toBe(SUR);
		expect(direccionDeTecla('g')).toBeNull();
	});

	test('cada comando del registro tiene nombre y grupo', () => {
		Object.values(COMANDOS).forEach((comando) => {
			expect(comando.nombre).toBeTruthy();
			expect(['Movement', 'Actions', 'Interface', 'Debug']).toContain(comando.grupo);
		});
	});

});

describe('teclaVisible (TECLA-5)', () => {

	test.each([
		['mover_norte', 'Num 8'],
		['esperar', 'Num 5'],
		['recoger', 'g'],
		['subir', '<'],
		['ayuda', '?'],
	])('%s | %s', (comando, visible) => {
		expect(teclaVisible(comando as never)).toBe(visible);
	});

});

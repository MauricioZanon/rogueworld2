import { CLAVE_OPCIONES, Opciones, PASOS_POR_VELOCIDAD, TAMAÑOS_DEL_TEXTO } from '../../../src/utils/opciones/Opciones';
import {
	asignarTecla, evaluarTecla, quitarTecla, restaurarTeclas
} from '../../../src/vistas/gamescreen/controllers/reasignarTeclas';
import { TECLAS_POR_DEFECTO, comandoDeTecla, teclasDe, usarTeclas } from '../../../src/vistas/gamescreen/controllers/teclas';

let aviso: jest.SpyInstance;

function guardado(): unknown {
	return JSON.parse(localStorage.getItem(CLAVE_OPCIONES));
}

/** Como al iniciar el juego otra vez: el mapa en uso vuelve al de por defecto y se cargan las opciones guardadas. */
function recargar(): void {
	usarTeclas(TECLAS_POR_DEFECTO);
	Opciones.cargar();
}

beforeEach(() => {
	localStorage.clear();
	usarTeclas(TECLAS_POR_DEFECTO);
	aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => aviso.mockRestore());

afterAll(() => {
	localStorage.clear();
	usarTeclas(TECLAS_POR_DEFECTO);
});

describe('reasignar teclas (AYUDA-2, AYUDA-3)', () => {

	test('agregar una tecla libre | el comando la suma después de las suyas', () => {
		asignarTecla('recoger', 'w');

		expect(teclasDe('recoger')).toEqual(['g', 'w']);
		expect(comandoDeTecla('w')).toBe('recoger');
	});

	test('asignar una tecla de otro comando | se la saca al otro', () => {
		asignarTecla('esperar', 'g');

		expect(comandoDeTecla('g')).toBe('esperar');
		expect(teclasDe('recoger')).toEqual([]);
	});

	test('quitar una tecla | el comando puede quedarse sin ninguna', () => {
		quitarTecla('recoger', 'g');

		expect(teclasDe('recoger')).toEqual([]);
		expect(comandoDeTecla('g')).toBeNull();
	});

	test('restaurar | vuelve al mapa por defecto', () => {
		asignarTecla('esperar', 'g');
		quitarTecla('mover_norte', 'k');

		restaurarTeclas();

		expect(teclasDe('recoger')).toEqual(['g']);
		expect(teclasDe('mover_norte')).toEqual(TECLAS_POR_DEFECTO.mover_norte);
	});

	test.each([
		['w', { tipo: 'asignar' }],
		['g', { tipo: 'confirmar', duenio: 'recoger' }],
		['Escape', { tipo: 'cancelar' }],
		['Shift', { tipo: 'esperar' }],
	])('evaluarTecla(esperar, %s)', (tecla, respuesta) => {
		expect(evaluarTecla('esperar', tecla)).toEqual(respuesta);
	});

	test('evaluarTecla con la tecla de la ayuda | la rechaza: no se puede reasignar', () => {
		expect(evaluarTecla('esperar', '?')).toEqual({ tipo: 'rechazar', motivo: expect.stringMatching(/Help/) });
	});

	test('evaluarTecla con una tecla que ya es del comando | la rechaza', () => {
		expect(evaluarTecla('recoger', 'g')).toEqual({ tipo: 'rechazar', motivo: expect.stringMatching(/already/) });
	});

	test('la ayuda no se puede cambiar', () => {
		expect(() => quitarTecla('ayuda', '?')).toThrow();
		expect(() => asignarTecla('ayuda', 'w')).toThrow();
		expect(() => asignarTecla('esperar', '?')).toThrow();
		expect(teclasDe('ayuda')).toEqual(['?']);
	});

});

describe('las opciones guardadas (AYUDA-4)', () => {

	test('las teclas reasignadas sobreviven a recargar', () => {
		asignarTecla('esperar', 'g');
		quitarTecla('mover_norte', 'k');

		recargar();

		expect(comandoDeTecla('g')).toBe('esperar');
		expect(teclasDe('recoger')).toEqual([]);
		expect(teclasDe('mover_norte')).toEqual(['Numpad8', 'ArrowUp']);
	});

	test('se guardan solo las diferencias con el mapa por defecto', () => {
		asignarTecla('recoger', 'w');

		expect(guardado()).toEqual({ version: 1, teclas: { recoger: ['g', 'w'] } });
	});

	test('restaurar | borra las teclas guardadas', () => {
		asignarTecla('recoger', 'w');

		restaurarTeclas();
		recargar();

		expect(guardado()).toEqual({ version: 1, teclas: {} });
		expect(teclasDe('recoger')).toEqual(['g']);
	});

	test('sin nada guardado | el mapa por defecto, sin avisos', () => {
		recargar();

		expect(teclasDe('recoger')).toEqual(['g']);
		expect(aviso).not.toHaveBeenCalled();
	});

	test.each([
		['JSON roto', '{ teclas: '],
		['otra versión', JSON.stringify({ version: 99, teclas: { recoger: ['w'] } })],
		['otra forma', JSON.stringify(['w'])],
	])('%s | el mapa por defecto, con un aviso y sin lanzar', (_, texto) => {
		localStorage.setItem(CLAVE_OPCIONES, texto);

		expect(() => recargar()).not.toThrow();

		expect(teclasDe('recoger')).toEqual(['g']);
		expect(aviso).toHaveBeenCalled();
	});

	test('un comando desconocido | se ignora con un aviso, y el resto se usa', () => {
		localStorage.setItem(CLAVE_OPCIONES, JSON.stringify({ version: 1, teclas: { volar: ['V'], recoger: ['w'] } }));

		recargar();

		expect(comandoDeTecla('V')).toBeNull();
		expect(teclasDe('recoger')).toEqual(['w']);
		expect(aviso).toHaveBeenCalledWith(expect.stringMatching(/volar/));
	});

	test('una tecla repetida en dos comandos | queda en el primero, con un aviso', () => {
		localStorage.setItem(CLAVE_OPCIONES, JSON.stringify({ version: 1, teclas: { recoger: ['w'], esperar: ['w', 's'] } }));

		recargar();

		expect(teclasDe('recoger')).toEqual(['w']);
		expect(teclasDe('esperar')).toEqual(['s']);
		expect(aviso).toHaveBeenCalledWith(expect.stringMatching(/p/));
	});

	test('una tecla guardada que por defecto es de otro comando | se la saca a ese', () => {
		localStorage.setItem(CLAVE_OPCIONES, JSON.stringify({ version: 1, teclas: { esperar: ['g'] } }));

		recargar();

		expect(comandoDeTecla('g')).toBe('esperar');
		expect(teclasDe('recoger')).toEqual([]);
	});

	test('teclas que no son textos | se ignora ese comando, con un aviso', () => {
		localStorage.setItem(CLAVE_OPCIONES, JSON.stringify({ version: 1, teclas: { recoger: [3], esperar: ['w'] } }));

		recargar();

		expect(teclasDe('recoger')).toEqual(['g']);
		expect(teclasDe('esperar')).toEqual(['w']);
		expect(aviso).toHaveBeenCalled();
	});

	test('las teclas de la ayuda o Escape guardadas | se ignoran: la ayuda y salir no se pueden cambiar', () => {
		localStorage.setItem(CLAVE_OPCIONES, JSON.stringify({ version: 1, teclas: { ayuda: ['h'], esperar: ['?', 'Escape', 's'] } }));

		recargar();

		expect(teclasDe('ayuda')).toEqual(['?']);
		expect(teclasDe('esperar')).toEqual(['s']);
		expect(comandoDeTecla('h')).toBe('mover_oeste');
	});

	test('sin localStorage disponible | no lanza', () => {
		const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
			throw new Error('no disponible');
		});

		expect(() => recargar()).not.toThrow();
		expect(teclasDe('recoger')).toEqual(['g']);
		getItem.mockRestore();
	});

});

describe('el tamaño del texto (TAM-1, TAM-3, TAM-4)', () => {

	afterEach(() => {
		localStorage.clear();
		recargar();
	});

	test('por defecto | 100%, en la raíz del documento', () => {
		recargar();

		expect(Opciones.tamañoDelTexto()).toBe(100);
		expect(document.documentElement.style.fontSize).toBe('100%');
		expect(TAMAÑOS_DEL_TEXTO).toEqual([75, 100, 125, 150]);
	});

	test('al 125% | pone font-size: 125% en la raíz del documento, y se guarda junto a las teclas', () => {
		asignarTecla('recoger', 'w');

		Opciones.cambiarTamañoDelTexto(125);

		expect(document.documentElement.style.fontSize).toBe('125%');
		expect(guardado()).toEqual({ version: 1, teclas: { recoger: ['g', 'w'] }, pantalla: { tamañoTexto: 125 } });
	});

	test('sobrevive a recargar, y cambiar las teclas no lo pierde', () => {
		Opciones.cambiarTamañoDelTexto(75);
		asignarTecla('recoger', 'w');

		document.documentElement.style.fontSize = '';
		recargar();

		expect(Opciones.tamañoDelTexto()).toBe(75);
		expect(document.documentElement.style.fontSize).toBe('75%');
		expect(teclasDe('recoger')).toEqual(['g', 'w']);
	});

	test('el de por defecto | no se guarda', () => {
		Opciones.cambiarTamañoDelTexto(150);
		Opciones.cambiarTamañoDelTexto(100);

		expect(guardado()).toEqual({ version: 1, teclas: {} });
	});

	test('un tamaño que no es de la lista | lanza, y no cambia nada', () => {
		expect(() => Opciones.cambiarTamañoDelTexto(110)).toThrow();
		expect(Opciones.tamañoDelTexto()).toBe(100);
	});

	test.each([
		['fuera de rango', 200],
		['que no es de a 25', 110],
		['que no es un número', '125'],
	])('uno guardado %s | se ignora con un aviso y se usa 100%%; las teclas guardadas se siguen usando', (_, tamaño) => {
		localStorage.setItem(CLAVE_OPCIONES, JSON.stringify({ version: 1, teclas: { recoger: ['w'] }, pantalla: { tamañoTexto: tamaño } }));

		expect(() => recargar()).not.toThrow();

		expect(Opciones.tamañoDelTexto()).toBe(100);
		expect(document.documentElement.style.fontSize).toBe('100%');
		expect(teclasDe('recoger')).toEqual(['w']);
		expect(aviso).toHaveBeenCalledWith(expect.stringMatching(/texto/));
	});

	test('una pantalla que no es un objeto | se ignora con un aviso', () => {
		localStorage.setItem(CLAVE_OPCIONES, JSON.stringify({ version: 1, pantalla: 125 }));

		recargar();

		expect(Opciones.tamañoDelTexto()).toBe(100);
		expect(aviso).toHaveBeenCalled();
	});

});

describe('la velocidad de las actividades (RIT-4)', () => {

	afterEach(() => {
		localStorage.clear();
		recargar();
	});

	test('por defecto | normal, con 4, 20 y 100 pasos por frame', () => {
		recargar();

		expect(Opciones.velocidadDeActividades()).toBe('normal');
		expect(PASOS_POR_VELOCIDAD).toEqual({ lenta: 4, normal: 20, rapida: 100 });
	});

	test('cambiarla | se guarda con la pantalla y sobrevive a recargar', () => {
		Opciones.cambiarVelocidadDeActividades('rapida');

		expect(guardado()).toEqual({ version: 1, teclas: {}, pantalla: { velocidadActividades: 'rapida' } });
		recargar();
		expect(Opciones.velocidadDeActividades()).toBe('rapida');
	});

	test('junto con el tamaño del texto | se guardan los dos', () => {
		Opciones.cambiarTamañoDelTexto(125);
		Opciones.cambiarVelocidadDeActividades('lenta');

		expect(guardado()).toEqual({ version: 1, teclas: {}, pantalla: { tamañoTexto: 125, velocidadActividades: 'lenta' } });
	});

	test('la de por defecto | no se guarda', () => {
		Opciones.cambiarVelocidadDeActividades('lenta');
		Opciones.cambiarVelocidadDeActividades('normal');

		expect(guardado()).toEqual({ version: 1, teclas: {} });
	});

	test('una que no existe | lanza, y no cambia nada', () => {
		expect(() => Opciones.cambiarVelocidadDeActividades('turbo')).toThrow();
		expect(Opciones.velocidadDeActividades()).toBe('normal');
	});

	test('una guardada que no existe | se ignora con un aviso; el tamaño del texto guardado se sigue usando', () => {
		localStorage.setItem(CLAVE_OPCIONES, JSON.stringify({ version: 1, pantalla: { tamañoTexto: 125, velocidadActividades: 'turbo' } }));

		recargar();

		expect(Opciones.velocidadDeActividades()).toBe('normal');
		expect(Opciones.tamañoDelTexto()).toBe(125);
		expect(aviso).toHaveBeenCalledWith(expect.stringMatching(/velocidad/));
	});

});

describe('los efectos del tiempo en el mapa', () => {

	afterEach(() => {
		localStorage.clear();
		recargar();
	});

	test('por defecto | se ven, y no se guarda nada', () => {
		recargar();

		expect(Opciones.efectosDelTiempo()).toBe(true);
		expect(guardado()).toBeNull();
	});

	test('apagarlos | se guarda con la pantalla y sobrevive a recargar', () => {
		Opciones.cambiarEfectosDelTiempo(false);

		expect(guardado()).toEqual({ version: 1, teclas: {}, pantalla: { efectosDelTiempo: false } });
		recargar();
		expect(Opciones.efectosDelTiempo()).toBe(false);
	});

	test('volver a prenderlos | es el valor por defecto: no se guarda', () => {
		Opciones.cambiarEfectosDelTiempo(false);
		Opciones.cambiarEfectosDelTiempo(true);

		expect(guardado()).toEqual({ version: 1, teclas: {} });
	});

	test('uno guardado que no es true ni false | se ignora con un aviso; lo demás se sigue usando', () => {
		localStorage.setItem(CLAVE_OPCIONES, JSON.stringify({ version: 1, pantalla: { tamañoTexto: 125, efectosDelTiempo: 'no' } }));

		recargar();

		expect(Opciones.efectosDelTiempo()).toBe(true);
		expect(Opciones.tamañoDelTexto()).toBe(125);
		expect(aviso).toHaveBeenCalledWith(expect.stringMatching(/efectos del tiempo/));
	});

});

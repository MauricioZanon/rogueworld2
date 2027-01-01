import { accionPorDefecto, accionesPosibles, buscarAccion, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import type Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import { jefeDe } from '../../src/entidades/registroDeSeguidores';
import { ESTE } from '../../src/mapa/Direcciones';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { Opciones } from '../../src/utils/opciones/Opciones';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { moverse } from '../../src/vistas/gamescreen/controllers/accionesDelJugador';
import { elegirEnConversacion, opcionesDeConversacion } from '../../src/vistas/gamescreen/controllers/conversacion';
import { Consejos } from '../../src/vistas/gamescreen/utils/consejos';
import { describirParaElJugador } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharGanado, textoDeLaNovedad } from '../../src/vistas/gamescreen/utils/mensajesDeGanado';
import { animalEn, ausentarse, campo, corral, darle, dejar, INVIERNO, mansoEn, poner, soltarElTiempo, tile, VERANO } from './corralDePrueba';

/** La interfaz del ganado (spec `specs/archivo/68-domar-y-criar.md`, punto 4). */

let jugador: Actor;
let soltar: () => void;

beforeAll(() => Definiciones.recargar());
beforeEach(() => {
	localStorage.clear();
	Opciones.cargar();
	Consejos.reiniciar();
	jugador = campo();
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ ventana: null, mensajesConsola: [] });
	soltar = escucharGanado();
});
afterEach(() => {
	soltar();
	soltarElTiempo();
});

function mover(x: number, y: number): void {
	tile(12, 12).actor = null;
	tile(x, y).actor = jugador;
	calcularFOV(jugador);
}

function textos(x: number, y: number): string[] {
	return describirParaElJugador(tile(x, y).posicion, jugador);
}

function consola(): string {
	return JSON.stringify(useStore.getState().mensajesConsola);
}

describe('mirar un animal (GNI-1)', () => {

	test('dice cuánto confía y, después de darle de comer, qué le gusta', () => {
		const gallina = animalEn('hen', 13, 12);
		expect(textos(13, 12)).toContain('Wary');
		expect(textos(13, 12).join()).not.toMatch(/It likes/);
		gallina.confianza = { de: jugador.idInstancia, valor: 35, comioEn: 0, vistoEn: 0 };
		expect(textos(13, 12)).toEqual(expect.arrayContaining(['Curious', expect.stringMatching(/^It likes .*worms/)]));
		gallina.confianza.valor = 60;
		expect(textos(13, 12)).toContain('Trusting');
	});

	test('de uno suyo, que es manso, si tiene hambre y si se lo puede ordeñar', () => {
		const cabra = mansoEn(jugador, 'goat', 13, 12);
		Object.assign(cabra.corral, { sinComer: 2, listo: 1 });
		expect(textos(13, 12)).toEqual(expect.arrayContaining(['Tame, and yours', 'Hungry: 2 days without food.', 'Ready to milk.']));
		expect(textos(13, 12)).not.toContain('Your companion');
		cabra.nacioEn = 0;
		expect(textos(13, 12)).toContain('A young kid: 30 days until it\'s grown.');
	});
});

describe('el corral (GNI-2)', () => {

	test('el comedero y la tranquera dicen cuántos son y para cuánto alcanza; abierta, lo avisa antes de que se vaya nadie', () => {
		Tiempo.fijarTranscurrido(INVIERNO);
		const tranquera = corral(14, 10, 5, 5, 'roofed_dirt_floor');
		poner(15, 12, 'roofed_dirt_floor', 'trough');
		dejar(15, 12, 'bundle_of_hay', 24);
		const ovejas = [mansoEn(jugador, 'sheep', 14, 10), mansoEn(jugador, 'sheep', 18, 14)];
		mover(16, 12);
		expect(textos(15, 12)).toContain('2 animals. Fodder for about 12 days.');
		expect(textos(19, 12)).toContain('2 animals. Fodder for about 12 days.');
		expect(textos(19, 12)).not.toContain('The pen isn\'t closed.');

		tranquera.terreno = Definiciones.obtener('open_fence_gate');
		calcularFOV(jugador);
		[[19, 12], [15, 12]].forEach(([x, y]) => expect(textos(x, y)).toContain('The pen isn\'t closed.'));
		expect(ovejas.every((oveja) => jefeDe(oveja) === jugador && oveja.seguidor.lugar)).toBe(true);
	});
});

describe('las acciones', () => {

	test('de uno manso: cambiar de lugar con el clic, llevarlo, dejarlo, ordeñarlo y faenarlo; atacarlo pide confirmar', () => {
		const cabra = mansoEn(jugador, 'goat', 13, 12);
		const acciones = accionesPosibles(jugador, tile(13, 12));
		expect(acciones.map(({ texto }) => texto)).toEqual(expect.arrayContaining(['Lead', 'Milk', 'Slaughter', 'Swap places with the goat']));
		expect(acciones.map(({ id }) => id)).not.toContain('despedir');
		expect(accionPorDefecto(acciones).id).toBe('cambiarDeLugar');
		expect(buscarAccion(jugador, tile(13, 12), 'atacar').aviso).toMatch(/is yours/);
		expect(buscarAccion(jugador, tile(13, 12), 'sacar').motivo).toMatch(/nothing to give yet/);

		expect(ejecutarAccion(jugador, tile(13, 12), 'llevar')).toBe(true);
		expect(cabra.seguidor.orden).toBe('seguir');
		expect(accionesPosibles(jugador, tile(13, 12)).map(({ texto }) => texto)).toContain('Leave here');
		expect(ejecutarAccion(jugador, tile(13, 12), 'dejarAqui')).toBe(true);
		expect(cabra.seguidor.orden).toBe('esperar');
	});

	test('moverse contra un manso cambia de lugar; contra uno que confía, le da de comer', () => {
		const oveja = mansoEn(jugador, 'sheep', 13, 12);
		moverse(ESTE);
		expect(tile(13, 12).actor).toBe(jugador);
		expect(tile(12, 12).actor).toBe(oveja);

		const cabra = animalEn('goat', 14, 12);
		cabra.confianza = { de: jugador.idInstancia, valor: 90, comioEn: undefined, vistoEn: Tiempo.obtenerTranscurrido() };
		darle(jugador, 'turnip');
		calcularFOV(jugador);
		EventManager.avanzar();
		moverse(ESTE);
		expect(jefeDe(cabra)).toBe(jugador);
		expect(consola()).toContain('The goat is no longer afraid of you.');
	});

	test('mientras no es manso, la consola dice qué comió, con su artículo', () => {
		const cabra = animalEn('goat', 13, 12);
		cabra.confianza = { de: jugador.idInstancia, valor: 40, comioEn: undefined, vistoEn: Tiempo.obtenerTranscurrido() };
		darle(jugador, 'turnip');
		calcularFOV(jugador);
		moverse(ESTE);
		expect(consola()).toContain('The goat eats a turnip from your hand.');
	});

	test('se le compra al mercader en la conversación', () => {
		const mercader = animalEn('merchant', 13, 12);
		darle(jugador, 'coin', 45);
		calcularFOV(jugador);
		const opciones = opcionesDeConversacion(mercader.posicion);
		expect(opciones.filter(({ id }) => id.startsWith('ganado:')).map(({ texto }) => texto)).toEqual(['Buy a hen (12 c)', 'Buy a sheep (40 c)', 'Buy a goat (45 c)']);
		const letras = opciones.map(({ letra }) => letra);
		expect(new Set(letras).size).toBe(letras.length);
		elegirEnConversacion(mercader.posicion, 'ganado:goat');
		expect(consola()).toContain('You buy a goat for 45 coins.');
	});
});

describe('la consola y los consejos (GNI-3)', () => {

	test('al volver, una línea por cosa', () => {
		const sheep = Definiciones.obtener('sheep');
		const hen = Definiciones.obtener('hen');
		expect(textoDeLaNovedad({ tipo: 'nacio', especie: sheep, cantidad: 1 }, true)).toBe('Your sheep had a lamb while you were away.');
		expect(textoDeLaNovedad({ tipo: 'nacio', especie: hen, cantidad: 2 }, false)).toBe('Your hens had 2 chicks.');
		expect(textoDeLaNovedad({ tipo: 'murio', especie: hen, cantidad: 2 }, true)).toBe('Two hens starved.');
		expect(textoDeLaNovedad({ tipo: 'seFue', especie: hen, cantidad: 1 }, true)).toBe('A hen left the open pen, looking for food.');

		corral(2, 2, 5, 5);
		ausentarse([mansoEn(jugador, 'sheep', 2, 2), mansoEn(jugador, 'sheep', 6, 6)], 40);
		expect(consola()).toContain('Your sheep had a lamb while you were away.');
	});

	test('el consejo del corral sale con el primer animal y el del forraje, en otoño', () => {
		Tiempo.fijarTranscurrido(VERANO);
		mansoEn(jugador, 'sheep', 2, 2);
		Consejos.alEmpezarElTurno(jugador);
		expect(Opciones.vioElConsejo('corral')).toBe(true);
		expect(Opciones.vioElConsejo('forraje')).toBe(false);
		Tiempo.fijarTranscurrido(INVIERNO - (20 * 24 * 3_600_000));
		Consejos.alEmpezarElTurno(jugador);
		expect(Opciones.vioElConsejo('forraje')).toBe(true);
	});
});

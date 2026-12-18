import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Stats } from '../../src/entidades/stats/stats';
import { Necesidades } from '../../src/entidades/necesidades/Necesidades';
import { avanzarTemperatura, EFECTO_MOJADO } from '../../src/entidades/temperatura/temperatura';
import Mapa from '../../src/mapa/Mapa';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { climaParaElSidebar } from '../../src/vistas/gamescreen/utils/describirClima';
import { describirItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { vistaDelPersonaje } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { escucharElTiempo, textoDelCambioDelTiempo } from '../../src/vistas/gamescreen/utils/mensajesDelTiempo';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';

/** El clima y la temperatura en la interfaz (spec `specs/archivo/31-clima-y-temperatura.md`, punto 7). */

function tile(x: number, y: number, z = 0): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

let jugador: Actor;
let dejarDeEscuchar: () => void;

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function ponerJugadorEn(z: number): void {
	for (let x = 0; x <= 6; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y, z).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y, z).feature = null;
			tile(x, y, z).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	jugador.carencias = { ...jugador.carencias, hunger: 0, thirst: 0, fatigue: 0 };
	tile(3, 3, z).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
}

/** Le quita abrigo, para que el aire de la ventisca lo enfríe. */
function conAbrigo(valor: number): void {
	Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'prueba', stat: 'abrigo', tipo: 'suma', valor });
}

beforeAll(() => Definiciones.recargar());

beforeEach(() => {
	RNG.setSemilla('clima en la interfaz');
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	usarTiempo('despejado');
	useStore.setState({ mensajesConsola: [], climaJugador: null });
	ponerJugadorEn(0);
	dejarDeEscuchar = escucharElTiempo();
});

afterEach(() => {
	dejarDeEscuchar();
	usarTiempo(null);
});

describe('el sidebar (CLII-1)', () => {

	test('en la pradera, despejado, al empezar | la fecha, el tiempo y el abrigo', () => {
		sincronizarSidebar();

		expect(useStore.getState().climaJugador).toMatchObject({
			fecha: 'Spring, day 15',
			tiempo: 'Weather: Clear, 15 °C',
			tituloTiempo: 'Nothing out of the ordinary.',
			abrigo: 'Warmth: Comfortable (feels 15 °C)',
			nivel: 0,
			grave: false,
		});
	});

	test('bajo tierra | Weather: Underground, 12 °C', () => {
		tile(3, 3, 0).actor = null;
		ponerJugadorEn(1);

		sincronizarSidebar();

		expect(useStore.getState().climaJugador).toMatchObject({
			tiempo: 'Weather: Underground, 12 °C',
			abrigo: 'Warmth: Comfortable (feels 12 °C)',
		});
	});

	test('con lluvia | lo que hace el tiempo en el title; mojado, el abrigo baja', () => {
		usarTiempo('lluvia');
		avanzarTemperatura(jugador, 1000);

		const clima = climaParaElSidebar(jugador);

		expect(clima.tiempo).toBe('Weather: Rain, 13 °C');
		expect(clima.tituloTiempo).toBe('You can see only 15 tiles. Sunlight is 25% dimmer. Fires go out and won\'t start. You get wet. It feels 2 °C colder.');
		expect(Efectos.tiene(jugador, EFECTO_MOJADO)).toBe(true);
		expect(clima.tituloAbrigo).toMatch(/^Air 13 °C, warmth -5, fire 0\./);
		expect(clima.abrigo).toBe('Warmth: Comfortable (feels 8 °C)');
	});

	test('chilled | Warmth: Chilled, sin !, y en el title cuánto falta para el siguiente', () => {
		usarTiempo('ventisca');
		conAbrigo(-10);
		jugador.carencias.cold = 70;
		Necesidades.avanzar(jugador, 0);

		const clima = climaParaElSidebar(jugador);

		expect(clima.abrigo).toMatch(/^Warmth: Chilled \(feels -?\d+ °C\)$/);
		expect(clima.nivel).toBe(1);
		expect(clima.tituloAbrigo).toMatch(/You will be hypothermic in about .+\.$/);
	});

	test('hypothermic | Warmth: ! Hypothermic, grave', () => {
		usarTiempo('ventisca');
		conAbrigo(-10);
		jugador.carencias.cold = 200;
		Necesidades.avanzar(jugador, 0);

		const clima = climaParaElSidebar(jugador);

		expect(clima.abrigo).toMatch(/^Warmth: ! Hypothermic \(feels -?\d+ °C\)$/);
		expect(clima.grave).toBe(true);
	});

	test('con frío pero ya abrigado | dice que se está recuperando', () => {
		jugador.carencias.cold = 30;

		expect(climaParaElSidebar(jugador).tituloAbrigo).toMatch(/You are warming up\.$/);
	});

	test('las necesidades de temperatura no se repiten en la lista de necesidades', () => {
		sincronizarSidebar();

		expect(useStore.getState().necesidadesJugador.map(({ id }) => id)).toEqual(['hunger', 'thirst', 'fatigue']);
	});

});

describe('la consola (CLII-2)', () => {

	test('empieza a llover donde está el jugador | It starts to rain.', () => {
		avanzarTemperatura(jugador, 1000);
		usarTiempo('lluvia');

		avanzarTemperatura(jugador, 1000);

		expect(mensajes()).toEqual(['It starts to rain.']);
	});

	test('deja de llover | The rain stops.; de nublado a despejado, The sky clears.', () => {
		expect(textoDelCambioDelTiempo('lluvia', 'despejado')).toBe('The rain stops.');
		expect(textoDelCambioDelTiempo('lluvia', 'tormenta')).toBe('A storm breaks out.');
		expect(textoDelCambioDelTiempo('nublado', 'despejado')).toBe('The sky clears.');
		expect(textoDelCambioDelTiempo('despejado', 'niebla')).toBe('Fog rolls in.');
		expect(textoDelCambioDelTiempo('niebla', 'nublado')).toBe('The fog lifts.');
	});

});

describe('la ropa y el personaje (CLII-3)', () => {

	test('la descripción del gorro | Warmth +3.', () => {
		expect(describirItem(EntidadFactory.crearItem('leather_cap' as IdEntidad), jugador)).toContain('Warmth +3.');
	});

	test('la pantalla del personaje | muestra Warmth con lo que hace', () => {
		const linea = vistaDelPersonaje(jugador).find(({ id }) => id === 'abrigo');

		expect(linea.texto).toMatch(/^Warmth 0/);
		expect(linea.detalle.join(' ')).toMatch(/How many °C your clothes add/);
	});

});

import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { escucharCamino } from '../../src/vistas/gamescreen/utils/mensajesDeCamino';

function texto(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

let jugador: Entidad;
let goblin: Entidad;
let dejarDeEscuchar: () => void;

beforeEach(() => {
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('jugador');
	goblin = EntidadFactory.crearEntidad('goblin');
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mensajesConsola: [] });
	dejarDeEscuchar = escucharCamino();
});

afterEach(() => dejarDeEscuchar());

describe('mensajes al interrumpir el camino', () => {

	test('por un enemigo a la vista | dice a quién ve', () => {
		Eventos.emitir('caminoInterrumpido', { actor: jugador, enemigo: goblin });

		expect(texto()).toEqual([`You stop: you see a ${ goblin.nombreComp.nombre }.`]);
	});

	test('por daño | dice que lo hirieron', () => {
		Eventos.emitir('caminoInterrumpido', { actor: jugador });

		expect(texto()).toEqual(['You stop: you were hurt.']);
	});

	test('por un fuego en el próximo paso | dice que hay fuego adelante', () => {
		Eventos.emitir('caminoInterrumpido', { actor: jugador, fuego: true });

		expect(texto()).toEqual(['You stop: there\'s fire ahead.']);
	});

	test('de otro actor | no hay mensaje', () => {
		Eventos.emitir('caminoInterrumpido', { actor: goblin });

		expect(texto()).toEqual([]);
	});

});

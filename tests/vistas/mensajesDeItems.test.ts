import Acciones from '../../src/entidades/acciones/Acciones';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { COLORES_CONSOLA } from '../../src/vistas/gamescreen/utils/MensajeConsola';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function texto(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

let jugador: Entidad;
let dejarDeEscuchar: () => void;

beforeEach(() => {
	RNG.setSemilla('mensajes de items');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	[1, 2].forEach((x) => {
		tile(x, 1).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
	});
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mensajesConsola: [] });
	dejarDeEscuchar = escucharItems();
});

afterEach(() => dejarDeEscuchar());

describe('mensajes de items en la consola (ITEM-9)', () => {

	test('el jugador recoge y suelta | un mensaje por cada uno, el último primero', () => {
		const daga = EntidadFactory.crearItem('rusty_dagger');
		tile(1, 1).agregarItem(daga);

		Acciones.recoger(jugador, daga);
		Acciones.soltar(jugador, daga);

		expect(texto()).toEqual(['You drop: rusty dagger.', 'You pick up: rusty dagger.']);
	});

	test('otro actor recoge | no hay mensaje', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(2, 1).actor = goblin;
		const pan = EntidadFactory.crearItem('bread');
		tile(2, 1).agregarItem(pan);

		Acciones.recoger(goblin, pan);

		expect(texto()).toEqual([]);
	});

	test('después de dejar de escuchar | no hay mensajes', () => {
		dejarDeEscuchar();

		Acciones.soltar(jugador, jugador.inventarioComp.items[0]);

		expect(texto()).toEqual([]);
	});

});

describe('colores de los mensajes de items (COLC-3 de `specs/archivo/mejoras-de-interfaz.md`)', () => {

	test('You pick up: bread. | el item, en el color de los items', () => {
		const pan = EntidadFactory.crearItem('bread');
		tile(1, 1).agregarItem(pan);

		Acciones.recoger(jugador, pan);

		const partes = useStore.getState().mensajesConsola[0].getMensaje();
		expect(partes.map((parte) => parte.texto)).toEqual(['You pick up: ', 'bread', '.']);
		expect(partes[1].estilos.color).toBe(COLORES_CONSOLA.item);
	});

});

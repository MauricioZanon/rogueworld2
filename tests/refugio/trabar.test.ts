import Acciones from '../../src/entidades/acciones/Acciones';
import { accionPorDefecto, accionesPosibles, buscarAccion, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import { motivoParaTrabar } from '../../src/entidades/acciones/Trabar';
import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/**
 * Trabar las puertas (spec `specs/archivo/56-refugio-y-base.md`, punto 3). En `z = 1`, un piso de 0 a 20 × 0 a 20 partido por una pared en
 * `x = 10`, con una puerta en (10, 10) y el jugador al oeste, en (9, 10).
 */

function poner(x: number, y: number, terreno: string): Tile {
	const elTile = tile(x, y);
	elTile.terreno = Definiciones.obtener(terreno);
	return elTile;
}

function darle(id: string): void {
	agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad));
}

function mover(x: number, y: number): void {
	tile(9, 10).actor = null;
	tile(x, y).actor = jugador;
	calcularFOV(jugador);
}

let jugador: Actor;
let puerta: Tile;

beforeEach(() => {
	RNG.setSemilla('trabar');
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	excavarArea(0, 0, 20, 20);
	for (let y = 0; y <= 20; y++) poner(10, y, 'wooden_wall');
	puerta = poner(10, 10, 'closed_door');
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	tile(9, 10).actor = jugador;
	calcularFOV(jugador);
	useStore.getState().usarComoPlayer(jugador);
});

describe('trabar (TRB-2, TRB-3)', () => {

	test('desde el oeste | gasta la tranca y la puerta queda trabada de ese lado', () => {
		const avisos: EventosDeJuego['trabar'][] = [];
		Eventos.suscribir('trabar', (datos) => avisos.push(datos));
		darle('door_bar');
		darle('door_bar');

		expect(ejecutarAccion(jugador, puerta, 'trabar')).toBe(true);

		expect(puerta.terreno.id).toBe('barred_door_west');
		expect(jugador.inventarioComp.items.map(({ id }) => id)).toEqual(['door_bar']);
		expect(avisos).toEqual([{ actor: jugador, tile: puerta }]);
	});

	test('trabada | desde el este no se abre ni se destraba; desde el oeste se destraba y devuelve la tranca', () => {
		darle('door_bar');
		Acciones.trabar(jugador, puerta);
		const goblin = actorEn('goblin', 11, 10);

		expect(Acciones.abrir(goblin, puerta)).toBe(false);
		expect(Acciones.destrabar(goblin, puerta)).toBe(false);
		expect(puerta.terreno.id).toBe('barred_door_west');

		expect(Acciones.destrabar(jugador, puerta)).toBe(true);
		expect(puerta.terreno.id).toBe('closed_door');
		expect(tile(9, 10).items.map(({ id }) => id)).toEqual(['door_bar']);
	});

	test.each([
		['el este', 11, 10, 'barred_door_east'],
		['el oeste, en diagonal', 9, 9, 'barred_door_west'],
		['el este, en diagonal', 11, 11, 'barred_door_east'],
	])('desde %s | queda trabada de su lado, el que no es pared', (_, x, y, trabada) => {
		darle('door_bar');
		mover(x, y);
		expect(Acciones.trabar(jugador, puerta)).toBe(true);
		expect(puerta.terreno.id).toBe(trabada);
	});

	test('en una pared horizontal | desde el norte y el sur', () => {
		for (let x = 2; x <= 6; x++) poner(x, 4, 'wooden_wall');
		const otra = poner(4, 4, 'closed_door');
		darle('door_bar');
		darle('door_bar');
		mover(4, 3);
		Acciones.trabar(jugador, otra);
		expect(otra.terreno.id).toBe('barred_door_north');

		otra.terreno = Definiciones.obtener('closed_door');
		tile(4, 3).actor = null;
		tile(3, 5).actor = jugador;
		Acciones.trabar(jugador, otra);
		expect(otra.terreno.id).toBe('barred_door_south');
	});

	test('los motivos | una abierta, una con llave, una ya trabada, lejos y sin tranca', () => {
		expect(motivoParaTrabar(jugador, puerta)).toBe('You need a door bar.');
		darle('door_bar');
		expect(motivoParaTrabar(jugador, puerta)).toBeUndefined();
		['open_door', 'locked_mausoleum_door', 'barred_door_west', 'wooden_wall', 'portcullis'].forEach((id) => {
			expect(motivoParaTrabar(jugador, poner(10, 10, id))).toBe('You can only bar a closed door.');
			expect(Acciones.trabar(jugador, puerta)).toBe(false);
		});
		expect(jugador.inventarioComp.items).toHaveLength(1);
		poner(10, 10, 'closed_door');
		mover(7, 10);
		expect(motivoParaTrabar(jugador, puerta)).toBe('It\'s too far away.');
	});

	test('entre las acciones de la puerta | con el motivo sin tranca, y nunca por defecto', () => {
		expect(buscarAccion(jugador, puerta, 'trabar')).toEqual({ id: 'trabar', texto: 'Bar the door', motivo: 'You need a door bar.' });
		darle('door_bar');
		const acciones = accionesPosibles(jugador, puerta);
		expect(acciones.find(({ id }) => id === 'trabar')?.motivo).toBeUndefined();
		expect(accionPorDefecto(acciones).id).toBe('abrir');
		expect(buscarAccion(jugador, tile(9, 9), 'trabar').motivo).toBe('You can only bar a closed door.');
	});

	test('guardar y cargar | conserva la puerta trabada', () => {
		darle('door_bar');
		Acciones.trabar(jugador, puerta);
		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(tile(10, 10).terreno.id).toBe('barred_door_west');
		expect(Acciones.destrabar(useStore.getState().player, tile(10, 10))).toBe(true);
		expect(tile(9, 10).items.map(({ id }) => id)).toEqual(['door_bar']);
	});

});

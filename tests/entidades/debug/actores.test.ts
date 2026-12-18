import Actor from '../../../src/entidades/Actor';
import {
	CAUSA_DEBUG, cambiarEstadoDeIA, crearActor, definicionesDeActores, fijarReputacion, matar, matarEnemigosVisibles, quitarDelMundo
} from '../../../src/entidades/debug/actores';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import { sonEnemigosPorFaccion } from '../../../src/entidades/Facciones';
import { reputacionCon } from '../../../src/entidades/reputacion';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { useStore } from '../../../src/store/store';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import { capturarPartida, restaurarPartida } from '../../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../../src/utils/partida/nuevaPartida';
import RNG from '../../../src/utils/RNG/RNG';
import { conTodoIluminado } from '../../luzDePrueba';

let jugador: Actor;

/** La posición a `dx`, `dy` del jugador, en su chunk (empieza en el centro). */
function junto(dx: number, dy = 0): PosicionLocal {
	return { ...jugador.posicion, tx: jugador.posicion.tx + dx, ty: jugador.posicion.ty + dy };
}

/** El tile a `dx`, `dy` del jugador, vacío y de piso. */
function piso(dx: number, dy = 0): Tile {
	const tile = Mapa.obtenerTile(junto(dx, dy));
	tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
	tile.feature = null;
	tile.actor = null;
	return tile;
}

function guardarYCargar(): Actor {
	return restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));
}

beforeEach(() => {
	Eventos.reiniciar();
	RNG.setSemilla('debug de actores');
	comenzarNuevaPartida();
	jugador = useStore.getState().player as Actor;
});

describe('Spawn actor (DBGA-1)', () => {

	test('la lista tiene a los actores de los datos, sin el jugador', () => {
		const ids = definicionesDeActores().map(({ id }) => id);
		expect(ids).toContain('goblin');
		expect(ids).not.toContain('player');
	});

	test('un goblin junto al jugador: está en el tile, en la cola y actúa', () => {
		const tile = piso(2);
		const goblin = crearActor('goblin', tile.posicion);
		expect(tile.actor).toBe(goblin);
		expect(EventManager.obtenerCola()).toContain(goblin);
		expect(EventManager.estaDormido(goblin)).toBe(false);
	});

	test('en un tile ocupado, queda en el libre más cercano', () => {
		const goblin = crearActor('goblin', jugador.posicion);
		expect(goblin).not.toBeNull();
		expect(Mapa.obtenerTile(goblin.posicion).actor).toBe(goblin);
		expect(Mapa.obtenerTile(jugador.posicion).actor).toBe(jugador);
	});

	test('un caballo | es del jugador: se puede montar sin comprarlo (spec `specs/archivo/43-monturas-y-carros.md`)', () => {
		const caballo = crearActor('horse', piso(2).posicion);
		expect(caballo.dueño).toBe(jugador.idInstancia);
		expect(crearActor('goblin', piso(2).posicion).dueño).toBeUndefined();
	});

});

describe('Select actor (DBGA-2)', () => {

	test('Kill: deja el cadáver y lo que llevaba, y emite muerte con la causa debug', () => {
		const muertes = jest.fn();
		Eventos.suscribir('muerte', muertes);
		const goblin = crearActor('goblin', piso(2).posicion);
		const daga = EntidadFactory.crearItem('rusty_dagger');
		agregarAlInventario(goblin, daga);
		const tile = Mapa.obtenerTile(goblin.posicion);

		matar(goblin);

		expect(tile.actor).toBeNull();
		expect(tile.items).toContain(daga);
		expect(EventManager.obtenerActores()).not.toContain(goblin);
		expect(muertes).toHaveBeenCalledWith(expect.objectContaining({ objetivo: goblin, causa: CAUSA_DEBUG }));
	});

	test('Remove: el tile queda vacío, sin nada, y no está en la cola', () => {
		const goblin = crearActor('goblin', piso(2).posicion);
		const tile = Mapa.obtenerTile(goblin.posicion);
		const antes = tile.items.length;

		quitarDelMundo(goblin);

		expect(tile.actor).toBeNull();
		expect(tile.items).toHaveLength(antes);
		expect(EventManager.obtenerActores()).not.toContain(goblin);
	});

	test('AI state: un goblin en combate pasa a huir', () => {
		const goblin = crearActor('goblin', piso(2).posicion);
		goblin.aiComp.estadoActual = 'combat';
		cambiarEstadoDeIA(goblin, 'flee', jugador);
		expect(goblin.aiComp.estadoActual).toBe('flee');
		cambiarEstadoDeIA(goblin, 'combat', jugador);
		expect(goblin.aiComp.ultimaPosicionVista).toEqual(jugador.posicion);
	});

});

describe('Kill visible enemies (DBGA-3)', () => {

	conTodoIluminado();

	test('mata solo a los enemigos que el jugador ve', () => {
		for (let dx = -1; dx <= 6; dx++) for (let dy = -1; dy <= 1; dy++) if (dx !== 0 || dy !== 0) piso(dx, dy);
		const visible = crearActor('goblin', junto(2));
		const aldeano = crearActor('villager', junto(0, 1));
		const pared = Mapa.obtenerTile(junto(4));
		pared.terreno = EntidadFactory.obtenerDefinicion('stone_wall');
		const oculto = crearActor('goblin', junto(5));
		calcularFOV(jugador);
		expect(jugador.visionComp.tilesVisibles.has(Mapa.obtenerTile(oculto.posicion))).toBe(false);

		expect(matarEnemigosVisibles(jugador)).toBe(1);

		expect(EventManager.obtenerActores()).not.toContain(visible);
		expect(EventManager.obtenerActores()).toContain(oculto);
		expect(EventManager.obtenerActores()).toContain(aldeano);
	});

});

describe('Reputation (DBGA-4)', () => {

	test('en −40 la aldea es hostil; en 0, no', () => {
		const aldeano = EntidadFactory.crearEntidad('villager');
		EventManager.quitar(aldeano);
		fijarReputacion(jugador, 'villagers', -40);
		expect(reputacionCon(jugador, 'villagers')).toBe(-40);
		expect(sonEnemigosPorFaccion(jugador, aldeano)).toBe(true);
		fijarReputacion(jugador, 'villagers', 0);
		expect(sonEnemigosPorFaccion(jugador, aldeano)).toBe(false);
	});

});

describe('Guardar y cargar', () => {

	test('conserva los actores creados, los quitados y la reputación', () => {
		const creado = crearActor('goblin', piso(2).posicion);
		const quitado = crearActor('goblin', piso(3).posicion);
		quitarDelMundo(quitado);
		fijarReputacion(jugador, 'villagers', -40);

		const cargado = guardarYCargar();

		const actores = EventManager.obtenerActores();
		expect(actores.some((actor) => (actor as Actor).idInstancia === creado.idInstancia)).toBe(true);
		expect(actores.some((actor) => (actor as Actor).idInstancia === quitado.idInstancia)).toBe(false);
		expect(reputacionCon(cargado, 'villagers')).toBe(-40);
	});

});

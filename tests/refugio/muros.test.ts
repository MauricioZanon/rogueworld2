import { NORTE } from '../../src/mapa/Direcciones';
import Acciones from '../../src/entidades/acciones/Acciones';
import { buscarAccion } from '../../src/entidades/acciones/accionesPosibles';
import { comoAtravesar } from '../../src/entidades/acciones/puertas';
import Actor from '../../src/entidades/Actor';
import { completarCrafteo, motivoParaConstruirEn, motivoParaNoCraftear } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Fuego } from '../../src/entidades/fuego/Fuego';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { hacerRuido } from '../../src/entidades/ruido';
import { estaTechado } from '../../src/mapa/habitaciones';
import { obtenerGlobal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { actorEn, excavarArea, tile, turno } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';

conTodoIluminado();

/**
 * Los muros de mampostería, la chimenea y lo que aguanta los golpes (spec `specs/archivo/56-refugio-y-base.md`, punto 2). En `z = 1`, un piso de
 * 0 a 20 × 0 a 20 con el jugador en (10, 10).
 */

function poner(x: number, y: number, terreno: string, feature: string | null = null, z = 1): Tile {
	const elTile = tile(x, y, z);
	elTile.terreno = Definiciones.obtener(terreno);
	elTile.feature = feature ? Definiciones.obtener(feature) : null;
	return elTile;
}

function darle(id: string, cantidad = 1): void {
	agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

/** Una cabaña cerrada de 3 × 3 pisos alrededor del jugador, con la puerta (`closed_door` u otro muro) en el medio de la pared del sur. */
function cabaña(muro: string, puerta: string): Tile {
	for (let x = 8; x <= 12; x++) {
		for (let y = 8; y <= 12; y++) {
			if (x === 8 || x === 12 || y === 8 || y === 12) poner(x, y, muro);
		}
	}
	return poner(10, 12, puerta);
}

/** Un zombi al norte de la cabaña que oyó al jugador y va hacia él. */
function zombiQueLoOyo(): Actor {
	const zombi = actorEn('zombie', 10, 5);
	zombi.aiComp.estadoActual = 'idle';
	hacerRuido(tile(10, 10), 20, jugador);
	expect(zombi.aiComp.estadoActual).toBe('combat');
	return zombi;
}

/** Juega los turnos del zombi, que persigue al jugador, hasta que entra o se acaban. Devuelve si entró a la cabaña. */
function persigue(zombi: Actor, turnos: number): boolean {
	for (let i = 0; i < turnos; i++) {
		turno(zombi);
		const { x, y } = obtenerGlobal(zombi.posicion);
		if (x > 8 && x < 12 && y > 8 && y < 12) return true;
	}
	return false;
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('muros');
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	excavarArea(0, 0, 20, 20);
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	conociendoTodasLasRecetas(jugador);
	tile(10, 10).actor = jugador;
	calcularFOV(jugador);
});

afterEach(() => {
	jest.restoreAllMocks();
	usarTiempo(null);
});

describe('el muro de mampostería (MUR-1)', () => {

	test('ni el jugador ni un zombi lo rompen; se desarma con un pico y devuelve 6 piedras', () => {
		const muro = poner(10, 9, 'masonry_wall');
		const zombi = actorEn('zombie', 10, 8);

		expect(buscarAccion(jugador, muro, 'romper').motivo).toBe('That can\'t be broken.');
		expect(Acciones.golpearPuerta(zombi, muro)).toBe(false);
		expect(comoAtravesar(zombi, muro)).toBeNull();
		expect(Acciones.bump(jugador, NORTE)).toBe(false);
		expect(muro.terreno.desarmar).toMatchObject({ herramienta: { cualidad: 'CAVAR', nivel: 2 }, queda: 'dirt_floor' });
		expect(muro.terreno.desarmar.da).toEqual([{ id: 'stone', cantidad: 6 }]);
	});

	test('el fuego | quema el muro de madera de al lado, no el de mampostería', () => {
		usarTiempo('despejado');
		const madera = poner(9, 5, 'wooden_wall');
		const piedra = poner(11, 5, 'masonry_wall');
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0);
		Fuego.prender(poner(10, 5, 'grass_floor'));
		for (let i = 0; i < 2000; i++) Fuego.avanzar(1000, () => true);

		expect(madera.terreno.id).not.toBe('wooden_wall');
		expect(piedra.terreno.id).toBe('masonry_wall');
	});

});

describe('lo que aguanta los golpes (MUR-3)', () => {

	test.each(['wooden_wall', 'palisade'])('%s | un zombi ni lo golpea ni lo atraviesa; el jugador lo rompe', (id) => {
		const muro = poner(10, 9, id);
		const zombi = actorEn('zombie', 10, 8);

		expect(Acciones.golpearPuerta(zombi, muro)).toBe(false);
		expect(comoAtravesar(zombi, muro)).toBeNull();
		tile(10, 8).actor = null;
		calcularFOV(jugador);
		expect(buscarAccion(jugador, muro, 'romper').motivo).toBeUndefined();
	});

	test('con el jugador en una cabaña de madera | el zombi va a la puerta y la rompe, aunque la pared le quede más cerca', () => {
		const puerta = cabaña('wooden_wall', 'closed_door');
		const zombi = zombiQueLoOyo();

		expect(persigue(zombi, 400)).toBe(true);

		expect(puerta.terreno.id).toBe('broken_door');
		expect(tile(10, 8).terreno.id).toBe('wooden_wall');
	});

	test('sin puerta | no entra', () => {
		cabaña('wooden_wall', 'wooden_wall');
		const zombi = zombiQueLoOyo();

		expect(persigue(zombi, 200)).toBe(false);
	});

});

describe('la chimenea (MUR-2)', () => {

	const receta = () => RegistroDeRecetas.obtener('fireplace');

	test('se construye pegada a un muro, no en diagonal', () => {
		darle('stone', 20);
		darle('stone_hammer');
		expect(motivoParaConstruirEn(jugador, tile(11, 10), receta())).toBe('A fireplace needs a wall behind it.');
		poner(12, 11, 'masonry_wall');
		expect(motivoParaConstruirEn(jugador, tile(11, 10), receta())).toBe('A fireplace needs a wall behind it.');
		poner(12, 10, 'masonry_wall');
		expect(motivoParaConstruirEn(jugador, tile(11, 10), receta())).toBeUndefined();

		completarCrafteo(jugador, receta(), tile(11, 10).posicion);
		expect(tile(11, 10).feature.id).toBe('fireplace');
	});

	test('al lado de una | se asa carne', () => {
		const asar = RegistroDeRecetas.obtener('piece_of_roasted_meat');
		darle('chunk_of_raw_meat');
		expect(motivoParaNoCraftear(jugador, asar)).toMatch(/next to a campfire/);
		poner(11, 10, 'dirt_floor', 'fireplace');
		expect(motivoParaNoCraftear(jugador, asar)).toBeUndefined();
	});

	test('con lluvia, a la intemperie | no se apaga', () => {
		usarTiempo('lluvia');
		const hogar = poner(5, 5, 'dirt_floor', 'fireplace', 0);
		for (let i = 0; i < 10; i++) Fuego.avanzar(1000, () => true);

		expect(hogar.feature.id).toBe('fireplace');
		expect(hogar.feature.luzComp).toBeDefined();
	});

});

test('guardar y cargar | conserva los muros, la chimenea y los techos', () => {
	useStore.getState().usarComoPlayer(jugador);
	poner(3, 3, 'masonry_wall');
	poner(4, 3, 'roofed_dirt_floor', 'fireplace');
	poner(5, 3, 'plank_floor');
	restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

	expect([3, 4, 5].map((x) => tile(x, 3).terreno.id)).toEqual(['masonry_wall', 'roofed_dirt_floor', 'plank_floor']);
	expect(tile(4, 3).feature.id).toBe('fireplace');
	expect(estaTechado(tile(4, 3))).toBe(true);
});

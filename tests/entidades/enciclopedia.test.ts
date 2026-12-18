import Actor from '../../src/entidades/Actor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import {
	CATEGORIAS_DE_LA_ENCICLOPEDIA, PESTAÑAS_DE_LA_ENCICLOPEDIA, anotar, anotarLoVisible, conoce, esCategoriaQueSeAnota
} from '../../src/entidades/enciclopedia/conocimiento';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import Mapa from '../../src/mapa/Mapa';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { useStore } from '../../src/store/store';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, levantarPared, tile } from './AI-states/mapaDePrueba';

/** Lo que conoce el personaje (spec `specs/archivo/25-ayuda-en-el-juego.md`, sección 2). */

conTodoIluminado();

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('enciclopedia');
	Mapa.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 12, 6);
	jugador = actorEn('player', 2, 3);
});

describe('anotar y conoce (ENCC-1)', () => {

	test('las categorías | en el orden de las pestañas', () => {
		expect(CATEGORIAS_DE_LA_ENCICLOPEDIA).toEqual(['criaturas', 'items', 'efectos', 'terrenos']);
	});

	test('las pestañas | las categorías y, al final, las locaciones, que no se anotan', () => {
		expect(PESTAÑAS_DE_LA_ENCICLOPEDIA).toEqual(['criaturas', 'items', 'efectos', 'terrenos', 'locaciones']);
		expect(esCategoriaQueSeAnota('terrenos')).toBe(true);
		expect(esCategoriaQueSeAnota('locaciones')).toBe(false);
	});

	test('anotar | lo conoce; anotarlo otra vez no cambia nada', () => {
		expect(conoce(jugador, 'criaturas', 'goblin')).toBe(false);

		anotar(jugador, 'criaturas', 'goblin');
		anotar(jugador, 'criaturas', 'wolf');
		anotar(jugador, 'criaturas', 'goblin');

		expect(conoce(jugador, 'criaturas', 'goblin')).toBe(true);
		expect(conoce(jugador, 'items', 'goblin')).toBe(false);
		expect([...jugador.enciclopedia.criaturas]).toEqual(['goblin', 'wolf']);
	});

	test('un NPC | no anota nada ni tiene enciclopedia (ENCC-6)', () => {
		const goblin = actorEn('goblin', 5, 3);

		anotar(goblin, 'criaturas', 'player');
		anotarLoVisible(goblin);

		expect(goblin.enciclopedia).toBeUndefined();
	});

});

describe('lo que ve el jugador (ENCC-2)', () => {

	test('un goblin a la vista | queda en criaturas; el que está detrás de una pared, no', () => {
		levantarPared(8, 0, 6);
		actorEn('goblin', 5, 3);
		actorEn('zombie', 10, 3);

		calcularFOV(jugador);

		expect(conoce(jugador, 'criaturas', 'goblin')).toBe(true);
		expect(conoce(jugador, 'criaturas', 'zombie')).toBe(false);
		expect(conoce(jugador, 'criaturas', 'player')).toBe(false);
	});

	test('los items visibles, las features y los terrenos | quedan anotados', () => {
		tile(4, 3).agregarItem(EntidadFactory.crearItem('branch' as IdEntidad));
		tile(4, 4).feature = EntidadFactory.obtenerDefinicion('campfire' as IdEntidad);

		calcularFOV(jugador);

		expect(conoce(jugador, 'items', 'branch')).toBe(true);
		expect(conoce(jugador, 'terrenos', 'campfire')).toBe(true);
		expect(conoce(jugador, 'terrenos', 'dirt_floor')).toBe(true);
		expect(conoce(jugador, 'terrenos', 'dirt_wall')).toBe(true);
	});

	test('lo de adentro de un cofre | no se ve', () => {
		tile(4, 3).feature = EntidadFactory.obtenerDefinicion('wooden_chest' as IdEntidad);
		tile(4, 3).agregarItem(EntidadFactory.crearItem('branch' as IdEntidad));

		calcularFOV(jugador);

		expect(conoce(jugador, 'terrenos', 'wooden_chest')).toBe(true);
		expect(conoce(jugador, 'items', 'branch')).toBe(false);
	});

	test('un tile recordado que ya no se ve | no anota lo que llegó después', () => {
		calcularFOV(jugador);
		levantarPared(8, 0, 6);
		calcularFOV(jugador);
		expect(jugador.visionComp.memoria.has(tile(10, 3))).toBe(true);
		expect(jugador.visionComp.tilesVisibles.has(tile(10, 3))).toBe(false);

		actorEn('goblin', 10, 3);
		tile(10, 4).agregarItem(EntidadFactory.crearItem('branch' as IdEntidad));
		calcularFOV(jugador);

		expect(conoce(jugador, 'criaturas', 'goblin')).toBe(false);
		expect(conoce(jugador, 'items', 'branch')).toBe(false);
	});

	test('lo que lleva y lo que tiene puesto | queda en items', () => {
		jugador.inventarioComp.items = [EntidadFactory.crearItem('bread' as IdEntidad)];
		jugador.inventarioComp.equipo = { manoPrincipal: EntidadFactory.crearItem('short_sword' as IdEntidad) };

		anotarLoVisible(jugador);

		expect(conoce(jugador, 'items', 'bread')).toBe(true);
		expect(conoce(jugador, 'items', 'short_sword')).toBe(true);
	});

	test('anotarLoVisible | no consume el RNG', () => {
		actorEn('goblin', 5, 3);
		calcularFOV(jugador);
		jugador.enciclopedia = undefined;
		const antes = RNG.obtenerEstado();

		anotarLoVisible(jugador);

		expect(RNG.obtenerEstado()).toEqual(antes);
		expect(conoce(jugador, 'criaturas', 'goblin')).toBe(true);
	});

	test('un NPC que ve al jugador | no anota nada', () => {
		const goblin = actorEn('goblin', 5, 3);

		calcularFOV(goblin);

		expect(goblin.enciclopedia).toBeUndefined();
	});

});

describe('los efectos (ENCC-3)', () => {

	test('un efecto que dura menos de un turno (aplicado y quitado en la misma acción) | queda anotado', () => {
		Efectos.aplicar(jugador, 'bleeding');
		Efectos.quitar(jugador, 'bleeding');

		expect(conoce(jugador, 'efectos', 'bleeding')).toBe(true);
	});

	test('un efecto de un NPC | no anota nada', () => {
		const goblin = actorEn('goblin', 5, 3);

		Efectos.aplicar(goblin, 'bleeding');

		expect(goblin.enciclopedia).toBeUndefined();
		expect(conoce(jugador, 'efectos', 'bleeding')).toBe(false);
	});

});

describe('la partida nueva', () => {

	test('lo que el jugador tiene al empezar | está en items desde el primer turno', () => {
		comenzarNuevaPartida('normal', { raza: 'human', trasfondo: 'hunter' });
		const nuevo = useStore.getState().player;
		const llevados = [...nuevo.inventarioComp.items, ...Object.values(nuevo.inventarioComp.equipo ?? {})];
		expect(llevados.length).toBeGreaterThan(0);

		llevados.forEach((item) => expect(conoce(nuevo, 'items', item.id)).toBe(true));
	});

	test('una partida nueva | empieza sin lo que conocía el personaje anterior', () => {
		comenzarNuevaPartida();
		anotar(useStore.getState().player, 'criaturas', 'dragon_que_no_existe');

		comenzarNuevaPartida();

		expect(conoce(useStore.getState().player, 'criaturas', 'dragon_que_no_existe')).toBe(false);
	});

});

describe('guardar y cargar (ENCC-5)', () => {

	let avisos: jest.SpyInstance;

	beforeEach(() => {
		avisos = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
	});

	afterEach(() => {
		avisos.mockRestore();
	});

	test('conserva la enciclopedia, en el mismo orden, solo con las categorías que tienen algo', () => {
		anotar(jugador, 'criaturas', 'wolf');
		anotar(jugador, 'criaturas', 'goblin');
		anotar(jugador, 'efectos', 'bleeding');

		const datos = serializar(jugador);

		expect(datos.enciclopedia).toEqual({ criaturas: ['wolf', 'goblin'], efectos: ['bleeding'] });
		const cargado = deserializar(JSON.parse(JSON.stringify(datos)));
		expect([...cargado.enciclopedia.criaturas]).toEqual(['wolf', 'goblin']);
		expect([...cargado.enciclopedia.efectos]).toEqual(['bleeding']);
		expect(cargado.enciclopedia.items.size).toBe(0);
	});

	test('un id que ya no existe | se ignora con un aviso y la carga sigue', () => {
		const datos = { ...serializar(jugador), enciclopedia: { criaturas: ['goblin', 'dragon_que_no_existe'], efectos: ['efecto_viejo'], items: ['goblin'] } };

		const cargado = deserializar(datos);

		expect([...cargado.enciclopedia.criaturas]).toEqual(['goblin']);
		expect(cargado.enciclopedia.efectos.size).toBe(0);
		expect(cargado.enciclopedia.items.size).toBe(0);
		expect(avisos).toHaveBeenCalledWith(expect.stringContaining('dragon_que_no_existe'));
		expect(avisos).toHaveBeenCalledWith(expect.stringContaining('efecto_viejo'));
	});

	test('una partida guardada con los terrenos en lugares (su nombre de antes) | los carga en terrenos', () => {
		const datos = { ...serializar(jugador), enciclopedia: { lugares: ['dirt_floor', 'campfire'] } };

		const cargado = deserializar(datos);

		expect([...cargado.enciclopedia.terrenos]).toEqual(['dirt_floor', 'campfire']);
		expect(serializar(cargado).enciclopedia).toEqual({ terrenos: ['dirt_floor', 'campfire'] });
	});

	test('una partida guardada sin enciclopedia | carga con la enciclopedia vacía', () => {
		const datos = serializar(jugador);
		expect(datos.enciclopedia).toBeUndefined();

		const cargado = deserializar(datos);

		CATEGORIAS_DE_LA_ENCICLOPEDIA.forEach((categoria) => expect(conoce(cargado, categoria, 'goblin')).toBe(false));
	});

	test('un NPC | no guarda enciclopedia', () => {
		const goblin = actorEn('goblin', 5, 3);
		calcularFOV(jugador);

		expect(serializar(goblin).enciclopedia).toBeUndefined();
	});

});

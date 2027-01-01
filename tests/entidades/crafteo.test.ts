import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import {
	completarCrafteo, duracionDeCrafteo, faltantes, itemsCercanos, lugaresParaConstruir, motivoParaNoCraftear, nivelDeCualidadCerca, planDeReceta, tieneCerca, tieneConQueEncenderCerca
} from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Skills } from '../../src/entidades/skills/Skills';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { estaIluminado, usarLuzNatural } from '../../src/utils/FOV/luz';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';

conTodoIluminado();

/** Craftear (spec `specs/archivo/21-recetas-y-crafteo.md`, punto 2). En `z = 1`, todo pared salvo lo excavado. */

const SEGUNDO = 1000;

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function poner(x: number, y: number, terreno: IdEntidad, feature: IdEntidad | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	elTile.feature = feature ? EntidadFactory.obtenerDefinicion(feature) : null;
	return elTile;
}

/** Los ids de los items nuevos no están en `IDS_ENTIDADES`: el código no los usa directamente. */
function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function enElSuelo(x: number, y: number, id: string, cantidad = 1): Item {
	return tile(x, y).agregarItem(EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function cuantos(id: string, items: readonly Item[]): number {
	return items.filter((item) => item.id === id).reduce((total, item) => total + item.cantidad, 0);
}

function receta(id: string): ReturnType<typeof RegistroDeRecetas.obtener> {
	return RegistroDeRecetas.obtener(id);
}

/** Lo necesario para el cuchillo de piedra. */
function materialesDelCuchillo(): void {
	darle('stone');
	darle('branch');
	darle('plant_fiber', 2);
}

/** Un goblin quieto en el tile, fuera de la cola de turnos: su IA no actúa. */
function ponerGoblin(x: number, y: number): Entidad {
	const goblin = EntidadFactory.crearEntidad('goblin');
	EventManager.quitar(goblin);
	tile(x, y).actor = goblin;
	return goblin;
}

/** Como el game loop: avanza mientras el jugador tiene una actividad en curso (con un tope). */
function avanzarMientrasHaga(): void {
	for (let i = 0; i < 20000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

function craftear(id: string, origen?: Tile): boolean {
	EventManager.avanzar();
	return Actividades.empezar(jugador, 'craftear', { receta: id, ...(origen ? { origen: origen.posicion } : {}) });
}

let jugador: Actor;
let crafteos: EventosDeJuego['craftear'][];

beforeEach(() => {
	RNG.setSemilla('craftear');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	// Estos tests miden las actividades de a un paso: los pasos grandes están en `pasosGrandes.test.ts`.
	EventManager.usarPasosGrandes(false);
	for (let x = 0; x <= 20; x++) {
		for (let y = 0; y <= 20; y++) {
			poner(x, y, 'dirt_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	conociendoTodasLasRecetas(jugador);
	tile(10, 10).actor = jugador;
	calcularFOV(jugador);
	crafteos = [];
	Eventos.suscribir('craftear', (datos) => crafteos.push(datos));
});

describe('lo que hay cerca (CRA-1)', () => {

	test('los items del inventario y del suelo hasta 6 tiles (MEN-6) | sí, del más cercano al más lejano; los de más lejos, no', () => {
		const enLaMochila = darle('branch');
		const aqui = enElSuelo(10, 10, 'stone');
		const alLado = enElSuelo(11, 11, 'plant_fiber', 3);
		const enElBorde = enElSuelo(16, 4, 'log');
		enElSuelo(17, 10, 'log');

		expect(itemsCercanos(jugador).map(({ item }) => item)).toEqual([enLaMochila, aqui, alLado, enElBorde]);
		expect(itemsCercanos(jugador).map(({ tile: elTile }) => elTile)).toEqual([null, tile(10, 10), tile(11, 11), tile(16, 4)]);
	});

	test('un cofre a 5 tiles (MEN-6) | lo de adentro cuenta y se gasta; con llave, no', () => {
		tile(15, 10).feature = EntidadFactory.obtenerDefinicion('wooden_chest');
		const ramas = enElSuelo(15, 10, 'branch', 3);
		darle('stone');
		darle('plant_fiber', 2);

		expect(motivoParaNoCraftear(jugador, receta('stone_knife'))).toBeUndefined();
		completarCrafteo(jugador, receta('stone_knife'));
		expect(ramas.cantidad).toBe(2);

		tile(15, 10).feature = EntidadFactory.obtenerDefinicion('locked_wooden_chest');
		expect(itemsCercanos(jugador).some(({ item }) => item === ramas)).toBe(false);
	});

	test('del otro lado de una pared o de una puerta cerrada (MEN-6) | no cuentan; con la puerta abierta, sí', () => {
		for (let y = 0; y <= 20; y++) poner(12, y, 'stone_wall');
		const rama = enElSuelo(13, 10, 'branch');
		const cuenta = (): boolean => itemsCercanos(jugador).some(({ item }) => item === rama);
		expect(cuenta()).toBe(false);

		poner(12, 10, 'closed_door');
		expect(cuenta()).toBe(false);

		poner(12, 10, 'open_door');
		expect(cuenta()).toBe(true);
	});

	test('una herramienta y un yesquero a 4 tiles (MEN-6) | sirven', () => {
		enElSuelo(14, 10, 'stone_knife');
		enElSuelo(14, 11, 'tinderbox');

		expect(nivelDeCualidadCerca(jugador, 'CORTAR')).toBe(1);
		expect(tieneConQueEncenderCerca(jugador)).toBe(true);
	});

	test('una fogata (MEN-6) | sirve hasta 6 tiles, también para encender; a 7 o detrás de una pared, no', () => {
		const conFogata = { ...receta('stone_knife'), cerca: ['campfire'] };
		const fogata = EntidadFactory.obtenerDefinicion('campfire');
		tile(10, 17).feature = fogata;
		expect(tieneCerca(jugador, conFogata)).toBe(false);
		expect(tieneConQueEncenderCerca(jugador)).toBe(false);

		tile(10, 16).feature = fogata;
		expect(tieneCerca(jugador, conFogata)).toBe(true);
		expect(tieneConQueEncenderCerca(jugador)).toBe(true);

		for (let x = 0; x <= 20; x++) poner(x, 13, 'stone_wall');
		expect(tieneCerca(jugador, conFogata)).toBe(false);
	});

	test('lo podrido | no cuenta', () => {
		darle('chunk_of_raw_meat');
		Tiempo.avanzar(2 * 86400 * SEGUNDO);

		expect(itemsCercanos(jugador)).toEqual([]);
	});

	test('las herramientas | cuentan llevadas o en el suelo de al lado', () => {
		expect(nivelDeCualidadCerca(jugador, 'CORTAR')).toBe(0);

		enElSuelo(9, 9, 'stone_knife');

		expect(nivelDeCualidadCerca(jugador, 'CORTAR')).toBe(1);
		darle('axe');
		expect(nivelDeCualidadCerca(jugador, 'TALAR')).toBe(2);
	});

});

describe('qué falta (CRA-2, CRA-3)', () => {

	test('con 1 piedra, 1 rama y 2 de fibra | el cuchillo de piedra se puede hacer', () => {
		materialesDelCuchillo();

		expect(faltantes(jugador, receta('stone_knife'))).toEqual([]);
		expect(motivoParaNoCraftear(jugador, receta('stone_knife'))).toBeUndefined();
	});

	test('sin la fibra | el motivo dice qué falta', () => {
		darle('stone');
		darle('branch');

		expect(motivoParaNoCraftear(jugador, receta('stone_knife'))).toBe('Missing: 2 plant fibers.');
	});

	test('las ramas en el suelo cerca | sirven; las de más de 6 tiles, no', () => {
		darle('stone');
		darle('plant_fiber', 2);
		enElSuelo(17, 10, 'branch');

		expect(motivoParaNoCraftear(jugador, receta('stone_knife'))).toBe('Missing: a branch.');
		enElSuelo(11, 10, 'branch');
		expect(motivoParaNoCraftear(jugador, receta('stone_knife'))).toBeUndefined();
	});

	test('la antorcha | se hace con fibra si hay y, si no, con aceite', () => {
		darle('branch');
		darle('flask_of_lamp_oil');

		expect(planDeReceta(jugador, receta('torch')).map(({ elegida }) => elegida)).toEqual([
			{ id: 'branch', cantidad: 1 }, { id: 'flask_of_lamp_oil', cantidad: 1 },
		]);
		darle('plant_fiber', 2);
		expect(planDeReceta(jugador, receta('torch'))[1].elegida).toEqual({ id: 'plant_fiber', cantidad: 2 });
	});

	test('sin ninguna alternativa | dice las dos', () => {
		darle('branch');

		expect(motivoParaNoCraftear(jugador, receta('torch'))).toBe('Missing: 2 plant fibers or a flask of lamp oil.');
	});

	test('dos componentes del mismo item | suman: las flechas con una rama y la punta de piedra necesitan las dos cosas', () => {
		darle('stone_knife');
		darle('plant_fiber');
		darle('branch');
		darle('stone');

		expect(faltantes(jugador, receta('arrows'))).toEqual([]);
		// Sin piedra, la punta de hueso.
		jugador.inventarioComp.items.splice(jugador.inventarioComp.items.findIndex((item) => item.id === 'stone'), 1);
		expect(faltantes(jugador, receta('arrows'))).toEqual(['a stone or a bone']);
	});

	test('una receta con 2 ramas en un componente y 1 en otro | necesita 3', () => {
		const dosYUna = { ...receta('stone_knife'), componentes: [[{ id: 'branch', cantidad: 2 }], [{ id: 'branch' }]] };
		darle('branch', 2);

		expect(motivoParaNoCraftear(jugador, dosYUna)).toBe('Missing: a branch.');
		darle('branch');
		expect(motivoParaNoCraftear(jugador, dosYUna)).toBeUndefined();
	});

	test('el hacha de piedra sin nada que corte | dice qué herramienta falta, con un ejemplo', () => {
		darle('stone', 2);
		darle('branch');
		darle('plant_fiber', 3);

		expect(motivoParaNoCraftear(jugador, receta('stone_axe'))).toBe('Missing: a tool to cut (like a rusty dagger).');
		enElSuelo(11, 10, 'stone_knife');
		expect(motivoParaNoCraftear(jugador, receta('stone_axe'))).toBeUndefined();
	});

	test('el arco sin el nivel de carpintería | lo dice primero, y después lo demás', () => {
		expect(faltantes(jugador, receta('short_bow'))).toEqual([
			'woodworking 1', 'a tool to cut (like a rusty dagger)', '2 branches or a log or mushroom wood', '5 plant fibers',
		]);
		expect(motivoParaNoCraftear(jugador, receta('short_bow')))
			.toBe('Missing: woodworking 1; a tool to cut (like a rusty dagger); 2 branches or a log or mushroom wood; 5 plant fibers.');

		jugador.skills = { woodworking: experienciaParaNivel(1) };
		expect(faltantes(jugador, receta('short_bow'))[0]).toBe('a tool to cut (like a rusty dagger)');
	});

	test('la carne asada | solo junto al fuego, y la podrida no sirve', () => {
		darle('chunk_of_raw_meat');

		expect(motivoParaNoCraftear(jugador, receta('piece_of_roasted_meat'))).toBe('Missing: to be near a campfire, a brazier, a fireplace, a fire or a furnace.');
		poner(11, 11, 'dirt_floor', 'campfire');
		expect(motivoParaNoCraftear(jugador, receta('piece_of_roasted_meat'))).toBeUndefined();
		Tiempo.avanzar(2 * 86400 * SEGUNDO);
		expect(motivoParaNoCraftear(jugador, receta('piece_of_roasted_meat'))).toBe('Missing: a chunk of raw meat.');
	});

	test('la fogata | pide con qué encender', () => {
		darle('branch', 5);
		darle('stone', 3);

		expect(motivoParaNoCraftear(jugador, receta('campfire'))).toBe('Missing: something to light it with (like a tinderbox).');
		darle('tinderbox');
		expect(motivoParaNoCraftear(jugador, receta('campfire'))).toBeUndefined();
	});

});

describe('el lugar de una feature (CRA-5)', () => {

	test('los lugares | son los tiles de al lado transitables, sin agua, feature, actor ni items', () => {
		poner(9, 9, 'dirt_wall');
		poner(10, 9, 'shallow_water');
		poner(11, 9, 'dirt_floor', 'grave');
		enElSuelo(9, 10, 'stone');
		ponerGoblin(11, 10);

		expect(lugaresParaConstruir(jugador)).toEqual(expect.arrayContaining([tile(9, 11), tile(10, 11), tile(11, 11)]));
		expect(lugaresParaConstruir(jugador)).toHaveLength(3);
	});

	test('sin lugar | no se puede, y con un lugar que no sirve tampoco', () => {
		darle('branch', 5);
		darle('stone', 3);
		darle('tinderbox');
		const rodeado = [[9, 9], [10, 9], [11, 9], [9, 10], [11, 10], [9, 11], [10, 11], [11, 11]];
		rodeado.forEach(([x, y]) => poner(x, y, 'dirt_wall'));

		expect(motivoParaNoCraftear(jugador, receta('campfire'))).toBe('There\'s no room next to you to build it.');
		poner(11, 10, 'dirt_floor');
		expect(motivoParaNoCraftear(jugador, receta('campfire'))).toBeUndefined();
		expect(motivoParaNoCraftear(jugador, receta('campfire'), tile(9, 9).posicion)).toBe('You can\'t build on the dirt wall.');
		expect(motivoParaNoCraftear(jugador, receta('campfire'), tile(11, 10).posicion)).toBeUndefined();
	});

});

describe('la actividad (CRA-4, CRA-6, CRA-7)', () => {

	test('el hacha de piedra | dura 900 s; con carpintería en el nivel 5, 600 s', () => {
		expect(duracionDeCrafteo(jugador, receta('stone_axe'))).toBe(900 * SEGUNDO);

		jugador.skills = { woodworking: experienciaParaNivel(5) };

		expect(duracionDeCrafteo(jugador, receta('stone_axe'))).toBe(600 * SEGUNDO);
		// La cocina no acelera la carpintería.
		jugador.skills = { cooking: experienciaParaNivel(5) };
		expect(duracionDeCrafteo(jugador, receta('stone_axe'))).toBe(900 * SEGUNDO);
	});

	test('sin lo necesario | no empieza', () => {
		expect(craftear('stone_knife')).toBe(false);
		expect(Actividades.motivoParaEmpezar(jugador, 'craftear', { receta: 'stone_knife' })).toBe('Missing: a stone; a branch; 2 plant fibers.');
		expect(Actividades.motivoParaEmpezar(jugador, 'craftear', { receta: 'nada' })).toBe('You don\'t know how to make that.');
	});

	test('hacer el hacha de piedra | dura su tiempo, gasta lo que usa, da el hacha, practica y avisa', () => {
		darle('stone', 3);
		darle('branch');
		darle('plant_fiber', 3);
		enElSuelo(11, 10, 'stone_knife');
		const antes = Tiempo.obtenerTranscurrido();

		expect(craftear('stone_axe')).toBe(true);
		expect(jugador.actividad).toMatchObject({ id: 'craftear', receta: 'stone_axe', duracion: 900 * SEGUNDO });
		avanzarMientrasHaga();

		expect(jugador.actividad).toBeUndefined();
		expect(Tiempo.obtenerTranscurrido() - antes).toBeGreaterThanOrEqual(900 * SEGUNDO);
		const items = jugador.inventarioComp.items;
		expect(cuantos('stone_axe', items)).toBe(1);
		expect(cuantos('stone', items)).toBe(1);
		expect(cuantos('branch', items)).toBe(0);
		expect(cuantos('plant_fiber', items)).toBe(0);
		// La herramienta no se gasta.
		expect(tile(11, 10).items.map((item) => item.id)).toEqual(['stone_knife']);
		expect(Skills.experiencia(jugador, 'woodworking')).toBe(5);
		expect(crafteos).toHaveLength(1);
		expect(crafteos[0]).toMatchObject({ actor: jugador, receta: { id: 'stone_axe' }, enElSuelo: [] });
		expect(crafteos[0].obtenidos.map((item) => item.id)).toEqual(['stone_axe']);
	});

	test('los componentes | se gastan primero del inventario y después del suelo', () => {
		darle('plant_fiber');
		enElSuelo(11, 10, 'plant_fiber', 3);
		darle('stone');
		darle('branch');

		craftear('stone_knife');
		avanzarMientrasHaga();

		expect(cuantos('plant_fiber', jugador.inventarioComp.items)).toBe(0);
		expect(cuantos('plant_fiber', tile(11, 10).items)).toBe(2);
		expect(cuantos('stone_knife', jugador.inventarioComp.items)).toBe(1);
	});

	test('las flechas | salen de a 5, en una pila', () => {
		darle('stone_knife');
		darle('branch');
		darle('bone');
		darle('plant_fiber');

		craftear('arrows');
		avanzarMientrasHaga();

		expect(cuantos('arrow', jugador.inventarioComp.items)).toBe(5);
		expect(cuantos('bone', jugador.inventarioComp.items)).toBe(0);
	});

	test('lo que no entra en el inventario | queda en el suelo', () => {
		materialesDelCuchillo();
		// Lleno: después de gastar los materiales, el cuchillo (0.3 kg) no entra.
		darle('arrow', Math.round((Stats.valor(jugador, 'pesoMaximo') - 0.1) / 0.02));

		craftear('stone_knife');
		avanzarMientrasHaga();

		expect(crafteos[0].enElSuelo.map((item) => item.id)).toEqual(['stone_knife']);
		expect(cuantos('stone_knife', tile(10, 10).items)).toBe(1);
	});

	test('la fogata | queda en el lugar elegido e ilumina', () => {
		usarLuzNatural(() => 0);
		darle('log');
		darle('stone', 3);
		darle('tinderbox');
		const lugar = tile(11, 10);

		expect(craftear('campfire')).toBe(false);
		expect(Actividades.motivoParaEmpezar(jugador, 'craftear', { receta: 'campfire' })).toBe('Choose where to build it.');
		expect(craftear('campfire', lugar)).toBe(true);
		avanzarMientrasHaga();

		expect(lugar.feature?.id).toBe('campfire');
		expect(estaIluminado(tile(12, 10))).toBe(true);
		expect(cuantos('log', jugador.inventarioComp.items)).toBe(0);
		expect(crafteos[0].tile).toBe(lugar);
		expect(Skills.experiencia(jugador, 'woodworking')).toBe(0);
	});

	test('ver un goblin | pausa el crafteo; retomarlo sigue con el progreso', () => {
		materialesDelCuchillo();
		craftear('stone_knife');
		for (let i = 0; i < 5; i++) EventManager.avanzar({ pasosDeActividad: 20 });
		ponerGoblin(14, 10);
		calcularFOV(jugador);
		EventManager.avanzar({ pasosDeActividad: 20 });

		expect(jugador.actividad.pausa).toBe('you see a goblin');
		const transcurrido = jugador.actividad.transcurrido;
		expect(transcurrido).toBeGreaterThan(0);

		tile(14, 10).actor = null;
		calcularFOV(jugador);
		expect(Actividades.retomar(jugador)).toBe(true);
		avanzarMientrasHaga();

		expect(cuantos('stone_knife', jugador.inventarioComp.items)).toBe(1);
	});

	test('si falta algo en el medio | se pausa sola con el motivo, y retomar no se puede', () => {
		materialesDelCuchillo();
		craftear('stone_knife');
		EventManager.avanzar({ pasosDeActividad: 20 });
		const rama = jugador.inventarioComp.items.find((item) => item.id === 'branch');
		jugador.inventarioComp.items.splice(jugador.inventarioComp.items.indexOf(rama), 1);
		enElSuelo(17, 10, 'branch');
		EventManager.avanzar({ pasosDeActividad: 20 });

		expect(jugador.actividad.pausa).toBe('Missing: a branch.');
		expect(Actividades.motivoParaRetomar(jugador)).toBe('Missing: a branch.');
	});

	test('serializar un crafteo pausado | conserva la receta, el lugar y el progreso, y retomarlo da lo mismo', () => {
		darle('log');
		darle('stone', 3);
		darle('tinderbox');
		const lugar = tile(9, 10);
		craftear('campfire', lugar);
		EventManager.avanzar({ pasosDeActividad: 20 });
		Actividades.detener(jugador);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.actividad).toEqual({
			id: 'craftear', receta: 'campfire', origen: { ...lugar.posicion },
			duracion: 120 * SEGUNDO, transcurrido: jugador.actividad.transcurrido, pausa: 'you stopped',
		});
		EventManager.quitar(jugador);
		tile(10, 10).actor = null;
		tile(10, 10).actor = copia;
		EventManager.agregar(copia);
		jugador = copia as Actor;
		calcularFOV(jugador);
		expect(Actividades.retomar(jugador)).toBe(true);
		avanzarMientrasHaga();

		expect(lugar.feature?.id).toBe('campfire');
	});

});

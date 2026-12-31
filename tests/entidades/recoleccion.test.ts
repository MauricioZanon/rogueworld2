import { ACCIONES_SIN_TURNO, accionPorDefecto, accionesPosibles, buscarAccion, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { herramientaPara, nivelDeCualidad } from '../../src/entidades/herramientas';
import { agregarAlInventario, pesoCargado } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { duracionDeRecoleccion, motivoParaNoRecolectar, recursoDe } from '../../src/entidades/recoleccion';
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
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Recolectar (spec `specs/archivo/17-herramientas-y-recoleccion.md`, punto 2). En `z = 1`, todo pared salvo lo excavado. */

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

function darle(id: IdEntidad, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id, cantidad));
}

function cuantos(id: string, items: readonly Item[]): number {
	return items.filter((item) => item.id === id).reduce((total, item) => total + item.cantidad, 0);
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
	for (let i = 0; i < 5000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

function recolectar(elTile: Tile): boolean {
	EventManager.avanzar();
	return ejecutarAccion(jugador, elTile, 'recolectar');
}

let jugador: Actor;
let recolecciones: EventosDeJuego['recolectar'][];

beforeEach(() => {
	RNG.setSemilla('recolectar');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	for (let x = 0; x <= 20; x++) {
		for (let y = 0; y <= 20; y++) {
			poner(x, y, 'dirt_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	tile(10, 10).actor = jugador;
	calcularFOV(jugador);
	recolecciones = [];
	Eventos.suscribir('recolectar', (datos) => recolecciones.push(datos));
});

describe('las herramientas que lleva (REC-1)', () => {

	test('sin nada | nivel 0 y ninguna herramienta', () => {
		expect(nivelDeCualidad(jugador, 'TALAR')).toBe(0);
		expect(herramientaPara(jugador, 'TALAR', 1)).toBeNull();
	});

	test('con un hacha en el inventario | talar 2 y cortar 1', () => {
		const hacha = darle('axe');

		expect(nivelDeCualidad(jugador, 'TALAR')).toBe(2);
		expect(nivelDeCualidad(jugador, 'CORTAR')).toBe(1);
		expect(herramientaPara(jugador, 'TALAR', 1)).toBe(hacha);
		expect(herramientaPara(jugador, 'TALAR', 3)).toBeNull();
	});

	test('una herramienta puesta | también cuenta', () => {
		const pico = EntidadFactory.crearItem('pickaxe');
		ponerEquipo(jugador, pico);

		expect(nivelDeCualidad(jugador, 'CAVAR')).toBe(2);
		expect(herramientaPara(jugador, 'CAVAR', 2)).toBe(pico);
	});

	test('con una pala y un pico | elige el de mayor nivel', () => {
		darle('shovel');
		const pico = darle('pickaxe');

		expect(herramientaPara(jugador, 'CAVAR', 1)).toBe(pico);
	});

});

describe('el recurso de un tile y por qué no se puede (REC-2)', () => {

	test('un árbol | es el recurso del terreno', () => {
		const arbol = poner(11, 10, 'tree');

		expect(recursoDe(arbol)).toMatchObject({ parte: 'terreno', definicion: arbol.terreno, recoleccion: { accion: 'Chop down the tree' } });
	});

	test('un arbusto de bayas sobre el pasto | el recurso es el arbusto', () => {
		const arbusto = poner(11, 10, 'grass_floor', 'berry_bush');

		expect(recursoDe(arbusto)).toMatchObject({ parte: 'feature', definicion: arbusto.feature });
	});

	test('un arbusto sin bayas sobre el pasto | el recurso es el pasto', () => {
		const pasto = poner(11, 10, 'grass_floor', 'bush');

		expect(recursoDe(pasto)).toMatchObject({ parte: 'terreno', definicion: pasto.terreno });
	});

	test('el piso de tierra | no tiene recurso', () => {
		expect(recursoDe(tile(11, 10))).toBeNull();
		expect(motivoParaNoRecolectar(jugador, tile(11, 10))).toBe('There\'s nothing to gather there.');
	});

	test('sin hacha | el motivo dice qué falta, con un ejemplo', () => {
		const arbol = poner(11, 10, 'tree');

		expect(motivoParaNoRecolectar(jugador, arbol)).toBe('You need something to chop with, like an axe.');
	});

	test('con una pala, una pared de piedra | pide una herramienta mejor', () => {
		const pared = poner(11, 10, 'stone_wall');
		darle('shovel');

		expect(motivoParaNoRecolectar(jugador, pared)).toBe('You need a better tool to dig, like a pickaxe.');
	});

	test('lejos | no se puede', () => {
		const arbol = poner(13, 10, 'tree');
		darle('axe');

		expect(motivoParaNoRecolectar(jugador, arbol)).toBe('It\'s too far away.');
	});

	test('con otro actor en el tile | no se puede', () => {
		const pasto = poner(11, 10, 'grass_floor', 'loose_stones');
		ponerGoblin(11, 10);

		expect(motivoParaNoRecolectar(jugador, pasto)).toBe('The goblin is in the way.');
	});

	test('las piedras sueltas | no piden herramienta', () => {
		const piedras = poner(11, 10, 'dirt_floor', 'loose_stones');

		expect(motivoParaNoRecolectar(jugador, piedras)).toBeUndefined();
	});

});

describe('cuánto tarda (REC-3)', () => {

	test('con un hacha de talar 2 | un árbol de 600 s va un 25 % más rápido: 480 s', () => {
		darle('axe');
		const { recoleccion } = recursoDe(poner(11, 10, 'tree'));

		expect(recoleccion.tiempo).toBe(600);
		expect(duracionDeRecoleccion(jugador, recoleccion)).toBe(480 * SEGUNDO);
	});

	test('con la skill en el nivel 5 | va una vez y media más rápido: 320 s', () => {
		darle('axe');
		jugador.skills = { gathering: experienciaParaNivel(5) };
		const { recoleccion } = recursoDe(poner(11, 10, 'tree'));

		expect(Stats.valor(jugador, 'ritmoDeRecoleccion')).toBe(150);
		expect(duracionDeRecoleccion(jugador, recoleccion)).toBe(320 * SEGUNDO);
	});

	test('sin herramienta pedida | solo cuenta el ritmo', () => {
		const { recoleccion } = recursoDe(poner(11, 10, 'dirt_floor', 'loose_stones'));

		expect(duracionDeRecoleccion(jugador, recoleccion)).toBe(recoleccion.tiempo * SEGUNDO);
	});

});

describe('recolectar (REC-4 a REC-7)', () => {

	test('talar un árbol | queda pasto, da troncos y ramas, practica la skill y avisa', () => {
		darle('axe');
		const arbol = poner(11, 10, 'tree');

		expect(recolectar(arbol)).toBe(true);
		expect(jugador.actividad).toMatchObject({ id: 'recolectar', parte: 'terreno', recurso: 'tree', duracion: 480 * SEGUNDO });
		avanzarMientrasHaga();

		expect(jugador.actividad).toBeUndefined();
		expect(arbol.terreno.id).toBe('grass_floor');
		const troncos = cuantos('log', jugador.inventarioComp.items) + cuantos('log', tile(10, 10).items);
		const ramas = cuantos('branch', jugador.inventarioComp.items) + cuantos('branch', tile(10, 10).items);
		expect(troncos).toBeGreaterThanOrEqual(2);
		expect(troncos).toBeLessThanOrEqual(3);
		expect(ramas).toBeGreaterThanOrEqual(2);
		expect(ramas).toBeLessThanOrEqual(4);
		// 600 s de tiempo en los datos, a un punto cada 180.
		expect(Skills.experiencia(jugador, 'gathering')).toBeCloseTo(600 / 180);
		expect(recolecciones).toHaveLength(1);
		expect(recolecciones[0]).toMatchObject({ actor: jugador, tile: arbol, recoleccion: { accion: 'Chop down the tree' } });
	});

	test('sin lugar para todo | lo que no entra queda en el suelo, en su tile', () => {
		darle('axe');
		// 30 kg de máximo: quedan 2.
		darle('chain_mail');
		darle('chain_mail');
		darle('stone', 16);
		const arbol = poner(11, 10, 'tree');

		recolectar(arbol);
		avanzarMientrasHaga();

		expect(pesoCargado(jugador)).toBeLessThanOrEqual(Stats.valor(jugador, 'pesoMaximo'));
		expect(cuantos('log', tile(10, 10).items)).toBeGreaterThanOrEqual(2);
		const [{ obtenidos, enElSuelo }] = recolecciones;
		expect(cuantos('log', enElSuelo)).toBe(cuantos('log', tile(10, 10).items));
		expect(cuantos('branch', obtenidos) + cuantos('branch', enElSuelo)).toBeGreaterThanOrEqual(2);
	});

	test('juntar las bayas | queda un arbusto sin bayas y las bayas van al inventario', () => {
		const arbusto = poner(11, 10, 'grass_floor', 'berry_bush');

		recolectar(arbusto);
		avanzarMientrasHaga();

		expect(arbusto.feature.id).toBe('picked_berry_bush');
		const bayas = cuantos('berry', jugador.inventarioComp.items);
		expect(bayas).toBeGreaterThanOrEqual(3);
		expect(bayas).toBeLessThanOrEqual(6);
		// 30 s: la parte de un punto que le toca.
		expect(Skills.experiencia(jugador, 'gathering')).toBeCloseTo(30 / 180);
	});

	test('juntar las piedras sueltas | la feature desaparece', () => {
		const piedras = poner(11, 10, 'dirt_floor', 'loose_stones');

		recolectar(piedras);
		avanzarMientrasHaga();

		expect(piedras.feature).toBeNull();
		expect(cuantos('stone', jugador.inventarioComp.items)).toBeGreaterThanOrEqual(2);
	});

	test('en el propio tile | se puede', () => {
		const piedras = poner(10, 10, 'dirt_floor', 'loose_stones');

		expect(recolectar(piedras)).toBe(true);
		avanzarMientrasHaga();

		expect(piedras.feature).toBeNull();
		expect(cuantos('stone', jugador.inventarioComp.items)).toBeGreaterThanOrEqual(2);
	});

	test('cortar el pasto con una daga | queda tierra y da fibra', () => {
		darle('rusty_dagger');
		const pasto = poner(11, 10, 'grass_floor');

		recolectar(pasto);
		avanzarMientrasHaga();

		expect(pasto.terreno.id).toBe('dirt_floor');
		expect(cuantos('plant_fiber', jugador.inventarioComp.items)).toBeGreaterThanOrEqual(1);
	});

	test('minar una pared de piedra (REC-5) | queda su piso y el jugador ve a través', () => {
		// Un pasillo de un tile de ancho, cortado por la pared.
		for (let x = 0; x <= 20; x++) {
			for (let y = 0; y <= 20; y++) {
				if (y !== 10) poner(x, y, 'dirt_wall');
			}
		}
		const pared = poner(11, 10, 'stone_wall');
		darle('pickaxe');
		calcularFOV(jugador);
		expect(jugador.visionComp.tilesVisibles.has(tile(13, 10))).toBe(false);

		recolectar(pared);
		avanzarMientrasHaga();

		expect(pared.terreno.id).toBe('stone_floor');
		expect(jugador.visionComp.tilesVisibles.has(tile(13, 10))).toBe(true);
		expect(cuantos('stone', jugador.inventarioComp.items)).toBeGreaterThanOrEqual(1);
	});

	test('al terminar | el jugador recuerda el tile como quedó, aunque no cambie la opacidad', () => {
		darle('axe');
		const arbol = poner(11, 10, 'tree');
		calcularFOV(jugador);
		expect(jugador.visionComp.memoria.get(arbol)).toBe(arbol.terreno.renderComp.simbolo);

		recolectar(arbol);
		avanzarMientrasHaga();

		expect(jugador.visionComp.memoria.get(arbol)).toBe(EntidadFactory.obtenerDefinicion('grass_floor').renderComp.simbolo);
	});

	test('cavar una pared de tierra | no da nada', () => {
		darle('shovel');
		const pared = poner(11, 10, 'dirt_wall');

		recolectar(pared);
		avanzarMientrasHaga();

		expect(pared.terreno.id).toBe('dirt_floor');
		expect(recolecciones[0].obtenidos).toEqual([]);
		expect(recolecciones[0].enElSuelo).toEqual([]);
	});

	test('una veta de hierro | da mineral', () => {
		darle('pickaxe');
		const veta = poner(11, 10, 'iron_vein');

		recolectar(veta);
		avanzarMientrasHaga();

		expect(veta.terreno.id).toBe('stone_floor');
		expect(cuantos('chunk_of_iron_ore', jugador.inventarioComp.items)).toBeGreaterThanOrEqual(1);
	});

	test('sin herramienta | no empieza', () => {
		const arbol = poner(11, 10, 'tree');

		expect(recolectar(arbol)).toBe(false);
		expect(jugador.actividad).toBeUndefined();
	});

});

describe('interrumpir y retomar (REC-4)', () => {

	// De a un segundo por paso: con los grandes, veinte pasos alcanzan para terminar de talar.
	beforeEach(() => EventManager.usarPasosGrandes(false));
	afterEach(() => EventManager.usarPasosGrandes(true));

	test('ver un goblin | la pausa; retomarla sigue con el progreso', () => {
		darle('axe');
		const arbol = poner(11, 10, 'tree');
		recolectar(arbol);
		EventManager.avanzar({ pasosDeActividad: 20 });
		EventManager.avanzar({ pasosDeActividad: 20 });
		const goblin = ponerGoblin(15, 10);
		EventManager.avanzar({ pasosDeActividad: 20 });

		expect(jugador.actividad.pausa).toBe('you see a goblin');
		const transcurrido = jugador.actividad.transcurrido;
		expect(transcurrido).toBeGreaterThan(0);

		tile(15, 10).actor = null;
		EventManager.quitar(goblin);
		expect(Actividades.retomar(jugador)).toBe(true);
		EventManager.avanzar({ pasosDeActividad: 1 });

		expect(jugador.actividad.transcurrido).toBeGreaterThan(transcurrido);
		avanzarMientrasHaga();
		expect(arbol.terreno.id).toBe('grass_floor');
	});

	test('si el árbol ya no está | no se puede retomar, y el motivo lo dice', () => {
		darle('axe');
		const arbol = poner(11, 10, 'tree');
		recolectar(arbol);
		EventManager.avanzar({ pasosDeActividad: 20 });
		Actividades.detener(jugador);

		arbol.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');

		expect(Actividades.motivoParaRetomar(jugador)).toBe('The tree is gone.');
	});

	test('si el árbol cambia mientras tala | se pausa sola', () => {
		darle('axe');
		const arbol = poner(11, 10, 'tree');
		recolectar(arbol);
		EventManager.avanzar({ pasosDeActividad: 20 });

		arbol.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		EventManager.avanzar({ pasosDeActividad: 20 });

		expect(jugador.actividad.pausa).toBe('The tree is gone.');
	});

	test('si suelta el hacha mientras tala | se pausa sola, con el motivo', () => {
		const hacha = darle('axe');
		const arbol = poner(11, 10, 'tree');
		recolectar(arbol);
		EventManager.avanzar({ pasosDeActividad: 20 });

		jugador.inventarioComp.items.splice(jugador.inventarioComp.items.indexOf(hacha), 1);
		EventManager.avanzar({ pasosDeActividad: 20 });

		expect(jugador.actividad.pausa).toBe('You need something to chop with, like an axe.');
	});

	test('serializar una recolección pausada | conserva el recurso y el progreso', () => {
		darle('axe');
		const arbol = poner(11, 10, 'tree');
		recolectar(arbol);
		EventManager.avanzar({ pasosDeActividad: 20 });
		Actividades.detener(jugador);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.actividad).toEqual({
			id: 'recolectar', parte: 'terreno', recurso: 'tree', origen: { ...arbol.posicion },
			duracion: 480 * SEGUNDO, transcurrido: jugador.actividad.transcurrido, pausa: 'you stopped',
		});
	});

});

describe('en las acciones posibles (REC-8)', () => {

	test('un árbol al lado | ofrece talarlo, sin ser la acción por defecto', () => {
		darle('axe');
		const arbol = poner(11, 10, 'tree');

		const acciones = accionesPosibles(jugador, arbol);

		expect(acciones).toContainEqual({ id: 'recolectar', texto: 'Chop down the tree' });
		expect(accionPorDefecto(acciones)?.id).not.toBe('recolectar');
	});

	test('sin hacha | la ofrece bloqueada, con el motivo', () => {
		const arbol = poner(11, 10, 'tree');

		expect(buscarAccion(jugador, arbol, 'recolectar')).toEqual({
			id: 'recolectar', texto: 'Chop down the tree', motivo: 'You need something to chop with, like an axe.',
		});
	});

	test('un arbusto lejos | bloqueada: está lejos', () => {
		const arbusto = poner(14, 10, 'grass_floor', 'berry_bush');
		calcularFOV(jugador);

		expect(buscarAccion(jugador, arbusto, 'recolectar').motivo).toBe('It\'s too far away.');
	});

	test('en el propio tile, con piedras | después de esperar', () => {
		const aqui = poner(10, 10, 'dirt_floor', 'loose_stones');

		const ids = accionesPosibles(jugador, aqui).map((accion) => accion.id);

		expect(ids).toContain('recolectar');
		expect(ids.indexOf('recolectar')).toBeGreaterThan(ids.indexOf('esperar'));
		expect(accionPorDefecto(accionesPosibles(jugador, aqui))?.id).toBe('esperar');
	});

	test('un tile que no ve | no la ofrece', () => {
		const arbol = poner(11, 10, 'tree');
		jugador.visionComp.tilesVisibles = new Set();

		expect(accionesPosibles(jugador, arbol).map((accion) => accion.id)).not.toContain('recolectar');
	});

	test('empezar | no consume el turno: empieza la actividad', () => {
		expect(ACCIONES_SIN_TURNO).toContain('recolectar');
	});

});

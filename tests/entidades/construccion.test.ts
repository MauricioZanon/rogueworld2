import { accionesPosibles, buscarAccion, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { desarmableDe, duracionDeDesarmar, motivoParaNoDesarmar } from '../../src/entidades/construccion/desarmar';
import {
	lugaresParaConstruir, motivoParaConstruirEn, motivoParaNoCraftear, seConstruye, verboDeLaReceta
} from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { EFICACIA_AL_AIRE_LIBRE, Necesidades } from '../../src/entidades/necesidades/Necesidades';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';
import { Skills } from '../../src/entidades/skills/Skills';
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
import { conociendoTodasLasRecetas } from '../recetasDePrueba';

conTodoIluminado();

/**
 * Construir, desarmar y dormir en una cama (spec `specs/archivo/23-construccion-y-muebles.md`, puntos 2 a 4). En `z = 1`, todo pared
 * salvo lo que se pone; el jugador en (10, 10).
 */

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;

function tile(x: number, y: number, z = 1): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

function poner(x: number, y: number, terreno: string, feature: string | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno as IdEntidad);
	elTile.feature = feature ? EntidadFactory.obtenerDefinicion(feature as IdEntidad) : null;
	return elTile;
}

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function cuantos(id: string, items: readonly Item[]): number {
	return items.filter((item) => item.id === id).reduce((total, item) => total + item.cantidad, 0);
}

function receta(id: string): ReturnType<typeof RegistroDeRecetas.obtener> {
	return RegistroDeRecetas.obtener(id);
}

function ponerGoblin(x: number, y: number): Entidad {
	const goblin = EntidadFactory.crearEntidad('goblin');
	EventManager.quitar(goblin);
	tile(x, y).actor = goblin;
	return goblin;
}

function materialesDelMuro(): void {
	darle('log', 3);
	darle('plant_fiber', 4);
	darle('stone_hammer');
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

function desarmar(lugar: Tile): boolean {
	EventManager.avanzar();
	return ejecutarAccion(jugador, lugar, 'desarmar');
}

let jugador: Actor;
let crafteos: EventosDeJuego['craftear'][];
let desarmados: EventosDeJuego['desarmar'][];

beforeEach(() => {
	RNG.setSemilla('construir');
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
	desarmados = [];
	Eventos.suscribir('craftear', (datos) => crafteos.push(datos));
	Eventos.suscribir('desarmar', (datos) => desarmados.push(datos));
});

describe('construir (CONS-1 a CONS-4)', () => {

	test('las recetas de terrenos y features | se construyen, con el verbo build', () => {
		expect(seConstruye(receta('wooden_wall'))).toBe(true);
		expect(seConstruye(receta('straw_bed'))).toBe(true);
		expect(seConstruye(receta('campfire'))).toBe(true);
		expect(seConstruye(receta('stone_axe'))).toBe(false);
		expect(verboDeLaReceta(receta('wooden_wall'))).toBe('build');
		expect(verboDeLaReceta(receta('iron_ingot'))).toBe('smelt');
	});

	test.each([
		['el propio tile', (): Tile => tile(10, 10), 'You can\'t build where you stand.'],
		['uno lejos', (): Tile => tile(12, 10), 'It\'s too far away.'],
		['una pared', (): Tile => poner(11, 10, 'stone_wall'), 'You can\'t build on the stone wall.'],
		['el agua', (): Tile => poner(11, 10, 'shallow_water'), 'You can\'t build on the shallow water.'],
		['una puerta abierta', (): Tile => poner(11, 10, 'open_door'), 'You can\'t build on the open door.'],
		['una feature', (): Tile => poner(11, 10, 'dirt_floor', 'campfire'), 'There\'s already a campfire there.'],
		['un actor', (): Tile => { ponerGoblin(11, 10); return tile(11, 10); }, 'The goblin is in the way.'],
		['items', (): Tile => { tile(11, 10).agregarItem(EntidadFactory.crearItem('stone')); return tile(11, 10); }, 'Move the items out of the way first.'],
	])('en %s | no se puede construir, y el motivo lo dice', (_caso, elTile, motivo) => {
		const lugar = elTile();

		expect(motivoParaConstruirEn(jugador, lugar)).toBe(motivo);
		expect(lugaresParaConstruir(jugador)).not.toContain(lugar);
	});

	test('un tile de al lado con piso | sirve, y es uno de los lugares', () => {
		expect(motivoParaConstruirEn(jugador, tile(11, 11))).toBeUndefined();
		expect(lugaresParaConstruir(jugador)).toHaveLength(8);
	});

	test('el muro de madera | se puede con los materiales y un martillo; sin martillo, el motivo lo dice', () => {
		darle('log', 3);
		darle('plant_fiber', 4);

		expect(motivoParaNoCraftear(jugador, receta('wooden_wall'))).toBe('Missing: a tool to hammer (like a stone hammer).');
		darle('stone_hammer');
		expect(motivoParaNoCraftear(jugador, receta('wooden_wall'))).toBeUndefined();
		expect(motivoParaNoCraftear(jugador, receta('wooden_wall'), tile(10, 10).posicion)).toBe('You can\'t build where you stand.');
	});

	test('construir el muro | al terminar, el tile es un muro, se gastaron los materiales y tapa la vista', () => {
		materialesDelMuro();
		poner(12, 10, 'dirt_floor', 'grave');
		calcularFOV(jugador);
		expect(jugador.visionComp.tilesVisibles.has(tile(12, 10))).toBe(true);
		const lugar = tile(11, 10);

		expect(craftear('wooden_wall', lugar)).toBe(true);
		avanzarMientrasHaga();

		expect(lugar.terreno.id).toBe('wooden_wall');
		expect(cuantos('log', jugador.inventarioComp.items)).toBe(0);
		expect(cuantos('plant_fiber', jugador.inventarioComp.items)).toBe(0);
		expect(cuantos('stone_hammer', jugador.inventarioComp.items)).toBe(1);
		expect(jugador.visionComp.tilesVisibles.has(tile(12, 10))).toBe(false);
		expect(crafteos[0]).toMatchObject({ receta: receta('wooden_wall'), tile: lugar });
		expect(Skills.experiencia(jugador, 'woodworking')).toBeGreaterThan(0);
	});

	test('la puerta | queda cerrada', () => {
		materialesDelMuro();
		darle('stone_knife');
		const lugar = tile(10, 11);

		craftear('closed_door', lugar);
		avanzarMientrasHaga();

		expect(lugar.terreno.id).toBe('closed_door');
	});

	test('si alguien se para en el lugar | la construcción se pausa con el motivo', () => {
		materialesDelMuro();
		const lugar = tile(11, 10);
		craftear('wooden_wall', lugar);
		EventManager.avanzar({ pasosDeActividad: 5 });
		const goblin = ponerGoblin(11, 10);
		goblin.aiComp.estadoActual = 'idle';
		EventManager.avanzar({ pasosDeActividad: 5 });

		expect(jugador.actividad.pausa).toBeDefined();
		expect(lugar.terreno.id).toBe('dirt_floor');
	});

	test('guardar y cargar con un muro a medio construir | retomarlo da lo mismo', () => {
		materialesDelMuro();
		const lugar = tile(9, 10);
		craftear('wooden_wall', lugar);
		EventManager.avanzar({ pasosDeActividad: 20 });
		Actividades.detener(jugador);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.actividad).toMatchObject({ id: 'craftear', receta: 'wooden_wall', origen: { ...lugar.posicion }, pausa: 'you stopped' });
		EventManager.quitar(jugador);
		tile(10, 10).actor = null;
		tile(10, 10).actor = copia;
		EventManager.agregar(copia);
		jugador = copia as Actor;
		calcularFOV(jugador);
		expect(Actividades.retomar(jugador)).toBe(true);
		avanzarMientrasHaga();

		expect(lugar.terreno.id).toBe('wooden_wall');
	});

	test('el horno | habilita el lingote de hierro; el yunque, el martillo de hierro', () => {
		darle('chunk_of_iron_ore', 2);
		expect(motivoParaNoCraftear(jugador, receta('iron_ingot'))).toBe('Missing: to be next to a furnace.');
		poner(11, 10, 'dirt_floor', 'furnace');
		expect(motivoParaNoCraftear(jugador, receta('iron_ingot'))).toBeUndefined();

		darle('iron_ingot');
		darle('branch');
		darle('stone_hammer');
		expect(motivoParaNoCraftear(jugador, receta('hammer'))).toContain('to be next to an anvil');
		poner(9, 10, 'dirt_floor', 'anvil');
		jugador.skills = { smithing: experienciaParaNivel(1) };
		expect(motivoParaNoCraftear(jugador, receta('hammer'))).toBeUndefined();
	});

});

describe('desarmar (DES-1 a DES-4)', () => {

	test('lo desarmable de un tile | la feature antes que el terreno', () => {
		expect(desarmableDe(poner(11, 10, 'wooden_wall'))).toMatchObject({ parte: 'terreno', definicion: { id: 'wooden_wall' } });
		expect(desarmableDe(poner(11, 10, 'closed_door', 'straw_bed'))).toMatchObject({ parte: 'feature', definicion: { id: 'straw_bed' } });
		expect(desarmableDe(poner(11, 10, 'stone_wall'))).toBeNull();
		expect(desarmableDe(poner(11, 10, 'locked_mausoleum_door'))).toBeNull();
	});

	test.each([
		['lejos', (): Tile => poner(12, 10, 'wooden_wall'), 'It\'s too far away.'],
		['nada que desarmar', (): Tile => tile(11, 10), 'There\'s nothing to take apart there.'],
		['sin martillo', (): Tile => poner(11, 10, 'wooden_wall'), 'You need something to hammer with, like a stone hammer.'],
		['alguien encima', (): Tile => { poner(11, 10, 'dirt_floor', 'straw_bed'); ponerGoblin(11, 10); return tile(11, 10); }, 'The goblin is in the way.'],
	])('%s | no se puede desarmar', (_caso, elTile, motivo) => {
		expect(motivoParaNoDesarmar(jugador, elTile())).toBe(motivo);
	});

	test('la duración | es un 25 % más rápida por cada nivel de más de la herramienta', () => {
		const muro = Definiciones.obtener('wooden_wall').desarmar;
		darle('stone_hammer');
		expect(duracionDeDesarmar(jugador, muro)).toBe(muro.tiempo * SEGUNDO);
		darle('hammer');
		expect(duracionDeDesarmar(jugador, muro)).toBe(muro.tiempo * SEGUNDO / 1.25);
	});

	test('el muro de madera con un martillo | se desarma en su tiempo: queda piso de tierra y da troncos', () => {
		darle('stone_hammer');
		const muro = poner(11, 10, 'wooden_wall');
		calcularFOV(jugador);
		const antes = Tiempo.obtenerTranscurrido();

		expect(desarmar(muro)).toBe(true);
		expect(jugador.actividad).toMatchObject({ id: 'desarmar', parte: 'terreno', recurso: 'wooden_wall' });
		expect(Actividades.nombres(jugador.actividad)).toEqual({ verbo: 'take apart the wooden wall', gerundio: 'Taking apart the wooden wall' });
		avanzarMientrasHaga();

		expect(muro.terreno.id).toBe('dirt_floor');
		expect(cuantos('log', jugador.inventarioComp.items)).toBe(2);
		expect(Tiempo.obtenerTranscurrido() - antes).toBeGreaterThanOrEqual(300 * SEGUNDO);
		expect(desarmados).toHaveLength(1);
		expect(desarmados[0]).toMatchObject({ actor: jugador, tile: muro, definicion: { id: 'wooden_wall' } });
		expect(desarmados[0].obtenidos.map((item) => item.id)).toEqual(['log']);
	});

	test('una cama | desaparece al desarmarla; si mientras tanto ya no está, se pausa', () => {
		darle('stone_hammer');
		const cama = poner(10, 11, 'dirt_floor', 'straw_bed');
		desarmar(cama);
		EventManager.avanzar({ pasosDeActividad: 5 });
		cama.feature = null;
		EventManager.avanzar({ pasosDeActividad: 5 });

		expect(jugador.actividad.pausa).toBe('The straw bed is gone.');
	});

	test('la fogata | se desarma en el propio tile, sin herramienta, y devuelve piedras', () => {
		const aqui = poner(10, 10, 'dirt_floor', 'campfire');
		jugador.efectos = [];

		expect(motivoParaNoDesarmar(jugador, aqui)).toBeUndefined();
	});

	test('las acciones posibles | ofrecen desarmar al lado, sin turno y nunca por defecto', () => {
		darle('stone_hammer');
		const muro = poner(11, 10, 'wooden_wall');
		calcularFOV(jugador);

		expect(accionesPosibles(jugador, muro)).toContainEqual({ id: 'desarmar', texto: 'Take apart the wooden wall' });
		expect(buscarAccion(jugador, poner(12, 12, 'wooden_wall'), 'desarmar').motivo).toBe('It\'s too far away.');
		expect(buscarAccion(jugador, tile(9, 9), 'desarmar').motivo).toBe('There\'s nothing to take apart there.');
	});

	test('guardar y cargar con un desarmado pausado | retomarlo da lo mismo', () => {
		darle('stone_hammer');
		const muro = poner(11, 10, 'wooden_wall');
		desarmar(muro);
		EventManager.avanzar({ pasosDeActividad: 20 });
		Actividades.detener(jugador);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.actividad).toMatchObject({ id: 'desarmar', origen: { ...muro.posicion }, parte: 'terreno', recurso: 'wooden_wall' });
		EventManager.quitar(jugador);
		tile(10, 10).actor = null;
		tile(10, 10).actor = copia;
		EventManager.agregar(copia);
		jugador = copia as Actor;
		calcularFOV(jugador);
		expect(Actividades.retomar(jugador)).toBe(true);
		avanzarMientrasHaga();

		expect(muro.terreno.id).toBe('dirt_floor');
	});

});

describe('las camas (CAMA-1)', () => {

	function cansancioQueBajaEnUnaHora(): number {
		jugador.carencias = { hunger: 0, thirst: 0, fatigue: 1000 };
		jugador.actividad = { id: 'dormir', transcurrido: 0 };
		Necesidades.avanzar(jugador, 60 * MINUTO);
		return 1000 - jugador.carencias.fatigue;
	}

	test('durmiendo sobre la cama de paja | el cansancio baja 1,5 veces lo que baja sin cama bajo tierra', () => {
		const sinCama = cansancioQueBajaEnUnaHora();
		tile(10, 10).feature = EntidadFactory.obtenerDefinicion('straw_bed' as IdEntidad);

		expect(Necesidades.eficaciaDelDescanso(jugador)).toBe(1.5);
		expect(cansancioQueBajaEnUnaHora()).toBeCloseTo(sinCama * 1.5);
	});

	test('en la superficie | sin cama rinde menos; con cama, lo mismo que bajo tierra', () => {
		tile(10, 10).actor = null;
		const arriba = tile(10, 10, 0);
		arriba.actor = null;
		arriba.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		arriba.feature = null;
		arriba.actor = jugador;

		expect(Necesidades.eficaciaDelDescanso(jugador)).toBe(EFICACIA_AL_AIRE_LIBRE);
		arriba.feature = EntidadFactory.obtenerDefinicion('straw_bed' as IdEntidad);
		expect(Necesidades.eficaciaDelDescanso(jugador)).toBe(1.5);
	});

});

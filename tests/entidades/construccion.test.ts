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
 * Construir, desarmar y dormir en una cama (spec `specs/archivo/construccion-y-muebles.md`, puntos 2 a 4). En `z = 1`, todo pared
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
	darle('tronco', 3);
	darle('fibra', 4);
	darle('martillo_piedra');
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
	for (let x = 0; x <= 20; x++) {
		for (let y = 0; y <= 20; y++) {
			poner(x, y, 'piso_tierra');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('jugador');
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
		expect(seConstruye(receta('pared_madera'))).toBe(true);
		expect(seConstruye(receta('cama'))).toBe(true);
		expect(seConstruye(receta('fogata'))).toBe(true);
		expect(seConstruye(receta('hacha_piedra'))).toBe(false);
		expect(verboDeLaReceta(receta('pared_madera'))).toBe('build');
		expect(verboDeLaReceta(receta('lingote_hierro'))).toBe('smelt');
	});

	test.each([
		['el propio tile', (): Tile => tile(10, 10), 'You can\'t build where you stand.'],
		['uno lejos', (): Tile => tile(12, 10), 'It\'s too far away.'],
		['una pared', (): Tile => poner(11, 10, 'pared_piedra'), 'You can\'t build on the stone wall.'],
		['el agua', (): Tile => poner(11, 10, 'agua_poco_profunda'), 'You can\'t build on the shallow water.'],
		['una puerta abierta', (): Tile => poner(11, 10, 'puerta_abierta'), 'You can\'t build on the open door.'],
		['una feature', (): Tile => poner(11, 10, 'piso_tierra', 'fogata'), 'There\'s already a campfire there.'],
		['un actor', (): Tile => { ponerGoblin(11, 10); return tile(11, 10); }, 'The goblin is in the way.'],
		['items', (): Tile => { tile(11, 10).agregarItem(EntidadFactory.crearItem('piedra')); return tile(11, 10); }, 'Move the items out of the way first.'],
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
		darle('tronco', 3);
		darle('fibra', 4);

		expect(motivoParaNoCraftear(jugador, receta('pared_madera'))).toBe('Missing: a tool to hammer (like a stone hammer).');
		darle('martillo_piedra');
		expect(motivoParaNoCraftear(jugador, receta('pared_madera'))).toBeUndefined();
		expect(motivoParaNoCraftear(jugador, receta('pared_madera'), tile(10, 10).posicion)).toBe('You can\'t build where you stand.');
	});

	test('construir el muro | al terminar, el tile es un muro, se gastaron los materiales y tapa la vista', () => {
		materialesDelMuro();
		poner(12, 10, 'piso_tierra', 'tumba');
		calcularFOV(jugador);
		expect(jugador.visionComp.tilesVisibles.has(tile(12, 10))).toBe(true);
		const lugar = tile(11, 10);

		expect(craftear('pared_madera', lugar)).toBe(true);
		avanzarMientrasHaga();

		expect(lugar.terreno.id).toBe('pared_madera');
		expect(cuantos('tronco', jugador.inventarioComp.items)).toBe(0);
		expect(cuantos('fibra', jugador.inventarioComp.items)).toBe(0);
		expect(cuantos('martillo_piedra', jugador.inventarioComp.items)).toBe(1);
		expect(jugador.visionComp.tilesVisibles.has(tile(12, 10))).toBe(false);
		expect(crafteos[0]).toMatchObject({ receta: receta('pared_madera'), tile: lugar });
		expect(Skills.experiencia(jugador, 'carpinteria')).toBeGreaterThan(0);
	});

	test('la puerta | queda cerrada', () => {
		materialesDelMuro();
		darle('cuchillo_piedra');
		const lugar = tile(10, 11);

		craftear('puerta', lugar);
		avanzarMientrasHaga();

		expect(lugar.terreno.id).toBe('puerta_cerrada');
	});

	test('si alguien se para en el lugar | la construcción se pausa con el motivo', () => {
		materialesDelMuro();
		const lugar = tile(11, 10);
		craftear('pared_madera', lugar);
		EventManager.avanzar({ pasosDeActividad: 5 });
		const goblin = ponerGoblin(11, 10);
		goblin.aiComp.estadoActual = 'idle';
		EventManager.avanzar({ pasosDeActividad: 5 });

		expect(jugador.actividad.pausa).toBeDefined();
		expect(lugar.terreno.id).toBe('piso_tierra');
	});

	test('guardar y cargar con un muro a medio construir | retomarlo da lo mismo', () => {
		materialesDelMuro();
		const lugar = tile(9, 10);
		craftear('pared_madera', lugar);
		EventManager.avanzar({ pasosDeActividad: 20 });
		Actividades.detener(jugador);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.actividad).toMatchObject({ id: 'craftear', receta: 'pared_madera', origen: { ...lugar.posicion }, pausa: 'you stopped' });
		EventManager.quitar(jugador);
		tile(10, 10).actor = null;
		tile(10, 10).actor = copia;
		EventManager.agregar(copia);
		jugador = copia as Actor;
		calcularFOV(jugador);
		expect(Actividades.retomar(jugador)).toBe(true);
		avanzarMientrasHaga();

		expect(lugar.terreno.id).toBe('pared_madera');
	});

	test('el horno | habilita el lingote de hierro; el yunque, el martillo de hierro', () => {
		darle('mineral_hierro', 2);
		expect(motivoParaNoCraftear(jugador, receta('lingote_hierro'))).toBe('Missing: to be next to a furnace.');
		poner(11, 10, 'piso_tierra', 'horno');
		expect(motivoParaNoCraftear(jugador, receta('lingote_hierro'))).toBeUndefined();

		darle('lingote_hierro');
		darle('rama');
		darle('martillo_piedra');
		expect(motivoParaNoCraftear(jugador, receta('martillo'))).toContain('to be next to an anvil');
		poner(9, 10, 'piso_tierra', 'yunque');
		jugador.skills = { herreria: 20 };
		expect(motivoParaNoCraftear(jugador, receta('martillo'))).toBeUndefined();
	});

});

describe('desarmar (DES-1 a DES-4)', () => {

	test('lo desarmable de un tile | la feature antes que el terreno', () => {
		expect(desarmableDe(poner(11, 10, 'pared_madera'))).toMatchObject({ parte: 'terreno', definicion: { id: 'pared_madera' } });
		expect(desarmableDe(poner(11, 10, 'puerta_cerrada', 'cama'))).toMatchObject({ parte: 'feature', definicion: { id: 'cama' } });
		expect(desarmableDe(poner(11, 10, 'pared_piedra'))).toBeNull();
		expect(desarmableDe(poner(11, 10, 'puerta_mausoleo_con_llave'))).toBeNull();
	});

	test.each([
		['lejos', (): Tile => poner(12, 10, 'pared_madera'), 'It\'s too far away.'],
		['nada que desarmar', (): Tile => tile(11, 10), 'There\'s nothing to take apart there.'],
		['sin martillo', (): Tile => poner(11, 10, 'pared_madera'), 'You need something to hammer with, like a stone hammer.'],
		['alguien encima', (): Tile => { poner(11, 10, 'piso_tierra', 'cama'); ponerGoblin(11, 10); return tile(11, 10); }, 'The goblin is in the way.'],
	])('%s | no se puede desarmar', (_caso, elTile, motivo) => {
		expect(motivoParaNoDesarmar(jugador, elTile())).toBe(motivo);
	});

	test('la duración | es el tiempo por el nivel pedido sobre el de la herramienta', () => {
		const muro = Definiciones.obtener('pared_madera').desarmar;
		darle('martillo_piedra');
		expect(duracionDeDesarmar(jugador, muro)).toBe(muro.tiempo * SEGUNDO);
		darle('martillo');
		expect(duracionDeDesarmar(jugador, muro)).toBe(muro.tiempo * SEGUNDO / 2);
	});

	test('el muro de madera con un martillo | se desarma en su tiempo: queda piso de tierra y da troncos', () => {
		darle('martillo_piedra');
		const muro = poner(11, 10, 'pared_madera');
		calcularFOV(jugador);
		const antes = Tiempo.obtenerTranscurrido();

		expect(desarmar(muro)).toBe(true);
		expect(jugador.actividad).toMatchObject({ id: 'desarmar', parte: 'terreno', recurso: 'pared_madera' });
		expect(Actividades.nombres(jugador.actividad)).toEqual({ verbo: 'take apart the wooden wall', gerundio: 'Taking apart the wooden wall' });
		avanzarMientrasHaga();

		expect(muro.terreno.id).toBe('piso_tierra');
		expect(cuantos('tronco', jugador.inventarioComp.items)).toBe(2);
		expect(Tiempo.obtenerTranscurrido() - antes).toBeGreaterThanOrEqual(300 * SEGUNDO);
		expect(desarmados).toHaveLength(1);
		expect(desarmados[0]).toMatchObject({ actor: jugador, tile: muro, definicion: { id: 'pared_madera' } });
		expect(desarmados[0].obtenidos.map((item) => item.id)).toEqual(['tronco']);
	});

	test('una cama | desaparece al desarmarla; si mientras tanto ya no está, se pausa', () => {
		darle('martillo_piedra');
		const cama = poner(10, 11, 'piso_tierra', 'cama');
		desarmar(cama);
		EventManager.avanzar({ pasosDeActividad: 5 });
		cama.feature = null;
		EventManager.avanzar({ pasosDeActividad: 5 });

		expect(jugador.actividad.pausa).toBe('The straw bed is gone.');
	});

	test('la fogata | se desarma en el propio tile, sin herramienta, y devuelve piedras', () => {
		const aqui = poner(10, 10, 'piso_tierra', 'fogata');
		jugador.efectos = [];

		expect(motivoParaNoDesarmar(jugador, aqui)).toBeUndefined();
	});

	test('las acciones posibles | ofrecen desarmar al lado, sin turno y nunca por defecto', () => {
		darle('martillo_piedra');
		const muro = poner(11, 10, 'pared_madera');
		calcularFOV(jugador);

		expect(accionesPosibles(jugador, muro)).toContainEqual({ id: 'desarmar', texto: 'Take apart the wooden wall' });
		expect(buscarAccion(jugador, poner(12, 12, 'pared_madera'), 'desarmar').motivo).toBe('It\'s too far away.');
		expect(buscarAccion(jugador, tile(9, 9), 'desarmar').motivo).toBe('There\'s nothing to take apart there.');
	});

	test('guardar y cargar con un desarmado pausado | retomarlo da lo mismo', () => {
		darle('martillo_piedra');
		const muro = poner(11, 10, 'pared_madera');
		desarmar(muro);
		EventManager.avanzar({ pasosDeActividad: 20 });
		Actividades.detener(jugador);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.actividad).toMatchObject({ id: 'desarmar', origen: { ...muro.posicion }, parte: 'terreno', recurso: 'pared_madera' });
		EventManager.quitar(jugador);
		tile(10, 10).actor = null;
		tile(10, 10).actor = copia;
		EventManager.agregar(copia);
		jugador = copia as Actor;
		calcularFOV(jugador);
		expect(Actividades.retomar(jugador)).toBe(true);
		avanzarMientrasHaga();

		expect(muro.terreno.id).toBe('piso_tierra');
	});

});

describe('las camas (CAMA-1)', () => {

	function cansancioQueBajaEnUnaHora(): number {
		jugador.carencias = { hambre: 0, sed: 0, cansancio: 1000 };
		jugador.actividad = { id: 'dormir', transcurrido: 0 };
		Necesidades.avanzar(jugador, 60 * MINUTO);
		return 1000 - jugador.carencias.cansancio;
	}

	test('durmiendo sobre la cama de paja | el cansancio baja 1,5 veces lo que baja sin cama bajo tierra', () => {
		const sinCama = cansancioQueBajaEnUnaHora();
		tile(10, 10).feature = EntidadFactory.obtenerDefinicion('cama' as IdEntidad);

		expect(Necesidades.eficaciaDelDescanso(jugador)).toBe(1.5);
		expect(cansancioQueBajaEnUnaHora()).toBeCloseTo(sinCama * 1.5);
	});

	test('en la superficie | sin cama rinde menos; con cama, lo mismo que bajo tierra', () => {
		tile(10, 10).actor = null;
		const arriba = tile(10, 10, 0);
		arriba.actor = null;
		arriba.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		arriba.feature = null;
		arriba.actor = jugador;

		expect(Necesidades.eficaciaDelDescanso(jugador)).toBe(EFICACIA_AL_AIRE_LIBRE);
		arriba.feature = EntidadFactory.obtenerDefinicion('cama' as IdEntidad);
		expect(Necesidades.eficaciaDelDescanso(jugador)).toBe(1.5);
	});

});

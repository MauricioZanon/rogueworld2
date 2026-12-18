import { accionPorDefecto, accionesPosibles, ejecutarAccion } from '../../../src/entidades/acciones/accionesPosibles';
import Acciones from '../../../src/entidades/acciones/Acciones';
import { motivoParaNoUsar } from '../../../src/entidades/acciones/Usar';
import { Actividades } from '../../../src/entidades/actividades/Actividades';
import { itemDelInventario } from '../../../src/entidades/actividades/consumir';
import { valorCurativo } from '../../../src/entidades/AI-states/consumibles';
import Actor from '../../../src/entidades/Actor';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import type Item from '../../../src/entidades/Item';
import { Necesidades } from '../../../src/entidades/necesidades/Necesidades';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import Mapa from '../../../src/mapa/Mapa';
import { obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../../luzDePrueba';

conTodoIluminado();

/** Comer y beber (spec `specs/archivo/15-necesidades.md`, punto 3). */

const MINUTO = 60_000;

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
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
	for (let i = 0; i < 2000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

function pan(): Item {
	return jugador.inventarioComp.items.find((item) => item.id === 'bread');
}

let jugador: Actor;
let usos: EventosDeJuego['usar'][];
let terminadas: EventosDeJuego['actividadTerminada'][];
let interrumpidas: EventosDeJuego['actividadInterrumpida'][];

beforeEach(() => {
	RNG.setSemilla('comer');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	usos = [];
	terminadas = [];
	interrumpidas = [];
	Eventos.suscribir('usar', (datos) => usos.push(datos));
	Eventos.suscribir('actividadTerminada', (datos) => terminadas.push(datos));
	Eventos.suscribir('actividadInterrumpida', (datos) => interrumpidas.push(datos));
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	tile(3, 1).terreno = EntidadFactory.obtenerDefinicion('shallow_water');
	tile(3, 2).terreno = EntidadFactory.obtenerDefinicion('deep_water');
	tile(30, 30).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1).actor = jugador;
	calcularFOV(jugador);
});

describe('lo que alivia un item (COM-1)', () => {

	test('el pan con hambre | se puede comer; usarlo al instante baja el hambre', () => {
		const antes = Necesidades.carencia(jugador, 'hunger');

		expect(Acciones.usar(jugador, pan())).toBe(true);

		expect(Necesidades.carencia(jugador, 'hunger')).toBe(Math.max(0, antes - 300));
	});

	test('un frasco de agua sin sed | no se puede: no le haría nada', () => {
		jugador.carencias.thirst = 0;
		// Se apila con los frascos que trae.
		const frasco = agregarAlInventario(jugador, EntidadFactory.crearItem('flask_of_water'));

		expect(motivoParaNoUsar(jugador, frasco)).toBe('It wouldn\'t do anything: you aren\'t thirsty.');
	});

	test('un frasco de agua en un goblin (sin necesidades) | no le haría nada', () => {
		const goblin = ponerGoblin(2, 1);
		// Se apila con los frascos que trae.
		const frasco = agregarAlInventario(jugador, EntidadFactory.crearItem('flask_of_water'));

		expect(motivoParaNoUsar(jugador, frasco, goblin)).toBe('It wouldn\'t do anything: the goblin isn\'t thirsty.');
	});

	test('la IA | no cuenta lo que se come despacio (COM-6)', () => {
		jugador.statsComp.salud.actual = 10;

		expect(valorCurativo(pan(), jugador)).toBe(0);
	});

});

describe('comer un item en una actividad (COM-2)', () => {

	test('empezar a comer el pan | no lo gasta; al terminar, lo gastó, bajó el hambre y emitió usar', () => {
		const item = pan();
		jugador.carencias.hunger = 400;

		expect(Actividades.empezar(jugador, 'comer', { item: item.idInstancia })).toBe(true);
		expect(jugador.inventarioComp.items).toContain(item);
		expect(jugador.actividad.duracion).toBe(60 * 1000);

		avanzarMientrasHaga();

		expect(jugador.inventarioComp.items).not.toContain(item);
		expect(Necesidades.carencia(jugador, 'hunger')).toBeLessThan(400 - 300 + 2);
		expect(usos).toHaveLength(1);
		expect(usos[0]).toMatchObject({ actor: jugador, verbo: 'comer' });
		expect(terminadas).toHaveLength(1);
	});

	test('con un goblin a la vista | no se puede', () => {
		ponerGoblin(6, 3);
		calcularFOV(jugador);

		expect(Actividades.motivoParaEmpezar(jugador, 'comer', { item: pan().idInstancia })).toBe('There are enemies in sight.');
	});

	test('aparece un goblin a la mitad | se pausa y al retomar termina con lo que faltaba', () => {
		const item = pan();
		Actividades.empezar(jugador, 'comer', { item: item.idInstancia });
		for (let i = 0; i < 3; i++) EventManager.avanzar({ pasosDeActividad: 10 });
		const llevaba = jugador.actividad.transcurrido;
		expect(llevaba).toBeGreaterThan(0);
		expect(llevaba).toBeLessThan(60_000);

		const goblin = ponerGoblin(6, 3);
		calcularFOV(jugador);
		avanzarMientrasHaga();
		expect(jugador.actividad.pausa).toMatch(/goblin/);
		expect(jugador.inventarioComp.items).toContain(item);

		tile(6, 3).actor = null;
		goblin.posicion = undefined;
		calcularFOV(jugador);
		expect(Actividades.retomar(jugador)).toBe(true);
		expect(jugador.actividad.transcurrido).toBe(llevaba);
		avanzarMientrasHaga();

		expect(jugador.inventarioComp.items).not.toContain(item);
		expect(usos).toHaveLength(1);
	});

	test('soltar el pan con la actividad pausada | no se puede retomar', () => {
		Actividades.empezar(jugador, 'comer', { item: pan().idInstancia });
		EventManager.avanzar({ pasosDeActividad: 2 });
		Actividades.detener(jugador);

		Acciones.soltar(jugador, itemDelInventario(jugador, jugador.actividad.item));

		expect(Actividades.motivoParaRetomar(jugador)).toBe('You aren\'t carrying it.');
	});

	test('beber un frasco de agua | es la actividad beber', () => {
		// Se apila con los frascos que trae.
		const frasco = agregarAlInventario(jugador, EntidadFactory.crearItem('flask_of_water'));

		expect(Actividades.empezar(jugador, 'beber', { item: frasco.idInstancia })).toBe(true);
		avanzarMientrasHaga();

		expect(usos[0]).toMatchObject({ verbo: 'beber' });
		expect(Necesidades.carencia(jugador, 'thirst')).toBe(0);
	});

	test('a mitad de comer, guardar y cargar | conserva el item y el progreso', () => {
		Actividades.empezar(jugador, 'comer', { item: pan().idInstancia });
		EventManager.avanzar({ pasosDeActividad: 5 });
		Actividades.detener(jugador);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.actividad).toMatchObject({ id: 'comer', item: jugador.actividad.item, transcurrido: jugador.actividad.transcurrido });
		expect(Actividades.motivoParaRetomar(copia)).toBeUndefined();
	});

});

describe('beber del agua (COM-3, COM-4)', () => {

	test('el agua poco profunda de al lado | beber baja la sed a 0 y termina', () => {
		jugador.carencias.thirst = 300;
		tile(1, 1).actor = null;
		tile(2, 1).actor = jugador;
		calcularFOV(jugador);

		expect(ejecutarAccion(jugador, tile(3, 1), 'beber')).toBe(true);
		avanzarMientrasHaga();

		expect(Necesidades.carencia(jugador, 'thirst')).toBe(0);
		expect(terminadas.map(({ actividad }) => actividad.id)).toEqual(['beber']);
		// 300 minutos de sed a 10 por segundo: unos 30 segundos.
		expect(Tiempo.obtenerTranscurrido()).toBeLessThan(40_000);
	});

	test('sin sed | no se puede', () => {
		jugador.carencias.thirst = 0;
		tile(1, 1).actor = null;
		tile(2, 1).actor = jugador;
		calcularFOV(jugador);

		const accion = accionesPosibles(jugador, tile(3, 1)).find(({ id }) => id === 'beber');

		expect(accion.motivo).toBe('You aren\'t thirsty.');
	});

	test('el agua profunda de al lado | beber es la acción por defecto; en la poco profunda, caminar', () => {
		tile(1, 1).actor = null;
		tile(2, 1).actor = jugador;
		calcularFOV(jugador);

		expect(accionPorDefecto(accionesPosibles(jugador, tile(3, 2))).id).toBe('beber');
		expect(accionPorDefecto(accionesPosibles(jugador, tile(3, 1))).id).toBe('caminar');
	});

	test('parado en el agua | puede beber de su tile', () => {
		tile(1, 1).actor = null;
		tile(3, 1).actor = jugador;
		calcularFOV(jugador);

		const ids = accionesPosibles(jugador, tile(3, 1)).map(({ id }) => id);

		expect(ids).toContain('beber');
		expect(ids.indexOf('beber')).toBeGreaterThan(ids.indexOf('esperar'));
	});

	test('el agua lejos | demasiado lejos', () => {
		const accion = accionesPosibles(jugador, tile(3, 2)).find(({ id }) => id === 'beber');

		expect(accion.motivo).toBe('It\'s too far away.');
	});

	test('alejarse del agua con la actividad pausada | no se puede retomar', () => {
		jugador.carencias.thirst = 300;
		tile(1, 1).actor = null;
		tile(2, 1).actor = jugador;
		calcularFOV(jugador);
		ejecutarAccion(jugador, tile(3, 1), 'beber');
		Actividades.detener(jugador);
		tile(2, 1).actor = null;
		tile(0, 4).actor = jugador;

		expect(Actividades.motivoParaRetomar(jugador)).toBe('The water is too far away.');
	});

});

describe('cruzar un umbral interrumpe (COM-5)', () => {

	test('con la sed a 1 minuto del umbral | descansar 1 h se pausa con you are thirsty', () => {
		jugador.carencias.thirst = 239;
		Actividades.empezar(jugador, 'descansar', { duracion: 60 * MINUTO });

		avanzarMientrasHaga();

		expect(interrumpidas).toHaveLength(1);
		expect(interrumpidas[0].motivo).toBe('you are thirsty');
		expect(jugador.actividad.transcurrido).toBeLessThan(3 * MINUTO);
	});

});

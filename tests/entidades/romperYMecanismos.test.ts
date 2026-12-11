import Acciones from '../../src/entidades/acciones/Acciones';
import { accionPorDefecto, accionesPosibles, buscarAccion, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { RADIO_DEL_RUIDO_DE_ROMPER, duracionDeRomper } from '../../src/entidades/romper';
import { LO_DESPERTO_UN_RUIDO, hacerRuido } from '../../src/entidades/ruido';
import { NORTE } from '../../src/mapa/Direcciones';
import { restaurarChunks, serializarChunks } from '../../src/mapa/serializacionMapa';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import Mapa from '../../src/mapa/Mapa';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from './AI-states/mapaDePrueba';

conTodoIluminado();

/**
 * Romper, hacer ruido, palancas, derrumbes y zarzales (spec `specs/archivo/cerraduras-y-barreras.md`, puntos 4 y 5). En `z = 1`,
 * un piso de 0 a 40 × 0 a 20 con el jugador en (10, 10) y una puerta común al norte, en (10, 9).
 */

function poner(x: number, y: number, terreno: IdEntidad) {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	return elTile;
}

function darle(id: IdEntidad, cantidad = 1): void {
	agregarAlInventario(jugador, EntidadFactory.crearItem(id, cantidad));
}

function avanzarMientrasHaga(tope = 5000): void {
	for (let i = 0; i < tope && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

/** Pone al actor de vuelta en `idle` (los oyentes pasan a `combat`). */
function enReposo<T extends Actor>(actor: T): T {
	actor.aiComp.estadoActual = 'idle';
	return actor;
}

let jugador: Actor;
let puerta: ReturnType<typeof tile>;

beforeEach(() => {
	RNG.setSemilla('romper');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 40, 20);
	puerta = poner(10, 9, 'puerta_cerrada');
	jugador = EntidadFactory.crearEntidad('jugador');
	jugador.inventarioComp.items.length = 0;
	tile(10, 10).actor = jugador;
	calcularFOV(jugador);
});

afterEach(() => {
	jest.restoreAllMocks();
});

describe('romper (ROM-1, ROM-2, ROM-5)', () => {

	test('con STR 10 tarda 60 s en romper una puerta común y 20 s con un hacha', () => {
		expect(duracionDeRomper(jugador, puerta.terreno.romper)).toBe(60000);

		darle('hacha');

		expect(duracionDeRomper(jugador, puerta.terreno.romper)).toBe(20000);
	});

	test('romper está entre las acciones de la puerta, con el nombre del terreno, pero no es la acción por defecto', () => {
		const acciones = accionesPosibles(jugador, puerta);
		const romper = acciones.find(({ id }) => id === 'romper');

		expect(romper).toMatchObject({ texto: 'Break down the closed door', motivo: undefined });
		expect(accionPorDefecto(acciones)?.id).toBe('abrir');
	});

	test('la pared de madera también se rompe; la de tierra, no', () => {
		poner(11, 9, 'pared_madera');
		poner(9, 9, 'pared_tierra');

		expect(buscarAccion(jugador, tile(11, 9), 'romper').texto).toBe('Break down the wooden wall');
		expect(buscarAccion(jugador, tile(9, 9), 'romper').motivo).toBe('That can\'t be broken.');
	});

	test('la actividad dura lo que dice duracionDeRomper y deja una puerta rota que se atraviesa', () => {
		const rotas: EventosDeJuego['romper'][] = [];
		Eventos.suscribir('romper', (datos) => rotas.push(datos));
		const antes = Tiempo.obtenerTranscurrido();

		EventManager.avanzar();
		expect(ejecutarAccion(jugador, puerta, 'romper')).toBe(true);
		avanzarMientrasHaga();

		expect(puerta.terreno.id).toBe('puerta_rota');
		expect(rotas).toEqual([{ actor: jugador, tile: puerta, terreno: 'puerta_cerrada', rompio: true }]);
		expect(Tiempo.obtenerTranscurrido() - antes).toBeGreaterThanOrEqual(60000);
		expect(Tiempo.obtenerTranscurrido() - antes).toBeLessThan(62000);
		EventManager.avanzar();
		expect(Acciones.bump(jugador, NORTE)).toBe(true);
		expect(tile(10, 9).actor).toBe(jugador);
	});

	test('si la puerta cambia en el medio, la actividad se pausa', () => {
		EventManager.avanzar();
		ejecutarAccion(jugador, puerta, 'romper');
		EventManager.avanzar({ pasosDeActividad: 5 });

		poner(10, 9, 'puerta_abierta');
		avanzarMientrasHaga();

		expect(jugador.actividad?.pausa).toBe('The closed door is gone.');
	});

	test('con items encima, no se rompe', () => {
		puerta.agregarItem(EntidadFactory.crearItem('piedra'));

		expect(buscarAccion(jugador, puerta, 'romper').motivo).toBe('There are things in the way.');
	});

});

describe('ruido (ROM-4)', () => {

	test('al romperse la puerta, un goblin en idle a 10 tiles pasa a combat hacia ella; uno a 20 tiles, no', () => {
		// Cada goblin en un hueco de la pared: no ven al jugador (que no empezaría a romper) ni se mueven.
		for (let x = 13; x <= 40; x++) {
			for (let y = 0; y <= 20; y++) poner(x, y, 'pared_tierra');
		}
		poner(20, 9, 'piso_tierra');
		poner(30, 9, 'piso_tierra');
		const cerca = enReposo(actorEn('goblin', 20, 9));
		const lejos = enReposo(actorEn('goblin', 30, 9));
		calcularFOV(jugador);
		const ruidos: EventosDeJuego['ruido'][] = [];
		Eventos.suscribir('ruido', (datos) => {
			ruidos.push(datos);
			// Justo después del ruido, antes de que actúe: después, encerrado, se pone a buscar.
			expect(cerca.aiComp.estadoActual).toBe('combat');
			expect(cerca.aiComp.ultimaPosicionVista).toEqual(puerta.posicion);
		});

		EventManager.avanzar();
		ejecutarAccion(jugador, puerta, 'romper');
		avanzarMientrasHaga();

		expect(ruidos).toHaveLength(1);
		expect(ruidos[0].oyentes).toEqual([cerca]);
		expect(cerca.aiComp.estadoActual).not.toBe('idle');
		expect(lejos.aiComp.estadoActual).toBe('idle');
	});

	test('un aliado de quien hace el ruido, un animal y quien ya está en combate no van a ver', () => {
		const zombi = actorEn('zombi', 20, 15);
		const goblin = enReposo(actorEn('goblin', 15, 15));
		const otroZombi = enReposo(actorEn('zombi', 25, 15));
		const conejo = enReposo(actorEn('conejo', 5, 15));
		zombi.aiComp.estadoActual = 'combat';
		const ruidos: EventosDeJuego['ruido'][] = [];
		Eventos.suscribir('ruido', (datos) => ruidos.push(datos));

		hacerRuido(puerta, RADIO_DEL_RUIDO_DE_ROMPER, zombi);

		expect(goblin.aiComp.estadoActual).toBe('combat');
		expect(otroZombi.aiComp.estadoActual).toBe('idle');
		expect(conejo.aiComp.estadoActual).toBe('idle');
		expect(ruidos).toEqual([{ tile: puerta, radio: RADIO_DEL_RUIDO_DE_ROMPER, actor: zombi, oyentes: [goblin] }]);
	});

	test('despierta al jugador que duerme a esa distancia', () => {
		jugador.actividad = { id: 'dormir', transcurrido: 0 };
		const zombi = actorEn('zombi', 10, 8);

		hacerRuido(puerta, RADIO_DEL_RUIDO_DE_ROMPER, zombi);

		expect(jugador.actividad?.pausa).toBe(LO_DESPERTO_UN_RUIDO);
	});

});

describe('golpearPuerta (ROM-3)', () => {

	test('un zombi con la tirada a favor la rompe; con la tirada en contra, no, y consume el turno', () => {
		tile(10, 10).actor = null;
		tile(30, 20).actor = jugador;
		const zombi = actorEn('zombi', 10, 8);
		const golpes: EventosDeJuego['romper'][] = [];
		Eventos.suscribir('romper', (datos) => golpes.push(datos));
		const getRandom = jest.spyOn(RNG, 'getRandom');

		getRandom.mockReturnValueOnce(0.99);
		expect(Acciones.golpearPuerta(zombi, puerta)).toBe(true);
		expect(puerta.terreno.id).toBe('puerta_cerrada');
		expect(golpes).toEqual([{ actor: zombi, tile: puerta, terreno: 'puerta_cerrada', rompio: false }]);

		getRandom.mockReturnValueOnce(0);
		expect(Acciones.golpearPuerta(zombi, puerta)).toBe(true);
		expect(puerta.terreno.id).toBe('puerta_rota');
	});

	test('no golpea lo que no se rompe ni lo que no tiene al lado', () => {
		const zombi = actorEn('zombi', 10, 5);
		poner(10, 6, 'pared_tierra');

		expect(Acciones.golpearPuerta(zombi, puerta)).toBe(false);
		expect(Acciones.golpearPuerta(zombi, tile(10, 6))).toBe(false);
	});

});

describe('palancas y rastrillos (MEC-1, MEC-2)', () => {

	let palanca: ReturnType<typeof tile>;

	beforeEach(() => {
		palanca = tile(11, 10);
		palanca.feature = EntidadFactory.obtenerDefinicion('palanca_arriba');
		poner(20, 5, 'rastrillo_cerrado');
		poner(45, 5, 'rastrillo_cerrado');
	});

	test('accionarla levanta los rastrillos a 30 tiles o menos y la deja baja; otra vez los baja', () => {
		const accionadas: EventosDeJuego['accionar'][] = [];
		Eventos.suscribir('accionar', (datos) => accionadas.push(datos));

		expect(Acciones.accionar(jugador, palanca)).toBe(true);

		expect(tile(20, 5).terreno.id).toBe('rastrillo_abierto');
		expect(tile(45, 5).terreno.id).toBe('rastrillo_cerrado');
		expect(palanca.feature.id).toBe('palanca_abajo');
		expect(accionadas).toEqual([{ actor: jugador, tile: palanca, accion: 'Pull the lever', cambiados: [tile(20, 5)] }]);

		expect(Acciones.accionar(jugador, palanca)).toBe(true);
		expect(tile(20, 5).terreno.id).toBe('rastrillo_cerrado');
		expect(palanca.feature.id).toBe('palanca_arriba');
	});

	test('un rastrillo con un actor debajo no baja', () => {
		Acciones.accionar(jugador, palanca);
		const goblin = actorEn('goblin', 20, 5);

		Acciones.accionar(jugador, palanca);

		expect(tile(20, 5).terreno.id).toBe('rastrillo_abierto');
		expect(tile(20, 5).actor).toBe(goblin);
	});

	test('es la acción por defecto de la palanca al lado, con el texto del mecanismo; lejos, bloqueada', () => {
		const acciones = accionesPosibles(jugador, palanca);

		expect(accionPorDefecto(acciones)).toMatchObject({ id: 'accionar', texto: 'Pull the lever' });

		tile(10, 10).actor = null;
		tile(15, 10).actor = jugador;
		calcularFOV(jugador);
		expect(buscarAccion(jugador, palanca, 'accionar').motivo).toBe('It\'s too far away.');
	});

	test('el rastrillo cerrado no deja pasar pero deja ver', () => {
		const rastrillo = tile(20, 5);

		expect(rastrillo.terreno.flags.has('INTRANSITABLE')).toBe(true);
		expect(rastrillo.terreno.flags.has('OPACO')).toBe(false);
	});

	test('guardar y cargar conserva los rastrillos levantados y la palanca baja', () => {
		Acciones.accionar(jugador, palanca);
		const guardado = JSON.parse(JSON.stringify(serializarChunks()));

		Mapa.reiniciar();
		restaurarChunks(guardado);

		expect(tile(20, 5).terreno.id).toBe('rastrillo_abierto');
		expect(tile(11, 10).feature.id).toBe('palanca_abajo');
	});

});

describe('derrumbes y zarzales (MEC-3)', () => {

	test('sin herramienta, despejar un derrumbe pide algo para cavar; con un pico, queda tierra y da piedras', () => {
		const derrumbe = poner(10, 9, 'derrumbe');

		expect(buscarAccion(jugador, derrumbe, 'recolectar').motivo).toBe('You need something to dig with, like a pickaxe.');

		darle('pico');
		EventManager.avanzar();
		expect(ejecutarAccion(jugador, derrumbe, 'recolectar')).toBe(true);
		avanzarMientrasHaga();

		expect(derrumbe.terreno.id).toBe('piso_tierra');
		const piedras = jugador.inventarioComp.items.find(({ id }) => id === 'piedra')?.cantidad
			?? tile(10, 10).items.find(({ id }) => id === 'piedra')?.cantidad;
		expect(piedras).toBeGreaterThanOrEqual(2);
		expect(piedras).toBeLessThanOrEqual(4);
	});

	test('el zarzal se corta con algo con filo y queda pasto', () => {
		const zarzal = poner(10, 9, 'zarzal');
		darle('daga_oxidada');

		EventManager.avanzar();
		ejecutarAccion(jugador, zarzal, 'recolectar');
		avanzarMientrasHaga();

		expect(zarzal.terreno.id).toBe('piso_pasto');
		expect(jugador.inventarioComp.items.map(({ id }) => id)).toEqual(expect.arrayContaining(['fibra', 'rama']));
	});

});

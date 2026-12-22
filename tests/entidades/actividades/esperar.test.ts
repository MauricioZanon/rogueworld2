import { Actividades } from '../../../src/entidades/actividades/Actividades';
import { MAXIMO_DE_ESPERA, hastaCuandoEsperar } from '../../../src/entidades/actividades/esperar';
import Actor from '../../../src/entidades/Actor';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { usarInvulnerabilidad } from '../../../src/entidades/debug/interruptores';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal } from '../../../src/mapa/Posicion';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { HORA_DEL_AMANECER, HORA_DEL_ANOCHECER, horaDelDia, msHastaLaHora } from '../../../src/utils/tiempo/calendario';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../../luzDePrueba';

/** Spec `specs/archivo/52-partidas-largas.md`, punto 5: esperar (PLW-1). Bajo tierra, con todo iluminado. */

conTodoIluminado();

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
/** La partida empieza a mediodía: a las 12 horas, es medianoche. */
const MEDIANOCHE = 12 * HORA;

function en(tx: number, ty = 12): PosicionLocal {
	return { cx: 0, cy: 0, cz: 1, tx, ty };
}

function piso(tx: number, ty = 12): void {
	Mapa.obtenerTile(en(tx, ty)).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
}

/** Avanza el juego hasta que el jugador no tenga una actividad en curso. */
function hastaTerminar(): void {
	for (let i = 0; i < 10_000 && Actividades.enCurso(jugador); i++) EventManager.avanzar();
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('esperar');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	for (let tx = 5; tx <= 20; tx++) piso(tx);
	jugador = EntidadFactory.crearEntidad('player');
	// Sin necesidades que crezcan: la sed interrumpiría las esperas de varias horas (como debe).
	usarInvulnerabilidad(true);
	Mapa.obtenerTile(en(12)).actor = jugador;
	calcularFOV(jugador);
	EventManager.actualizarCercania();
});

afterEach(() => {
	usarInvulnerabilidad(false);
});

afterAll(() => {
	Tiempo.reiniciar();
});

describe('la hora que falta', () => {

	test('desde la medianoche | 5 horas hasta el amanecer y 18 hasta el anochecer', () => {
		expect(msHastaLaHora(HORA_DEL_AMANECER, MEDIANOCHE)).toBe(5 * HORA);
		expect(msHastaLaHora(HORA_DEL_ANOCHECER, MEDIANOCHE)).toBe(18 * HORA);
		expect(hastaCuandoEsperar('amanecer', MEDIANOCHE)).toBe(MEDIANOCHE + (5 * HORA));
	});

	test('justo al amanecer | hasta el del día siguiente', () => {
		expect(msHastaLaHora(HORA_DEL_AMANECER, MEDIANOCHE + (5 * HORA))).toBe(24 * HORA);
	});

});

describe('esperar (PLW-1)', () => {

	test('hasta el amanecer desde la medianoche | el reloj llega al amanecer y termina', () => {
		Tiempo.fijarTranscurrido(MEDIANOCHE);
		const terminadas: string[] = [];
		Eventos.suscribir('actividadTerminada', ({ actividad }) => terminadas.push(actividad.id));

		expect(Actividades.empezar(jugador, 'esperar', { objetivo: 'amanecer' })).toBe(true);
		hastaTerminar();

		expect(jugador.actividad).toBeUndefined();
		expect(terminadas).toEqual(['esperar']);
		expect(horaDelDia()).toBeGreaterThanOrEqual(HORA_DEL_AMANECER);
		expect(horaDelDia()).toBeLessThan(HORA_DEL_AMANECER + (2 / 60));
	});

	test('hasta el anochecer desde el mediodía | a las 18', () => {
		Actividades.empezar(jugador, 'esperar', { objetivo: 'anochecer' });
		hastaTerminar();

		expect(horaDelDia()).toBeGreaterThanOrEqual(HORA_DEL_ANOCHECER);
		expect(horaDelDia()).toBeLessThan(HORA_DEL_ANOCHECER + (2 / 60));
	});

	test('una hora | termina pasada la hora', () => {
		const inicio = Tiempo.obtenerTranscurrido();

		Actividades.empezar(jugador, 'esperar', { objetivo: 'horas', duracion: HORA });
		hastaTerminar();

		expect(jugador.actividad).toBeUndefined();
		expect(Tiempo.obtenerTranscurrido() - inicio).toBeGreaterThanOrEqual(HORA);
		expect(Tiempo.obtenerTranscurrido() - inicio).toBeLessThan(HORA + (2 * MINUTO));
	});

	test('hasta que pase algo | dura como mucho un día', () => {
		Actividades.empezar(jugador, 'esperar', { objetivo: 'algo' });

		expect(jugador.actividad.duracion).toBe(MAXIMO_DE_ESPERA);
	});

	test('con la salud llena | se puede: no pide estar herido', () => {
		expect(Actividades.motivoParaEmpezar(jugador, 'esperar', { objetivo: 'algo' })).toBeUndefined();
	});

	test('sangrando | no se puede', () => {
		Efectos.aplicar(jugador, 'bleeding');

		expect(Actividades.motivoParaEmpezar(jugador, 'esperar', { objetivo: 'algo' })).toBe('You can\'t wait while you\'re bleeding.');
	});

	test('más de un día, o sin objetivo | no se puede', () => {
		expect(Actividades.motivoParaEmpezar(jugador, 'esperar', { objetivo: 'horas', duracion: 25 * HORA })).toBeDefined();
		expect(Actividades.motivoParaEmpezar(jugador, 'esperar', {})).toBeDefined();
	});

	test('un enemigo a la vista | interrumpe la espera; se retoma y sigue hasta la misma hora', () => {
		Tiempo.fijarTranscurrido(MEDIANOCHE);
		Actividades.empezar(jugador, 'esperar', { objetivo: 'amanecer' });
		const { hasta } = jugador.actividad;
		EventManager.avanzar({ pasosDeActividad: 0.1 });
		const goblin = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		Mapa.obtenerTile(en(18)).actor = goblin;
		calcularFOV(jugador);

		EventManager.avanzar({ pasosDeActividad: 0.1 });

		expect(jugador.actividad.pausa).toBe(`you see a ${ goblin.nombreComp.nombre }`);
		Mapa.obtenerTile(en(18)).actor = null;
		calcularFOV(jugador);
		expect(Actividades.retomar(jugador)).toBe(true);
		hastaTerminar();
		expect(jugador.actividad).toBeUndefined();
		expect(Tiempo.obtenerTranscurrido()).toBeGreaterThanOrEqual(hasta);
	});

	test('guardar y cargar | conserva la espera, su objetivo y hasta cuándo', () => {
		Tiempo.fijarTranscurrido(MEDIANOCHE);
		Actividades.empezar(jugador, 'esperar', { objetivo: 'amanecer' });
		EventManager.avanzar({ pasosDeActividad: 0.1 });

		const cargado = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(cargado.actividad).toEqual({
			id: 'esperar', objetivo: 'amanecer', hasta: MEDIANOCHE + (5 * HORA), transcurrido: jugador.actividad.transcurrido,
		});
	});

});

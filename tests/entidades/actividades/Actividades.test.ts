import { accionPorDefecto, accionesPosibles, ejecutarAccion } from '../../../src/entidades/acciones/accionesPosibles';
import Acciones from '../../../src/entidades/acciones/Acciones';
import { Actividades } from '../../../src/entidades/actividades/Actividades';
import Actor from '../../../src/entidades/Actor';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { ActividadSerializada, deserializar, serializar } from '../../../src/entidades/serializacion';
import { Stats } from '../../../src/entidades/stats/stats';
import { Tipo } from '../../../src/entidades/Tipos';
import { ESTE } from '../../../src/mapa/Direcciones';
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

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;
/** Lo que cuesta como mucho una acción: el error de terminar en el paso siguiente. */
const UN_PASO = 1100;

/** En `z = 1` todo es pared salvo lo que se excava. La habitación (0..8, 0..4) se ve entera; (30, 30), no. */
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

/** Milisegundos de juego desde la hora inicial de la partida. */
function horaEnMs(): number {
	return Tiempo.obtenerFecha().valueOf();
}

/** Como el game loop: avanza hasta que el jugador termina o deja su actividad (con un tope). */
function avanzarMientrasDescansa(pasosDeActividad = 20): void {
	for (let i = 0; i < 2000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad });
	}
}

let jugador: Actor;
let terminadas: EventosDeJuego['actividadTerminada'][];
let interrumpidas: EventosDeJuego['actividadInterrumpida'][];

beforeEach(() => {
	RNG.setSemilla('actividades');
	Mapa.reiniciar();
	EventManager.reiniciar();
	// Estos tests miden los pasos de a uno (de a un segundo): los pasos grandes están en `pasosGrandes.test.ts`.
	EventManager.usarPasosGrandes(false);
	Eventos.reiniciar();
	Tiempo.reiniciar();
	terminadas = [];
	interrumpidas = [];
	Eventos.suscribir('actividadTerminada', (datos) => terminadas.push(datos));
	Eventos.suscribir('actividadInterrumpida', (datos) => interrumpidas.push(datos));
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	tile(30, 30).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1).actor = jugador;
	calcularFOV(jugador);
});

describe('empezar (ACT-1 a ACT-3)', () => {

	test('con un enemigo a la vista | no se puede, y el actor no tiene actividad', () => {
		ponerGoblin(6, 3);

		expect(Actividades.motivoParaEmpezar(jugador, 'descansar', { duracion: MINUTO })).toBe('There are enemies in sight.');
		expect(Actividades.empezar(jugador, 'descansar', { duracion: MINUTO })).toBe(false);
		expect(jugador.actividad).toBeUndefined();
	});

	test('un goblin donde el jugador no ve | no impide empezar', () => {
		ponerGoblin(30, 30);

		expect(Actividades.motivoParaEmpezar(jugador, 'descansar', { duracion: MINUTO })).toBeUndefined();
	});

	test('empezar | queda en curso, sin tiempo transcurrido, y descarta el camino del clic', () => {
		jugador.movimientoComp.path = [tile(2, 1), tile(3, 1)];

		expect(Actividades.empezar(jugador, 'descansar', { duracion: MINUTO })).toBe(true);

		expect(jugador.actividad).toMatchObject({ id: 'descansar', transcurrido: 0, duracion: MINUTO });
		expect(jugador.actividad.pausa).toBeUndefined();
		expect(Actividades.enCurso(jugador)).toBe(true);
		expect(jugador.movimientoComp.path).toEqual([]);
	});

	test('empezar otra | reemplaza la pausada', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: MINUTO });
		jugador.actividad.transcurrido = 20 * SEGUNDO;
		Actividades.detener(jugador);

		Actividades.empezar(jugador, 'descansar', { duracion: 5 * MINUTO });

		expect(jugador.actividad).toMatchObject({ id: 'descansar', transcurrido: 0, duracion: 5 * MINUTO });
		expect(jugador.actividad.pausa).toBeUndefined();
	});

	test('una actividad que no existe | obtener lanza "Actividad desconocida"', () => {
		expect(() => Actividades.obtener('bailar')).toThrow('Actividad desconocida: bailar');
	});

});

describe('en la cola de turnos (ACT-4 a ACT-6)', () => {

	test('una actividad de 10 segundos | el jugador da pasos solo hasta terminarla, y vuelve a ser su turno sin actividad', () => {
		const otro = EntidadFactory.crearEntidad('goblin');
		let accionesDelOtro = 0;
		otro.aiComp.estados.idle = { actuar: () => ++accionesDelOtro > 0 };
		otro.aiComp.proximoTurno = 500;
		const inicio = horaEnMs();
		Actividades.empezar(jugador, 'descansar', { duracion: 10 * SEGUNDO });

		avanzarMientrasDescansa(1);

		expect(jugador.actividad).toBeUndefined();
		expect(terminadas).toEqual([{ actor: jugador, actividad: Actividades.obtener('descansar') }]);
		expect(EventManager.esTurnoDelJugador()).toBe(true);
		expect(horaEnMs() - inicio).toBeGreaterThanOrEqual(10 * SEGUNDO);
		expect(horaEnMs() - inicio).toBeLessThan((10 * SEGUNDO) + UN_PASO);
		// El otro actuó entre los pasos del jugador.
		expect(accionesDelOtro).toBeGreaterThanOrEqual(9);
	});

	test('un goblin entra a la vista | la pausa con "ves un goblin", emite actividadInterrumpida y el jugador no pierde el turno', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: MINUTO });
		expect(Actividades.continuar(jugador)).toBe(true);
		const goblin = ponerGoblin(6, 3);

		expect(Actividades.continuar(jugador)).toBe(false);

		expect(jugador.actividad.pausa).toBe(`you see a ${ goblin.nombreComp.nombre }`);
		expect(Actividades.enCurso(jugador)).toBe(false);
		expect(interrumpidas).toEqual([{
			actor: jugador,
			actividad: Actividades.obtener('descansar'),
			motivo: `you see a ${ goblin.nombreComp.nombre }`,
			enemigo: goblin,
		}]);
	});

	test('un goblin entra en un tile que el jugador no ve | no la interrumpe', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: MINUTO });
		Actividades.continuar(jugador);
		ponerGoblin(30, 30);

		expect(Actividades.continuar(jugador)).toBe(true);
		expect(interrumpidas).toEqual([]);
	});

	test('pierde vida | la pausa con "pierdes vida"', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: MINUTO });
		Actividades.continuar(jugador);
		jugador.statsComp.salud.actual -= 5;

		expect(Actividades.continuar(jugador)).toBe(false);

		expect(jugador.actividad.pausa).toBe('you are losing health');
		expect(interrumpidas[0]).toMatchObject({ motivo: 'you are losing health' });
		expect(interrumpidas[0].enemigo).toBeUndefined();
	});

	test('envenenado, en la cola de turnos | la interrumpe el daño del veneno', () => {
		// Envenenado no se puede empezar a descansar (HERC-5 de `specs/archivo/19-heridas-y-enfermedades.md`): lo envenenan descansando.
		Actividades.empezar(jugador, 'descansar', { duracion: 5 * MINUTO });
		Efectos.aplicar(jugador, 'poisoned');

		avanzarMientrasDescansa(1);

		expect(jugador.actividad?.pausa).toBe('you are losing health');
	});

	test('retomar | conserva el tiempo: una de 10 s detenida a los 4 termina unos 6 s después de retomarla', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: 10 * SEGUNDO });
		while (jugador.actividad.transcurrido < 4 * SEGUNDO) {
			EventManager.avanzar({ pasosDeActividad: 1 });
		}
		Actividades.detener(jugador);
		const { transcurrido } = jugador.actividad;
		const alRetomar = horaEnMs();

		expect(Actividades.motivoParaRetomar(jugador)).toBeUndefined();
		Actividades.retomar(jugador);
		expect(jugador.actividad.transcurrido).toBe(transcurrido);
		avanzarMientrasDescansa(1);

		expect(jugador.actividad).toBeUndefined();
		expect(horaEnMs() - alRetomar).toBeGreaterThanOrEqual((10 * SEGUNDO) - transcurrido);
		expect(horaEnMs() - alRetomar).toBeLessThan((10 * SEGUNDO) - transcurrido + UN_PASO);
	});

	test('retomar con un enemigo a la vista | no se puede, con el motivo', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: MINUTO });
		Actividades.continuar(jugador);
		ponerGoblin(6, 3);
		Actividades.continuar(jugador);

		expect(Actividades.motivoParaRetomar(jugador)).toBe('There are enemies in sight.');
		expect(Actividades.retomar(jugador)).toBe(false);
		expect(jugador.actividad.pausa).toBeDefined();
	});

	test('una acción del jugador | detiene la actividad con "la detuviste", avisa y hace la acción', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: MINUTO });
		EventManager.avanzar({ pasosDeActividad: 1 });

		expect(EventManager.accionDelJugador((actor) => Acciones.bump(actor, ESTE))).toBe(true);

		expect(jugador.posicion).toEqual(tile(2, 1).posicion);
		expect(jugador.actividad.pausa).toBe('you stopped');
		expect(interrumpidas).toEqual([{ actor: jugador, actividad: Actividades.obtener('descansar'), motivo: 'you stopped', porElJugador: true }]);
	});

	test('detener sin una actividad en curso | devuelve false y no emite nada', () => {
		expect(Actividades.detener(jugador)).toBe(false);
		Actividades.empezar(jugador, 'descansar', { duracion: MINUTO });
		Actividades.detener(jugador);

		expect(Actividades.detener(jugador)).toBe(false);
		expect(interrumpidas).toHaveLength(1);
	});

	test('sin una actividad pausada | no hay nada que retomar; descartar quita la pausada sin avisar', () => {
		expect(Actividades.motivoParaRetomar(jugador)).toBe('There\'s nothing to resume.');
		Actividades.empezar(jugador, 'descansar', { duracion: MINUTO });
		expect(Actividades.motivoParaRetomar(jugador)).toBe('There\'s nothing to resume.');
		Actividades.detener(jugador);

		Actividades.descartar(jugador);

		expect(jugador.actividad).toBeUndefined();
		expect(terminadas).toEqual([]);
	});

	test('el jugador que muere descansando | la partida termina y nadie sigue', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: MINUTO });
		Acciones.morir(jugador);

		EventManager.avanzar();

		expect(EventManager.partidaTerminada()).toBe(true);
	});

});

describe('descansar (DESC-1 a DESC-5)', () => {

	test('herido, hasta curarse | termina con la salud máxima, después del tiempo que tarda en regenerar', () => {
		const maxima = Stats.valor(jugador, 'saludMaxima');
		const { regeneracion } = jugador.statsComp.salud;
		jugador.statsComp.salud.actual = maxima - 0.5;
		const inicio = horaEnMs();
		const tarda = (0.5 / regeneracion) * MINUTO;

		expect(Actividades.empezar(jugador, 'descansar')).toBe(true);
		avanzarMientrasDescansa();

		expect(jugador.statsComp.salud.actual).toBe(maxima);
		expect(jugador.actividad).toBeUndefined();
		expect(terminadas).toHaveLength(1);
		expect(horaEnMs() - inicio).toBeGreaterThanOrEqual(tarda - UN_PASO);
		expect(horaEnMs() - inicio).toBeLessThan(tarda + UN_PASO);
	});

	test('5 minutos sin estar herido | termina a los 5 minutos', () => {
		const inicio = horaEnMs();

		expect(Actividades.empezar(jugador, 'descansar', { duracion: 5 * MINUTO })).toBe(true);
		avanzarMientrasDescansa();

		expect(terminadas).toHaveLength(1);
		expect(horaEnMs() - inicio).toBeGreaterThanOrEqual(5 * MINUTO);
		expect(horaEnMs() - inicio).toBeLessThan((5 * MINUTO) + UN_PASO);
	});

	test('con la salud llena | hasta curarse no se puede; un rato, sí', () => {
		expect(Actividades.motivoParaEmpezar(jugador, 'descansar')).toBe('You aren\'t wounded.');
		expect(Actividades.empezar(jugador, 'descansar')).toBe(false);
		expect(Actividades.motivoParaEmpezar(jugador, 'descansar', { duracion: 5 * MINUTO })).toBeUndefined();
	});

	test('un actor que no se cura con el tiempo | no puede descansar hasta curarse', () => {
		const sinRegeneracion = new Entidad('sin_regeneracion', Tipo.ACTOR);
		sinRegeneracion.statsComp = { base: { STR: 10, DEX: 10, INT: 10, CUN: 10, WIS: 10, CON: 10 }, salud: { actual: 1 } } as Entidad['statsComp'];

		expect(Actividades.motivoParaEmpezar(sinRegeneracion, 'descansar')).toBe('Resting doesn\'t heal you.');
	});

	test('el progreso | la fracción de la vida hasta curarse, o del tiempo con una duración', () => {
		const maxima = Stats.valor(jugador, 'saludMaxima');
		jugador.statsComp.salud.actual = maxima / 2;
		Actividades.empezar(jugador, 'descansar');

		expect(Actividades.progreso(jugador)).toEqual({ tipo: 'vida', fraccion: 0.5, actual: maxima / 2, maxima });

		Actividades.empezar(jugador, 'descansar', { duracion: 10 * MINUTO });
		jugador.actividad.transcurrido = 3 * MINUTO;

		expect(Actividades.progreso(jugador)).toEqual({ tipo: 'tiempo', fraccion: 0.3, transcurrido: 3 * MINUTO, total: 10 * MINUTO });
	});

	test('accionesPosibles en el tile del jugador herido | descansar está disponible, después de esperar, y no es la acción por defecto', () => {
		jugador.statsComp.salud.actual = 10;
		const acciones = accionesPosibles(jugador, tile(1, 1));
		const ids = acciones.map((accion) => accion.id);

		expect(ids.indexOf('descansar')).toBe(ids.indexOf('esperar') + 1);
		expect(acciones.find((accion) => accion.id === 'descansar')).toEqual({ id: 'descansar', texto: 'Rest until healed' });
		expect(accionPorDefecto(acciones).id).toBe('esperar');
	});

	test('accionesPosibles con la salud llena | descansar bloqueada con "No estás herido."', () => {
		const descansar = accionesPosibles(jugador, tile(1, 1)).find((accion) => accion.id === 'descansar');

		expect(descansar.motivo).toBe('You aren\'t wounded.');
	});

	test('ejecutarAccion descansar | la empieza', () => {
		jugador.statsComp.salud.actual = 10;

		expect(ejecutarAccion(jugador, tile(1, 1), 'descansar')).toBe(true);

		expect(Actividades.enCurso(jugador)).toBe(true);
	});

});

describe('guardar y cargar (ACT-10)', () => {

	test('serializar y deserializar | conservan la actividad pausada, sin la vigilancia', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: 5 * MINUTO });
		Actividades.continuar(jugador);
		jugador.actividad.transcurrido = 2 * MINUTO;
		Actividades.detener(jugador);

		const datos = serializar(jugador);

		expect(datos.actividad).toEqual({ id: 'descansar', transcurrido: 2 * MINUTO, duracion: 5 * MINUTO, pausa: 'you stopped' });
		expect(deserializar(JSON.parse(JSON.stringify(datos))).actividad).toEqual(datos.actividad);
	});

	test('sin actividad | no guarda el campo', () => {
		expect(serializar(jugador)).not.toHaveProperty('actividad');
	});

	test('una actividad que ya no existe | el error nombra la actividad', () => {
		const datos = { ...serializar(jugador), actividad: { id: 'bailar', transcurrido: 0 } as unknown as ActividadSerializada };

		expect(() => deserializar(datos)).toThrow(/bailar/);
	});

});

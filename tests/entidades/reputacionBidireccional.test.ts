import { motivoParaNoAtacar, ofensaDeAtacar } from '../../src/entidades/acciones/motivoParaNoAtacar';
import Actor from '../../src/entidades/Actor';
import { fijarReputacion } from '../../src/entidades/debug/actores';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Facciones, actitudDeValor, sonEnemigos } from '../../src/entidades/Facciones';
import { cambiarReputacion, reputacionCon } from '../../src/entidades/reputacion';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { vistaDelPersonaje } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { actorEn, excavarArea } from './AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La reputación bidireccional (spec `specs/archivo/reputacion-bidireccional.md`). */

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('reputacion-bidireccional');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 20, 10);
	jugador = actorEn('jugador', 5, 5);
	calcularFOV(jugador);
});

/** Un actor fuera de la cola: su IA no actúa sola. */
function quietoEn(id: Parameters<typeof actorEn>[0], x: number, y: number): Actor {
	const actor = actorEn(id, x, y);
	EventManager.quitar(actor);
	return actor;
}

describe('Las relaciones numéricas en los datos (RB-1 a RB-5)', () => {

	test('el par goblins ↔ jugador es uno solo, −50, hostil', () => {
		expect(Facciones.valorBase('goblins', 'jugador')).toBe(-50);
		expect(Facciones.valorBase('jugador', 'goblins')).toBe(-50);
		expect(Facciones.relacion('goblins', 'jugador')).toBe('hostil');
	});

	test('por defecto: los no muertos con los aldeanos, −50; los depredadores con la fauna, 0', () => {
		expect(Facciones.valorBase('no_muertos', 'aldeanos')).toBe(-50);
		expect(Facciones.valorBase('depredadores', 'fauna')).toBe(0);
	});

	test.each([
		[-100, 'hostil'], [-30, 'hostil'], [-29, 'neutral'], [0, 'neutral'], [29, 'neutral'], [30, 'aliado'], [100, 'aliado'],
	])('actitudDeValor(%d) | %s', (valor, actitud) => {
		expect(actitudDeValor(valor)).toBe(actitud);
	});

});

describe('La relación entre dos actores (RB-6 a RB-8)', () => {

	test('el jugador con 100 con los goblins | un goblin es su aliado; con 0, neutral; sin nada guardado, hostil', () => {
		const goblin = quietoEn('goblin', 7, 5);

		expect(Facciones.entre(jugador, goblin)).toBe('hostil');

		fijarReputacion(jugador, 'goblins', 100);
		expect(Facciones.entre(jugador, goblin)).toBe('aliado');
		expect(Facciones.entre(goblin, jugador)).toBe('aliado');
		expect(sonEnemigos(jugador, goblin)).toBe(false);

		fijarReputacion(jugador, 'goblins', 0);
		expect(Facciones.entre(jugador, goblin)).toBe('neutral');
	});

	test('el jugador con 100 con los no muertos | un esqueleto sigue hostil (implacable)', () => {
		const esqueleto = quietoEn('esqueleto', 7, 5);

		fijarReputacion(jugador, 'no_muertos', 100);

		expect(Facciones.entre(jugador, esqueleto)).toBe('hostil');
		expect(sonEnemigos(jugador, esqueleto)).toBe(true);
	});

	test('el jugador con −40 con los aldeanos | un aldeano es hostil; sin nada guardado, neutral', () => {
		const aldeano = quietoEn('aldeano', 7, 5);

		expect(Facciones.entre(jugador, aldeano)).toBe('neutral');

		fijarReputacion(jugador, 'aldeanos', -40);
		expect(Facciones.entre(jugador, aldeano)).toBe('hostil');
	});

	test('un aliado por reputación | no se puede atacar ni es una ofensa', () => {
		const aldeano = quietoEn('aldeano', 6, 5);

		fijarReputacion(jugador, 'aldeanos', 40);

		expect(motivoParaNoAtacar(jugador, aldeano)).toBe('It\'s your ally.');
		expect(ofensaDeAtacar(jugador, aldeano)).toBeUndefined();
	});

	test('un goblin con −60 con los aldeanos y un aldeano sin nada | hostiles', () => {
		const goblin = quietoEn('goblin', 7, 5);
		const aldeano = quietoEn('aldeano', 9, 5);

		cambiarReputacion(goblin, 'aldeanos', -10);

		expect(reputacionCon(goblin, 'aldeanos')).toBe(-60);
		expect(Facciones.entre(goblin, aldeano)).toBe('hostil');
	});

	test('dos actores con reputación propia | cuenta la más baja', () => {
		const goblin = quietoEn('goblin', 7, 5);

		fijarReputacion(jugador, 'goblins', 100);
		fijarReputacion(goblin, 'jugador', 0);

		expect(Facciones.entre(jugador, goblin)).toBe('neutral');
	});

	test('la raza sigue mandando sobre la facción: un lobo con un elfo, neutral; con un humano, hostil', () => {
		const elfo = EntidadFactory.crearEntidad('jugador', { raza: 'elfo' });
		const humano = EntidadFactory.crearEntidad('jugador', { raza: 'humano' });
		const lobo = EntidadFactory.crearEntidad('lobo');

		expect(Facciones.entre(lobo, elfo)).toBe('neutral');
		expect(Facciones.entre(lobo, humano)).toBe('hostil');
		expect(reputacionCon(elfo, 'depredadores')).toBe(0);
	});

	test('regresión: con 100 con los goblins, un goblin al lado no ataca durante varios turnos', () => {
		const goblin = actorEn('goblin', 6, 5);
		fijarReputacion(jugador, 'goblins', 100);
		const vida = jugador.statsComp.salud.actual;

		for (let i = 0; i < 10; i++) {
			const { estadoActual, estados } = goblin.aiComp;
			estados[estadoActual].actuar(goblin);
		}

		expect(goblin.aiComp.estadoActual).not.toBe('combat');
		expect(jugador.statsComp.salud.actual).toBe(vida);
		expect(vida).toBe(Stats.valor(jugador, 'saludMaxima'));
	});

});

describe('Cambiar la reputación y avisarlo (RB-9 a RB-12)', () => {

	test('subir 80 con los goblins sin nada guardado | queda en 30 y pasa de hostil a aliado', () => {
		const avisos: unknown[] = [];
		Eventos.suscribir('reputacion', (datos) => avisos.push(datos));

		cambiarReputacion(jugador, 'goblins', 80);

		expect(reputacionCon(jugador, 'goblins')).toBe(30);
		expect(avisos).toEqual([{ actor: jugador, faccion: 'goblins', antes: -50, despues: 30, actitudAntes: 'hostil', actitudDespues: 'aliado' }]);
	});

	test('el valor tiene tope: 100 y −100', () => {
		cambiarReputacion(jugador, 'aldeanos', 200);
		expect(reputacionCon(jugador, 'aldeanos')).toBe(100);

		cambiarReputacion(jugador, 'aldeanos', -500);
		expect(reputacionCon(jugador, 'aldeanos')).toBe(-100);
	});

	test('volver al valor base | la facción sale del registro', () => {
		cambiarReputacion(jugador, 'goblins', 20);
		expect(jugador.reputacion).toEqual({ goblins: -30 });

		cambiarReputacion(jugador, 'goblins', -20);
		expect(jugador.reputacion).toEqual({});
	});

	test('guardar y cargar conserva un valor positivo', () => {
		fijarReputacion(jugador, 'goblins', 75);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(reputacionCon(copia, 'goblins')).toBe(75);
	});

	test('una partida vieja con aldeanos en −50 | aldeanos y goblins hostiles', () => {
		const datos = { ...serializar(jugador), reputacion: { aldeanos: -50 } };
		const cargado = deserializar(JSON.parse(JSON.stringify(datos)));
		const aldeano = quietoEn('aldeano', 7, 5);
		const goblin = quietoEn('goblin', 9, 5);

		expect(sonEnemigos(cargado, aldeano)).toBe(true);
		expect(sonEnemigos(cargado, goblin)).toBe(true);
	});

});

describe('La interfaz (RB-13)', () => {

	function reputacion(): string[] {
		return vistaDelPersonaje(jugador).filter(({ grupo }) => grupo === 'Reputation').map(({ texto }) => texto);
	}

	test('una partida nueva | todas las facciones no implacables, con su valor y actitud', () => {
		const lineas = reputacion();

		expect(lineas).toEqual(expect.arrayContaining(['Goblins: -50 (hostile)', 'Villagers: 0 (neutral)', 'Bandits: -50 (hostile)']));
		expect(lineas.some((linea) => /undead|predators|player/i.test(linea))).toBe(false);
	});

	test('con 40 con los aldeanos | aliados', () => {
		fijarReputacion(jugador, 'aldeanos', 40);

		expect(reputacion()).toContain('Villagers: 40 (ally)');
	});

});

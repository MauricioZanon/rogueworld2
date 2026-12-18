import Acciones from '../../src/entidades/acciones/Acciones';
import { accionPorDefecto, accionesPosibles } from '../../src/entidades/acciones/accionesPosibles';
import { motivoParaNoAtacar, ofensaDeAtacar } from '../../src/entidades/acciones/motivoParaNoAtacar';
import Actor from '../../src/entidades/Actor';
import { sonEnemigos } from '../../src/entidades/Facciones';
import { UMBRAL_HOSTIL, cambiarReputacion, reputacionCon } from '../../src/entidades/reputacion';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { dadosFijos } from '../dadosFijos';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Reputación: atacar a un neutral (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, punto 2). */

const FALLA = dadosFijos({ acierto: 0.99 });

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('reputacion');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 20, 10);
	jugador = actorEn('player', 5, 5);
	calcularFOV(jugador);
});

/** Un actor fuera de la cola: su IA no actúa. */
function quietoEn(id: Parameters<typeof actorEn>[0], x: number, y: number): Actor {
	const actor = actorEn(id, x, y);
	EventManager.quitar(actor);
	return actor;
}

describe('Atacar a un neutral (REP-2, REP-3, REP-4)', () => {

	test('un aldeano | se puede atacar, pero ofende a los aldeanos', () => {
		const aldeano = quietoEn('villager', 6, 5);

		expect(motivoParaNoAtacar(jugador, aldeano)).toBeUndefined();
		expect(ofensaDeAtacar(jugador, aldeano)).toBe('villagers');
	});

	test('atacar a un aldeano | la reputación baja a -50, toda la aldea pasa a ser enemiga y se avisa', () => {
		const aldeano = quietoEn('villager', 6, 5);
		const guardia = quietoEn('guard', 9, 5);
		const avisos: unknown[] = [];
		Eventos.suscribir('reputacion', (datos) => avisos.push(datos));

		expect(Acciones.atacar(jugador, tile(6, 5), FALLA)).toBe(true);

		expect(reputacionCon(jugador, 'villagers')).toBe(-50);
		expect(sonEnemigos(jugador, aldeano)).toBe(true);
		expect(sonEnemigos(jugador, guardia)).toBe(true);
		expect(avisos).toEqual([{ actor: jugador, faccion: 'villagers', antes: 0, despues: -50, actitudAntes: 'neutral', actitudDespues: 'hostil' }]);
	});

	test('atacar de nuevo a un aldeano que ya es enemigo | la reputación no baja más', () => {
		quietoEn('villager', 6, 5);
		Acciones.atacar(jugador, tile(6, 5), FALLA);

		Acciones.atacar(jugador, tile(6, 5), FALLA);

		expect(reputacionCon(jugador, 'villagers')).toBe(-50);
	});

	test('atacar a un animal | no cambia la reputación: lo provoca', () => {
		const ciervo = quietoEn('deer', 6, 5);

		Acciones.atacar(jugador, tile(6, 5), FALLA);

		expect(jugador.reputacion).toEqual({});
		expect(ciervo.aiComp.agresores).toEqual([jugador.idInstancia]);
	});

	test('un aliado y uno mismo | no se pueden atacar', () => {
		const otro = quietoEn('villager', 6, 5);
		const aldeano = quietoEn('villager', 7, 5);

		expect(motivoParaNoAtacar(aldeano, otro)).toBe('It\'s your ally.');
		expect(motivoParaNoAtacar(jugador, jugador)).toBe('You can\'t attack yourself.');
	});

	test('con la reputación en el umbral | hostiles; por encima, no', () => {
		const aldeano = quietoEn('villager', 6, 5);

		cambiarReputacion(jugador, 'villagers', UMBRAL_HOSTIL + 1);
		expect(sonEnemigos(jugador, aldeano)).toBe(false);

		cambiarReputacion(jugador, 'villagers', -1);
		expect(sonEnemigos(jugador, aldeano)).toBe(true);
	});

	test('volver a 0 | la facción sale del registro', () => {
		cambiarReputacion(jugador, 'villagers', -10);
		cambiarReputacion(jugador, 'villagers', 10);

		expect(jugador.reputacion).toEqual({});
	});

});

describe('Las acciones sobre un neutral (REP-5)', () => {

	test('un aldeano al lado | atacar con aviso, y no es la acción por defecto', () => {
		quietoEn('villager', 6, 5);
		calcularFOV(jugador);

		const acciones = accionesPosibles(jugador, tile(6, 5));
		const atacar = acciones.find(({ id }) => id === 'atacar');

		expect(atacar.motivo).toBeUndefined();
		expect(atacar.aviso).toBe('The villagers will turn hostile.');
		expect(accionPorDefecto(acciones)?.id).not.toBe('atacar');
	});

	test('un aldeano hostil | atacar sin aviso, por defecto', () => {
		quietoEn('villager', 6, 5);
		cambiarReputacion(jugador, 'villagers', -50);
		calcularFOV(jugador);

		const acciones = accionesPosibles(jugador, tile(6, 5));

		expect(acciones.find(({ id }) => id === 'atacar').aviso).toBeUndefined();
		expect(accionPorDefecto(acciones)?.id).toBe('atacar');
	});

	test('moverse contra un aldeano | no lo ataca', () => {
		const aldeano = quietoEn('villager', 6, 5);
		const vida = aldeano.statsComp.salud.actual;

		expect(Acciones.bump(jugador, { x: 1, y: 0 })).toBe(false);

		expect(aldeano.statsComp.salud.actual).toBe(vida);
		expect(jugador.reputacion).toEqual({});
	});

});

describe('Guardar y cargar (REP-1)', () => {

	test('conserva la reputación', () => {
		cambiarReputacion(jugador, 'villagers', -50);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.reputacion).toEqual({ villagers: -50 });
	});

	test('sin reputación | no guarda el campo', () => {
		expect(serializar(jugador)).not.toHaveProperty('reputacion');
	});

});

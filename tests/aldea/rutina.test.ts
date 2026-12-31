import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { duermeElNPC, esDeDia, RADIO_DE_TRABAJO } from '../../src/entidades/AI-states/rutina';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { hacerRuido } from '../../src/entidades/ruido';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import Mapa from '../../src/mapa/Mapa';
import { distanciaEntre } from '../../src/mapa/Posicion';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { dadosFijos } from '../dadosFijos';
import { actorEn, distancia, excavarArea, levantarPared, local, tile, turno } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La rutina de los aldeanos (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, punto 3). */

const HORA = 3_600_000;
/** La partida empieza a mediodía: con esto, son las 22. */
const DE_NOCHE = 10 * HORA;
const FALLA = dadosFijos({ acierto: 0.99 });

beforeEach(() => {
	RNG.setSemilla('rutina');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	excavarArea(0, 0, 30, 12);
});

afterAll(() => Tiempo.reiniciar());

/** Un aldeano en (x, y), fuera de la cola (actúa con `turno`), con su hogar y su trabajo. */
function aldeanoEn(id: 'villager' | 'guard', x: number, y: number, hogar: [number, number], trabajo: [number, number]): Actor {
	const aldeano = actorEn(id, x, y);
	EventManager.quitar(aldeano);
	aldeano.aiComp.hogar = local(...hogar);
	aldeano.aiComp.trabajo = local(...trabajo);
	tile(...hogar).feature = EntidadFactory.obtenerDefinicion('straw_bed');
	return aldeano;
}

function turnos(actor: Actor, cuantos: number): void {
	for (let i = 0; i < cuantos; i++) turno(actor);
}

describe('El día y la noche (RUT-1)', () => {

	test('de 7 a 21 es de día', () => {
		expect([6.9, 7, 12, 20.9, 21, 23, 0].map((hora) => esDeDia(hora))).toEqual([false, true, true, true, false, false, false]);
	});

});

describe('La rutina (RUT-2)', () => {

	test('de día, lejos de su trabajo | llega y se queda cerca', () => {
		const aldeano = aldeanoEn('villager', 2, 2, [2, 2], [20, 8]);

		turnos(aldeano, 25);
		expect(distanciaEntre(aldeano.posicion, local(20, 8))).toBeLessThanOrEqual(RADIO_DE_TRABAJO);

		for (let i = 0; i < 40; i++) {
			turno(aldeano);
			expect(distanciaEntre(aldeano.posicion, local(20, 8))).toBeLessThanOrEqual(RADIO_DE_TRABAJO);
		}
	});

	test('de noche | va a su cama, se queda y duerme', () => {
		Tiempo.fijarTranscurrido(DE_NOCHE);
		const aldeano = aldeanoEn('villager', 20, 8, [2, 2], [20, 8]);

		turnos(aldeano, 25);

		expect(distanciaEntre(aldeano.posicion, local(2, 2))).toBe(0);
		expect(duermeElNPC(aldeano)).toBe(true);
		turnos(aldeano, 10);
		expect(distanciaEntre(aldeano.posicion, local(2, 2))).toBe(0);
	});

	test('de día no duerme, aunque esté en su cama', () => {
		const aldeano = aldeanoEn('villager', 2, 2, [2, 2], [20, 8]);

		expect(duermeElNPC(aldeano)).toBe(false);
	});

	test('muy lejos de su trabajo (persiguió a alguien), con una pared en el medio | vuelve', () => {
		excavarArea(0, 0, 130, 40);
		// Una pared con el paso a un costado del camino recto: buscarlo desde el principio pasa de `MAX_NODOS_PERSECUCION`.
		levantarPared(100, 0, 14);
		levantarPared(100, 16, 40);
		const guardia = aldeanoEn('guard', 2, 8, [120, 8], [120, 8]);

		turnos(guardia, 200);

		expect(distanciaEntre(guardia.posicion, local(120, 8))).toBeLessThanOrEqual(RADIO_DE_TRABAJO);
	});

	test('una puerta cerrada en el camino | la abre y pasa', () => {
		Tiempo.fijarTranscurrido(DE_NOCHE);
		levantarPared(10, 0, 12);
		tile(10, 6).terreno = EntidadFactory.obtenerDefinicion('closed_door');
		const aldeano = aldeanoEn('villager', 15, 6, [5, 6], [15, 6]);

		turnos(aldeano, 20);

		expect(distanciaEntre(aldeano.posicion, local(5, 6))).toBe(0);
	});

});

describe('Dormido (RUT-3)', () => {

	test('no reacciona a un enemigo a la vista', () => {
		Tiempo.fijarTranscurrido(DE_NOCHE);
		const aldeano = aldeanoEn('villager', 2, 2, [2, 2], [20, 8]);
		actorEn('goblin', 5, 2);

		turnos(aldeano, 5);

		expect(aldeano.aiComp.estadoActual).toBe('idle');
		expect(distanciaEntre(aldeano.posicion, local(2, 2))).toBe(0);
	});

	test('un golpe lo despierta y huye', () => {
		Tiempo.fijarTranscurrido(DE_NOCHE);
		const aldeano = aldeanoEn('villager', 2, 2, [2, 2], [20, 8]);
		// En la cola (así lo ven), pero sin actuar: solo actúa el aldeano.
		const goblin = actorEn('goblin', 3, 2);

		Acciones.atacar(goblin, tile(2, 2), FALLA);

		expect(duermeElNPC(aldeano)).toBe(false);
		expect(aldeano.aiComp.estadoActual).toBe('combat');
		turnos(aldeano, 3);
		expect(distancia(aldeano, goblin)).toBeGreaterThan(1);
	});

	test('un ruido lo despierta', () => {
		Tiempo.fijarTranscurrido(DE_NOCHE);
		const aldeano = aldeanoEn('villager', 2, 2, [2, 2], [20, 8]);
		EventManager.agregar(aldeano);
		const goblin = actorEn('goblin', 9, 2);
		EventManager.quitar(goblin);

		// El ruido de una puerta rota (ROM-4 de `specs/archivo/20-cerraduras-y-barreras.md`).
		hacerRuido(tile(6, 2), 8, goblin);

		expect(aldeano.aiComp.estadoActual).toBe('combat');
	});

});

describe('Ver a un enemigo despierto (RUT-2)', () => {

	test('un aldeano | huye', () => {
		const aldeano = aldeanoEn('villager', 5, 5, [2, 2], [5, 5]);
		const goblin = actorEn('goblin', 9, 5);

		turnos(aldeano, 3);

		expect(aldeano.aiComp.estadoActual).toBe('combat');
		expect(distancia(aldeano, goblin)).toBeGreaterThan(4);
	});

	test('un guardia | lo enfrenta', () => {
		const guardia = aldeanoEn('guard', 5, 5, [2, 2], [5, 5]);
		const goblin = actorEn('goblin', 9, 5);

		turnos(guardia, 3);

		expect(guardia.aiComp.estadoActual).toBe('combat');
		expect(distancia(guardia, goblin)).toBe(1);
	});

});

describe('Guardar y cargar (RUT-1)', () => {

	test('conserva el hogar y el trabajo', () => {
		const aldeano = aldeanoEn('villager', 5, 5, [2, 2], [20, 8]);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(aldeano))));

		expect(copia.aiComp.hogar).toEqual(local(2, 2));
		expect(copia.aiComp.trabajo).toEqual(local(20, 8));
	});

});

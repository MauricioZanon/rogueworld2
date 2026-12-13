import Acciones from '../../src/entidades/acciones/Acciones';
import { motivoParaNoAtacar, ofensaDeAtacar } from '../../src/entidades/acciones/motivoParaNoAtacar';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { cambiarEstado } from '../../src/entidades/AI-states/percepcion';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { sonEnemigos } from '../../src/entidades/Facciones';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Tipo } from '../../src/entidades/Tipos';
import { ESTE } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { dadosFijos } from '../dadosFijos';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from './AI-states/mapaDePrueba';

conTodoIluminado();

/** Cazar: atacar animales y provocarlos (spec `specs/archivo/fauna-y-caza.md`, punto 3). */

const FALLA = dadosFijos({ acierto: 0.99 });
const ACIERTA = dadosFijos({ tirada: 1 });

/** Un actor fuera de la cola: su IA no actúa. */
function quietoEn(id: Parameters<typeof actorEn>[0], x: number, y: number): Actor {
	const actor = actorEn(id, x, y);
	EventManager.quitar(actor);
	return actor;
}

function aldeanoEn(x: number, y: number): Entidad {
	const aldeano = new Entidad('aldeano_prueba', Tipo.ACTOR);
	aldeano.nombreComp = { nombre: 'villager' };
	aldeano.renderComp = { simbolo: 'v', colorSimbolo: '#fff' };
	aldeano.faccion = 'aldeanos';
	aldeano.statsComp = { base: { STR: 5, DEX: 5, INT: 5, CUN: 5, WIS: 5, CON: 2 }, salud: { actual: 10, regeneracion: 0 } };
	tile(x, y).actor = aldeano;
	return aldeano;
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('cazar');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 20, 10);
	jugador = actorEn('jugador', 5, 5);
	calcularFOV(jugador);
});

describe('atacar a un animal (CAZ-1)', () => {

	test('un ciervo | se puede atacar aunque sea neutral', () => {
		const ciervo = quietoEn('ciervo', 6, 5);

		expect(sonEnemigos(jugador, ciervo)).toBe(false);
		expect(motivoParaNoAtacar(jugador, ciervo)).toBeUndefined();
	});

	test('un aldeano neutral | también, pero es una ofensa (REP-3 de `specs/archivo/aldeas-npc-y-comercio.md`)', () => {
		const aldeano = aldeanoEn(6, 5);

		expect(motivoParaNoAtacar(jugador, aldeano)).toBeUndefined();
		expect(ofensaDeAtacar(jugador, aldeano)).toBe('aldeanos');
	});

	test('un lobo | es enemigo del jugador y lo puede atacar', () => {
		const lobo = quietoEn('lobo', 6, 5);

		expect(sonEnemigos(lobo, jugador)).toBe(true);
		expect(motivoParaNoAtacar(lobo, jugador)).toBeUndefined();
	});

	test('dos ciervos | son aliados: no se atacan', () => {
		const ciervo = quietoEn('ciervo', 6, 5);
		const otro = quietoEn('ciervo', 7, 5);

		expect(motivoParaNoAtacar(ciervo, otro)).toBe('It\'s your ally.');
	});

});

describe('moverse hacia un animal (CAZ-2)', () => {

	test('el jugador | lo ataca', () => {
		quietoEn('conejo', 6, 5);
		const ataques: unknown[] = [];
		Eventos.suscribir('ataque', (datos) => ataques.push(datos));

		expect(Acciones.bump(jugador, ESTE)).toBe(true);
		expect(ataques).toHaveLength(1);
	});

	test('un goblin | no lo ataca ni gasta el turno', () => {
		const goblin = quietoEn('goblin', 10, 5);
		quietoEn('conejo', 11, 5);
		const ataques: unknown[] = [];
		Eventos.suscribir('ataque', (datos) => ataques.push(datos));

		expect(Acciones.bump(goblin, ESTE)).toBe(false);
		expect(ataques).toHaveLength(0);
	});

	test('el jugador contra un aldeano | no lo ataca', () => {
		aldeanoEn(6, 5);

		expect(Acciones.bump(jugador, ESTE)).toBe(false);
	});

});

describe('la provocación (CAZ-3, CAZ-4)', () => {

	test('atacar a un jabalí aunque falle | lo provoca: los dos son enemigos', () => {
		const jabali = quietoEn('jabali', 6, 5);
		const otro = quietoEn('jabali', 8, 5);
		Acciones.atacar(jugador, tile(6, 5), FALLA);

		expect(jabali.aiComp.agresores).toEqual([jugador.idInstancia]);
		expect(sonEnemigos(jabali, jugador)).toBe(true);
		expect(sonEnemigos(jugador, jabali)).toBe(true);
		expect(sonEnemigos(otro, jugador)).toBe(false);
	});

	test('atacarlo dos veces | lo recuerda una sola', () => {
		const jabali = quietoEn('jabali', 6, 5);
		Acciones.atacar(jugador, tile(6, 5), ACIERTA);
		Acciones.atacar(jugador, tile(6, 5), ACIERTA);

		expect(jabali.aiComp.agresores).toEqual([jugador.idInstancia]);
	});

	test('atacar a un enemigo | no lo anota como agresor', () => {
		const lobo = quietoEn('lobo', 6, 5);
		Acciones.atacar(jugador, tile(6, 5), ACIERTA);

		expect(lobo.aiComp.agresores).toBeUndefined();
	});

	test('dispararle a un ciervo | también lo provoca', () => {
		const ciervo = quietoEn('ciervo', 9, 5);
		ponerEquipo(jugador, EntidadFactory.crearItem('arco_corto'));
		agregarAlInventario(jugador, EntidadFactory.crearItem('flecha', 3));
		Acciones.disparar(jugador, tile(9, 5), FALLA);

		expect(sonEnemigos(ciervo, jugador)).toBe(true);
	});

	test('al volver a idle | olvida a sus agresores', () => {
		const ciervo = quietoEn('ciervo', 6, 5);
		Acciones.atacar(jugador, tile(6, 5), FALLA);
		ciervo.aiComp.estadoActual = 'flee';
		cambiarEstado(ciervo, 'idle');

		expect(ciervo.aiComp.agresores).toBeUndefined();
		expect(sonEnemigos(ciervo, jugador)).toBe(false);
	});

	test('un animal tranquilo a la vista | no interrumpe la actividad del jugador; uno provocado, sí', () => {
		EventManager.agregar(jugador);
		jugador.statsComp.salud.actual = 10;
		const ciervo = quietoEn('ciervo', 12, 5);
		expect(Actividades.empezar(jugador, 'descansar')).toBe(true);
		EventManager.avanzar({ pasosDeActividad: 3 });
		expect(jugador.actividad.pausa).toBeUndefined();

		ciervo.aiComp.agresores = [jugador.idInstancia];
		EventManager.avanzar({ pasosDeActividad: 3 });

		expect(jugador.actividad.pausa).toBe('you see a deer');
	});

});

describe('guardar y cargar (CAZ-5)', () => {

	test('los agresores | se conservan', () => {
		const jabali = quietoEn('jabali', 6, 5);
		Acciones.atacar(jugador, tile(6, 5), FALLA);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jabali))));

		expect(copia.aiComp.agresores).toEqual([jugador.idInstancia]);
	});

	test('sin agresores | no se guarda el campo', () => {
		const jabali = quietoEn('jabali', 6, 5);

		expect(serializar(jabali).ia).not.toHaveProperty('agresores');
	});

});

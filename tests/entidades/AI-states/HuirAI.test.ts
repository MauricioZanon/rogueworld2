import { yaLoDescubrio } from '../../sigiloDePrueba';
import Acciones from '../../../src/entidades/acciones/Acciones';
import { motivoParaNoUsar } from '../../../src/entidades/acciones/Usar';
import Actor from '../../../src/entidades/Actor';
import { UMBRAL_PARA_CURARSE, itemParaCurar, necesitaCura, valorCurativo } from '../../../src/entidades/AI-states/consumibles';
import { enemigosALaVista } from '../../../src/entidades/AI-states/percepcion';
import { debeHuir } from '../../../src/entidades/AI-states/reflejos';
import AIComp from '../../../src/entidades/componentes/AIComp';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../../src/entidades/equipo';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import Item from '../../../src/entidades/Item';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import Mapa from '../../../src/mapa/Mapa';
import { IdEntidad } from '../../../src/types/types';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { dadosFijos } from '../../dadosFijos';
import { actorEn, conVida, distancia, dondeEsta, excavarArea, levantarPared, tile, turno } from './mapaDePrueba';
import { conTodoIluminado } from '../../luzDePrueba';

conTodoIluminado();

/** Huir y curarse (spec `specs/archivo/ia-ampliada.md`, punto 2). */

function darle(actor: Actor, id: string, cantidad = 1): Item {
	return agregarAlInventario(actor, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function cantidadDe(actor: Actor, id: string): number {
	return actor.inventarioComp.items.find((item) => item.idDefinicion === id)?.cantidad ?? 0;
}

function escuchar<T extends keyof EventosDeJuego>(evento: T): EventosDeJuego[T][] {
	const recibidos: EventosDeJuego[T][] = [];
	Eventos.suscribir(evento, (datos) => recibidos.push(datos));
	return recibidos;
}

function enCombate(actor: Actor): Actor {
	actor.aiComp.estadoActual = 'combat';
	return actor;
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('huir');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	// Una sala de 21 × 7 con el jugador en (2, 3).
	excavarArea(0, 0, 20, 6);
	jugador = actorEn('jugador', 2, 3);
});

function verDesdeElJugador(): void {
	calcularFOV(jugador);
}

describe('enemigosALaVista y debeHuir (HUI-1, HUI-2)', () => {

	test('un goblin que ve a dos zombis y al jugador | del más cercano al más lejano', () => {
		const goblin = yaLoDescubrio(actorEn('goblin', 10, 3));
		const lejos = actorEn('zombi', 14, 3);
		const cerca = actorEn('zombi', 12, 3);

		expect(enemigosALaVista(goblin)).toEqual([cerca, lejos, jugador]);
	});

	test('el goblin | debe huir con 3 de 10 y no con 4; un esqueleto, nunca', () => {
		expect(debeHuir(conVida(actorEn('goblin', 10, 3), 3))).toBe(true);
		expect(debeHuir(conVida(actorEn('goblin', 11, 3), 4))).toBe(false);
		expect(debeHuir(conVida(actorEn('esqueleto', 12, 3), 1))).toBe(false);
	});

});

describe('huir con poca vida (HUI-3, HUI-4)', () => {

	test('un goblin con 3 de 10 en combate | pasa a flee, avisa y se aleja un paso en el mismo turno', () => {
		const goblin = enCombate(conVida(actorEn('goblin', 4, 3), 3));
		verDesdeElJugador();
		const huidas = escuchar('huida');

		expect(turno(goblin)).toBe(true);

		expect(goblin.aiComp.estadoActual).toBe('flee');
		expect(distancia(goblin, jugador)).toBe(3);
		expect(huidas).toEqual([{ actor: goblin }]);
	});

	test('con 4 de 10 | sigue en combate y se acerca', () => {
		const goblin = enCombate(conVida(actorEn('goblin', 4, 3), 4));
		verDesdeElJugador();

		turno(goblin);

		expect(goblin.aiComp.estadoActual).toBe('combat');
		expect(distancia(goblin, jugador)).toBe(1);
	});

	describe('acorralado en un pasillo sin salida', () => {

		beforeEach(() => {
			Mapa.reiniciar();
			EventManager.reiniciar();
			excavarArea(2, 3, 6, 3);
		});

		test('con el jugador adyacente | lo ataca', () => {
			jugador = actorEn('jugador', 5, 3);
			const goblin = conVida(actorEn('goblin', 6, 3), 3);
			goblin.aiComp.estadoActual = 'flee';
			verDesdeElJugador();
			const ataques = escuchar('ataque');

			expect(turno(goblin)).toBe(true);

			expect(ataques).toHaveLength(1);
			expect(ataques[0].atacante).toBe(goblin);
			expect(dondeEsta(goblin)).toEqual({ x: 6, y: 3 });
		});

		test('sin el jugador adyacente | espera', () => {
			jugador = actorEn('jugador', 3, 3);
			const goblin = conVida(actorEn('goblin', 6, 3), 3);
			goblin.aiComp.estadoActual = 'flee';
			verDesdeElJugador();
			const ataques = escuchar('ataque');

			expect(turno(goblin)).toBe(true);

			expect(ataques).toHaveLength(0);
			expect(dondeEsta(goblin)).toEqual({ x: 6, y: 3 });
		});

	});

	test('huyendo sin ver al jugador y con 3 de vida | espera escondido', () => {
		levantarPared(5, 0, 6);
		const goblin = conVida(actorEn('goblin', 8, 3), 3);
		goblin.aiComp.estadoActual = 'flee';
		verDesdeElJugador();

		expect(turno(goblin)).toBe(true);

		expect(goblin.aiComp.estadoActual).toBe('flee');
		expect(dondeEsta(goblin)).toEqual({ x: 8, y: 3 });
	});

	test('huyendo sin ver al jugador y con 4 de vida (regeneró) | vuelve a idle', () => {
		levantarPared(5, 0, 6);
		const goblin = conVida(actorEn('goblin', 8, 3), 4);
		goblin.aiComp.estadoActual = 'flee';
		verDesdeElJugador();

		turno(goblin);

		expect(goblin.aiComp.estadoActual).toBe('idle');
	});

	test('un goblin en flee al que le disparan | sigue en flee (HUI-8)', () => {
		const goblin = conVida(actorEn('goblin', 8, 3), 3);
		goblin.aiComp.estadoActual = 'flee';
		ponerEquipo(jugador, EntidadFactory.crearItem('arco_corto'));
		darle(jugador, 'flecha', 5);
		verDesdeElJugador();

		expect(Acciones.disparar(jugador, tile(8, 3), dadosFijos({ acierto: 0.99 }))).toBe(true);

		expect(goblin.aiComp.estadoActual).toBe('flee');
	});

});

describe('una presa: huir como estado de combate', () => {

	function presaEn(x: number, y: number): Actor {
		const presa = actorEn('goblin', x, y);
		presa.aiComp = new AIComp({ idle: 'randomWalk', combat: 'huir', searching: 'searching' });
		return presa;
	}

	test('ve al jugador | se aleja', () => {
		const presa = yaLoDescubrio(presaEn(5, 3));
		verDesdeElJugador();

		turno(presa);

		expect(presa.aiComp.estadoActual).toBe('combat');
		expect(distancia(presa, jugador)).toBe(4);
	});

	test('deja de ver al jugador | vuelve a idle', () => {
		levantarPared(5, 0, 6);
		const presa = presaEn(8, 3);
		presa.aiComp.estadoActual = 'combat';
		verDesdeElJugador();

		turno(presa);

		expect(presa.aiComp.estadoActual).toBe('idle');
	});

});

describe('curarse (HUI-5, HUI-6)', () => {

	test('un goblin con 4 de vida y una poción | la bebe en vez de atacar', () => {
		const goblin = enCombate(conVida(actorEn('goblin', 3, 3), 4));
		darle(goblin, 'pocion_curacion');
		verDesdeElJugador();
		const ataques = escuchar('ataque');

		expect(turno(goblin)).toBe(true);

		expect(goblin.statsComp.salud.actual).toBe(10);
		expect(cantidadDe(goblin, 'pocion_curacion')).toBe(0);
		expect(ataques).toHaveLength(0);
	});

	test('con 6 de vida | ataca y no la bebe', () => {
		const goblin = enCombate(conVida(actorEn('goblin', 3, 3), 6));
		darle(goblin, 'pocion_curacion');
		verDesdeElJugador();
		const ataques = escuchar('ataque');

		turno(goblin);

		expect(cantidadDe(goblin, 'pocion_curacion')).toBe(1);
		expect(ataques).toHaveLength(1);
	});

	test('con 2 de vida y una poción | la bebe antes de huir', () => {
		const goblin = enCombate(conVida(actorEn('goblin', 3, 3), 2));
		darle(goblin, 'pocion_curacion');
		verDesdeElJugador();

		turno(goblin);

		expect(goblin.aiComp.estadoActual).toBe('combat');
		expect(goblin.statsComp.salud.actual).toBe(10);
	});

	test('envenenado, con la vida llena y un antídoto | lo usa', () => {
		const goblin = enCombate(actorEn('goblin', 3, 3));
		Efectos.aplicar(goblin, 'veneno');
		darle(goblin, 'antidoto');
		verDesdeElJugador();

		turno(goblin);

		expect(Efectos.tiene(goblin, 'veneno')).toBe(false);
		expect(cantidadDe(goblin, 'antidoto')).toBe(0);
	});

	test('con la hierba ya aplicada | no usa otra', () => {
		const goblin = enCombate(conVida(actorEn('goblin', 3, 3), 4));
		Efectos.aplicar(goblin, 'regeneracion');
		darle(goblin, 'hierba_curativa', 2);
		verDesdeElJugador();

		turno(goblin);

		expect(cantidadDe(goblin, 'hierba_curativa')).toBe(2);
	});

	test('huyendo y con una hierba | la come', () => {
		levantarPared(5, 0, 6);
		const goblin = conVida(actorEn('goblin', 8, 3), 3);
		goblin.aiComp.estadoActual = 'flee';
		darle(goblin, 'hierba_curativa');
		verDesdeElJugador();

		turno(goblin);

		expect(Efectos.tiene(goblin, 'regeneracion')).toBe(true);
	});

	describe('valorCurativo, itemParaCurar y necesitaCura', () => {

		test('la poción (cura 20) a uno al que le faltan 7 | vale 7', () => {
			const goblin = conVida(actorEn('goblin', 10, 3), 3);

			expect(valorCurativo(EntidadFactory.crearItem('pocion_curacion'), goblin)).toBe(7);
		});

		test('la hierba (10 en 30 s) | vale lo que falta, hasta 10; con regeneracion, 0', () => {
			const hierba = EntidadFactory.crearItem('hierba_curativa');
			conVida(jugador, 30);

			expect(valorCurativo(hierba, jugador)).toBe(10);
			conVida(jugador, 44);
			expect(valorCurativo(hierba, jugador)).toBe(6);
			Efectos.aplicar(jugador, 'regeneracion');
			expect(valorCurativo(hierba, jugador)).toBe(0);
		});

		test('el antídoto | 1 a un envenenado, 0 a un sano', () => {
			const antidoto = EntidadFactory.crearItem('antidoto');
			const goblin = actorEn('goblin', 10, 3);

			expect(valorCurativo(antidoto, goblin)).toBe(0);
			Efectos.aplicar(goblin, 'veneno');
			expect(valorCurativo(antidoto, goblin)).toBe(1);
		});

		test('itemParaCurar | el que más le sirve; nada si ninguno sirve', () => {
			const goblin = conVida(actorEn('goblin', 10, 3), 2);
			darle(goblin, 'baya', 3);
			const pocion = darle(goblin, 'pocion_curacion');

			expect(itemParaCurar(goblin, goblin)).toBe(pocion);
			conVida(goblin, 10);
			expect(itemParaCurar(goblin, goblin)).toBeNull();
		});

		test('necesitaCura | con la mitad de la vida o menos, o con un efecto perjudicial', () => {
			const goblin = actorEn('goblin', 10, 3);

			expect(necesitaCura(goblin)).toBe(false);
			conVida(goblin, 10 * UMBRAL_PARA_CURARSE);
			expect(necesitaCura(goblin)).toBe(true);
			conVida(goblin, 10);
			Efectos.aplicar(goblin, 'veneno');
			expect(necesitaCura(goblin)).toBe(true);
		});

	});

});

describe('usar un item en otro (HUI-7)', () => {

	test('el chamán con el goblin adyacente | le aplica la hierba al goblin y gasta una', () => {
		const chaman = actorEn('goblin_chaman', 5, 3);
		const goblin = conVida(actorEn('goblin', 6, 3), 4);
		const hierba = chaman.inventarioComp.items.find((item) => item.idDefinicion === 'hierba_curativa');
		const usos = escuchar('usar');

		expect(Acciones.usar(chaman, hierba, goblin)).toBe(true);

		expect(Efectos.tiene(goblin, 'regeneracion')).toBe(true);
		expect(Efectos.tiene(chaman, 'regeneracion')).toBe(false);
		expect(cantidadDe(chaman, 'hierba_curativa')).toBe(2);
		expect(usos[0]).toMatchObject({ actor: chaman, objetivo: goblin, verbo: 'comer' });
	});

	test('la poción a otro | lo cura a él', () => {
		const chaman = actorEn('goblin_chaman', 5, 3);
		const goblin = conVida(actorEn('goblin', 6, 3), 4);
		const pocion = darle(chaman, 'pocion_curacion');

		Acciones.usar(chaman, pocion, goblin);

		expect(goblin.statsComp.salud.actual).toBe(10);
	});

	test('a dos tiles | no hace nada y el motivo es que está lejos', () => {
		const chaman = actorEn('goblin_chaman', 5, 3);
		const goblin = conVida(actorEn('goblin', 7, 3), 4);
		const hierba = chaman.inventarioComp.items.find((item) => item.idDefinicion === 'hierba_curativa');

		expect(Acciones.usar(chaman, hierba, goblin)).toBe(false);

		expect(motivoParaNoUsar(chaman, hierba, goblin)).toBe('It\'s too far away.');
		expect(cantidadDe(chaman, 'hierba_curativa')).toBe(3);
	});

	test('una poción a un goblin sano | el motivo habla de él', () => {
		const chaman = actorEn('goblin_chaman', 5, 3);
		const goblin = actorEn('goblin', 6, 3);
		const pocion = darle(chaman, 'pocion_curacion');

		expect(motivoParaNoUsar(chaman, pocion, goblin)).toBe('It wouldn\'t do anything: the goblin is already at full health.');
	});

});

describe('guardar y cargar', () => {

	test('un goblin en flee | sigue en flee', () => {
		const goblin = conVida(actorEn('goblin', 8, 3), 3);
		goblin.aiComp.estadoActual = 'flee';
		const datos = JSON.parse(JSON.stringify(serializar(goblin)));
		tile(8, 3).actor = null;
		EventManager.quitar(goblin);

		const cargado = deserializar(datos);

		expect(cargado.aiComp.estadoActual).toBe('flee');
		expect(cargado.aiComp.estados.flee).toBe(cargado.aiComp.estados[cargado.aiComp.estadoActual]);
	});

});

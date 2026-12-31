import Acciones from '../../../src/entidades/acciones/Acciones';
import Actor from '../../../src/entidades/Actor';
import { enemigoALaVista } from '../../../src/entidades/AI-states/percepcion';
import { ordenar, vincular } from '../../../src/entidades/seguidores';
import { cambiarSigilo, loDescubrio } from '../../../src/entidades/sigilo';
import { ESTE, SUR, Direccion } from '../../../src/mapa/Direcciones';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { conTodoIluminado } from '../../luzDePrueba';
import { conVida, distancia, dondeEsta, excavarArea, tile, turno } from '../AI-states/mapaDePrueba';
import { alguienEn, hacer, mundoConJugador, seguidorEn } from './grupoDePrueba';

conTodoIluminado();

/** Lo que hace un seguidor con cada orden (punto 2 de `specs/archivo/66-seguidores.md`). */

let jugador: Actor;

const caminar = (direccion: Direccion, pasos: number): void => {
	for (let i = 0; i < pasos; i++) hacer((actor) => Acciones.bump(actor, direccion));
};
const esperarTurnos = (cuantos: number): void => {
	for (let i = 0; i < cuantos; i++) hacer((actor) => Acciones.esperar(actor));
};

describe('seguir (SEO-2)', () => {
	it('sigue 20 tiles por un pasillo con una vuelta sin quedarse trabado', () => {
		jugador = mundoConJugador(0);
		excavarArea(5, 5, 17, 5);
		excavarArea(17, 5, 17, 14);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		caminar(ESTE, 12);
		expect(dondeEsta(jugador).x).toBe(17);
		caminar(SUR, 9);
		expect(dondeEsta(jugador)).toEqual({ x: 17, y: 14 });
		esperarTurnos(3);
		expect(distancia(jugador, mercenario)).toBeLessThanOrEqual(2);
	});

	it('enfrenta a quien se acerca al jefe, y no a quien está lejos de él', () => {
		jugador = mundoConJugador(40, 10);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		const lejos = alguienEn('giant_rat', 17, 5);
		expect(enemigoALaVista(mercenario)).toBeNull();
		tile(12, 5).actor = lejos;
		tile(17, 5).actor = null;
		expect(enemigoALaVista(mercenario)).toBe(lejos);
	});

	it('si la pelea lo aleja, la abandona y vuelve', () => {
		jugador = mundoConJugador(40, 10);
		const mercenario = seguidorEn(jugador, 'mercenary', 17, 5);
		alguienEn('giant_rat', 19, 5);
		mercenario.aiComp.estadoActual = 'combat';
		turno(mercenario);
		expect(mercenario.aiComp.estadoActual).toBe('idle');
		expect(dondeEsta(mercenario).x).toBe(16);
	});
});

describe('esperar (SEO-3)', () => {
	it('no se mueve aunque el jugador se vaya, y después de defenderse vuelve a su lugar', () => {
		jugador = mundoConJugador(30, 10);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		expect(ordenar(mercenario, 'esperar')).toBe(true);
		caminar(ESTE, 1);
		caminar(ESTE, 14);
		expect(dondeEsta(mercenario)).toEqual({ x: 6, y: 5 });
		const rata = conVida(alguienEn('giant_rat', 9, 7), 1);
		esperarTurnos(25);
		expect(rata.aiComp.estaActivo).toBe(false);
		expect(dondeEsta(mercenario)).toEqual({ x: 6, y: 5 });
	});
});

describe('proteger (SEO-4)', () => {
	it('ataca primero al que está al lado del jefe y no se aleja más de 3 tiles', () => {
		jugador = mundoConJugador(30, 10);
		const mercenario = seguidorEn(jugador, 'mercenary', 7, 5);
		ordenar(mercenario, 'proteger');
		const cerca = alguienEn('goblin', 8, 6);
		const alLado = alguienEn('goblin', 4, 5);
		expect(enemigoALaVista(mercenario)).toBe(alLado);
		tile(4, 5).actor = null;
		EventManager.quitar(alLado);
		expect(enemigoALaVista(mercenario)).toBe(cerca);
		for (let i = 0; i < 15; i++) {
			turno(mercenario);
			expect(distancia(mercenario, jugador)).toBeLessThanOrEqual(3);
		}
	});
});

describe('atacar (SEO-5)', () => {
	it('va al arquero del fondo y no al goblin de al lado; muerto, vuelve a seguir', () => {
		jugador = mundoConJugador(30, 10);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		alguienEn('goblin', 6, 6);
		const arquero = alguienEn('goblin_archer', 14, 5);
		ordenar(mercenario, 'atacar', { objetivo: arquero });
		for (let i = 0; i < 7; i++) turno(mercenario);
		expect(distancia(mercenario, arquero)).toBe(1);
		Acciones.morir(arquero);
		turno(mercenario);
		expect(mercenario.seguidor.orden).toBe('seguir');
	});

	it('ataca a un neutral si se lo mandan', () => {
		jugador = mundoConJugador(30, 10);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		const jabali = alguienEn('boar', 8, 5);
		ordenar(mercenario, 'atacar', { objetivo: jabali });
		turno(mercenario);
		turno(mercenario);
		expect(jabali.aiComp.agresores).toContain(mercenario.idInstancia);
		expect(jabali.aiComp.agresores).toContain(jugador.idInstancia);
	});

	it('después de atacar vuelve a esperar en el mismo lugar', () => {
		jugador = mundoConJugador(30, 10);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		ordenar(mercenario, 'esperar');
		const goblin = alguienEn('goblin', 12, 5);
		ordenar(mercenario, 'atacar', { objetivo: goblin });
		turno(mercenario);
		Acciones.morir(goblin);
		for (let i = 0; i < 4; i++) turno(mercenario);
		expect(mercenario.seguidor.orden).toBe('esperar');
		expect(dondeEsta(mercenario)).toEqual({ x: 6, y: 5 });
	});
});

describe('huir y curarse (SEO-6)', () => {
	it('huye con un cuarto de la vida, hacia su jefe', () => {
		jugador = mundoConJugador(30, 10);
		const mercenario = conVida(seguidorEn(jugador, 'mercenary', 12, 5), 3);
		mercenario.inventarioComp.items = [];
		alguienEn('goblin', 13, 5);
		turno(mercenario);
		expect(mercenario.aiComp.estadoActual).toBe('flee');
		expect(dondeEsta(mercenario).x).toBe(11);
	});

	it('usa la venda fuera de combate', () => {
		jugador = mundoConJugador(30, 10);
		const escudero = seguidorEn(jugador, 'squire', 6, 5);
		escudero.efectos = [];
		const { Efectos } = jest.requireActual('../../../src/entidades/efectos/Efectos');
		Efectos.aplicar(escudero, 'bleeding', { parte: 'left_arm' });
		turno(escudero);
		expect(escudero.inventarioComp.items.some(({ id }) => id === 'bandage')).toBe(false);
	});
});

describe('el sigilo (SEO-7) y la guardia (SEO-9)', () => {
	it('un NPC no descubre al seguidor de un jefe sigiloso antes que al jefe', () => {
		jugador = mundoConJugador(30, 10);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		const goblin = alguienEn('goblin', 12, 5);
		expect(loDescubrio(goblin, mercenario)).toBe(true);
		cambiarSigilo(jugador, true);
		expect(loDescubrio(goblin, mercenario)).toBe(false);
		// Y el mercenario no empieza la pelea.
		expect(enemigoALaVista(mercenario)).toBeNull();
		goblin.aiComp.sospecha = 100;
		expect(loDescubrio(goblin, mercenario)).toBe(true);
		expect(enemigoALaVista(mercenario)).toBe(goblin);
	});

	it('mientras el jefe duerme, se queda a su lado y su grito no lo despierta', () => {
		jugador = mundoConJugador(30, 10);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		jugador.actividad = { id: 'dormir', transcurrido: 0 } as Actor['actividad'];
		const lobo = alguienEn('wolf', 11, 5);
		expect(enemigoALaVista(mercenario)).toBeNull();
		tile(11, 5).actor = null;
		tile(8, 5).actor = lobo;
		expect(enemigoALaVista(mercenario)).toBe(lobo);
		turno(mercenario);
		expect(jugador.actividad.pausa).toBeUndefined();
	});
});

it('no pisa lo que quema para llegar a su jefe si hay otro camino (SEO-8)', () => {
	jugador = mundoConJugador(0);
	excavarArea(5, 5, 9, 6);
	const mercenario = alguienEn('mercenary', 9, 5);
	vincular(mercenario, jugador);
	tile(7, 5).feature = EntidadFactory.obtenerDefinicion('campfire');
	for (let i = 0; i < 4; i++) {
		turno(mercenario);
		expect(dondeEsta(mercenario)).not.toEqual({ x: 7, y: 5 });
	}
	expect(distancia(mercenario, jugador)).toBeLessThanOrEqual(2);
});

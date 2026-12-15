import { yaLoDescubrio } from '../../sigiloDePrueba';
import Acciones from '../../../src/entidades/acciones/Acciones';
import Actor from '../../../src/entidades/Actor';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../../src/entidades/equipo';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import Mapa from '../../../src/mapa/Mapa';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { dadosFijos } from '../../dadosFijos';
import { actorEn, excavarArea, local, tile, turno } from './mapaDePrueba';
import { conTodoIluminado } from '../../luzDePrueba';

conTodoIluminado();

/** Avisar a los aliados (spec `specs/archivo/ia-ampliada.md`, punto 4). */

function escuchar<T extends keyof EventosDeJuego>(evento: T): EventosDeJuego[T][] {
	const recibidos: EventosDeJuego[T][] = [];
	Eventos.suscribir(evento, (datos) => recibidos.push(datos));
	return recibidos;
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('aviso');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	// Una sala de 41 × 7 con el jugador en (2, 3).
	excavarArea(0, 0, 40, 6);
	jugador = actorEn('jugador', 2, 3);
});

function verDesdeElJugador(): void {
	calcularFOV(jugador);
}

describe('un goblin que ve al jugador (AVI-1, AVI-2)', () => {

	test('avisa a los goblins a 8 tiles o menos en idle | pasan a combate sabiendo dónde está el jugador', () => {
		const goblin = yaLoDescubrio(actorEn('goblin', 8, 3));
		const cerca = actorEn('goblin', 16, 3);
		const arquero = actorEn('goblin_arquero', 12, 0);
		verDesdeElJugador();
		const avisos = escuchar('aviso');

		turno(goblin);

		expect(cerca.aiComp.estadoActual).toBe('combat');
		expect(cerca.aiComp.ultimaPosicionVista).toEqual(local(2, 3));
		expect(arquero.aiComp.estadoActual).toBe('combat');
		expect(avisos).toHaveLength(1);
		expect(avisos[0].actor).toBe(goblin);
		expect(avisos[0].enemigo).toBe(jugador);
		expect(avisos[0].avisados).toEqual([cerca, arquero]);
	});

	test('a 9 tiles, en otro nivel, ya en combate o de otra facción | no cambian', () => {
		const goblin = yaLoDescubrio(actorEn('goblin', 8, 3));
		const lejos = actorEn('goblin', 17, 3);
		excavarArea(8, 3, 9, 3, 2);
		const abajo = actorEn('goblin', 9, 3, 2);
		const peleando = actorEn('goblin', 10, 5);
		peleando.aiComp.estadoActual = 'combat';
		peleando.aiComp.ultimaPosicionVista = local(20, 5);
		const esqueleto = actorEn('esqueleto', 10, 1);
		verDesdeElJugador();

		turno(goblin);

		expect(lejos.aiComp.estadoActual).toBe('idle');
		expect(abajo.aiComp.estadoActual).toBe('idle');
		expect(peleando.aiComp.ultimaPosicionVista).toEqual(local(20, 5));
		expect(esqueleto.aiComp.estadoActual).toBe('idle');
	});

	test('un goblin buscando | también lo avisan, y deja la búsqueda', () => {
		const goblin = yaLoDescubrio(actorEn('goblin', 8, 3));
		const buscando = actorEn('goblin', 14, 3);
		buscando.aiComp.estadoActual = 'searching';
		buscando.aiComp.busqueda = { centro: local(14, 3), turnosRestantes: 5 };
		verDesdeElJugador();

		turno(goblin);

		expect(buscando.aiComp.estadoActual).toBe('combat');
		expect(buscando.aiComp.busqueda).toBeUndefined();
	});

	test('los avisados no avisan a su vez | uno a 16 del primero no cambia', () => {
		const goblin = yaLoDescubrio(actorEn('goblin', 8, 3));
		const avisado = actorEn('goblin', 16, 3);
		const tercero = actorEn('goblin', 24, 3);
		verDesdeElJugador();

		turno(goblin);
		turno(avisado);

		expect(avisado.aiComp.estadoActual).toBe('combat');
		expect(tercero.aiComp.estadoActual).toBe('idle');
	});

	test('avisar | no consume números del RNG', () => {
		actorEn('goblin', 16, 3);
		const goblin = yaLoDescubrio(actorEn('goblin', 8, 3));
		verDesdeElJugador();
		const antes = RNG.obtenerEstado();
		const avisos = escuchar('aviso');

		// Sin el aviso, el turno es un paso por A*, que no tira dados.
		turno(goblin);

		expect(avisos).toHaveLength(1);
		expect(RNG.obtenerEstado()).toEqual(antes);
	});

});

describe('quién avisa', () => {

	test('un esqueleto que ve al jugador | no avisa', () => {
		const esqueleto = yaLoDescubrio(actorEn('esqueleto', 6, 3));
		const otro = actorEn('esqueleto', 9, 3);
		verDesdeElJugador();
		const avisos = escuchar('aviso');

		turno(esqueleto);

		expect(esqueleto.aiComp.estadoActual).toBe('combat');
		expect(otro.aiComp.estadoActual).toBe('idle');
		expect(avisos).toHaveLength(0);
	});

	test('un goblin en idle al que le disparan de lejos | avisa', () => {
		const goblin = actorEn('goblin', 8, 3);
		const otro = actorEn('goblin', 14, 3);
		ponerEquipo(jugador, EntidadFactory.crearItem('arco_corto'));
		agregarAlInventario(jugador, EntidadFactory.crearItem('flecha', 5));
		verDesdeElJugador();
		const avisos = escuchar('aviso');

		Acciones.disparar(jugador, tile(8, 3), dadosFijos({ acierto: 0.99 }));

		expect(goblin.aiComp.estadoActual).toBe('combat');
		expect(otro.aiComp.estadoActual).toBe('combat');
		expect(avisos).toHaveLength(1);
	});

	test('un goblin ya en combate al que le disparan | no vuelve a avisar', () => {
		const goblin = actorEn('goblin', 8, 3);
		goblin.aiComp.estadoActual = 'combat';
		const otro = actorEn('goblin', 14, 3);
		ponerEquipo(jugador, EntidadFactory.crearItem('arco_corto'));
		agregarAlInventario(jugador, EntidadFactory.crearItem('flecha', 5));
		verDesdeElJugador();
		const avisos = escuchar('aviso');

		Acciones.disparar(jugador, tile(8, 3), dadosFijos({ acierto: 0.99 }));

		expect(otro.aiComp.estadoActual).toBe('idle');
		expect(avisos).toHaveLength(0);
	});

});

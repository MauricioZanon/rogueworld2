import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import { accionPorDefecto, accionesPosibles } from '../../src/entidades/acciones/accionesPosibles';
import Actor from '../../src/entidades/Actor';
import { chanceDeAcertar } from '../../src/entidades/combate';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { actualizarSospecha, andaSigiloso, cambiarSigilo, descubrir, oirAlJugador, sospechaDe } from '../../src/entidades/sigilo';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { seccionesDeLaAyuda } from '../../src/vistas/gamescreen/controllers/ayuda';
import { elegirDelMenu, opcionesDelMenu } from '../../src/vistas/gamescreen/controllers/menuContextual';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { marcasDeSospecha } from '../../src/vistas/gamescreen/utils/marcasDeSospecha';
import { escucharCombate } from '../../src/vistas/gamescreen/utils/mensajesDeCombate';
import { escucharSigilo } from '../../src/vistas/gamescreen/utils/mensajesDeSigilo';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { olvidarMovimientoDelPuntero, registrarMovimientoDelPuntero, sincronizarTooltip } from '../../src/vistas/gamescreen/utils/tooltip';
import { dadosFijos } from '../dadosFijos';
import { actorEn, excavarArea, local, tile } from '../entidades/AI-states/mapaDePrueba';

/** El sigilo en la interfaz (spec `specs/archivo/39-sigilo.md`, punto 7). En `z = 1`, todo pared salvo lo excavado, con luz de día. */

let jugador: Actor;
let dejarDeEscuchar: (() => void)[];

/** Un actor quieto en el tile, fuera de la cola: su IA no actúa. */
function quietoEn(id: IdEntidad, x: number, y: number): Actor {
	const actor = actorEn(id, x, y);
	EventManager.quitar(actor);
	return actor;
}

function conSospecha(npc: Actor, sospecha: number): Actor {
	npc.aiComp.sospecha = sospecha;
	return npc;
}

/** Del más viejo al más nuevo (la consola los guarda al revés). */
function mensajes(): string[] {
	return [...useStore.getState().mensajesConsola].reverse().map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, jest.fn()), { alFondo: true });
	render(
		<MemoryRouter>
			<CapaDeVentanas />
			<SideBarVC />
		</MemoryRouter>
	);
}

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '', shiftKey: tecla !== tecla.toLowerCase() });
	});
}

function describir(x: number, y: number): string[] {
	return describirTile(tile(x, y), jugador.visionComp, jugador);
}

beforeEach(() => {
	RNG.setSemilla('sigilo en la interfaz');
	Mapa.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	usarLuzNatural(() => 1);
	excavarArea(0, 0, 10, 8);
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	tile(4, 4).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, apuntado: null, ventana: null, tooltip: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	dejarDeEscuchar = [escucharSigilo(), escucharCombate()];
	EventManager.avanzar();
});

afterEach(() => {
	dejarDeEscuchar.forEach((dejar) => dejar());
	usarLuzNatural(null);
	olvidarMovimientoDelPuntero();
	jest.restoreAllMocks();
});

describe('el comando sigilo (SIGI-1)', () => {

	test('S cambia el modo, sin consumir el turno, y la consola lo dice', () => {
		renderizar();
		const antes = Tiempo.obtenerTranscurrido();

		teclear('S');
		expect(andaSigiloso(jugador)).toBe(true);
		teclear('S');
		expect(andaSigiloso(jugador)).toBe(false);

		expect(Tiempo.obtenerTranscurrido()).toBe(antes);
		expect(mensajes()).toEqual(['You start sneaking.', 'You stop sneaking.']);
	});

	test('cambiar de modo no corta el camino del clic', () => {
		jugador.movimientoComp.path = [tile(5, 4), tile(6, 4)];
		renderizar();

		teclear('S');

		expect(andaSigiloso(jugador)).toBe(true);
		expect(jugador.movimientoComp.path).toHaveLength(2);
	});

	test('en el menú de acciones, Sneak; andando sigiloso, Stop sneaking', () => {
		renderizar();
		teclear(' ');
		const sneak = screen.getByRole('option', { name: /^Sneak/ });
		expect(sneak).toHaveTextContent('(S)');
		act(() => {
			fireEvent.click(sneak);
		});
		expect(andaSigiloso(jugador)).toBe(true);
		expect(useStore.getState().ventana).toBeNull();

		teclear(' ');
		expect(screen.getByRole('option', { name: /^Stop sneaking/ })).toBeInTheDocument();
	});

	test('con otra ventana abierta, S no hace nada', () => {
		renderizar();
		act(() => useStore.getState().setVentana({ tipo: 'ayuda' }));

		teclear('S');

		expect(andaSigiloso(jugador)).toBe(false);
	});

	test('con la partida terminada, no cambia', () => {
		jest.spyOn(EventManager, 'partidaTerminada').mockReturnValue(true);
		renderizar();

		teclear('S');

		expect(andaSigiloso(jugador)).toBe(false);
	});

	test('en el menú contextual del propio tile, con su tecla; nunca es la acción por defecto', () => {
		const opcion = opcionesDelMenu(local(4, 4)).find(({ id }) => id === 'sigilo');
		expect(opcion).toMatchObject({ texto: 'Sneak', teclas: ['S'], motivo: undefined });
		expect(accionPorDefecto(accionesPosibles(jugador, tile(4, 4))).id).toBe('esperar');

		elegirDelMenu(local(4, 4), 'sigilo');

		expect(andaSigiloso(jugador)).toBe(true);
		expect(opcionesDelMenu(local(4, 4)).find(({ id }) => id === 'sigilo').texto).toBe('Stop sneaking');
		expect(opcionesDelMenu(local(5, 4)).some(({ id }) => id === 'sigilo')).toBe(false);
	});

	test('aparece en la ayuda, entre las acciones', () => {
		const acciones = seccionesDeLaAyuda().find(({ titulo }) => titulo === 'Actions');

		expect(acciones.lineas).toContainEqual({ nombre: 'Sneak', teclas: ['S'] });
	});

});

describe('el sidebar (SIGI-2)', () => {

	test('dice el modo y si está a la vista, con el stat en el title', () => {
		renderizar();
		act(() => sincronizarSidebar());
		expect(screen.getByText('Stealth: Walking, lit')).toHaveAttribute('title', expect.stringMatching(/^Stealth \d+: /));

		act(() => cambiarSigilo(jugador, true));
		usarLuzNatural(() => 0);
		act(() => sincronizarSidebar());

		expect(screen.getByText('Stealth: Sneaking, in shadow')).toBeInTheDocument();
	});

});

describe('la marca sobre los NPC (SIGI-3)', () => {

	test.each([
		[0, undefined],
		[1, '?'],
		[49, '?'],
		[50, '!'],
		[99, '!'],
		[100, undefined],
	])('con sospecha %i | %s', (sospecha, simbolo) => {
		conSospecha(actorEn('goblin', 7, 4), sospecha);

		expect(marcasDeSospecha(jugador)).toEqual(simbolo ? [{ posicion: local(7, 4), simbolo }] : []);
	});

	test('el que busca | !', () => {
		const goblin = conSospecha(actorEn('goblin', 7, 4), 10);
		goblin.aiComp.estadoActual = 'searching';

		expect(marcasDeSospecha(jugador)).toEqual([{ posicion: local(7, 4), simbolo: '!' }]);
	});

	test('sin marca: el que está en combate, el que el jugador no ve y todos si el jugador duerme', () => {
		const enCombate = conSospecha(actorEn('goblin', 7, 4), 30);
		enCombate.aiComp.estadoActual = 'combat';
		conSospecha(actorEn('goblin', 20, 4), 30);
		expect(marcasDeSospecha(jugador)).toEqual([]);

		conSospecha(actorEn('goblin', 7, 6), 30);
		expect(marcasDeSospecha(jugador)).toHaveLength(1);
		jugador.actividad = { id: 'dormir' } as typeof jugador.actividad;
		expect(marcasDeSospecha(jugador)).toEqual([]);
	});

});

describe('mirar y el tooltip (SIGI-4)', () => {

	test.each([
		[0, 'unaware'],
		[1, 'noticing you'],
		[49, 'noticing you'],
		[50, 'suspicious'],
	])('un goblin con sospecha %i | %s', (sospecha, estado) => {
		conSospecha(quietoEn('goblin', 7, 4), sospecha);

		expect(describir(7, 4)[0]).toBe(`Goblin (${ estado })`);
	});

	test('el que busca | suspicious; el que lo descubrió o pelea, nada', () => {
		const goblin = quietoEn('goblin', 7, 4);
		goblin.aiComp.estadoActual = 'searching';
		expect(describir(7, 4)[0]).toBe('Goblin (suspicious)');

		conSospecha(goblin, 100);
		expect(describir(7, 4)[0]).toBe('Goblin');
		goblin.aiComp.estadoActual = 'combat';
		expect(describir(7, 4)[0]).toBe('Goblin');
	});

	test('después de unos turnos a la vista | de unaware a noticing you, con la marca', () => {
		cambiarSigilo(jugador, true);
		const goblin = actorEn('goblin', 10, 4);
		expect(describir(10, 4)[0]).toBe('Goblin (unaware)');

		actualizarSospecha(goblin);

		expect(describir(10, 4)[0]).toBe('Goblin (noticing you)');
		expect(marcasDeSospecha(jugador)).toEqual([{ posicion: local(10, 4), simbolo: '?' }]);
	});

	const TRAICION = 'Unaware of you: a sneak attack ignores their dodging and, in melee, hits twice as hard.';

	function tooltipEn(x: number, y: number): string[] {
		registrarMovimientoDelPuntero();
		sincronizarTooltip({ tile: tile(x, y), punto: { x: 0, y: 0, ancho: 100, alto: 100 } });
		return useStore.getState().tooltip.descripcion;
	}

	test('el tooltip de un enemigo desprevenido explica el golpe a traición', () => {
		const goblin = quietoEn('goblin', 7, 4);
		expect(tooltipEn(7, 4)).toContain(TRAICION);

		conSospecha(goblin, 100);
		expect(tooltipEn(7, 4)).not.toContain(TRAICION);
		expect(tooltipEn(4, 4)).not.toContain(TRAICION);
	});

});

describe('el golpe a traición en el menú (SIGI-5)', () => {

	test('un goblin desprevenido al lado | Sneak attack the goblin, la acción por defecto', () => {
		const goblin = quietoEn('goblin', 5, 4);
		expect(accionPorDefecto(accionesPosibles(jugador, tile(5, 4)))).toMatchObject({ id: 'atacar', texto: 'Sneak attack the goblin' });

		conSospecha(goblin, 100);
		expect(accionPorDefecto(accionesPosibles(jugador, tile(5, 4)))).toMatchObject({ id: 'atacar', texto: 'Attack the goblin' });
	});

	test('el disparo muestra la chance con la esquiva en 0', () => {
		const arco = EntidadFactory.crearItem('short_bow');
		agregarAlInventario(jugador, arco);
		agregarAlInventario(jugador, EntidadFactory.crearItem('arrow', 5));
		ponerEquipo(jugador, arco);
		const goblin = quietoEn('goblin', 9, 4);
		const textoDelDisparo = (): string => accionesPosibles(jugador, tile(9, 4)).find(({ id }) => id === 'disparar').texto;
		const desprevenido = textoDelDisparo();

		conSospecha(goblin, 100);

		const numero = (texto: string): number => Number(/(\d+)%/.exec(texto)[1]);
		expect(numero(desprevenido)).toBeGreaterThan(numero(textoDelDisparo()));
		expect(chanceDeAcertar(jugador, goblin, 5, true)).toBeGreaterThan(chanceDeAcertar(jugador, goblin, 5, false));
	});

});

describe('la consola (SIGI-6)', () => {

	test('lo descubren | The goblin notices you!', () => {
		descubrir(quietoEn('goblin', 7, 4), jugador);

		expect(mensajes()).toEqual(['The goblin notices you!']);
	});

	test('pasa a sospechar | The goblin looks around suspiciously.', () => {
		const goblin = conSospecha(quietoEn('goblin', 7, 4), 40);

		oirAlJugador(goblin, jugador, local(4, 4));

		expect(sospechaDe(goblin)).toBe(70);
		expect(mensajes()).toEqual(['The goblin looks around suspiciously.']);
	});

	test('lo que el jugador no ve no se avisa', () => {
		const goblin = conSospecha(quietoEn('goblin', 20, 4), 40);

		oirAlJugador(goblin, jugador, local(4, 4));
		descubrir(goblin, jugador);

		expect(mensajes()).toEqual([]);
	});

	test('un golpe a traición | You sneak attack the goblin: N damage.', () => {
		const goblin = quietoEn('goblin', 5, 4);
		goblin.statsComp.salud.actual = 1000;

		Acciones.atacar(jugador, tile(5, 4), dadosFijos());

		expect(mensajes()[0]).toMatch(/^You sneak attack the goblin in the [a-z ]+: \d+ damage\./);
		expect(mensajes()).toContain('The goblin notices you!');
	});

	test('el mismo golpe a un goblin que lo descubrió | el mensaje de siempre', () => {
		const goblin = conSospecha(quietoEn('goblin', 5, 4), 100);
		goblin.statsComp.salud.actual = 1000;

		Acciones.atacar(jugador, tile(5, 4), dadosFijos());

		expect(mensajes()[0]).toMatch(/You hit the goblin/);
	});

});

import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import Acciones from '../../src/entidades/acciones/Acciones';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { ESTE } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { avisarDeLasNasas } from '../../src/mapa/pesca/nasas';
import { sacarPez } from '../../src/mapa/pesca/pesca';
import { ChunkPos } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { Opciones } from '../../src/utils/opciones/Opciones';
import { reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { moverse } from '../../src/vistas/gamescreen/controllers/accionesDelJugador';
import { elegirDelMenu, opcionesDelMenu, tilesParaInteractuar } from '../../src/vistas/gamescreen/controllers/menuContextual';
import { accionesDelLugar } from '../../src/vistas/gamescreen/controllers/menuDeAcciones';
import { Consejos, escucharConsejos } from '../../src/vistas/gamescreen/utils/consejos';
import { describirActividad } from '../../src/vistas/gamescreen/utils/describirActividad';
import { monturaParaElSidebar } from '../../src/vistas/gamescreen/utils/describirMontura';
import { describirParaElJugador } from '../../src/vistas/gamescreen/utils/describirTile';
import { entradaDeLaEnciclopedia } from '../../src/vistas/gamescreen/utils/entradaDeLaEnciclopedia';
import { escucharPesca } from '../../src/vistas/gamescreen/utils/mensajesDePesca';
import { conTodoIluminado } from '../luzDePrueba';
import { chunkCon, HORA, irA, jugadorEn, pintarLago, reiniciar, tileDe } from './aguaDePrueba';

conTodoIluminado();

/** La pesca y la balsa en la interfaz (spec `specs/archivo/67-pesca-y-botes.md`, punto 5). El jugador, en la orilla. */

let lago: ChunkPos;
let jugador: Actor;
let agua: Tile;
let soltar: (() => void)[];

beforeEach(() => {
	localStorage.clear();
	Opciones.cargar();
	reiniciarTeclado();
	reiniciar();
	Consejos.reiniciar();
	lago = chunkCon('lake');
	pintarLago(lago);
	irA('verano');
	EventManager.reiniciar();
	jugador = jugadorEn(tileDe(lago, 4, 12));
	EventManager.agregar(jugador);
	agua = tileDe(lago, 5, 12);
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [] });
	calcularFOV(jugador);
	soltar = [escucharPesca()];
});

afterEach(() => {
	soltar.forEach((dejar) => dejar());
	usarTiempo(null);
	jest.restoreAllMocks();
});

function darle(id: string, cantidad = 1): void {
	agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function mensajes(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

describe('mirar el agua (PEI-4)', () => {

	const peces = (): string | undefined => describirParaElJugador(agua.posicion, jugador).find((linea) => linea.startsWith('Fish:'));

	test('sin caña ni la skill | no dice nada de los peces', () => {
		expect(peces()).toBeUndefined();
	});

	test('con una caña | baja de plenty a none al pescarlos todos', () => {
		darle('fishing_rod');
		const dichos: string[] = [];
		do {
			dichos.push(peces());
		} while (sacarPez(lago));
		dichos.push(peces());

		expect([...new Set(dichos)]).toEqual(['Fish: plenty.', 'Fish: some.', 'Fish: few.', 'Fish: none.']);
	});

});

describe('pescar (PEI-3)', () => {

	test('el menú del agua | ofrece pescar con la chance y abre la ventana de las horas', () => {
		darle('fishing_rod');
		const opcion = opcionesDelMenu(agua.posicion).find(({ id }) => id === 'pescar');
		expect(opcion.texto).toMatch(/^Fish here \(about 1 in \d+ every 10 minutes\)$/);
		expect(tilesParaInteractuar(jugador)).toContain(agua);

		act(() => elegirDelMenu(agua.posicion, 'pescar'));
		expect(useStore.getState().ventana).toEqual({ tipo: 'pescar', posicion: agua.posicion });
	});

	test('sin caña | el menú dice por qué, e interactuar no cuenta el agua', () => {
		expect(opcionesDelMenu(agua.posicion).find(({ id }) => id === 'pescar').motivo).toBe('You need a fishing rod.');
		expect(tilesParaInteractuar(jugador)).not.toContain(agua);
	});

	test('el menú de acciones | pescar sale una sola vez, aunque haya agua en varios lados', () => {
		darle('fishing_rod');
		expect(accionesDelLugar(jugador).filter(({ texto }) => texto.startsWith('Fish here'))).toHaveLength(1);
	});

	test('la ventana | muestra los peces y la carnada; la letra elige las horas y empieza', () => {
		darle('fishing_rod');
		darle('worm', 5);
		// Los turnos son de quien está en la cola: primero, el del jugador.
		EventManager.avanzar();
		useStore.setState({ ventana: { tipo: 'pescar', posicion: { ...agua.posicion } } });
		render(<CapaDeVentanas />);
		expect(screen.getByText(/^Fish: plenty\. A bite: about 1 in \d+/)).toBeTruthy();
		expect(screen.getByText('Bait: 5 worms.')).toBeTruthy();
		expect(screen.getByText('Fish for 1 hour')).toBeTruthy();

		act(() => {
			fireEvent.keyDown(window, { key: 'c' });
		});
		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.actividad).toMatchObject({ id: 'pescar', duracion: 4 * HORA });
		expect(mensajes()).toContain('You fish for 4 hours.');
	});

	test('la actividad | dice cuántas piezas van', () => {
		darle('fishing_rod');
		Actividades.empezar(jugador, 'pescar', { duracion: 4 * HORA, origen: agua.posicion });
		expect(describirActividad(jugador).detalle).toMatch(/, no fish so far$/);
		jugador.actividad.pesca.piezas = 2;
		expect(describirActividad(jugador).detalle).toMatch(/, 2 fish so far$/);
	});

});

describe('la consola y los consejos (PEI-5)', () => {

	test('una pieza | con su nombre, y si no se puede cargar', () => {
		Eventos.emitir('pescar', { actor: jugador, tile: agua, pez: EntidadFactory.crearItem('trout' as IdEntidad), enElSuelo: false });
		Eventos.emitir('pescar', { actor: jugador, tile: agua, pez: EntidadFactory.crearItem('eel' as IdEntidad), enElSuelo: true });
		expect(mensajes()).toContain('You catch a trout.');
		expect(mensajes()).toContain('You catch an eel. You can\'t carry it: it\'s on the ground.');
	});

	test('una nasa con peces | cuántos tiene', () => {
		agua.feature = Definiciones.obtener('fish_trap');
		agua.agregarItem(EntidadFactory.crearItem('trout' as IdEntidad));
		agua.agregarItem(EntidadFactory.crearItem('eel' as IdEntidad));
		avisarDeLasNasas(jugador);
		expect(mensajes()).toEqual(['The fish trap holds 2 fish.']);
	});

	test('la balsa | subir y bajar, desde el menú, y el sidebar dice qué lleva', () => {
		agua.feature = Definiciones.obtener('raft');
		calcularFOV(jugador);
		expect(opcionesDelMenu(agua.posicion).map(({ texto }) => texto)).toContain('Board the raft');
		Acciones.embarcar(jugador, agua);
		calcularFOV(jugador);
		expect(mensajes()).toContain('You board the raft.');
		expect(monturaParaElSidebar(jugador)).toMatch(/^On the raft: 0\/80 kg/);

		const orilla = tileDe(lago, 4, 12);
		expect(opcionesDelMenu(orilla.posicion).map(({ texto }) => texto)).toContain('Step off the raft');
		Acciones.desembarcar(jugador, orilla);
		expect(mensajes()).toContain('You step off the raft.');
		expect(Mapa.obtenerTile(jugador.posicion)).toBe(orilla);
	});

	test('ir hacia la balsa en agua profunda | sube sin preguntar por el peligro', () => {
		agua.terreno = Definiciones.obtener('deep_water');
		calcularFOV(jugador);
		EventManager.avanzar();
		moverse(ESTE);
		expect(useStore.getState().ventana).toMatchObject({ tipo: 'entrarAlFuego' });

		useStore.setState({ ventana: null });
		agua.feature = Definiciones.obtener('raft');
		moverse(ESTE);
		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.navegando).toEqual(agua.posicion);
		// A bordo, lo profundo no se pregunta; hacia la orilla, baja.
		EventManager.avanzar();
		moverse(ESTE);
		expect(useStore.getState().ventana).toBeNull();
		expect(jugador.navegando).toEqual(tileDe(lago, 6, 12).posicion);
	});

	test('el primer invierno con una caña encima | el consejo del hoyo', () => {
		soltar.push(escucharConsejos());
		darle('fishing_rod');
		Consejos.alEmpezarElTurno(jugador);
		expect([...Consejos.enLaFila(), ...mensajes()].join()).not.toMatch(/pescar|frozen/);

		irA('invierno');
		for (let i = 0; i < 5; i++) Consejos.alEmpezarElTurno(jugador);
		expect(mensajes()).toContain('Tip: The lakes are frozen, but the fish are still there. Dig a hole in the ice to reach them.');
	});

});

describe('la enciclopedia (PEI-4)', () => {

	const lineas = (id: string): string => entradaDeLaEnciclopedia('items', id, jugador).lineas.join('\n');

	test('cada pez | dónde y cuándo se pesca', () => {
		expect(lineas('trout')).toMatch(/Caught in: .*lake.* \(by day/);
		expect(lineas('pike')).toMatch(/Caught in: lake \(in deep water, in autumn and winter\)\./);
		expect(lineas('eel')).toMatch(/Caught in: .*swamp.* \(by night, in spring, summer and autumn\)\./);
	});

	test('la carnada | cuánto suma y para quién', () => {
		expect(lineas('worm')).toContain('Bait: +10% to the chance of a bite.');
		expect(lineas('chunk_of_raw_fish')).toContain('Bait: +15% to the chance of a bite, only for pike.');
	});

});

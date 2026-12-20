import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import type Item from '../../src/entidades/Item';
import { RegistroDeNecesidades } from '../../src/entidades/necesidades/RegistroDeNecesidades';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { CLAVE_OPCIONES, Opciones } from '../../src/utils/opciones/Opciones';
import { comenzarNuevaPartida, cargarPartida } from '../../src/utils/partida/nuevaPartida';
import { capturarPartida } from '../../src/utils/partida/guardado';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { seccionesDeLaAyuda } from '../../src/vistas/gamescreen/controllers/ayuda';
import { IDS_COMANDOS, TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { COLORES_CONSOLA } from '../../src/vistas/gamescreen/utils/MensajeConsola';
import { CONSEJOS, Consejos, comandosDelTexto, escucharConsejos } from '../../src/vistas/gamescreen/utils/consejos';
import { IDS_CONSEJOS } from '../../src/vistas/gamescreen/utils/idsDeConsejos';
import { conTodoIluminado } from '../luzDePrueba';

/** Los consejos de primera vez (spec `specs/archivo/25-ayuda-en-el-juego.md`, sección 4). */

conTodoIluminado();

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Actor;
let soltar: () => void;

function actorEn(id: string, x: number, y: number): Actor {
	const actor = EntidadFactory.crearEntidad(id as IdEntidad);
	tile(x, y).actor = actor;
	return actor;
}

/** Los textos de la consola, del más viejo al más nuevo. */
function consola(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.texto()).reverse();
}

function consejosEnLaConsola(): string[] {
	return consola().filter((texto) => texto.startsWith('Tip:'));
}

/** Lo que hace el game loop al empezar el turno del jugador. */
function empiezaElTurno(): void {
	Consejos.alEmpezarElTurno(jugador);
}

function recoger(actor: Actor, id: string): Item {
	const item = EntidadFactory.crearItem(id as IdEntidad);
	Eventos.emitir('recoger', { actor, item, cantidad: 1, tile: tile(1, 1) });
	return item;
}

/** La necesidad del actor empeoró a su primer umbral. */
function empeorar(actor: Actor, necesidad: string): void {
	const datos = RegistroDeNecesidades.obtener(necesidad);
	Eventos.emitir('necesidad', { actor, necesidad: datos, umbral: datos.umbrales[0], empeoro: true });
}

beforeEach(() => {
	RNG.setSemilla('consejos');
	localStorage.clear();
	Opciones.cargar();
	Mapa.reiniciar();
	for (let x = 0; x <= 12; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = actorEn('player', 1, 1);
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mirada: null, ventana: null, mensajesConsola: [], partidaTerminada: false });
	calcularFOV(jugador);
	Consejos.reiniciar();
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	soltar = escucharConsejos();
});

afterEach(() => {
	soltar();
});

afterAll(() => {
	localStorage.clear();
	Opciones.cargar();
});

describe('el registro (CONS-1, CONS-2)', () => {

	test('los consejos | en el orden de IDS_CONSEJOS, uno por id', () => {
		expect(CONSEJOS.map((consejo) => consejo.id)).toEqual([...IDS_CONSEJOS]);
	});

	test('cada {comando} de los textos | es un id de IDS_COMANDOS', () => {
		const desconocidos = CONSEJOS.flatMap((consejo) => comandosDelTexto(consejo.texto)
			.filter((id) => !(IDS_COMANDOS as readonly string[]).includes(id))
			.map((id) => `${ consejo.id }: ${ id }`));

		expect(desconocidos).toEqual([]);
	});

	test('todos | empiezan con Tip:', () => {
		CONSEJOS.forEach((consejo) => expect(consejo.texto).toMatch(/^Tip: /));
	});

});

describe('primer_item', () => {

	test('recoger el primer item | publica el consejo al empezar el turno, con su color; recoger otro, nada', () => {
		recoger(jugador, 'branch');
		expect(consejosEnLaConsola()).toEqual([]);

		empiezaElTurno();

		expect(consejosEnLaConsola()).toEqual(['Tip: your things are in the inventory (i). Select one to see what it does.']);
		expect(useStore.getState().mensajesConsola[0].getMensaje()[0].estilos.color).toBe(COLORES_CONSOLA.consejo);

		recoger(jugador, 'stone');
		empiezaElTurno();
		expect(consejosEnLaConsola()).toHaveLength(1);
	});

	test('en otra partida | no se repite: se guardó en las opciones', () => {
		recoger(jugador, 'branch');
		empiezaElTurno();
		expect(JSON.parse(localStorage.getItem(CLAVE_OPCIONES)).consejos.vistos).toContain('primer_item');

		// Otra partida (el juego se volvió a abrir: las opciones se cargan de lo guardado).
		Opciones.cargar();
		useStore.setState({ mensajesConsola: [] });
		Consejos.reiniciar();
		recoger(jugador, 'branch');
		empiezaElTurno();

		expect(consejosEnLaConsola()).toEqual([]);
	});

	test('con la tecla del inventario reasignada a I | el consejo dice (I)', () => {
		usarTeclas({ ...TECLAS_POR_DEFECTO, inventario: ['I'], interactuar: [] });

		recoger(jugador, 'branch');
		empiezaElTurno();

		expect(consejosEnLaConsola()[0]).toContain('inventory (I)');
	});

	test('un NPC que recoge | no dispara nada', () => {
		Opciones.marcarConsejoVisto('enemigo');
		recoger(actorEn('goblin', 5, 1), 'branch');
		empiezaElTurno();

		expect(consejosEnLaConsola()).toEqual([]);
		expect(Opciones.vioElConsejo('primer_item')).toBe(false);
	});

	test('un pergamino | dispara también el de los pergaminos, en el turno siguiente', () => {
		recoger(jugador, 'scroll_of_light');

		empiezaElTurno();
		empiezaElTurno();

		expect(consejosEnLaConsola()).toEqual([
			expect.stringContaining('inventory'),
			expect.stringContaining('read a scroll'),
		]);
	});

});

describe('la fila (CONS-3)', () => {

	test('hambre y herida en el mismo turno | uno sale en ese turno y el otro en el siguiente', () => {
		empeorar(jugador, 'hunger');
		Efectos.aplicar(jugador, 'bleeding');

		empiezaElTurno();
		expect(consejosEnLaConsola()).toEqual([expect.stringContaining('hungry')]);

		empiezaElTurno();
		expect(consejosEnLaConsola()).toEqual([expect.stringContaining('hungry'), expect.stringContaining('wounded')]);
	});

	test('las teclas | las de los comandos en uso', () => {
		empeorar(jugador, 'hunger');
		empiezaElTurno();

		expect(consejosEnLaConsola()[0]).toBe('Tip: you\'re getting hungry. Eat with E; berries grow on bushes (G), and meat can be roasted at a campfire.');
	});

	test('un NPC con hambre | no dispara hambre', () => {
		Opciones.marcarConsejoVisto('aldeano');
		empeorar(actorEn('villager', 5, 1), 'hunger');
		empiezaElTurno();

		expect(consejosEnLaConsola()).toEqual([]);
	});

	test('una necesidad que mejora | no dispara nada', () => {
		const datos = RegistroDeNecesidades.obtener('thirst');
		Eventos.emitir('necesidad', { actor: jugador, necesidad: datos, umbral: null, empeoro: false });
		empiezaElTurno();

		expect(consejosEnLaConsola()).toEqual([]);
	});

	test('el game loop | solo publica cuando empieza otro turno del jugador', () => {
		const turno = jest.spyOn(EventManager, 'turnoDelJugador').mockReturnValue(3);
		const leToca = jest.spyOn(EventManager, 'esTurnoDelJugador').mockReturnValue(true);
		empeorar(jugador, 'hunger');
		empeorar(jugador, 'thirst');

		Consejos.revisar(jugador);
		Consejos.revisar(jugador);
		expect(consejosEnLaConsola()).toHaveLength(1);

		turno.mockReturnValue(4);
		Consejos.revisar(jugador);
		expect(consejosEnLaConsola()).toHaveLength(2);

		turno.mockRestore();
		leToca.mockRestore();
	});

	test('con la partida terminada | no se publica ni se marca visto', () => {
		EventManager.terminarPartida();

		recoger(jugador, 'branch');
		empiezaElTurno();

		expect(consejosEnLaConsola()).toEqual([]);
		expect(Opciones.vioElConsejo('primer_item')).toBe(false);
	});

	test('los consejos | no consumen el RNG', () => {
		const estado = RNG.obtenerEstado();
		actorEn('goblin', 5, 1);
		calcularFOV(jugador);

		recoger(jugador, 'branch');
		empiezaElTurno();
		empiezaElTurno();

		expect(RNG.obtenerEstado()).toEqual(estado);
	});

});

describe('las condiciones', () => {

	test('un enemigo a la vista | dispara enemigo; uno detrás de una pared, no', () => {
		for (let y = 0; y <= 6; y++) tile(6, y).terreno = EntidadFactory.obtenerDefinicion('dirt_wall');
		actorEn('goblin', 9, 1);
		calcularFOV(jugador);
		empiezaElTurno();
		expect(consejosEnLaConsola()).toEqual([]);

		actorEn('goblin', 4, 1);
		calcularFOV(jugador);
		empiezaElTurno();

		expect(consejosEnLaConsola()).toEqual([expect.stringContaining('hostile creatures')]);
	});

	test('un aldeano a la vista | dispara aldeano', () => {
		actorEn('villager', 4, 1);
		calcularFOV(jugador);

		empiezaElTurno();

		expect(consejosEnLaConsola()).toEqual([expect.stringContaining('villager')]);
	});

	test('la vida por debajo de un tercio | dispara vida_baja', () => {
		jugador.statsComp.salud.actual = 1;

		empiezaElTurno();

		expect(consejosEnLaConsola()).toEqual([expect.stringContaining('health is low')]);
	});

	test('en la superficie, cuando cae la noche | dispara noche; bajo tierra, no', () => {
		// La partida empieza a las 12:00.
		const momento = (hora: number): void => Tiempo.fijarTranscurrido((hora - 12) * 3600 * 1000);
		momento(14);
		empiezaElTurno();
		momento(22);
		empiezaElTurno();
		expect(consejosEnLaConsola()).toEqual([]);

		const enLaSuperficie = Mapa.obtenerTile(obtenerLocal({ x: 1, y: 1, z: 0 }));
		Mapa.obtenerTile(jugador.posicion).actor = null;
		enLaSuperficie.actor = jugador;
		momento(14);
		empiezaElTurno();
		momento(22);
		empiezaElTurno();

		expect(consejosEnLaConsola()).toEqual([expect.stringContaining('night is falling')]);
	});

});

describe('las opciones (CONS-4)', () => {

	test('con Show tips apagado | nada se publica ni se marca visto; al prenderlo, los que no se vieron pueden salir', () => {
		Opciones.cambiarConsejos(false);

		recoger(jugador, 'branch');
		empiezaElTurno();
		expect(consejosEnLaConsola()).toEqual([]);
		expect(Opciones.vioElConsejo('primer_item')).toBe(false);

		Opciones.cambiarConsejos(true);
		recoger(jugador, 'branch');
		empiezaElTurno();
		expect(consejosEnLaConsola()).toHaveLength(1);
	});

	test('Show all tips again | el próximo recoger vuelve a publicar primer_item', () => {
		recoger(jugador, 'branch');
		empiezaElTurno();

		Opciones.olvidarConsejos();
		recoger(jugador, 'stone');
		empiezaElTurno();

		expect(consejosEnLaConsola()).toEqual([expect.stringContaining('inventory'), expect.stringContaining('inventory')]);
	});

	test('lo guardado inválido en consejosVistos | se ignora con un aviso, sin descartar el resto de las opciones', () => {
		const avisos = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
		localStorage.setItem(CLAVE_OPCIONES, JSON.stringify({
			version: 1,
			teclas: { inventario: ['u'] },
			pantalla: { efectosDelTiempo: false },
			consejos: { activos: false, vistos: ['primer_item', 'no_existe', 7] },
		}));

		Opciones.cargar();

		expect(Opciones.consejosVistos()).toEqual(['primer_item']);
		expect(Opciones.consejos()).toBe(false);
		expect(Opciones.efectosDelTiempo()).toBe(false);
		expect(avisos).toHaveBeenCalledWith(expect.stringContaining('no_existe'));
		avisos.mockRestore();
		usarTeclas(TECLAS_POR_DEFECTO);
	});

	test('vistos que no son una lista | se olvidan con un aviso', () => {
		const avisos = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
		localStorage.setItem(CLAVE_OPCIONES, JSON.stringify({ version: 1, teclas: {}, consejos: { vistos: 'primer_item' } }));

		Opciones.cargar();

		expect(Opciones.consejosVistos()).toEqual([]);
		expect(Opciones.consejos()).toBe(true);
		expect(avisos).toHaveBeenCalled();
		avisos.mockRestore();
	});

	test('la ventana de opciones | apaga los consejos y los vuelve a mostrar', () => {
		recoger(jugador, 'branch');
		empiezaElTurno();
		render(
			<MemoryRouter initialEntries={ ['/game screen'] }>
				<Route path="/game screen"><CapaDeVentanas /></Route>
			</MemoryRouter>
		);
		act(() => useStore.getState().setVentana({ tipo: 'opciones' }));
		const opciones = screen.getByRole('dialog', { name: 'Options' });
		expect(within(opciones).getByRole('heading', { name: 'Tips' })).toBeInTheDocument();
		expect(opciones).toHaveTextContent('Show tips: on');

		fireEvent.click(within(opciones).getByRole('button', { name: /Turn tips off/ }));
		expect(opciones).toHaveTextContent('Show tips: off');
		expect(Opciones.consejos()).toBe(false);

		fireEvent.click(within(opciones).getByRole('button', { name: /Show all tips again/ }));
		expect(Opciones.consejosVistos()).toEqual([]);
	});

});

describe('la ayuda (CONS-5)', () => {

	function tips(): string[] | undefined {
		return seccionesDeLaAyuda().find((seccion) => seccion.titulo === 'Tips')?.lineas.map((linea) => linea.texto);
	}

	test('sin consejos vistos | no hay sección Tips', () => {
		expect(tips()).toBeUndefined();
	});

	test('con consejos vistos | la sección Tips los muestra, en el orden del registro y con las teclas en uso', () => {
		empeorar(jugador, 'hunger');
		recoger(jugador, 'branch');
		usarTeclas({ ...TECLAS_POR_DEFECTO, inventario: ['I'], interactuar: [] });

		expect(tips()).toEqual([
			'your things are in the inventory (I). Select one to see what it does.',
			expect.stringContaining('getting hungry'),
		]);
	});

});

describe('la manada (IAU-3 de `specs/archivo/51-ia-tactica.md`)', () => {

	test('al ver un lobo que acecha | una sola vez; uno que no acecha, no', () => {
		const textoDeLaManada = 'Tip: Wolves wait for the pack. Find a narrow spot before they attack together.';
		const lobo = actorEn('wolf', 6, 3);
		lobo.aiComp.estadoActual = 'combat';
		calcularFOV(jugador);
		for (let i = 0; i < 3; i++) empiezaElTurno();
		expect(consejosEnLaConsola()).not.toContain(textoDeLaManada);

		lobo.aiComp.enManada = { miembros: new Set([lobo]), acecha: true, ataca: false };
		for (let i = 0; i < 3; i++) empiezaElTurno();

		expect(consejosEnLaConsola().filter((texto) => texto === textoDeLaManada)).toHaveLength(1);
	});

});

describe('la partida (CONS-2: bienvenida)', () => {

	test('una partida nueva | da la bienvenida en el primer turno; cargarla, no', () => {
		comenzarNuevaPartida();
		jugador = useStore.getState().player as Actor;
		empiezaElTurno();
		expect(consejosEnLaConsola()).toEqual([expect.stringMatching(/^Tip: press Space to see what you can do here, or \? for every key/)]);

		Opciones.olvidarConsejos();
		const datos = JSON.parse(JSON.stringify(capturarPartida()));
		cargarPartida(datos);
		jugador = useStore.getState().player as Actor;
		empiezaElTurno();

		expect(consejosEnLaConsola().filter((texto) => texto.includes('Tip: press'))).toEqual([]);
	});

});

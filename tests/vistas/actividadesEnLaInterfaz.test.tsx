import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { CLAVE_OPCIONES, Opciones } from '../../src/utils/opciones/Opciones';
import RNG from '../../src/utils/RNG/RNG';
import { capturarTeclado, reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import PlayerViewController from '../../src/vistas/gamescreen/controllers/PlayerViewController';
import { TECLAS_POR_DEFECTO, usarTeclas } from '../../src/vistas/gamescreen/controllers/teclas';
import { escucharActividades } from '../../src/vistas/gamescreen/utils/mensajesDeActividades';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

const MINUTO = 60_000;

/** En `z = 1` todo es pared salvo lo que se excava. La habitación (0..8, 0..4) se ve entera. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

/** Un goblin quieto en el tile, fuera de la cola de turnos. */
function ponerGoblin(x: number, y: number): Entidad {
	const goblin = EntidadFactory.crearEntidad('goblin');
	EventManager.quitar(goblin);
	tile(x, y).actor = goblin;
	return goblin;
}

let jugador: Actor;
let volverAlMenu: jest.Mock;
const desuscribir: (() => void)[] = [];

/** Como `GameScreenVC`: el controlador es el dueño del teclado de abajo; el sidebar y las ventanas, en pantalla. */
function renderizar(): void {
	capturarTeclado((evento) => PlayerViewController.resolverKeyDown(evento, volverAlMenu), { alFondo: true });
	render(
		<MemoryRouter>
			<SideBarVC />
			<CapaDeVentanas />
		</MemoryRouter>
	);
}

/** Como el game loop: copia al store lo que muestra la pantalla y deja que React lo dibuje. */
function sincronizar(): void {
	act(() => sincronizarSidebar());
}

function teclear(tecla: string): void {
	act(() => {
		fireEvent.keyDown(window, { key: tecla, code: '' });
	});
}

function textosDeLaConsola(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

function panel(): HTMLElement {
	return screen.getByRole('region', { name: 'Activity' });
}

beforeEach(() => {
	RNG.setSemilla('actividades-interfaz');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('jugador');
	tile(1, 1).actor = jugador;
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({
		mirada: null, accionPendiente: null, ventana: null, mensajesConsola: [], partidaTerminada: false, actividadJugador: null,
	});
	calcularFOV(jugador);
	reiniciarTeclado();
	usarTeclas(TECLAS_POR_DEFECTO);
	volverAlMenu = jest.fn();
	desuscribir.push(escucharActividades());
});

afterEach(() => {
	desuscribir.splice(0).forEach((dejar) => dejar());
});

describe('el panel de la actividad (ACTI-1, ACTI-2)', () => {

	test('descansando 30 minutos después de 12 | el store y el panel muestran el nombre, el porcentaje y el detalle', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: 30 * MINUTO });
		jugador.actividad.transcurrido = 12 * MINUTO;
		renderizar();

		sincronizar();

		expect(useStore.getState().actividadJugador).toMatchObject({ nombre: 'Resting', enCurso: true, porcentaje: 40, detalle: '12 min of 30 min' });
		const barra = within(panel()).getByRole('progressbar');
		expect(barra.getAttribute('aria-valuenow')).toBe('40');
		expect(panel().textContent).toContain('40 %');
		expect(panel().textContent).toContain('12 min of 30 min');
		expect(within(panel()).getByRole('button', { name: /^Stop/ })).toBeTruthy();
	});

	test('descansando hasta curarse | el detalle es la vida', () => {
		const maxima = Stats.valor(jugador, 'saludMaxima');
		jugador.statsComp.salud.actual = 30;
		Actividades.empezar(jugador, 'descansar');

		sincronizar();

		expect(useStore.getState().actividadJugador).toMatchObject({ porcentaje: Math.round(3000 / maxima), detalle: `Health 30 / ${ maxima }` });
	});

	test('dos sincronizaciones sin cambios | no vuelven a escribir el store', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: 30 * MINUTO });
		sincronizar();
		const antes = useStore.getState().actividadJugador;

		sincronizar();

		expect(useStore.getState().actividadJugador).toBe(antes);
	});

	test('sin actividad | no hay panel', () => {
		renderizar();
		sincronizar();

		expect(screen.queryByRole('region', { name: 'Activity' })).toBeNull();
	});

	test('pausada por un goblin | el motivo, Retomar deshabilitado con el motivo mientras se lo ve, y Descartar quita el panel', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: 30 * MINUTO });
		Actividades.continuar(jugador);
		const goblin = ponerGoblin(6, 3);
		Actividades.continuar(jugador);
		renderizar();

		sincronizar();

		expect(panel().textContent).toContain('Rest');
		expect(panel().textContent).toContain(`Paused: you see a ${ goblin.nombreComp.nombre }.`);
		const retomar = within(panel()).getByRole('button', { name: /^Resume/ }) as HTMLButtonElement;
		expect(retomar.disabled).toBe(true);
		expect(retomar.title).toBe('There are enemies in sight.');
		expect(panel().textContent).toContain('There are enemies in sight.');

		tile(6, 3).actor = null;
		sincronizar();
		expect(retomar.disabled).toBe(false);

		fireEvent.click(within(panel()).getByRole('button', { name: /^Discard/ }));
		sincronizar();
		expect(jugador.actividad).toBeUndefined();
		expect(screen.queryByRole('region', { name: 'Activity' })).toBeNull();
	});

	test('el botón Detener | la detiene', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: 30 * MINUTO });
		renderizar();
		sincronizar();

		fireEvent.click(within(panel()).getByRole('button', { name: /^Stop/ }));

		expect(jugador.actividad.pausa).toBe('you stopped');
	});

});

describe('empezar, detener y retomar (ACTI-3 a ACTI-5)', () => {

	test('z | abre la ventana Descansar; elegir 5 minutos la cierra y el jugador descansa', () => {
		renderizar();

		teclear('z');
		const ventana = screen.getByRole('dialog', { name: 'Rest' });
		fireEvent.click(within(ventana).getByText('5 minutes'));

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(jugador.actividad).toMatchObject({ id: 'descansar', duracion: 5 * MINUTO });
		expect(Actividades.enCurso(jugador)).toBe(true);
	});

	test('con la salud llena | Hasta curarte está deshabilitado con el motivo', () => {
		renderizar();

		teclear('z');

		const ventana = screen.getByRole('dialog', { name: 'Rest' });
		expect(within(ventana).getByText('You aren\'t wounded.')).toBeTruthy();
		fireEvent.click(within(ventana).getByText('Until healed'));
		expect(jugador.actividad).toBeUndefined();
	});

	test('el menú de acciones | tiene Descansar con su tecla; con un enemigo a la vista, deshabilitado con el motivo', () => {
		renderizar();
		act(() => useStore.getState().setVentana({ tipo: 'acciones' }));
		const descansar = (): HTMLElement => screen.getByRole('option', { name: /^Rest/ });
		expect(descansar()).toHaveTextContent('(z)');
		expect(descansar()).not.toHaveAttribute('aria-disabled');
		act(() => useStore.getState().setVentana(null));

		ponerGoblin(6, 3);
		act(() => useStore.getState().setVentana({ tipo: 'acciones' }));

		expect(descansar()).toHaveAttribute('aria-disabled', 'true');
		expect(descansar()).toHaveAttribute('title', 'There are enemies in sight.');
	});

	test('Escape con una actividad en curso | la detiene, sin preguntar si abandonar', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: 5 * MINUTO });
		renderizar();

		teclear('Escape');

		expect(jugador.actividad.pausa).toBe('you stopped');
		expect(screen.queryByRole('dialog')).toBeNull();
		expect(useStore.getState().ventana).toBeNull();
	});

	test('Escape sin actividad en curso | pregunta si abandonar, como siempre', () => {
		renderizar();

		teclear('Escape');

		expect(useStore.getState().ventana).toEqual({ tipo: 'abandonar' });
	});

	test('r | retoma la pausada; sin nada que retomar, lo dice la consola', () => {
		renderizar();
		teclear('r');
		expect(textosDeLaConsola()[0]).toBe('There\'s nothing to resume.');

		Actividades.empezar(jugador, 'descansar', { duracion: 5 * MINUTO });
		Actividades.detener(jugador);
		teclear('r');

		expect(Actividades.enCurso(jugador)).toBe(true);
	});

	test('otra tecla de acción con una actividad en curso | la detiene y hace la acción', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: 5 * MINUTO });
		renderizar();

		teclear('l');

		expect(jugador.posicion).toEqual(tile(2, 1).posicion);
		expect(jugador.actividad.pausa).toBe('you stopped');
	});

});

describe('los mensajes de la consola (ACTI-6)', () => {

	test('termina | You finish resting.', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: 3_000 });
		for (let i = 0; i < 10 && jugador.actividad; i++) EventManager.avanzar({ pasosDeActividad: 1 });

		expect(textosDeLaConsola()).toEqual(['You finish resting.']);
	});

	test('la interrumpe un goblin | Dejas de descansar: ves un goblin.', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: 5 * MINUTO });
		Actividades.continuar(jugador);
		const goblin = ponerGoblin(6, 3);
		Actividades.continuar(jugador);

		expect(textosDeLaConsola()).toEqual([`You stop resting: you see a ${ goblin.nombreComp.nombre }.`]);
	});

	test('pierde vida | You stop resting: you are losing health.', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: 5 * MINUTO });
		Actividades.continuar(jugador);
		jugador.statsComp.salud.actual -= 1;
		Actividades.continuar(jugador);

		expect(textosDeLaConsola()).toEqual(['You stop resting: you are losing health.']);
	});

	test('la detiene el jugador | You stop resting.', () => {
		Actividades.empezar(jugador, 'descansar', { duracion: 5 * MINUTO });
		Actividades.detener(jugador);

		expect(textosDeLaConsola()).toEqual(['You stop resting.']);
	});

	test('la actividad de otro actor | nada', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(30, 30).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		tile(30, 30).actor = goblin;
		Actividades.empezar(goblin, 'descansar', { duracion: 5 * MINUTO });
		Actividades.detener(goblin);

		expect(textosDeLaConsola()).toEqual([]);
	});

});

describe('la velocidad en las opciones (RIT-4)', () => {

	afterEach(() => {
		localStorage.removeItem(CLAVE_OPCIONES);
		Opciones.cargar();
	});

	test('la ventana de opciones | muestra la velocidad y la cambia con los botones y con [ y ]', () => {
		renderizar();
		act(() => useStore.getState().setVentana({ tipo: 'opciones' }));
		const ventana = screen.getByRole('dialog', { name: 'Options' });
		expect(ventana.textContent).toContain('Speed of long actions: normal');

		fireEvent.click(within(ventana).getByRole('button', { name: /^Faster/ }));
		expect(Opciones.velocidadDeActividades()).toBe('rapida');
		expect(ventana.textContent).toContain('Speed of long actions: fast');
		expect((within(ventana).getByRole('button', { name: /^Faster/ }) as HTMLButtonElement).disabled).toBe(true);

		teclear('[');
		teclear('[');
		expect(Opciones.velocidadDeActividades()).toBe('lenta');
		teclear(']');
		expect(Opciones.velocidadDeActividades()).toBe('normal');
	});

});

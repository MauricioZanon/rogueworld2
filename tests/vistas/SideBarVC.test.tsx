import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Acciones from '../../src/entidades/acciones/Acciones';
import { useStore } from '../../src/store/store';
import { almacenEnMemoria, usarAlmacen } from '../../src/utils/partida/almacen';
import { Partida } from '../../src/utils/partida/Partida';
import RNG from '../../src/utils/RNG/RNG';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';

function renderizar(): void {
	render(
		<MemoryRouter initialEntries={ ['/game screen'] }>
			<Route path="/game screen" component={ SideBarVC } />
			<Route path="/" exact render={ () => <div>menú principal</div> } />
		</MemoryRouter>
	);
}

beforeEach(() => {
	useStore.setState({
		saludJugador: { actual: 10, max: 10, explicacion: 'Vida máxima 10: 5 × CON 2' },
		statsJugador: [],
		partidaTerminada: false,
		mensajesConsola: [],
	});
});

describe('sidebar', () => {

	test('en el modo mirar | la ayuda muestra la tecla de mirar del mapa de teclas (TECLA-5)', () => {
		renderizar();

		act(() => useStore.getState().setMirada({ posicion: { cx: 0, cy: 0, cz: 0, tx: 0, ty: 0 }, descripcion: ['Tú'] }));

		expect(screen.getByText(/x \/ Esc: salir/)).toBeInTheDocument();
		act(() => useStore.getState().setMirada(null));
	});

	test('cambia la vida en el store | la muestra sin otro cambio (B7)', () => {
		renderizar();

		act(() => useStore.getState().setSaludJugador({ actual: 4, max: 10, explicacion: 'Vida máxima 10: 5 × CON 2' }));

		expect(screen.getByText(/4 \/ 10/)).toBeInTheDocument();
	});

	test('la vida | al pasar el mouse, explica la vida máxima (EXP-3)', () => {
		renderizar();

		expect(screen.getByText(/10 \/ 10/)).toHaveAttribute('title', 'Vida máxima 10: 5 × CON 2');
	});

	test('los atributos | muestra cada uno con su valor y su explicación al pasar el mouse (EXP-3)', () => {
		renderizar();

		act(() => useStore.getState().setStatsJugador([
			{ stat: 'STR', valor: 10, base: 10, explicacion: 'Fuerza 10: base 10' },
			{ stat: 'DEX', valor: 9, base: 9, explicacion: 'Destreza 9: base 9' },
		]));

		expect(screen.getByText('STR 10')).toHaveAttribute('title', 'Fuerza 10: base 10');
		expect(screen.getByText('DEX 9')).toHaveAttribute('title', 'Destreza 9: base 9');
	});

	test('un atributo modificado | lo marca con ▲ o ▼, no solo con el color (EXP-4)', () => {
		renderizar();

		act(() => useStore.getState().setStatsJugador([
			{ stat: 'STR', valor: 12, base: 10, explicacion: 'Fuerza 12: base 10, +2 (fuerza de gigante)' },
			{ stat: 'DEX', valor: 8, base: 10, explicacion: 'Destreza 8: base 10, -2 (torpeza)' },
		]));

		expect(screen.getByText('STR 12 ▲')).toBeInTheDocument();
		expect(screen.getByText('DEX 8 ▼')).toBeInTheDocument();
	});

	test('la partida sigue | no muestra el botón para volver al menú', () => {
		renderizar();

		expect(screen.queryByText(/Volver al menú/)).not.toBeInTheDocument();
	});

	test('murió el jugador | el botón vuelve al menú (B3)', () => {
		renderizar();
		act(() => useStore.getState().setPartidaTerminada(true));

		fireEvent.click(screen.getByText(/Volver al menú/));

		expect(screen.getByText('menú principal')).toBeInTheDocument();
	});

});

describe('el modo de la partida en el sidebar (PART-6, PART-7)', () => {

	afterEach(() => {
		usarAlmacen(null);
		useStore.setState({ modoDePartida: 'normal' });
	});

	test('en el modo explorador | lo dice; en el normal, nada', () => {
		renderizar();
		expect(screen.queryByText(/Modo explorador/)).not.toBeInTheDocument();

		act(() => useStore.getState().setModoDePartida('explorador'));

		expect(screen.getByText(/Modo explorador/)).toBeInTheDocument();
	});

	test('muerto en el modo normal | dice que la partida se borró, sin cargar el último guardado', () => {
		renderizar();

		act(() => useStore.getState().setPartidaTerminada(true));

		expect(screen.getByText(/La partida guardada se borró/)).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: /Cargar el último guardado/ })).not.toBeInTheDocument();
	});

	test('muerto en el explorador | Cargar el último guardado vuelve al estado guardado', async () => {
		usarAlmacen(almacenEnMemoria());
		RNG.setSemilla('sidebar');
		await Partida.empezarNueva('explorador');
		const posicion = { ...useStore.getState().player.posicion };
		const muerto = useStore.getState().player;
		Acciones.morir(muerto);
		await Partida.alTerminar();
		renderizar();
		act(() => useStore.getState().setPartidaTerminada(true));

		fireEvent.click(screen.getByRole('button', { name: /Cargar el último guardado/ }));

		await waitFor(() => expect(useStore.getState().partidaTerminada).toBe(false));
		expect(useStore.getState().player).not.toBe(muerto);
		expect(useStore.getState().player.posicion).toEqual(posicion);
		expect(screen.queryByText(/Has muerto/)).not.toBeInTheDocument();
	});

});

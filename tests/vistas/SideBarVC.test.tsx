import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import { useStore } from '../../src/store/store';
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
	useStore.setState({ saludJugador: { actual: 10, max: 10 }, partidaTerminada: false, mensajesConsola: [] });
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

		act(() => useStore.getState().setSaludJugador({ actual: 4, max: 10 }));

		expect(screen.getByText(/4 \/ 10/)).toBeInTheDocument();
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

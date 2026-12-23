import { act, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { TITULO_DEL_PELIGRO, ZONA_BAJO_TIERRA, zonaParaElSidebar } from '../../src/vistas/gamescreen/utils/describirZona';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';

/** El bioma en la interfaz (spec `specs/archivo/29-biomas.md`, punto 6). */

function jugador(): Actor {
	return useStore.getState().player as Actor;
}

beforeEach(() => {
	RNG.setSemilla('zona');
	comenzarNuevaPartida();
});

describe('la zona del jugador (BIOI-1)', () => {

	test('en la superficie | el nombre del bioma de la zona, con mayúscula inicial, y su descripción', () => {
		expect(zonaParaElSidebar({ cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 })).toEqual({
			nombre: 'Meadow',
			descripcion: RegistroDeBiomas.obtener('meadow').descripcion,
			peligro: { texto: 'Danger: low', titulo: TITULO_DEL_PELIGRO },
		});
	});

	test('bajo tierra | Underground', () => {
		expect(zonaParaElSidebar({ cx: 0, cy: 0, cz: 1, tx: 12, ty: 12 })).toEqual({
			...ZONA_BAJO_TIERRA,
			peligro: { texto: 'Danger: low', titulo: TITULO_DEL_PELIGRO },
		});
		expect(ZONA_BAJO_TIERRA.nombre).toBe('Underground');
	});

	test('sin posición | nada', () => {
		expect(zonaParaElSidebar(undefined)).toBeNull();
	});

	test('el sidebar | dice dónde está el jugador, con la descripción al pasar el mouse, y cambia al bajar', () => {
		act(() => sincronizarSidebar());
		render(<MemoryRouter><SideBarVC /></MemoryRouter>);

		expect(screen.getByText('Meadow')).toHaveAttribute('title', RegistroDeBiomas.obtener('meadow').descripcion);

		const abajo = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 12, ty: 12 });
		abajo.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		act(() => {
			Mapa.obtenerTile(jugador().posicion).actor = null;
			abajo.actor = jugador();
			sincronizarSidebar();
		});

		expect(screen.getByText('Underground')).toBeInTheDocument();
		expect(screen.queryByText('Meadow')).toBeNull();
	});

	test('sin cambiar de zona | no vuelve a escribir el store', () => {
		sincronizarSidebar();
		const antes = useStore.getState().zonaJugador;

		sincronizarSidebar();

		expect(useStore.getState().zonaJugador).toBe(antes);
	});

});

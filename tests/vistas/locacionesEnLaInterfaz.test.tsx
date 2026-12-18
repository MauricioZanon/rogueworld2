import { act, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { locacionDeLaRegion, usarVariantes } from '../../src/mapa/locaciones/locaciones';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';
import Mapa from '../../src/mapa/Mapa';
import { PosicionLocal } from '../../src/mapa/Posicion';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { zonaParaElSidebar } from '../../src/vistas/gamescreen/utils/describirZona';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';

/** Las locaciones en la interfaz (spec `specs/archivo/30-locaciones-procedurales.md`, punto 6; las variantes, punto 7 de `specs/archivo/47-variantes-de-locaciones.md`). */

/** Al lado del centro de la cueva del inicio (su entrada está en el tile libre más cercano), en la superficie o abajo. */
const JUNTO_A_LA_CUEVA: PosicionLocal = { cx: 0, cy: -4, cz: 0, tx: 1, ty: 1 };
const EN_LA_CUEVA: PosicionLocal = { ...JUNTO_A_LA_CUEVA, cz: 1 };

function jugador(): Actor {
	return useStore.getState().player as Actor;
}

/** Lleva al jugador a un tile libre cerca de `posicion` (en su nivel). */
function llevarAlJugador(posicion: PosicionLocal): void {
	const destino = Mapa.buscarTileLibreCercano(posicion, undefined, (tile) => tile.estaLibre());
	if (!destino) throw new Error('No hay un tile libre cerca');
	Mapa.obtenerTile(jugador().posicion).actor = null;
	destino.actor = jugador();
}

beforeEach(() => {
	usarVariantes({ cave: 'flooded_cave' });
	RNG.setSemilla('locaciones en la interfaz');
	comenzarNuevaPartida();
});

afterEach(() => usarVariantes(null));

describe('la locación en la zona del jugador (LOCI-2)', () => {

	test('al lado de la entrada de la cueva | el nombre de la locación con mayúscula inicial y su descripción', () => {
		expect(zonaParaElSidebar(JUNTO_A_LA_CUEVA)?.lugar).toEqual({
			nombre: 'Cave',
			descripcion: RegistroDeLocaciones.obtener('cave').descripcion,
		});
	});

	test('abajo, en la cueva | también, debajo de Underground', () => {
		const zona = zonaParaElSidebar(EN_LA_CUEVA);

		expect(zona?.nombre).toBe('Underground');
		expect(zona?.lugar?.nombre).toBe('Cave');
	});

	test('una variante | Cave hasta que el jugador baja; abajo, y al volver a subir, su nombre y su descripción', () => {
		const { nombre, descripcion } = locacionDeLaRegion({ rx: 0, ry: -1 }).variante;
		const lugar = (): unknown => {
			EventManager.actualizarCercania();
			sincronizarSidebar();
			return useStore.getState().zonaJugador?.lugar;
		};
		expect(nombre).toBe('flooded cave');

		llevarAlJugador(JUNTO_A_LA_CUEVA);
		expect(lugar()).toMatchObject({ nombre: 'Cave' });

		llevarAlJugador(EN_LA_CUEVA);
		expect(lugar()).toEqual({ nombre: 'Flooded cave', descripcion });

		llevarAlJugador(JUNTO_A_LA_CUEVA);
		expect(lugar()).toEqual({ nombre: 'Flooded cave', descripcion });
	});

	test('en el claro del inicio | ninguna locación', () => {
		expect(zonaParaElSidebar({ cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 })?.lugar).toBeUndefined();
	});

	test('el sidebar | muestra la locación con la descripción al pasar el mouse, y la quita al salir', () => {
		act(() => sincronizarSidebar());
		render(<MemoryRouter><SideBarVC /></MemoryRouter>);
		expect(screen.queryByText('Cave')).toBeNull();

		act(() => {
			llevarAlJugador(JUNTO_A_LA_CUEVA);
			sincronizarSidebar();
		});
		expect(screen.getByText('Cave')).toHaveAttribute('title', RegistroDeLocaciones.obtener('cave').descripcion);

		act(() => {
			llevarAlJugador({ cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 });
			sincronizarSidebar();
		});
		expect(screen.queryByText('Cave')).toBeNull();
	});

	test('sin cambiar de locación | no vuelve a escribir el store', () => {
		llevarAlJugador(JUNTO_A_LA_CUEVA);
		sincronizarSidebar();
		const antes = useStore.getState().zonaJugador;

		sincronizarSidebar();

		expect(antes?.lugar?.nombre).toBe('Cave');
		expect(useStore.getState().zonaJugador).toBe(antes);
	});

});

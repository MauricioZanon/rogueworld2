import '@testing-library/jest-dom';
import { act, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { poblar } from '../../src/mapa/fauna/Fauna';
import { RegistroDeFauna } from '../../src/mapa/registroDeFauna';
import { useStore } from '../../src/store/store';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import VentanaMapa from '../../src/vistas/gamescreen/components/VentanaMapa';
import VentanaPersonaje from '../../src/vistas/gamescreen/components/VentanaPersonaje';
import { conocimientoDelMapa, describirChunk } from '../../src/vistas/gamescreen/controllers/controlMapa';
import { lineasDeSupervivencia } from '../../src/vistas/gamescreen/utils/describirPersonaje';
import { TITULO_DEL_PELIGRO, zonaParaElSidebar } from '../../src/vistas/gamescreen/utils/describirZona';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';

/** La amenaza creciente en la interfaz (spec `specs/archivo/58-amenaza-creciente.md`, punto 4). */

const DIA = 24 * 3_600_000;

beforeEach(() => {
	RNG.setSemilla('amenaza');
	comenzarNuevaPartida();
});

afterAll(() => Tiempo.reiniciar());

describe('la pantalla del personaje (AMI-1)', () => {

	test('los días sobrevividos y cuánto subió el peligro de lo que falta explorar', () => {
		Tiempo.avanzar(34 * DIA);
		render(<VentanaPersonaje />);

		const ventana = screen.getByRole('dialog');
		expect(within(ventana).getByText('Day 34 of your survival')).toBeInTheDocument();
		expect(within(ventana).getByText('Unexplored lands grow more dangerous with time: +1 danger.')).toBeInTheDocument();
	});

	test.each([[0, 0], [29, 0], [60, 2], [500, 3]])('el día %i | +%i', (dias, extra) => {
		expect(lineasDeSupervivencia(dias * DIA)).toEqual([`Day ${ dias } of your survival`, `Unexplored lands grow more dangerous with time: +${ extra } danger.`]);
	});

});

describe('el peligro es el de cuando se generó el lugar (AMI-2)', () => {

	/** A la misma distancia (12 chunks: nivel 3), uno explorado el día 0 y uno sin explorar. */
	const explorado = { cx: 12, cy: 0, cz: 0 };
	const inexplorado = { cx: -12, cy: 0, cz: 0 };

	const enElSidebar = (chunk: { cx: number, cy: number, cz: number }): string => zonaParaElSidebar({ ...chunk, tx: 12, ty: 12 }).peligro.texto;

	function enElMapa({ cx, cy }: { cx: number, cy: number }): string {
		const jugador = useStore.getState().player;
		return describirChunk(jugador, conocimientoDelMapa(jugador), { cx, cy }).find((linea) => linea.startsWith('Danger: '));
	}

	test('el día 100 | el del explorado no cambió, y el del que falta explorar subió', () => {
		poblar([explorado]);
		expect([explorado, inexplorado].map(enElSidebar)).toEqual(['Danger: moderate', 'Danger: moderate']);

		Tiempo.avanzar(100 * DIA);

		expect(RegistroDeFauna.estaPoblado(inexplorado)).toBe(false);
		expect([explorado, inexplorado].map(enElSidebar)).toEqual(['Danger: moderate', 'Danger: high']);
		expect([explorado, inexplorado].map(enElMapa)).toEqual(['Danger: moderate', 'Danger: high']);
	});

	test('bajo tierra | vale la fecha de la superficie que tiene encima', () => {
		poblar([explorado]);
		Tiempo.avanzar(100 * DIA);

		expect(enElSidebar({ ...explorado, cz: 1 })).toBe('Danger: moderate');
		expect(enElSidebar({ ...inexplorado, cz: 1 })).toBe('Danger: high');
	});

	test('el title | dice que lo que no se exploró se vuelve más peligroso, en el sidebar y en el mapa', () => {
		expect(TITULO_DEL_PELIGRO).toContain('What you haven\'t explored yet grows more dangerous with time.');
		act(() => sincronizarSidebar());
		render(<MemoryRouter><SideBarVC /><VentanaMapa /></MemoryRouter>);

		const lineas = screen.getAllByText('Danger: low');
		expect(lineas).toHaveLength(2);
		lineas.forEach((linea) => expect(linea).toHaveAttribute('title', TITULO_DEL_PELIGRO));
	});

});

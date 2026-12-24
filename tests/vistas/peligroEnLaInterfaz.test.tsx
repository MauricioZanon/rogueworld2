import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import { rumorPara } from '../../src/entidades/rumores';
import { Locacion, locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import { peligroDelNivel } from '../../src/mapa/nivelDelMundo';
import { obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import { useStore } from '../../src/store/store';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import SideBarVC from '../../src/vistas/gamescreen/components/SideBarVC';
import { conocimientoDelMapa, describirChunk } from '../../src/vistas/gamescreen/controllers/controlMapa';
import { TITULO_DEL_PELIGRO, zonaParaElSidebar } from '../../src/vistas/gamescreen/utils/describirZona';
import { sincronizarSidebar } from '../../src/vistas/gamescreen/utils/sincronizarSidebar';

/** El peligro en la interfaz (spec `specs/archivo/57-niveles-del-mundo.md`, punto 6). */

beforeEach(() => {
	RNG.setSemilla('peligro');
	comenzarNuevaPartida();
});

describe('el sidebar (NVU-1)', () => {

	test('al empezar | Danger: low, con el por qué al pasar el mouse', () => {
		act(() => sincronizarSidebar());
		render(<MemoryRouter><SideBarVC /></MemoryRouter>);

		expect(screen.getByText('Danger: low')).toHaveAttribute('title', TITULO_DEL_PELIGRO);
		expect(TITULO_DEL_PELIGRO).toBe('Lands farther from where you started, and deeper underground, are more dangerous. What you haven\'t explored yet grows more dangerous with time.');
	});

	test.each([[12, 0, 'moderate'], [30, 0, 'high'], [42, 0, 'deadly'], [0, 3, 'moderate']])('a %i chunks, en el subsuelo %i | %s', (cx, cz, peligro) => {
		expect(zonaParaElSidebar({ cx, cy: 0, cz, tx: 12, ty: 12 }).peligro.texto).toBe(`Danger: ${ peligro }`);
	});

});

describe('el mapa y los rumores (NVU-2)', () => {

	test('el cursor del mapa | dice el peligro del chunk, también sin explorar', () => {
		const jugador = useStore.getState().player;
		const conocimiento = conocimientoDelMapa(jugador);

		expect(describirChunk(jugador, conocimiento, { cx: 0, cy: 0 })).toContain('Danger: low');
		expect(describirChunk(jugador, conocimiento, { cx: 30, cy: 0 })).toEqual(expect.arrayContaining(['Unexplored', 'Danger: high']));
	});

	test('un rumor | dice qué tan peligrosa es la locación, si tiene enemigos', () => {
		const DICHOS = {
			low: ', and that it\'s not very dangerous.', moderate: ', and that it\'s dangerous.', high: ', and that it\'s very dangerous.', deadly: ', and that nobody comes back from it.',
		};
		const vistos = new Set<string>();
		const revisar = (locacion: Locacion): void => {
			// Apenas afuera de ella: es la más cercana.
			const { x, y } = obtenerGlobal(locacion.centro);
			const npc = { idInstancia: 1, posicion: obtenerLocal({ x, y: y - (locacion.tipo.radio + 1), z: 0 }) } as unknown as Actor;
			const completo = rumorPara(npc);
			const peligro = locacion.tipo.faccion ? peligroDelNivel(locacion.nivel) : 'ninguno';
			vistos.add(peligro);
			// Algunas terminan con la pista de su barrera (LPI-1 de `specs/archivo/62-locaciones-por-nivel.md`).
			const { pista } = locacion.tipo.rumor ?? {};
			const rumor = pista ? completo.slice(0, -pista.length - 1) : completo;
			if (peligro === 'ninguno') expect(rumor).toMatch(/from here\.$/);
			else expect(rumor.endsWith(DICHOS[peligro])).toBe(true);
		};
		for (let rx = -16; rx <= 16; rx++) {
			const locacion = locacionDeLaRegion({ rx, ry: 0 });
			if (locacion) revisar(locacion);
		}

		expect([...vistos].sort()).toEqual(['deadly', 'high', 'low', 'moderate', 'ninguno']);
	});

});

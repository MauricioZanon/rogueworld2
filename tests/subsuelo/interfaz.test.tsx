import { act, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route } from 'react-router-dom';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { escalerasConocidas, estuvoEnLoProfundo, fueVisitada, locacionesConocidas, resumirMemoria } from '../../src/entidades/mapaDelMundo/conocimiento';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { DIAS_PARA_RESUMIR_MEMORIA, MemoriaDeTiles } from '../../src/entidades/vision/memoria';
import { biomaDelChunk } from '../../src/mapa/biomas/biomas';
import { locacionDeLaRegion, Locacion } from '../../src/mapa/locaciones/locaciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import { descensoDeLaRegion } from '../../src/mapa/subsuelo/descensos';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { actualizarVision } from '../../src/utils/FOV/FOV';
import { Opciones } from '../../src/utils/opciones/Opciones';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { reiniciarTeclado } from '../../src/vistas/componentes/teclado';
import CapaDeVentanas from '../../src/vistas/gamescreen/components/CapaDeVentanas';
import { intentarAqui, PREGUNTA_BAJAR_AL_PROFUNDO } from '../../src/vistas/gamescreen/controllers/accionesDelJugador';
import { celdaDelMapa, celdasDelMapa, conocimientoDelMapa, describirChunk, leyendaDelMapa, SIMBOLO_DEL_SUBSUELO } from '../../src/vistas/gamescreen/controllers/controlMapa';
import { Consejos } from '../../src/vistas/gamescreen/utils/consejos';
import { zonaParaElSidebar } from '../../src/vistas/gamescreen/utils/describirZona';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** La interfaz del subsuelo profundo (spec `specs/archivo/63-subsuelo-profundo.md`, puntos 2 y 5). */

let jugador: Actor;

/** Pone al jugador ahí, como si acabara de llegar, y mira alrededor. */
function llevarA(posicion: PosicionLocal): void {
	if (jugador.posicion) Mapa.obtenerTile(jugador.posicion).actor = null;
	Mapa.obtenerTile(posicion).actor = jugador;
	actualizarVision(jugador);
}

/** El primer chunk de ese nivel con ese bioma. */
function chunkCon(bioma: string, cz: number): { cx: number, cy: number, cz: number } {
	for (let r = 0; r < 200; r++) {
		for (const chunk of [{ cx: r, cy: 0, cz }, { cx: -r, cy: 0, cz }, { cx: 0, cy: r, cz }, { cx: 0, cy: -r, cz }]) {
			if (biomaDelChunk(chunk).id === bioma) return chunk;
		}
	}
	throw new Error(`No hay ${ bioma }`);
}

beforeEach(() => {
	RNG.setSemilla('interfaz abajo');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	reiniciarTeclado();
	Opciones.olvidarConsejos();
	Consejos.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	jugador.visionComp.memoria = new MemoriaDeTiles();
	useStore.setState({ player: jugador, ventana: null });
});

describe('el sidebar (SUU-1)', () => {

	test.each([
		['fungal_caverns', 3, 'Fungal caverns, depth 3'],
		['chasms', 5, 'Chasms, depth 5'],
		['underground_lake', 2, 'Underground lake, depth 2'],
	])('%s en el subsuelo %i | %s', (bioma, cz, nombre) => {
		const zona = zonaParaElSidebar({ ...chunkCon(bioma, cz), tx: 12, ty: 12 });

		expect(zona.nombre).toBe(nombre);
		expect(zona.descripcion.length).toBeGreaterThan(0);
	});

	test('en el subsuelo 1 | Underground, como siempre', () => {
		expect(zonaParaElSidebar({ cx: 9, cy: 9, cz: 1, tx: 12, ty: 12 }).nombre).toBe('Underground');
	});

});

describe('el mapa del mundo (SUU-2)', () => {

	test('en el subsuelo 2 | los biomas con su símbolo y su color, y la bajada que encontró', () => {
		const bajada = descensoDeLaRegion({ rx: 6, ry: 6 }, 2);
		llevarA(bajada);
		const suyo = { cx: bajada.cx, cy: bajada.cy };
		const lejos = { cx: suyo.cx + 2, cy: suyo.cy };
		// Camina hasta otro chunk: el de la bajada queda recordado.
		llevarA(Mapa.buscarTileLibreCercano({ ...bajada, cx: lejos.cx }).posicion);
		const conocimiento = conocimientoDelMapa(jugador);

		expect(celdaDelMapa(jugador, conocimiento, suyo)).toMatchObject({ simbolo: '>' });
		const conBioma = [...conocimiento.explorados.keys()].map((clave) => clave.split(',').map(Number)).map(([cx, cy]) => ({ cx, cy }))
			.find((punto) => !conocimiento.escaleras.has(`${ punto.cx },${ punto.cy }`) && (punto.cx !== jugador.posicion.cx || punto.cy !== jugador.posicion.cy)
				&& !conocimiento.locaciones.has(`${ punto.cx },${ punto.cy }`));
		if (conBioma) {
			const { mapa } = biomaDelChunk({ ...conBioma, cz: 2 });
			expect(celdaDelMapa(jugador, conocimiento, conBioma)).toMatchObject({ simbolo: mapa.simbolo, color: mapa.color });
		}
		const leyenda = leyendaDelMapa(conocimiento, celdasDelMapa(jugador, conocimiento, suyo)).map(({ simbolo, texto }) => `${ simbolo } ${ texto }`);
		expect(leyenda).toContain('> way down');
		const descripcion = describirChunk(jugador, conocimiento, suyo);
		expect(descripcion[0]).toMatch(/, depth 2$/);
		expect(descripcion).toContain('You found a way down here.');
		expect(celdaDelMapa(jugador, conocimiento, { cx: suyo.cx + 15, cy: suyo.cy })).toMatchObject({ simbolo: ' ' });
	});

	test('un chunk de cada bioma que recuerda | con lo de su bioma', () => {
		['fungal_caverns', 'underground_lake', 'chasms'].forEach((bioma) => {
			const chunk = chunkCon(bioma, 3);
			llevarA({ ...chunk, cx: chunk.cx + 60, tx: 1, ty: 1 });
			jugador.visionComp.memoria.set({ ...chunk, tx: 3, ty: 3 }, '.');
			const conocimiento = conocimientoDelMapa(jugador);
			conocimiento.locaciones.clear();
			const { mapa } = biomaDelChunk(chunk);

			expect(celdaDelMapa(jugador, conocimiento, chunk)).toMatchObject({ simbolo: mapa.simbolo, color: mapa.color });
		});
	});

	test('en el subsuelo 1 | ▒', () => {
		llevarA({ cx: 9, cy: 9, cz: 1, tx: 12, ty: 12 });
		jugador.visionComp.memoria.set({ cx: 12, cy: 9, cz: 1, tx: 3, ty: 3 }, '#');
		const conocimiento = conocimientoDelMapa(jugador);
		conocimiento.locaciones.clear();

		expect(celdaDelMapa(jugador, conocimiento, { cx: 12, cy: 9 })).toMatchObject({ simbolo: SIMBOLO_DEL_SUBSUELO });
	});

	/** Una locación del subsuelo 3, cerca del inicio. */
	function locacionDelTercero(): Locacion {
		for (let rx = 5; rx < 40; rx++) {
			const locacion = locacionDeLaRegion({ rx, ry: 5, cz: 3 });
			if (locacion) return locacion;
		}
		throw new Error('No hay');
	}

	test('una locación del subsuelo | se conoce al verla y se muestra solo en el mapa de su nivel', () => {
		const locacion = locacionDelTercero();
		expect(fueVisitada(jugador, locacion)).toBe(false);
		// Lo que hay en la superficie, en esa columna, no es verla.
		jugador.visionComp.memoria.set({ ...locacion.centro, cz: 0 }, '.');
		expect(fueVisitada(jugador, locacion)).toBe(false);
		jugador.visionComp.memoria.set(locacion.centro, '.');

		expect(locacionesConocidas(jugador).map(({ locacion: { region } }) => region)).toContainEqual(locacion.region);
		const { cx, cy } = locacion.centro;
		const enElNivel = (cz: number): boolean => {
			Mapa.obtenerTile({ cx: cx + 5, cy, cz, tx: 0, ty: 0 }).actor = jugador;
			return conocimientoDelMapa(jugador).locaciones.get(`${ cx },${ cy }`)?.locacion.tipo.id === locacion.tipo.id;
		};
		expect([0, 1, 2, 3, 4].map(enElNivel)).toEqual([false, false, false, true, false]);
	});

	test('un mes después, resumido, y después de guardar y cargar | sigue sabiendo dónde están la bajada y la locación', () => {
		const bajada = descensoDeLaRegion({ rx: 6, ry: 6 }, 3);
		const locacion = locacionDelTercero();
		jugador.visionComp.memoria.set(bajada, '>');
		jugador.visionComp.memoria.set(locacion.centro, '.');
		llevarA({ cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 });
		Tiempo.avanzar(DIAS_PARA_RESUMIR_MEMORIA + 1, 'day');
		expect(resumirMemoria(jugador)).toBeGreaterThan(0);

		[jugador, deserializar(JSON.parse(JSON.stringify(serializar(jugador))))].forEach((actor) => {
			expect(actor.visionComp.memoria.recuerdaElChunk(bajada)).toBe(false);
			expect(escalerasConocidas(actor, 3).get(`${ bajada.cx },${ bajada.cy }`)).toEqual({ bajada: true });
			expect(fueVisitada(actor, locacion)).toBe(true);
			expect(estuvoEnLoProfundo(actor)).toBe(true);
		});
	});

});

describe('bajar por primera vez (SUD-3, SUU-3)', () => {

	function pregunta(): HTMLElement | null {
		return screen.queryByText(PREGUNTA_BAJAR_AL_PROFUNDO);
	}

	function renderizar(): void {
		render(
			<MemoryRouter initialEntries={ ['/game screen'] }>
				<Route path="/game screen" component={ CapaDeVentanas } />
			</MemoryRouter>
		);
	}

	/** Una escalera en `z`, con su subida abajo, y el jugador en ella, en su turno. */
	function enUnaEscalera(x: number, z: number): void {
		const posicion = obtenerLocal({ x, y: 300, z });
		[z, z + 1].forEach((cz) => {
			const tile = Mapa.obtenerTile({ ...posicion, cz });
			tile.terreno = EntidadFactory.obtenerDefinicion('stone_floor');
			tile.actor = null;
			tile.feature = EntidadFactory.obtenerDefinicion(cz === z ? 'downstairs' : 'upstairs');
		});
		llevarA(posicion);
		EventManager.agregar(jugador);
		EventManager.avanzar();
	}

	test('al subsuelo 2 | pregunta; No no baja, Sí baja, y la segunda vez no pregunta', () => {
		enUnaEscalera(300, 1);
		renderizar();

		act(() => intentarAqui('bajar'));
		expect(pregunta()).toBeInTheDocument();
		fireEvent.click(screen.getByRole('button', { name: /No/ }));
		expect(pregunta()).not.toBeInTheDocument();
		expect(jugador.posicion.cz).toBe(1);

		act(() => intentarAqui('bajar'));
		fireEvent.click(screen.getByRole('button', { name: /Yes/ }));
		expect(jugador.posicion.cz).toBe(2);

		act(() => enUnaEscalera(340, 1));
		act(() => intentarAqui('bajar'));
		expect(pregunta()).not.toBeInTheDocument();
		expect(jugador.posicion.cz).toBe(2);
	});

	test('de la superficie al subsuelo 1 | no pregunta', () => {
		enUnaEscalera(300, 0);
		renderizar();

		act(() => intentarAqui('bajar'));

		expect(pregunta()).not.toBeInTheDocument();
		expect(jugador.posicion.cz).toBe(1);
		expect(obtenerGlobal(jugador.posicion)).toMatchObject({ x: 300, y: 300 });
	});

	test('el consejo | al llegar al subsuelo 2, una sola vez', () => {
		enUnaEscalera(300, 1);
		Consejos.alEmpezarElTurno(jugador);
		expect(Consejos.enLaFila()).not.toContain('subsuelo_profundo');
		expect(Opciones.vioElConsejo('subsuelo_profundo')).toBe(false);

		enUnaEscalera(300, 2);
		Consejos.alEmpezarElTurno(jugador);
		expect(Opciones.vioElConsejo('subsuelo_profundo')).toBe(true);
	});

});

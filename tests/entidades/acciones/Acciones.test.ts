import Acciones from '../../../src/entidades/acciones/Acciones';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Tipo } from '../../../src/entidades/Tipos';
import Mapa from '../../../src/mapa/Mapa';
import { ESTE } from '../../../src/mapa/Direcciones';
import { PosicionLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { useStore } from '../../../src/store/store';
import { Flag } from '../../../src/types/types';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import RNG from '../../../src/utils/RNG/RNG';

/** Un feature con un nombre que ninguna lógica conoce: solo los flags dicen qué es. */
function crearFeature(nombre: string, flag: Flag): Entidad {
	const feature = new Entidad('feature_prueba', Tipo.FEATURE);
	feature.nombreComp = { nombre } as Entidad['nombreComp'];
	feature.renderComp = { simbolo: '?', colorSimbolo: '#fff' } as Entidad['renderComp'];
	feature.flags.add(flag);
	return feature;
}

// Atacar y sus eventos: ver tests/entidades/combate.test.ts.

describe('escaleras', () => {

	beforeEach(() => {
		RNG.setSemilla('escaleras');
		Mapa.reiniciar();
	});

	/** Como en el juego: el otro extremo de la escalera es transitable. */
	function prepararDestino(posicion: PosicionLocal): Tile {
		const destino = Mapa.obtenerTile(posicion);
		destino.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		destino.actor = null;
		return destino;
	}

	test('ascender desde un feature con SUBIDA de cualquier nombre | sube un nivel', () => {
		const posicion: PosicionLocal = { cx: 0, cy: 0, cz: 1, tx: 5, ty: 5 };
		prepararDestino({ ...posicion, cz: 0 });
		const origen = Mapa.obtenerTile(posicion);
		origen.feature = crearFeature('escalera rara', 'SUBIDA');
		const player = EntidadFactory.crearEntidad('jugador');
		origen.actor = player;

		expect(Acciones.ascender(player)).toBe(true);

		expect(player.posicion.cz).toBe(0);
		expect(Mapa.obtenerTile({ ...posicion, cz: 0 }).actor).toBe(player);
		expect(origen.actor).toBeNull();
		// La vista corresponde al nivel nuevo sin tener que moverse.
		expect(player.visionComp.tilesVisibles.has(Mapa.obtenerTile({ ...posicion, cz: 0 }))).toBe(true);
	});

	test('descender desde un feature con BAJADA de cualquier nombre | baja un nivel', () => {
		const posicion: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 5, ty: 5 };
		prepararDestino({ ...posicion, cz: 1 });
		const origen = Mapa.obtenerTile(posicion);
		origen.feature = crearFeature('agujero', 'BAJADA');
		const player = EntidadFactory.crearEntidad('jugador');
		origen.actor = player;

		expect(Acciones.descender(player)).toBe(true);

		expect(player.posicion.cz).toBe(1);
		expect(Mapa.obtenerTile({ ...posicion, cz: 1 }).actor).toBe(player);
		expect(player.visionComp.tilesVisibles.has(Mapa.obtenerTile({ ...posicion, cz: 1 }))).toBe(true);
	});

	test('ascender desde un feature sin SUBIDA | no se mueve ni consume el turno', () => {
		const posicion: PosicionLocal = { cx: 0, cy: 0, cz: 1, tx: 5, ty: 5 };
		const origen = Mapa.obtenerTile(posicion);
		origen.feature = crearFeature('upstairs', 'BAJADA');
		const player = EntidadFactory.crearEntidad('jugador');
		origen.actor = player;

		expect(Acciones.ascender(player)).toBe(false);

		expect(player.posicion.cz).toBe(1);
		expect(origen.actor).toBe(player);
	});

	test('descender con un goblin en el otro extremo | no se mueve ni consume el turno, y el goblin sigue ahí (B1)', () => {
		const posicion: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 5, ty: 5 };
		const destino = prepararDestino({ ...posicion, cz: 1 });
		const goblin = EntidadFactory.crearEntidad('goblin');
		destino.actor = goblin;
		const origen = Mapa.obtenerTile(posicion);
		origen.feature = crearFeature('agujero', 'BAJADA');
		const player = EntidadFactory.crearEntidad('jugador');
		origen.actor = player;

		expect(Acciones.descender(player)).toBe(false);

		expect(origen.actor).toBe(player);
		expect(destino.actor).toBe(goblin);
		expect(goblin.posicion).toEqual(destino.posicion);
	});

	test('ascender a un tile intransitable | no se mueve ni consume el turno', () => {
		const posicion: PosicionLocal = { cx: 0, cy: 0, cz: 1, tx: 5, ty: 5 };
		Mapa.obtenerTile({ ...posicion, cz: 0 }).terreno = EntidadFactory.obtenerDefinicion('pared_piedra');
		const origen = Mapa.obtenerTile(posicion);
		origen.feature = crearFeature('escalera', 'SUBIDA');
		const player = EntidadFactory.crearEntidad('jugador');
		origen.actor = player;

		expect(Acciones.ascender(player)).toBe(false);

		expect(origen.actor).toBe(player);
	});

});

describe('avanzar', () => {

	beforeEach(() => {
		RNG.setSemilla('avanzar');
		Mapa.reiniciar();
	});

	test('contra una pared | no se mueve ni consume el turno', () => {
		const origen = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 5, ty: 5 });
		const destino = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 5, ty: 4 });
		origen.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		destino.terreno = EntidadFactory.obtenerDefinicion('pared_piedra');
		destino.actor = null;
		const goblin = EntidadFactory.crearEntidad('goblin');
		origen.actor = goblin;

		expect(Acciones.avanzar(goblin, origen, destino)).toBe(false);
		expect(origen.actor).toBe(goblin);
	});

	test('a un piso libre | se mueve y consume el turno', () => {
		const origen = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 5, ty: 5 });
		const destino = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 5, ty: 4 });
		origen.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		destino.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		destino.actor = null;
		const goblin = EntidadFactory.crearEntidad('goblin');
		origen.actor = goblin;

		expect(Acciones.avanzar(goblin, origen, destino)).toBe(true);
		expect(destino.actor).toBe(goblin);
	});

	test('a un tile con otro actor | no se mueve ni consume el turno', () => {
		const origen = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 5, ty: 5 });
		const destino = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 5, ty: 4 });
		origen.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		destino.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		const goblin = EntidadFactory.crearEntidad('goblin');
		const otro = EntidadFactory.crearEntidad('goblin');
		origen.actor = goblin;
		destino.actor = otro;

		expect(Acciones.avanzar(goblin, origen, destino)).toBe(false);
		expect(origen.actor).toBe(goblin);
		expect(destino.actor).toBe(otro);
	});

	test('el tile de origen tiene a otro actor (estado inconsistente) | ese actor no desaparece del mapa (B2)', () => {
		const origen = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 5, ty: 5 });
		const destino = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 5, ty: 4 });
		origen.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		destino.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		destino.actor = null;
		const jugador = EntidadFactory.crearEntidad('jugador');
		origen.actor = jugador;
		// Un actor que cree estar en el tile del jugador sin estar en el mapa.
		const fantasma = EntidadFactory.crearEntidad('goblin');
		fantasma.posicion = { ...origen.posicion };

		Acciones.avanzar(fantasma, Mapa.obtenerTile(fantasma.posicion), destino);

		expect(origen.actor).toBe(jugador);
	});

});

describe('FOV al moverse (rendimiento 1)', () => {

	beforeEach(() => {
		RNG.setSemilla('fov al moverse');
		Mapa.reiniciar();
		for (let tx = 1; tx <= 6; tx++) {
			const tile = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx, ty: 1 });
			tile.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile.actor = null;
		}
	});

	test('un goblin camina | no se recalcula su FOV (nadie lo usa)', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 1, ty: 1 }).actor = goblin;
		const visiblesAntes = goblin.visionComp.tilesVisibles;

		expect(Acciones.bump(goblin, ESTE)).toBe(true);

		expect(goblin.visionComp.tilesVisibles).toBe(visiblesAntes);
	});

	test('el jugador camina | se recalcula su FOV desde la posición nueva', () => {
		const jugador = EntidadFactory.crearEntidad('jugador');
		Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 4, ty: 1 }).actor = jugador;
		const visiblesAntes = jugador.visionComp.tilesVisibles;

		expect(Acciones.bump(jugador, ESTE)).toBe(true);

		expect(jugador.visionComp.tilesVisibles).not.toBe(visiblesAntes);
		expect(jugador.visionComp.tilesVisibles.has(Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 5, ty: 1 }))).toBe(true);
	});

});

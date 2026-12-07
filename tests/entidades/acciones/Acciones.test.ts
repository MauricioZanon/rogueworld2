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
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';

/** Un feature con un nombre que ninguna lógica conoce: solo los flags dicen qué es. */
function crearFeature(nombre: string, flag: Flag): Entidad {
	const feature = new Entidad(999, Tipo.FEATURE);
	feature.nombreComp = { nombre } as Entidad['nombreComp'];
	feature.renderComp = { simbolo: '?', colorSimbolo: '#fff' } as Entidad['renderComp'];
	feature.flags.add(flag);
	return feature;
}

describe('atacar', () => {

	test('goblin con STR 6 ataca a otro con vida 10 | le deja la vida en 4 (número) y consume el turno', () => {
		const atacante = EntidadFactory.crearEntidad('goblin');
		const objetivo = EntidadFactory.crearEntidad('goblin');
		new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 }).actor = atacante;
		const tileObjetivo = new Tile({ cx: 0, cy: 0, cz: 0, tx: 2, ty: 1 });
		tileObjetivo.actor = objetivo;

		expect(Acciones.atacar(atacante, tileObjetivo)).toBe(true);

		expect(objetivo.statsComp.salud.actual).toBe(4);
		expect(typeof objetivo.statsComp.salud.actual).toBe('number');
	});

});

describe('mensajes de muerte (B8)', () => {

	/** En `z = 1` todo es pared salvo lo que se excava: el jugador solo ve el área excavada. */
	function piso(tx: number, ty: number, cz = 1): Tile {
		const tile = Mapa.obtenerTile({ cx: 0, cy: 0, cz, tx, ty });
		tile.terreno = EntidadFactory.crearEntidad('dirt floor');
		tile.actor = null;
		return tile;
	}

	function textoDelUltimoMensaje(): string {
		return useStore.getState().mensajesConsola[0].getMensaje().map((parte) => parte.texto).join('');
	}

	/** Un goblin a punto de morir en `objetivo` y otro que lo ataca desde `desde`. */
	function peleaDeGoblins(desde: Tile, objetivo: Tile): Entidad {
		const atacante = EntidadFactory.crearEntidad('goblin');
		const victima = EntidadFactory.crearEntidad('goblin');
		desde.actor = atacante;
		objetivo.actor = victima;
		victima.statsComp.salud.actual = 1;
		return atacante;
	}

	let jugador: Entidad;

	beforeEach(() => {
		RNG.setSemilla('mensajes');
		Mapa.reiniciar();
		useStore.setState({ mensajesConsola: [] });
		for (let tx = 1; tx <= 8; tx++) {
			for (let ty = 1; ty <= 8; ty++) {
				piso(tx, ty);
			}
		}
		jugador = EntidadFactory.crearEntidad('player');
		Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 2, ty: 2 }).actor = jugador;
		useStore.getState().usarComoPlayer(jugador);
		calcularFOV(jugador);
	});

	test('el jugador mata a un goblin | aparece el mensaje', () => {
		const tileGoblin = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 3, ty: 2 });
		const goblin = EntidadFactory.crearEntidad('goblin');
		tileGoblin.actor = goblin;
		goblin.statsComp.salud.actual = 1;

		Acciones.atacar(jugador, tileGoblin);

		expect(textoDelUltimoMensaje()).toBe('player ha matado al goblin!');
	});

	test('un goblin mata a otro a la vista del jugador | aparece el mensaje', () => {
		const objetivo = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 6, ty: 6 });
		const atacante = peleaDeGoblins(Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 6, ty: 5 }), objetivo);
		expect(jugador.visionComp.tilesVisibles.has(objetivo)).toBe(true);

		Acciones.atacar(atacante, objetivo);

		expect(textoDelUltimoMensaje()).toBe('goblin ha matado al goblin!');
	});

	test('un goblin mata a otro en un nivel que el jugador no ve | no aparece ningún mensaje', () => {
		const objetivo = piso(6, 6, 2);
		const atacante = peleaDeGoblins(piso(6, 5, 2), objetivo);

		Acciones.atacar(atacante, objetivo);

		expect(useStore.getState().mensajesConsola).toEqual([]);
	});

});

describe('escaleras', () => {

	beforeEach(() => {
		RNG.setSemilla('escaleras');
		Mapa.reiniciar();
	});

	/** Como en el juego: el otro extremo de la escalera es transitable. */
	function prepararDestino(posicion: PosicionLocal): Tile {
		const destino = Mapa.obtenerTile(posicion);
		destino.terreno = EntidadFactory.crearEntidad('dirt floor');
		destino.actor = null;
		return destino;
	}

	test('ascender desde un feature con SUBIDA de cualquier nombre | sube un nivel', () => {
		const posicion: PosicionLocal = { cx: 0, cy: 0, cz: 1, tx: 5, ty: 5 };
		prepararDestino({ ...posicion, cz: 0 });
		const origen = Mapa.obtenerTile(posicion);
		origen.feature = crearFeature('escalera rara', 'SUBIDA');
		const player = EntidadFactory.crearEntidad('player');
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
		const player = EntidadFactory.crearEntidad('player');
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
		const player = EntidadFactory.crearEntidad('player');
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
		const player = EntidadFactory.crearEntidad('player');
		origen.actor = player;

		expect(Acciones.descender(player)).toBe(false);

		expect(origen.actor).toBe(player);
		expect(destino.actor).toBe(goblin);
		expect(goblin.posicion).toEqual(destino.posicion);
	});

	test('ascender a un tile intransitable | no se mueve ni consume el turno', () => {
		const posicion: PosicionLocal = { cx: 0, cy: 0, cz: 1, tx: 5, ty: 5 };
		Mapa.obtenerTile({ ...posicion, cz: 0 }).terreno = EntidadFactory.crearEntidad('stone wall');
		const origen = Mapa.obtenerTile(posicion);
		origen.feature = crearFeature('escalera', 'SUBIDA');
		const player = EntidadFactory.crearEntidad('player');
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
		origen.terreno = EntidadFactory.crearEntidad('dirt floor');
		destino.terreno = EntidadFactory.crearEntidad('stone wall');
		destino.actor = null;
		const goblin = EntidadFactory.crearEntidad('goblin');
		origen.actor = goblin;

		expect(Acciones.avanzar(goblin, origen, destino)).toBe(false);
		expect(origen.actor).toBe(goblin);
	});

	test('a un piso libre | se mueve y consume el turno', () => {
		const origen = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 5, ty: 5 });
		const destino = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 5, ty: 4 });
		origen.terreno = EntidadFactory.crearEntidad('dirt floor');
		destino.terreno = EntidadFactory.crearEntidad('dirt floor');
		destino.actor = null;
		const goblin = EntidadFactory.crearEntidad('goblin');
		origen.actor = goblin;

		expect(Acciones.avanzar(goblin, origen, destino)).toBe(true);
		expect(destino.actor).toBe(goblin);
	});

	test('a un tile con otro actor | no se mueve ni consume el turno', () => {
		const origen = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 5, ty: 5 });
		const destino = Mapa.obtenerTile({ cx: 0, cy: 0, cz: 0, tx: 5, ty: 4 });
		origen.terreno = EntidadFactory.crearEntidad('dirt floor');
		destino.terreno = EntidadFactory.crearEntidad('dirt floor');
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
		origen.terreno = EntidadFactory.crearEntidad('dirt floor');
		destino.terreno = EntidadFactory.crearEntidad('dirt floor');
		destino.actor = null;
		const jugador = EntidadFactory.crearEntidad('player');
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
			tile.terreno = EntidadFactory.crearEntidad('dirt floor');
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
		const jugador = EntidadFactory.crearEntidad('player');
		Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 4, ty: 1 }).actor = jugador;
		const visiblesAntes = jugador.visionComp.tilesVisibles;

		expect(Acciones.bump(jugador, ESTE)).toBe(true);

		expect(jugador.visionComp.tilesVisibles).not.toBe(visiblesAntes);
		expect(jugador.visionComp.tilesVisibles.has(Mapa.obtenerTile({ cx: 0, cy: 0, cz: 1, tx: 5, ty: 1 }))).toBe(true);
	});

});

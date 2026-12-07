import Acciones from '../../../src/entidades/acciones/Acciones';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Tipo } from '../../../src/entidades/Tipos';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { useStore } from '../../../src/store/store';
import { Flag } from '../../../src/types/types';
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

	test('el ataque mata al objetivo | aparece primero en la consola el mensaje de muerte', () => {
		useStore.setState({ mensajesConsola: [] });
		const atacante = EntidadFactory.crearEntidad('goblin');
		const objetivo = EntidadFactory.crearEntidad('goblin');
		new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 }).actor = atacante;
		const tileObjetivo = new Tile({ cx: 0, cy: 0, cz: 0, tx: 2, ty: 1 });
		tileObjetivo.actor = objetivo;
		objetivo.statsComp.salud.actual = 1;

		Acciones.atacar(atacante, tileObjetivo);

		const mensajes = useStore.getState().mensajesConsola;
		expect(mensajes).toHaveLength(1);
		const texto = mensajes[0].getMensaje().map((parte) => parte.texto).join('');
		expect(texto).toBe('goblin ha matado al goblin!');
	});

});

describe('escaleras', () => {

	beforeEach(() => {
		RNG.setSemilla('escaleras');
		Mapa.reiniciar();
	});

	test('ascender desde un feature con SUBIDA de cualquier nombre | sube un nivel', () => {
		const posicion: PosicionLocal = { cx: 0, cy: 0, cz: 1, tx: 5, ty: 5 };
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

});

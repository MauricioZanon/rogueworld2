import Acciones from '../../../src/entidades/acciones/Acciones';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Tipo } from '../../../src/entidades/Tipos';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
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

	test('goblin con STR 6 ataca a otro con vida 10 | le deja la vida en 4 (número)', () => {
		const atacante = EntidadFactory.crearEntidad('goblin');
		const objetivo = EntidadFactory.crearEntidad('goblin');
		new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 }).actor = atacante;
		const tileObjetivo = new Tile({ cx: 0, cy: 0, cz: 0, tx: 2, ty: 1 });
		tileObjetivo.actor = objetivo;

		Acciones.atacar(atacante, tileObjetivo);

		expect(objetivo.statsComp.salud.actual).toBe(4);
		expect(typeof objetivo.statsComp.salud.actual).toBe('number');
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

		Acciones.ascender(player);

		expect(player.posicion.cz).toBe(0);
		expect(Mapa.obtenerTile({ ...posicion, cz: 0 }).actor).toBe(player);
		expect(origen.actor).toBeNull();
	});

	test('descender desde un feature con BAJADA de cualquier nombre | baja un nivel', () => {
		const posicion: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 5, ty: 5 };
		const origen = Mapa.obtenerTile(posicion);
		origen.feature = crearFeature('agujero', 'BAJADA');
		const player = EntidadFactory.crearEntidad('player');
		origen.actor = player;

		Acciones.descender(player);

		expect(player.posicion.cz).toBe(1);
		expect(Mapa.obtenerTile({ ...posicion, cz: 1 }).actor).toBe(player);
	});

	test('ascender desde un feature sin SUBIDA | no se mueve', () => {
		const posicion: PosicionLocal = { cx: 0, cy: 0, cz: 1, tx: 5, ty: 5 };
		const origen = Mapa.obtenerTile(posicion);
		origen.feature = crearFeature('upstairs', 'BAJADA');
		const player = EntidadFactory.crearEntidad('player');
		origen.actor = player;

		Acciones.ascender(player);

		expect(player.posicion.cz).toBe(1);
		expect(origen.actor).toBe(player);
	});

});

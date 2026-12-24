import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { escucharRumor, locacionDelRumor, rumorPara } from '../../src/entidades/rumores';
import { Locacion, locacionDeLaRegion } from '../../src/mapa/locaciones/locaciones';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';

/** Lo que se dice de las locaciones de los niveles (LPI-1 de `specs/archivo/62-locaciones-por-nivel.md`). */

const NUEVAS = [
	'hunters_cabin', 'abandoned_mill', 'waystation', 'deserter_fort', 'ravaged_village', 'troll_den', 'town', 'goblin_stronghold', 'royal_barrow',
	'sorcerer_tower', 'dwarven_hall', 'wyvern_roost', 'ruined_citadel',
];

beforeEach(() => {
	RNG.setSemilla('rumores');
	Mapa.reiniciar();
	EventManager.reiniciar();
});

/** Un aldeano a `tiles` al norte de la guarida del trol más cercana al inicio, desde donde no hay ninguna otra locación más cerca. */
function alNorteDeUnTrol(tiles: number): { aldeano: Actor, guarida: Locacion } {
	for (let rx = -12; rx <= 12; rx++) {
		for (let ry = -12; ry <= 12; ry++) {
			const guarida = locacionDeLaRegion({ rx, ry });
			if (guarida?.tipo.id !== 'troll_den') continue;
			const { x, y, z } = obtenerGlobal(guarida.centro);
			const aldeano = EntidadFactory.crearEntidad('villager');
			aldeano.posicion = obtenerLocal({ x, y: y - tiles, z });
			if (locacionDelRumor(aldeano) === guarida) return { aldeano, guarida };
		}
	}
	throw new Error('No hay ninguna guarida');
}

describe('los rumores (LPI-1)', () => {

	test.each(NUEVAS)('%s | tiene letra, color, descripción, un dicho y una pista', (id) => {
		const { mapa, descripcion, rumor } = RegistroDeLocaciones.obtener(id);
		expect(mapa.simbolo).toMatch(/^[A-Za-z]$/);
		expect(mapa.color).toMatch(/^#/);
		expect(descripcion.length).toBeGreaterThan(20);
		expect(rumor.dicho.length).toBeGreaterThan(5);
		expect(rumor.pista).toMatch(/\.$/);
	});

	test('Any news? sobre la guarida del trol | dice dónde está y menciona el fuego', () => {
		const { aldeano, guarida } = alNorteDeUnTrol(30);

		const rumor = rumorPara(aldeano);

		expect(rumor).toMatch(/^They say a troll lairs in the mire to the south, not far from here, and that .+\. Fire is the only thing it fears\.$/);
		const jugador = EntidadFactory.crearEntidad('player');
		expect(escucharRumor(jugador, aldeano)).toEqual({ texto: rumor, locacion: guarida, nueva: true });
	});

});

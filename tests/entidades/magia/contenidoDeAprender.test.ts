import Definiciones from '../../../src/entidades/Definiciones';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Skills } from '../../../src/entidades/skills/Skills';
import { RegistroDeHechizos } from '../../../src/entidades/magia/RegistroDeHechizos';
import CirculoFactory, { SANTUARIOS } from '../../../src/mapa/circulo/CirculoFactory';
import ErmitaFactory from '../../../src/mapa/ermita/ErmitaFactory';
import { botin } from '../../../src/mapa/locaciones/botin';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal } from '../../../src/mapa/Posicion';
import RuinasFactory from '../../../src/mapa/ruinas/RuinasFactory';
import TorreFactory from '../../../src/mapa/torre/TorreFactory';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import RNG from '../../../src/utils/RNG/RNG';
import { idsDeLaTabla } from '../../botinDePrueba';

/** Los grimorios que pueden salir en la cámara de la torre (`botin.json`), en orden. */
const GRIMORIOS = idsDeLaTabla('grimoires', 1);

/** El contenido de los hechizos que se aprenden (spec `specs/archivo/35-aprender-hechizos.md`, punto 5). */

const CENTRO: PosicionLocal = { cx: 40, cy: 40, cz: 0, tx: 12, ty: 12 };
const SEMILLAS = ['h1', 'h2', 'h3'];
const ESCUELAS = ['elements', 'life', 'mind', 'earth', 'shadow'];

function mundo(semilla: string): void {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
}

/** Qué enseña cada fuente, por id de hechizo. */
function fuentes(): { pergaminos: Set<string>, grimorios: Set<string>, maestros: Set<string>, santuarios: Map<string, string> } {
	const pergaminos = new Set<string>();
	const grimorios = new Set<string>();
	const maestros = new Set<string>();
	const santuarios = new Map<string, string>();
	Definiciones.todas().forEach((definicion) => {
		if (definicion.pergaminoComp) pergaminos.add(definicion.pergaminoComp.hechizo);
		definicion.lecturaComp?.hechizos?.forEach((id) => grimorios.add(id));
		definicion.maestro?.hechizos?.forEach((id) => maestros.add(id));
		definicion.santuario?.hechizos.forEach((id) => santuarios.set(id, definicion.id));
	});
	return { pergaminos, grimorios, maestros, santuarios };
}

// El hechicero de la torre enseña los más altos de dos escuelas, también los de sus santuarios (LPC-3 de `specs/archivo/62-locaciones-por-nivel.md`).
test('toda escuela tiene un santuario con un hechizo que no enseña ningún pergamino, grimorio ni maestro, salvo el hechicero', () => {
	const { pergaminos, grimorios, maestros, santuarios } = fuentes();

	const delHechicero = Definiciones.obtener('sorcerer').maestro.hechizos;

	expect(SANTUARIOS).toHaveLength(ESCUELAS.length);
	// `SANTUARIOS` está en el orden de las escuelas.
	ESCUELAS.forEach((escuela, i) => {
		const santuario = Definiciones.obtener(SANTUARIOS[i]);
		expect(santuario.santuario.hechizos.length).toBeGreaterThan(0);
		santuario.santuario.hechizos.forEach((id) => {
			expect(RegistroDeHechizos.obtener(id).escuela).toBe(escuela);
			expect(pergaminos.has(id) || grimorios.has(id) || (maestros.has(id) && !delHechicero.includes(id))).toBe(false);
		});
	});
	expect(santuarios.get('fireball')).toBe('shrine_of_flame');
});

test('todo hechizo se puede aprender: lo enseña un grimorio, un pergamino, un maestro o un santuario', () => {
	const { pergaminos, grimorios, maestros, santuarios } = fuentes();

	RegistroDeHechizos.todos().forEach(({ id }) => {
		expect([id, pergaminos.has(id) || grimorios.has(id) || maestros.has(id) || santuarios.has(id)]).toEqual([id, true]);
	});
});

// Con los de las barreras mágicas al final (BMC-3 de `specs/archivo/37-barreras-magicas.md`).
test('los grimorios | enseñan lo de la spec y se leen sabiendo leer', () => {
	expect(GRIMORIOS.map((id) => [id, Definiciones.obtener(id).lecturaComp.hechizos])).toEqual([
		['tome_of_the_elements', ['light', 'kindle', 'fire_dart', 'frost_blast', 'inner_warmth']],
		['book_of_the_mind', ['cats_eyes', 'daze', 'break_seal']],
		['book_of_stone', ['stoneskin', 'shape_earth', 'tremor', 'shape_stone']],
		['black_grimoire', ['enfeeble', 'withering_touch', 'shadow_veil']],
	]);
	GRIMORIOS.forEach((id) => expect(Definiciones.obtener(id).lecturaComp.soloDibujos).toBeFalsy());
});

test('el nivel para aprender | ráfaga de escarcha y temblor piden 1; la bola de fuego y el terremoto, 2', () => {
	expect(['frost_blast', 'tremor', 'fireball', 'earthquake'].map((id) => RegistroDeHechizos.obtener(id).nivel)).toEqual([1, 1, 2, 2]);
});

test('los maestros | el curandero enseña los de vida y el ermitaño algunos de elementos, mente y tierra', () => {
	const curandero = EntidadFactory.crearEntidad('healer');
	const ermitano = EntidadFactory.crearEntidad('hermit' as never);
	EventManager.reiniciar();

	// Con los de las barreras mágicas al final (BMC-3 de `specs/archivo/37-barreras-magicas.md`).
	expect(curandero.maestro.hechizos).toEqual(['mend_wounds', 'cleanse', 'water_breathing']);
	expect(curandero.maestro.skills).toContainEqual({ id: 'life', hasta: 2 });
	expect(ermitano.maestro.hechizos).toEqual(['light', 'cats_eyes', 'daze', 'stoneskin', 'shape_earth', 'inner_warmth']);
	expect(ermitano.maestro.skills).toEqual(expect.arrayContaining([{ id: 'mind', hasta: 2 }, { id: 'earth', hasta: 2 }]));
	expect(ermitano.faccion).toBe('villagers');
	expect(ermitano.inventarioComp.items.some((item) => item.pergaminoComp)).toBe(true);
});

test('el aprendiz | conoce luz y chispa, empieza con elementos 1 y dos pergaminos de dardo de fuego', () => {
	const aprendiz = EntidadFactory.crearEntidad('player', { trasfondo: 'apprentice' });
	EventManager.reiniciar();

	expect(Skills.nivel(aprendiz, 'elements')).toBe(1);
	expect(aprendiz.inventarioComp.items.find(({ id }) => id === 'scroll_of_fire_dart')?.cantidad).toBe(2);
});

describe('dónde están', () => {

	test.each(SEMILLAS)('semilla %s | el círculo de piedras tiene un santuario en el centro y ocho piedras', (semilla) => {
		mundo(semilla);
		const circulo = new CirculoFactory({ centro: { ...CENTRO }, nivel: 1 });
		circulo.construir();

		expect(circulo.santuario.posicion).toMatchObject(CENTRO);
		expect(SANTUARIOS).toContain(circulo.santuario.feature.id);
		expect(circulo.piedras).toHaveLength(8);
	});

	test.each(SEMILLAS)('semilla %s | la cámara de las ruinas tiene un santuario', (semilla) => {
		mundo(semilla);
		const ruinas = new RuinasFactory({ centro: { ...CENTRO }, nivel: 3 });
		ruinas.construir();

		expect(SANTUARIOS).toContain(ruinas.santuario.feature.id);
	});

	test.each(SEMILLAS)('semilla %s | la cámara de la torre tiene un grimorio', (semilla) => {
		mundo(semilla);
		const torre = new TorreFactory({ centro: { ...CENTRO }, nivel: 3 });
		torre.construir();

		expect(torre.grimorio.items.some(({ id }) => GRIMORIOS.includes(id))).toBe(true);
	});

	test.each(SEMILLAS)('semilla %s | en la ermita vive el ermitaño', (semilla) => {
		mundo(semilla);
		const ermita = new ErmitaFactory({ centro: { ...CENTRO }, nivel: 1 });
		ermita.construir();

		expect(ermita.ermitano?.id).toBe('hermit');
		expect(ermita.ermitano.aiComp.hogar).toBeDefined();
	});

	test('el botín | da grimorios desde el nivel 3, no antes', () => {
		const ids = (nivel: number): Set<string> => new Set(Array.from({ length: 200 }, () => botin('general', nivel, 3)).flat().map(({ id }) => id));

		expect(GRIMORIOS.some((id) => ids(1).has(id))).toBe(false);
		expect(GRIMORIOS.some((id) => ids(5).has(id))).toBe(true);
	});

});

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
import TorreFactory, { GRIMORIOS } from '../../../src/mapa/torre/TorreFactory';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import RNG from '../../../src/utils/RNG/RNG';

/** El contenido de los hechizos que se aprenden (spec `specs/archivo/aprender-hechizos.md`, punto 5). */

const CENTRO: PosicionLocal = { cx: 40, cy: 40, cz: 0, tx: 12, ty: 12 };
const SEMILLAS = ['h1', 'h2', 'h3'];
const ESCUELAS = ['elementos', 'vida', 'mente', 'tierra', 'sombra'];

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

test('toda escuela tiene un santuario con un hechizo que no enseña ningún pergamino, grimorio ni maestro', () => {
	const { pergaminos, grimorios, maestros, santuarios } = fuentes();

	expect(SANTUARIOS).toHaveLength(ESCUELAS.length);
	ESCUELAS.forEach((escuela) => {
		const santuario = Definiciones.obtener(`santuario_${ escuela }`);
		expect(santuario.santuario.hechizos.length).toBeGreaterThan(0);
		santuario.santuario.hechizos.forEach((id) => {
			expect(RegistroDeHechizos.obtener(id).escuela).toBe(escuela);
			expect(pergaminos.has(id) || grimorios.has(id) || maestros.has(id)).toBe(false);
		});
	});
	expect(santuarios.get('bola_de_fuego')).toBe('santuario_elementos');
});

test('todo hechizo se puede aprender: lo enseña un grimorio, un pergamino, un maestro o un santuario', () => {
	const { pergaminos, grimorios, maestros, santuarios } = fuentes();

	RegistroDeHechizos.todos().forEach(({ id }) => {
		expect([id, pergaminos.has(id) || grimorios.has(id) || maestros.has(id) || santuarios.has(id)]).toEqual([id, true]);
	});
});

// Con los de las barreras mágicas al final (BMC-3 de `specs/archivo/barreras-magicas.md`).
test('los grimorios | enseñan lo de la spec y se leen sabiendo leer', () => {
	expect(GRIMORIOS.map((id) => [id, Definiciones.obtener(id).lecturaComp.hechizos])).toEqual([
		['grimorio_elementos', ['luz', 'chispa', 'dardo_de_fuego', 'rafaga_de_escarcha', 'calor_interior']],
		['grimorio_mente', ['ojos_de_gato', 'aturdir', 'romper_sello']],
		['grimorio_tierra', ['piel_de_piedra', 'moldear_tierra', 'temblor', 'moldear_piedra']],
		['grimorio_sombra', ['debilitar', 'toque_marchito', 'velo_de_sombras']],
	]);
	GRIMORIOS.forEach((id) => expect(Definiciones.obtener(id).lecturaComp.soloDibujos).toBeFalsy());
});

test('el nivel para aprender | ráfaga de escarcha y temblor piden 1; la bola de fuego y el terremoto, 2', () => {
	expect(['rafaga_de_escarcha', 'temblor', 'bola_de_fuego', 'terremoto'].map((id) => RegistroDeHechizos.obtener(id).nivel)).toEqual([1, 1, 2, 2]);
});

test('los maestros | el curandero enseña los de vida y el ermitaño algunos de elementos, mente y tierra', () => {
	const curandero = EntidadFactory.crearEntidad('curandero');
	const ermitano = EntidadFactory.crearEntidad('ermitano' as never);
	EventManager.reiniciar();

	// Con los de las barreras mágicas al final (BMC-3 de `specs/archivo/barreras-magicas.md`).
	expect(curandero.maestro.hechizos).toEqual(['curar_heridas', 'purificar', 'respirar_bajo_el_agua']);
	expect(curandero.maestro.skills).toContainEqual({ id: 'vida', hasta: 2 });
	expect(ermitano.maestro.hechizos).toEqual(['luz', 'ojos_de_gato', 'aturdir', 'piel_de_piedra', 'moldear_tierra', 'calor_interior']);
	expect(ermitano.maestro.skills).toEqual(expect.arrayContaining([{ id: 'mente', hasta: 2 }, { id: 'tierra', hasta: 2 }]));
	expect(ermitano.faccion).toBe('aldeanos');
	expect(ermitano.inventarioComp.items.some((item) => item.pergaminoComp)).toBe(true);
});

test('el aprendiz | conoce luz y chispa, empieza con elementos 1 y dos pergaminos de dardo de fuego', () => {
	const aprendiz = EntidadFactory.crearEntidad('jugador', { trasfondo: 'aprendiz' });
	EventManager.reiniciar();

	expect(Skills.nivel(aprendiz, 'elementos')).toBe(1);
	expect(aprendiz.inventarioComp.items.find(({ id }) => id === 'pergamino_dardo_de_fuego')?.cantidad).toBe(2);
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

		expect(torre.grimorio.items.some(({ id }) => GRIMORIOS.includes(id as never))).toBe(true);
	});

	test.each(SEMILLAS)('semilla %s | en la ermita vive el ermitaño', (semilla) => {
		mundo(semilla);
		const ermita = new ErmitaFactory({ centro: { ...CENTRO }, nivel: 1 });
		ermita.construir();

		expect(ermita.ermitano?.id).toBe('ermitano');
		expect(ermita.ermitano.aiComp.hogar).toBeDefined();
	});

	test('el botín | da grimorios desde el nivel 3, no antes', () => {
		const ids = (nivel: number): Set<string> => new Set(Array.from({ length: 200 }, () => botin(nivel, 3)).flat().map(({ id }) => id));

		expect([...ids(1)].some((id) => id.startsWith('grimorio_'))).toBe(false);
		expect([...ids(5)].some((id) => id.startsWith('grimorio_'))).toBe(true);
	});

});

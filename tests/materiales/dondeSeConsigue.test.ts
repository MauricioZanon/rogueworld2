import { aceptaNivel } from '../../src/datos/esquemas/niveles';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { RegistroDeBotin } from '../../src/mapa/locaciones/RegistroDeBotin';
import { NIVEL_MAXIMO } from '../../src/mapa/nivelDelMundo';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { idsDeLaTabla } from '../botinDePrueba';
import { EQUIPO, Escalon, MATERIALES, NIVELES_DE_ESCALON } from './escalones';

/** Dónde se consigue cada cosa (spec `specs/archivo/60-materiales-y-equipo.md`, punto 6). */

const ESCALONES = Object.keys(NIVELES_DE_ESCALON) as Escalon[];
const TABLAS = (ARCHIVOS_DE_DATOS.find(({ ruta }) => ruta === 'botin.json').datos as { id: string }[]).map(({ id }) => RegistroDeBotin.obtener(id));
const NIVELES = Array.from({ length: NIVEL_MAXIMO }, (_, i) => i + 1);

/** El escalón de un libro nuevo: el de un manual, por hasta dónde enseña. */
const HASTA_POR_ESCALON: Record<number, Escalon> = { 2: 'I', 5: 'II', 8: 'III' };
const MANUALES = Definiciones.todas().filter(({ lecturaComp }) => lecturaComp?.skill).map(({ id, lecturaComp }) => ({ id, escalon: HASTA_POR_ESCALON[lecturaComp.skill.hasta] }));

/** En qué niveles sale de alguna tabla. */
function nivelesDe(id: string): number[] {
	return NIVELES.filter((nivel) => TABLAS.some((tabla) => (
		tabla.entradas.some((entrada) => entrada.id === id && aceptaNivel(entrada.niveles, nivel))
	)));
}

const entre = ([min, max]: readonly [number, number]): number[] => NIVELES.filter((nivel) => nivel >= min && nivel <= max);
const inventario = (id: string): string[] => EntidadFactory.crearEntidad(id as IdEntidad).inventarioComp.items.map((item) => item.id);

beforeEach(() => {
	EventManager.reiniciar();
});

describe('las tablas de botín (TALL-1)', () => {

	test.each(ESCALONES)('escalón %s | cada item nuevo sale en sus niveles y en ningún otro', (escalon) => {
		const ids = [...EQUIPO[escalon], ...MATERIALES[escalon], ...MANUALES.filter((manual) => manual.escalon === escalon).map(({ id }) => id)];

		ids.forEach((id) => expect([id, nivelesDe(id)]).toEqual([id, entre(NIVELES_DE_ESCALON[escalon])]));
	});

	test('ninguna tabla | da un item del escalón III o IV en el nivel 2', () => {
		const altos = new Set([...EQUIPO.III, ...EQUIPO.IV, ...MATERIALES.III, ...MATERIALES.IV]);

		TABLAS.forEach(({ id }) => {
			expect([id, idsDeLaTabla(id, 2).filter((item) => altos.has(item))]).toEqual([id, []]);
		});
	});

	test('los manuales y los libros de recetas | están en books', () => {
		const enLosLibros = new Set(NIVELES.flatMap((nivel) => idsDeLaTabla('books', nivel)));
		const deRecetas = ['armorers_pattern_book', 'plate_armorers_pattern_book', 'deep_kings_pattern_book', 'weaponsmiths_book', 'master_fletchers_book', 'treatise_on_the_deep_metals'];

		[...deRecetas, ...MANUALES.map(({ id }) => id)].forEach((id) => expect([id, enLosLibros.has(id)]).toEqual([id, true]));
	});

	test('lo del escalón IV | sale poco: pesa menos que lo demás de su tabla', () => {
		const altos = new Set([...EQUIPO.IV, ...MATERIALES.IV]);
		TABLAS.forEach(({ entradas }) => {
			const pesos = entradas.filter(({ id }) => id && altos.has(id)).map(({ peso }) => peso);
			const losDemas = entradas.filter(({ id }) => id && !altos.has(id)).map(({ peso }) => peso);
			if (pesos.length) expect(Math.max(...pesos)).toBeLessThan(Math.min(...losDemas));
		});
	});

	test('el botín general | da equipo en todos los niveles, y mithril desde el 7', () => {
		NIVELES.forEach((nivel) => {
			const ids = idsDeLaTabla('general', nivel);
			expect([nivel, ids.some((id) => Definiciones.obtener(id).armaComp), ids.some((id) => Definiciones.obtener(id).armaduraComp?.armadura)]).toEqual([nivel, true, true]);
			expect(ids.includes('mithril_ingot')).toBe(nivel >= 7);
		});
	});

});

describe('la aldea (TALL-2)', () => {

	test('el herrero | vende el equipo y las herramientas de los escalones I y II, con la cota de malla, y no la brigandina ni nada más alto', () => {
		const vende = inventario('blacksmith');

		expect(vende).toEqual(expect.arrayContaining([...EQUIPO.I, ...EQUIPO.II, 'chain_mail', 'long_sword']));
		expect(vende).not.toContain('brigandine');
		expect(vende.filter((id) => [...EQUIPO.III, ...EQUIPO.IV].includes(id))).toEqual([]);
	});

	test('el herrero | enseña recetas hasta el escalón II', () => {
		const { recetas } = Definiciones.obtener('blacksmith').maestro;

		expect(recetas).toEqual(expect.arrayContaining(['iron_saw', 'iron_mace', 'chain_coif', 'chain_leggings']));
		expect(recetas.filter((id) => [...EQUIPO.III, ...EQUIPO.IV].includes(id))).toEqual([]);
	});

	test('el mercader | vende los manuales básicos y los minerales comunes, y ninguno más alto', () => {
		const vende = inventario('merchant');
		const basicos = MANUALES.filter(({ escalon }) => escalon === 'I').map(({ id }) => id);

		expect(vende).toEqual(expect.arrayContaining([...basicos, 'chunk_of_copper_ore', 'chunk_of_tin_ore', 'chunk_of_iron_ore']));
		expect(vende.filter((id) => MANUALES.some((manual) => manual.id === id && manual.escalon !== 'I'))).toEqual([]);
	});

});

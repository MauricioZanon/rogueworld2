import type Actor from '../../src/entidades/Actor';
import { esMoneda, monedasDe, precioDeCompra, precioDeVenta } from '../../src/entidades/comercio';
import { MAXIMO_DE_ENCARGOS, MONEDAS_POR_NIVEL } from '../../src/entidades/encargos/encargos';
import { RegistroDeEncargos } from '../../src/entidades/encargos/RegistroDeEncargos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import Item from '../../src/entidades/Item';
import { DIAS_PARA_REPONER, reponer } from '../../src/entidades/reposicion';
import AldeaFactory, { TOPE_SEMANAL_DE_LA_ALDEA } from '../../src/mapa/aldea/AldeaFactory';
import Mapa from '../../src/mapa/Mapa';
import PuebloFactory, { TOPE_SEMANAL_DEL_PUEBLO } from '../../src/mapa/pueblo/PuebloFactory';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { Escalon } from '../materiales/escalones';
import { botinDeLocaciones } from './locacionesDePrueba';
import { HAMBRE_POR_DIA } from './SupervivienteAI';

/** Lo que valen las cosas (punto 5 de `specs/archivo/65-balance-de-supervivencia.md`). Es del proyecto `balance`: construye cientos de locaciones. */

const MS_POR_DIA = 24 * 3_600_000;
const LOCACIONES = 100;
const NIVELES: Readonly<Record<Escalon, readonly number[]>> = { I: [1, 2], II: [3, 4], III: [5, 6], IV: [7, 8] };
/** Un arma de cada clase en cada escalón. */
const ARMAS: Readonly<Record<Escalon, readonly string[]>> = {
	I: ['bronze_dagger', 'bronze_sword', 'bronze_axe', 'bronze_mace', 'bronze_spear', 'short_bow'],
	II: ['short_sword', 'long_sword', 'axe', 'iron_mace', 'iron_spear', 'longbow'],
	III: ['steel_dagger', 'steel_longsword', 'battle_axe', 'war_hammer', 'halberd', 'composite_bow'],
	IV: ['mithril_dagger', 'mithril_sword', 'adamantine_axe', 'adamantine_maul', 'mithril_spear', 'mithril_longbow'],
};

const crear = (id: string): Item => EntidadFactory.crearItem(id as IdEntidad);
const media = (valores: readonly number[]): number => valores.reduce((total, valor) => total + valor, 0) / valores.length;
/** El precio de cada mercader es el mismo: no hace falta ponerlo en el mapa. */
const mercader = (): Actor => EntidadFactory.crearEntidad('merchant') as Actor;

/** Lo que paga un mercader por todo eso, si le alcanzaran las monedas. */
function loQuePagan(items: readonly Item[]): number {
	const quien = mercader();
	return items.filter((item) => !esMoneda(item)).reduce((total, item) => total + precioDeCompra(quien, item), 0);
}

const monedasEn = (items: readonly Item[]): number => items.filter(esMoneda).reduce((total, { cantidad }) => total + cantidad, 0);
/** Lo que deja cada locación del nivel: las monedas que tenía y lo que pagan por el resto. */
const ganancias = (nivel: number): number[] => botinDeLocaciones(nivel, LOCACIONES).map(({ cofres, enemigos }) => monedasEn([...cofres, ...enemigos]) + loQuePagan([...cofres, ...enemigos]));

function mundo(semilla: string): void {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
	Tiempo.reiniciar();
}

describe('los precios por escalón (BEC-1)', () => {

	const valor = (escalon: Escalon): number => media(ARMAS[escalon].map((id) => crear(id).valor));

	test('el II vale ≈ 3 veces el I; el III, ≈ 3 veces el II; el IV, ≈ 4 veces el III', () => {
		expect(valor('II') / valor('I')).toBeGreaterThan(2.5);
		expect(valor('II') / valor('I')).toBeLessThan(3.7);
		expect(valor('III') / valor('II')).toBeGreaterThan(2.5);
		expect(valor('III') / valor('II')).toBeLessThan(3.7);
		expect(valor('IV') / valor('III')).toBeGreaterThan(3);
		expect(valor('IV') / valor('III')).toBeLessThan(4.5);
	});

	test.each<Escalon>(['I', 'II', 'III', 'IV'])('un arma del escalón %s | cuesta lo que se junta en dos o tres locaciones de su nivel', (escalon) => {
		const vende = mercader();
		const cuesta = media(ARMAS[escalon].map((id) => precioDeVenta(vende, crear(id))));
		const deja = media(NIVELES[escalon].map((nivel) => media(ganancias(nivel))));

		expect(cuesta / deja).toBeGreaterThanOrEqual(2);
		expect(cuesta / deja).toBeLessThanOrEqual(3);
	});

	test('lo gastado vale menos y lo roto, casi nada', () => {
		const vende = mercader();
		const [entera, gastada, rota] = [1, 0.4, 0].map((fraccion) => {
			const espada = crear('long_sword');
			espada.durabilidad = Math.floor(espada.durabilidadMaxima * fraccion);
			return precioDeCompra(vende, espada);
		});

		expect(gastada).toBeLessThan(entera);
		expect(rota).toBeLessThanOrEqual(entera / 8);
	});

});

describe('el tope de la semana (BEC-2)', () => {

	/** Los que comercian, recién construidos. */
	function comerciantes(vecinos: readonly Actor[]): Actor[] {
		return vecinos.filter(({ comercio }) => comercio);
	}

	test.each<[string, number, () => readonly Actor[]]>([
		['la aldea', TOPE_SEMANAL_DE_LA_ALDEA, () => {
			const aldea = new AldeaFactory({ centro: { cx: 40, cy: 40, cz: 0, tx: 12, ty: 12 }, nivel: 3 });
			aldea.construir();
			return aldea.aldeanos;
		}],
		['el pueblo', TOPE_SEMANAL_DEL_PUEBLO, () => {
			const pueblo = new PuebloFactory({ centro: { cx: 40, cy: 40, cz: 0, tx: 12, ty: 12 }, nivel: 3 });
			pueblo.construir();
			return pueblo.vecinos;
		}],
	])('%s de nivel 3 | tiene su tope en monedas y, vaciada, a la semana vuelve a tenerlo y no más', (_lugar, tope, construir) => {
		mundo('tope');
		const suyos = comerciantes(construir());
		const total = (): number => suyos.reduce((suma, uno) => suma + monedasDe(uno), 0);
		expect(total()).toBe(tope * 3);

		suyos.forEach(({ inventarioComp }) => inventarioComp.items.filter(esMoneda).forEach((pila) => inventarioComp.items.splice(inventarioComp.items.indexOf(pila), 1)));
		expect(total()).toBe(0);
		suyos.forEach((uno) => reponer(uno, Tiempo.obtenerTranscurrido() + (DIAS_PARA_REPONER * MS_POR_DIA)));
		expect(total()).toBe(tope * 3);
		suyos.forEach((uno) => reponer(uno, Tiempo.obtenerTranscurrido() + (DIAS_PARA_REPONER * MS_POR_DIA)));
		expect(total()).toBe(tope * 3);
	});

	test.each([1, 2, 3, 4, 5, 6, 7, 8])('vender el botín de una locación de nivel %d, en promedio | no pasa del tope de su aldea', (nivel) => {
		const pagan = media(botinDeLocaciones(nivel, LOCACIONES).map(({ cofres, enemigos }) => loQuePagan([...cofres, ...enemigos])));

		expect(pagan).toBeLessThanOrEqual(TOPE_SEMANAL_DE_LA_ALDEA * nivel);
		// Y tampoco sobra: con unas cuantas locaciones, la aldea se queda sin monedas.
		expect(pagan * 6).toBeGreaterThan(TOPE_SEMANAL_DE_LA_ALDEA * nivel);
	});

});

describe('los encargos (BEC-3)', () => {

	test('los tres de una semana en una aldea de nivel 1 | pagan ≈ una semana de pan y una noche en la posada', () => {
		const pan = crear('bread');
		const semana = Math.ceil((HAMBRE_POR_DIA * 7) / pan.usoComp.alivia.hunger) * precioDeVenta(mercader(), pan);
		const noche = (EntidadFactory.crearEntidad('innkeeper') as Actor).posada.precio;
		const pagan = MAXIMO_DE_ENCARGOS * MONEDAS_POR_NIVEL * media(RegistroDeEncargos.todos().map(({ recompensa }) => recompensa.monedas));

		expect(pagan / (semana + noche)).toBeGreaterThan(0.85);
		expect(pagan / (semana + noche)).toBeLessThan(1.15);
	});

});

import Actor from '../../src/entidades/Actor';
import { completarCrafteo, motivoParaNoCraftear } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { completarRecoleccion, motivoParaNoRecolectar } from '../../src/entidades/recoleccion';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import { usarMediaDePrueba } from '../../src/mapa/invierno';
import Mapa from '../../src/mapa/Mapa';
import MinaFactory from '../../src/mapa/mina/MinaFactory';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';

/** Ahumar, secar y salar (spec `specs/archivo/55-agricultura-y-conservacion.md`, punto 5). */

const HORA = 3_600_000;
const DIA = 24 * HORA;

let jugador: Actor;

conTodoIluminado();

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function cuantos(id: string): number {
	return jugador.inventarioComp.items.filter((item) => item.id === id).reduce((total, { cantidad }) => total + cantidad, 0);
}

/** Un item recién hecho en un tile de la superficie, con esa feature (o ninguna). */
function enLaSuperficie(id: string, feature: string | null): Item {
	const lugar = tile(3, 3, 0);
	lugar.items.slice().forEach((item) => lugar.quitarItem(item));
	lugar.terreno = Definiciones.obtener('dirt_floor');
	lugar.feature = feature ? Definiciones.obtener(feature) : null;
	const item = EntidadFactory.crearItem(id as IdEntidad);
	lugar.agregarItem(item);
	return item;
}

beforeEach(() => {
	RNG.setSemilla('conservacion');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	usarMediaDePrueba(20);
	excavarArea(0, 0, 6, 6);
	jugador = actorEn('player', 2, 2);
	jugador.inventarioComp.items = [];
	useStore.setState({ player: jugador });
	calcularFOV(jugador);
});

afterEach(() => usarMediaDePrueba(null));

describe('cuánto aguanta', () => {

	test.each([
		['chunk_of_raw_meat', null, 1],
		['piece_of_smoked_meat', null, 30],
		['piece_of_smoked_meat', 'pantry', 60],
		['piece_of_smoked_fish', null, 30],
		['piece_of_dried_meat', null, 20],
		['handful_of_dried_berries', null, 60],
		['piece_of_salted_meat', null, 60],
	])('%s a 20 °C (%s) | %i días', (id, feature, dias) => {
		const item = enLaSuperficie(id, feature);

		Tiempo.avanzar((dias * DIA) - HORA);
		expect(item.podrido).toBe(false);
		Tiempo.avanzar(HORA);
		expect(item.podrido).toBe(true);
	});

});

describe('las recetas (CNS-1, CNS-2)', () => {

	test.each(['smoking_rack', 'drying_rack'])('%s | un mueble de carpintería 1, que se desarma', (id) => {
		expect(RegistroDeRecetas.obtener(id)).toMatchObject({ categoria: 'muebles', skill: 'woodworking', nivel: 1 });
		expect(Definiciones.obtener(id).desarmar).toBeDefined();
	});

	test.each<[string, string | null, [string, number][], number]>([
		['piece_of_smoked_meat', 'smoking_rack', [['chunk_of_raw_meat', 1], ['log', 2]], 4],
		['piece_of_smoked_fish', 'smoking_rack', [['chunk_of_raw_fish', 1], ['log', 2]], 4],
		['piece_of_dried_meat', 'drying_rack', [['chunk_of_raw_meat', 1]], 12],
		['handful_of_dried_berries', 'drying_rack', [['berry', 10]], 12],
		['piece_of_salted_meat', null, [['chunk_of_raw_meat', 1], ['salt', 2]], 0.5],
	])('%s | cerca de %s, con lo que pide', (id, cerca, componentes, horas) => {
		const receta = RegistroDeRecetas.obtener(id);
		expect(receta).toMatchObject({ skill: 'cooking', tiempo: horas * 3600 });
		componentes.forEach(([componente, cantidad]) => darle(componente, cantidad));
		if (cerca) {
			expect(motivoParaNoCraftear(jugador, receta)).toMatch(/to be next to/);
			tile(3, 3, 1).feature = Definiciones.obtener(cerca);
		}

		expect(motivoParaNoCraftear(jugador, receta)).toBeUndefined();
		completarCrafteo(jugador, receta);

		expect(cuantos(id)).toBe(1);
		componentes.forEach(([componente]) => expect(cuantos(componente)).toBe(0));
	});

	// Para el invierno (BSN-1 de `specs/archivo/65-balance-de-supervivencia.md`).
	test.each<[string, string, string, [string, number][], number]>([
		['batch_of_smoked_meat', 'piece_of_smoked_meat', 'smoking_rack', [['chunk_of_raw_meat', 8], ['log', 3]], 8],
		['batch_of_smoked_fish', 'piece_of_smoked_fish', 'smoking_rack', [['chunk_of_raw_fish', 8], ['log', 3]], 8],
		['batch_of_dried_meat', 'piece_of_dried_meat', 'drying_rack', [['chunk_of_raw_meat', 8]], 8],
		['batch_of_dried_berries', 'handful_of_dried_berries', 'drying_rack', [['berry', 50]], 5],
	])('%s | una tanda de %s, en lo que tarda una', (id, da, cerca, componentes, cantidad) => {
		const receta = RegistroDeRecetas.obtener(id);
		expect(receta.tiempo).toBe(RegistroDeRecetas.obtener(da).tiempo);
		componentes.forEach(([componente, cuanto]) => darle(componente, cuanto));
		tile(3, 3, 1).feature = Definiciones.obtener(cerca);

		completarCrafteo(jugador, receta);

		expect(cuantos(da)).toBe(cantidad);
		componentes.forEach(([componente]) => expect(cuantos(componente)).toBe(0));
	});

});

describe('la sal (CNS-3)', () => {

	test('el depósito | se cava, da sal y no vuelve', () => {
		const deposito = tile(3, 2, 1);
		deposito.feature = Definiciones.obtener('salt_deposit');
		expect(motivoParaNoRecolectar(jugador, deposito)).toBeDefined();

		darle('pickaxe');
		expect(motivoParaNoRecolectar(jugador, deposito)).toBeUndefined();
		completarRecoleccion(jugador, deposito, 'feature');

		expect(cuantos('salt')).toBeGreaterThan(0);
		expect(deposito.feature).toBeNull();
		expect(deposito.cambioEn).toBeUndefined();
	});

	test('en las galerías de la mina | hay depósitos que se pueden alcanzar', () => {
		const mina = new MinaFactory({ centro: { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 }, nivel: 1 });
		mina.construir();

		expect(mina.sal).toHaveLength(3);
		mina.sal.forEach((lugar) => {
			expect(lugar.feature.id).toBe('salt_deposit');
			expect(lugar.terreno.flags.has('INTRANSITABLE')).toBe(false);
			expect(lugar.posicion.cz).toBe(1);
		});
	});

	test('en la costa | es un recurso de la arena', () => {
		expect(RegistroDeBiomas.obtener('shore').recursos.sand.map((recurso) => ('feature' in recurso ? recurso.feature : null))).toContain('salt_deposit');
	});

});

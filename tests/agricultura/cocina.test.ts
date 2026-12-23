import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { curarPartes, tiempoParaCurarse } from '../../src/entidades/cuerpo';
import { completarCrafteo, motivoParaNoCraftear } from '../../src/entidades/crafteo/crafteo';
import { conoceReceta } from '../../src/entidades/crafteo/conocimiento';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { Skills, experienciaParaNivel } from '../../src/entidades/skills/Skills';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';

/** La cocina (spec `specs/archivo/55-agricultura-y-conservacion.md`, punto 4). */

const DIA = 24 * 3_600_000;

let jugador: Actor;

conTodoIluminado();

function ponerAlLado(feature: string): void {
	tile(3, 3, 1).feature = Definiciones.obtener(feature);
}

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function cuantos(id: string): number {
	return jugador.inventarioComp.items.filter((item) => item.id === id).reduce((total, { cantidad }) => total + cantidad, 0);
}

function cocinar(id: string): void {
	const receta = RegistroDeRecetas.obtener(id);
	expect(motivoParaNoCraftear(jugador, receta)).toBeUndefined();
	completarCrafteo(jugador, receta);
}

function saciedadDe(id: string): number {
	return Definiciones.obtener(id).usoComp.alivia.hunger;
}

beforeEach(() => {
	RNG.setSemilla('cocina');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 6, 6);
	jugador = actorEn('player', 2, 2);
	jugador.inventarioComp.items = [];
	useStore.setState({ player: jugador });
	calcularFOV(jugador);
});

describe('de las espigas al pan (COCI-1, COCI-2)', () => {

	test('el molinillo | seis piedras y algo con que martillar, sin skill', () => {
		expect(RegistroDeRecetas.obtener('quern')).toMatchObject({ componentes: [[{ id: 'stone', cantidad: 6 }]], herramientas: [{ cualidad: 'MARTILLAR' }] });
		expect(RegistroDeRecetas.obtener('quern').skill).toBeUndefined();
	});

	test('con espigas y el molinillo al lado | harina; sin él, no', () => {
		darle('wheat', 2);
		expect(motivoParaNoCraftear(jugador, RegistroDeRecetas.obtener('flour'))).toMatch(/quern/);

		ponerAlLado('quern');
		cocinar('flour');

		expect([cuantos('wheat'), cuantos('flour')]).toEqual([0, 1]);
	});

	test('con harina y agua junto al horno | pan, y el frasco vuelve vacío', () => {
		Skills.practicar(jugador, 'cooking', experienciaParaNivel(1));
		darle('flour');
		darle('flask_of_water');
		ponerAlLado('furnace');

		cocinar('bread');

		expect(['flour', 'flask_of_water', 'bread', 'empty_flask'].map(cuantos)).toEqual([0, 0, 1, 1]);
	});

	test('las de más nivel | se aprenden con la práctica', () => {
		const sabe = (id: string): boolean => conoceReceta(jugador, RegistroDeRecetas.obtener(id));
		expect(['flour', 'porridge', 'roasted_turnip'].map(sabe)).toEqual([true, true, true]);
		expect(['bread', 'onion_soup', 'stew'].map(sabe)).toEqual([false, false, false]);

		Skills.practicar(jugador, 'cooking', experienciaParaNivel(1));
		expect(['bread', 'onion_soup', 'stew'].map(sabe)).toEqual([true, true, false]);
		Skills.practicar(jugador, 'cooking', experienciaParaNivel(2));
		expect(sabe('stew')).toBe(true);
	});

});

describe('el guiso (COCI-2, COCI-4)', () => {

	test.each([['chunk_of_raw_meat', 'turnip'], ['chunk_of_raw_fish', 'onion']])('con %s y %s | tres raciones, y cada una alimenta bien', (carne, vegetal) => {
		Skills.practicar(jugador, 'cooking', experienciaParaNivel(2));
		['cooking_pot', carne, vegetal, 'flask_of_unboiled_water'].forEach((id) => darle(id));
		ponerAlLado('campfire');

		cocinar('stew');

		expect(cuantos('stew')).toBe(3);
		for (let racion = 1; racion <= 3; racion++) {
			Efectos.quitar(jugador, 'well_fed');
			jugador.carencias.hunger = 500;
			expect(Acciones.usar(jugador, jugador.inventarioComp.items.find(({ id }) => id === 'stew'))).toBe(true);
			expect(Efectos.activos(jugador).some(({ id }) => id === 'well_fed')).toBe(true);
			expect(cuantos('stew')).toBe(3 - racion);
		}
	});

	test('una comida compuesta | rinde más que sus ingredientes por separado', () => {
		expect(3 * saciedadDe('stew')).toBeGreaterThan(saciedadDe('piece_of_roasted_meat') + saciedadDe('turnip'));
		expect(saciedadDe('onion_soup')).toBeGreaterThan(2 * saciedadDe('onion'));
		expect(saciedadDe('roasted_turnip')).toBeGreaterThan(saciedadDe('turnip'));
	});

});

describe('bien alimentado (COCI-3)', () => {

	test('recupera un 10 % más de stamina', () => {
		const antes = Stats.valor(jugador, 'recuperacionDeStamina');

		Efectos.aplicar(jugador, 'well_fed');

		expect(Stats.valor(jugador, 'recuperacionDeStamina')).toBeCloseTo(antes * 1.1);
	});

	test('las partes se curan un 10 % más rápido', () => {
		const daño = (): number => jugador.partes.torso;
		jugador.partes = { torso: 5 };
		const tardaba = tiempoParaCurarse(jugador, 'torso');
		curarPartes(jugador, DIA / 24, false);
		const curado = 5 - daño();

		jugador.partes = { torso: 5 };
		Efectos.aplicar(jugador, 'well_fed');
		expect(tiempoParaCurarse(jugador, 'torso')).toBeCloseTo(tardaba / 1.1);
		curarPartes(jugador, DIA / 24, false);

		expect(5 - daño()).toBeCloseTo(curado * 1.1);
	});

	test('guardar y cargar | conserva la comida y su frescura', () => {
		darle('stew', 3);
		Tiempo.avanzar(DIA);
		const [guiso] = jugador.inventarioComp.items;
		const falta = guiso.restanteParaPudrirse;

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		const [cargado] = useStore.getState().player.inventarioComp.items;
		expect(cargado).toMatchObject({ id: 'stew', cantidad: 3 });
		expect(cargado.restanteParaPudrirse).toBe(falta);
	});

});

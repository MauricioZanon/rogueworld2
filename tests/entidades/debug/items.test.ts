import Actor from '../../../src/entidades/Actor';
import { recetasConocidas } from '../../../src/entidades/crafteo/conocimiento';
import { RegistroDeRecetas } from '../../../src/entidades/crafteo/RegistroDeRecetas';
import { aprenderHechizosSinReglas, aprenderRecetasSinReglas, darItem, darItemsDelClaro, definicionesDeItems, quitarItem } from '../../../src/entidades/debug/items';
import { fuenteDelEquipo, itemEn, itemsEquipados, ponerEquipo } from '../../../src/entidades/equipo';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { pesoCargado } from '../../../src/entidades/inventario';
import { hechizosConocidos } from '../../../src/entidades/magia/conocimiento';
import { RegistroDeHechizos } from '../../../src/entidades/magia/RegistroDeHechizos';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { useStore } from '../../../src/store/store';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../../src/utils/partida/nuevaPartida';
import RNG from '../../../src/utils/RNG/RNG';

let jugador: Actor;

function cantidadDe(actor: Actor, id: string): number {
	return actor.inventarioComp.items.filter((item) => item.idDefinicion === id).reduce((total, item) => total + item.cantidad, 0);
}

beforeEach(() => {
	Eventos.reiniciar();
	RNG.setSemilla('debug de items');
	comenzarNuevaPartida();
	jugador = useStore.getState().player as Actor;
});

describe('Spawn item (DBGI-1)', () => {

	test('lista todos los items de los datos, por nombre', () => {
		const nombres = definicionesDeItems().map((item) => item.nombreComp.nombre);
		expect(nombres).toEqual([...nombres].sort((a, b) => a.localeCompare(b)));
		expect(definicionesDeItems().map(({ id }) => id)).toContain('arrow');
	});

	test('las pilas se juntan con las del inventario', () => {
		darItem(jugador, 'arrow', 5);
		darItem(jugador, 'arrow', 20);
		expect(cantidadDe(jugador, 'arrow')).toBe(25);
		expect(jugador.inventarioComp.items.filter((item) => item.idDefinicion === 'arrow')).toHaveLength(1);
	});

	test('un item que no se apila se crea tantas veces como se pide', () => {
		darItem(jugador, 'rusty_dagger', 3);
		expect(jugador.inventarioComp.items.filter((item) => item.idDefinicion === 'rusty_dagger')).toHaveLength(3);
	});

	test('lo agrega aunque pase del peso máximo', () => {
		darItem(jugador, 'log', 100);
		expect(cantidadDe(jugador, 'log')).toBe(100);
		expect(pesoCargado(jugador)).toBeGreaterThan(Stats.valor(jugador, 'pesoMaximo'));
	});

	test('al suelo, va al tile del jugador', () => {
		darItem(jugador, 'stone', 4, true);
		const tile = Mapa.obtenerTile(jugador.posicion);
		expect(tile.items.some((item) => item.idDefinicion === 'stone' && item.cantidad >= 4)).toBe(true);
	});

});

describe('Remove item (DBGI-2)', () => {

	test('saca un item puesto: no queda ni en el inventario ni en la ranura, y pierde sus modificadores', () => {
		const espada = EntidadFactory.crearItem('short_sword');
		ponerEquipo(jugador, espada);
		expect(itemsEquipados(jugador)).toContain(espada);

		expect(quitarItem(jugador, espada)).toBe(true);

		expect(itemsEquipados(jugador)).not.toContain(espada);
		expect(itemEn(jugador, 'manoPrincipal')).toBeUndefined();
		expect(jugador.inventarioComp.items).not.toContain(espada);
		expect(jugador.modificadores.some((modificador) => modificador.fuente === fuenteDelEquipo(espada))).toBe(false);
	});

});

describe('Learn recipes and spells (DBGI-3, DBGI-4)', () => {

	test('todas las recetas y todos los hechizos', () => {
		aprenderRecetasSinReglas(jugador);
		aprenderHechizosSinReglas(jugador);
		expect(recetasConocidas(jugador)).toHaveLength(RegistroDeRecetas.todas().length);
		expect(hechizosConocidos(jugador)).toHaveLength(RegistroDeHechizos.todos().length);
	});

	test('un hechizo de nivel alto, sin el nivel de la escuela, avisa con aprenderHechizos', () => {
		const avisos = jest.fn();
		Eventos.suscribir('aprenderHechizos', avisos);
		const conNivel = RegistroDeHechizos.todos().find((hechizo) => (hechizo.nivel ?? 0) > 1);
		expect(aprenderHechizosSinReglas(jugador, [conNivel.id])).toHaveLength(1);
		expect(hechizosConocidos(jugador).map(({ id }) => id)).toContain(conNivel.id);
		expect(avisos).toHaveBeenCalledTimes(1);
		expect(aprenderHechizosSinReglas(jugador, [conNivel.id])).toHaveLength(0);
	});

});

describe('Guardar y cargar', () => {

	test('conserva los items, las recetas y los hechizos dados con el debug', () => {
		darItem(jugador, 'arrow', 30);
		aprenderRecetasSinReglas(jugador);
		aprenderHechizosSinReglas(jugador);

		const cargado = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(cantidadDe(cargado, 'arrow')).toBe(cantidadDe(jugador, 'arrow'));
		expect(recetasConocidas(cargado)).toHaveLength(RegistroDeRecetas.todas().length);
		expect(hechizosConocidos(cargado)).toHaveLength(RegistroDeHechizos.todos().length);
	});

});

describe('Give the old starting items (BSI-2 de `specs/archivo/65-balance-de-supervivencia.md`)', () => {

	test('da las piedras, las ramas, las herramientas, los pergaminos y la fibra que había en el claro', () => {
		const antes = jugador.inventarioComp.items.reduce((total, { cantidad }) => total + cantidad, 0);

		darItemsDelClaro(jugador);

		const cantidades = ['stone', 'branch', 'axe', 'pickaxe', 'scroll_of_light', 'scroll_of_fire_dart', 'plant_fiber'].map((id) => cantidadDe(jugador, id));
		expect(cantidades).toEqual([5, 2, 1, 1, 1, 1, 8]);
		expect(jugador.inventarioComp.items.reduce((total, { cantidad }) => total + cantidad, 0)).toBe(antes + 19);
	});

});

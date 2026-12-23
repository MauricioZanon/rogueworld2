import Acciones from '../../src/entidades/acciones/Acciones';
import { motivoParaNoUsar } from '../../src/entidades/acciones/Usar';
import Actor from '../../src/entidades/Actor';
import { motivoParaConstruirEn, SOLO_EN_TIERRA } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario, quitarDelInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { congelado, DESCONGELAR, factorDeTemperatura, ritmoDePudrirse } from '../../src/entidades/perecedero';
import { serializarItem } from '../../src/entidades/serializacion';
import { usarMediaDePrueba } from '../../src/mapa/invierno';
import Mapa from '../../src/mapa/Mapa';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { capturarPartida, migrarDe6, restaurarPartida, validarPartida } from '../../src/utils/partida/guardado';
import RNG from '../../src/utils/RNG/RNG';
import { diaDeJuego } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { actorEn, excavarArea, local, tile } from '../entidades/AI-states/mapaDePrueba';

/** Pudrirse según la temperatura (spec `specs/archivo/55-agricultura-y-conservacion.md`, punto 1). */

const HORA = 3_600_000;
const DIA = 24 * HORA;

function crear(id: string, cantidad = 1): Item {
	return EntidadFactory.crearItem(id as IdEntidad, cantidad);
}

/** Pone una feature en el tile y adentro, un item nuevo. */
function enElTile(x: number, y: number, z: number, feature: string | null, id = 'chunk_of_raw_meat'): Item {
	tile(x, y, z).feature = feature ? EntidadFactory.obtenerDefinicion(feature as IdEntidad) : null;
	return tile(x, y, z).agregarItem(crear(id));
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('podrirse según la temperatura');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	usarMediaDePrueba(20);
	excavarArea(0, 0, 6, 6);
	excavarArea(0, 0, 6, 6, 0);
	for (let x = 0; x <= 6; x++) {
		for (let y = 0; y <= 6; y++) tile(x, y, 0).feature = null;
	}
	jugador = actorEn('player', 1, 1, 0);
});

afterAll(() => usarMediaDePrueba(null));

describe('el factor de la temperatura (PUD-1, PUD-2)', () => {

	test.each([[-10, 0], [-0.1, 0], [0, 0.25], [4.9, 0.25], [5, 0.5], [14.9, 0.5], [15, 1], [24.9, 1], [25, 1.5], [40, 1.5]])('a %p °C | %p', (media, factor) => {
		expect(factorDeTemperatura(media)).toBe(factor);
	});

	test.each([[20, 1], [10, 2], [2, 4]])('carne cruda a %p °C | se pudre en %p días', (media, dias) => {
		usarMediaDePrueba(media);
		const carne = enElTile(3, 3, 0, null);

		expect(carne.restanteParaPudrirse).toBe(dias * DIA);
		Tiempo.avanzar((dias * DIA) - HORA);
		expect(carne.podrido).toBe(false);
		Tiempo.avanzar(HORA);
		expect(carne.podrido).toBe(true);
		expect(carne.restanteParaPudrirse).toBe(0);
	});

	test('a 30 °C | se pudre en 16 horas', () => {
		usarMediaDePrueba(30);
		const carne = enElTile(3, 3, 0, null);

		Tiempo.avanzar(15.9 * HORA);
		expect(carne.podrido).toBe(false);
		Tiempo.avanzar(0.1 * HORA);
		expect(carne.podrido).toBe(true);
	});

	test('bajo tierra | en 2 días; en un sótano de raíces bajo tierra, en 8', () => {
		const suelta = enElTile(3, 3, 1, null);
		const guardada = enElTile(4, 3, 1, 'root_cellar');

		Tiempo.avanzar((2 * DIA) - HORA);
		expect(suelta.podrido).toBe(false);
		Tiempo.avanzar(HORA);
		expect(suelta.podrido).toBe(true);
		Tiempo.avanzar((6 * DIA) - HORA);
		expect(guardada.podrido).toBe(false);
		Tiempo.avanzar(HORA);
		expect(guardada.podrido).toBe(true);
	});

	test('la temperatura cambia de un día a otro | cuenta la de cada día', () => {
		// La partida empieza a mediodía: medio día a 10 °C y, desde la medianoche, a 20.
		usarMediaDePrueba((_posicion, momento) => (diaDeJuego(momento) === 0 ? 10 : 20));
		const carne = enElTile(3, 3, 0, null);

		Tiempo.avanzar(DIA);
		expect(carne.podrido).toBe(false);
		expect(carne.podredumbre).toBe(18 * 3600);
	});

	test('mirarlo muchas veces o una sola | da lo mismo', () => {
		const mirada = enElTile(3, 3, 1, 'pantry');
		const olvidada = enElTile(4, 3, 1, 'pantry');

		for (let i = 0; i < 500; i++) {
			Tiempo.avanzar(1234);
			expect(mirada.podrido).toBe(false);
		}
		expect(olvidada.podrido).toBe(false);
		expect(mirada.podredumbre).toBeCloseTo(olvidada.podredumbre, 6);
	});

});

describe('cambiar de lugar', () => {

	test('un día en el sótano y después al inventario | cada rato cuenta con lo suyo', () => {
		const pan = enElTile(2, 1, 0, 'root_cellar', 'bread');
		Tiempo.avanzar(DIA);

		agregarAlInventario(jugador, tile(2, 1, 0).quitarItem(pan));
		expect(pan.podredumbre).toBe(DIA / 1000 / 4);
		Tiempo.avanzar(DIA);
		expect(pan.podrido).toBe(false);
		expect(pan.podredumbre).toBe(DIA / 1000 * 1.25);
	});

	test('ponerle una despensa encima | lo de antes cuenta sin ella', () => {
		const pan = enElTile(3, 3, 0, null, 'bread');
		Tiempo.avanzar(DIA);
		tile(3, 3, 0).feature = EntidadFactory.obtenerDefinicion('pantry' as IdEntidad);
		Tiempo.avanzar(DIA);

		expect(ritmoDePudrirse(pan)).toBe(0.5);
		expect(pan.podrido).toBe(false);
		expect(pan.podredumbre).toBe(DIA / 1000 * 1.5);
	});

	test('lo que lleva un actor | se pudre según dónde está el actor', () => {
		const pan = agregarAlInventario(jugador, crear('bread'));
		expect(ritmoDePudrirse(pan)).toBe(1);

		tile(1, 1, 0).actor = null;
		tile(1, 1, 1).actor = jugador;

		expect(ritmoDePudrirse(pan)).toBe(0.5);
	});

	test('una parte de una pila | está tan podrida como la pila', () => {
		const pila = agregarAlInventario(jugador, crear('berry', 6));
		Tiempo.avanzar(DIA);
		const parte = quitarDelInventario(jugador, pila, 2);

		expect(parte.podredumbre).toBe(DIA / 1000);
		expect(pila.podredumbre).toBe(DIA / 1000);
	});

});

describe('el frío (PUD-2)', () => {

	beforeEach(() => usarMediaDePrueba(-5));

	test('la carne en invierno | se congela: no se pudre ni se come', () => {
		const carne = agregarAlInventario(jugador, crear('chunk_of_raw_meat'));
		jugador.carencias.hunger = 500;
		Tiempo.avanzar(30 * DIA);

		expect(carne.congelado).toBe(true);
		expect(carne.podrido).toBe(false);
		expect(carne.podredumbre).toBe(0);
		expect(carne.restanteParaPudrirse).toBe(Infinity);
		expect(carne.nombreConCantidad()).toBe('chunk of raw meat (frozen)');
		expect(motivoParaNoUsar(jugador, carne)).toBe('It\'s frozen solid.');
		expect(Acciones.usar(jugador, carne)).toBe(false);
	});

	test('junto a una fogata | se descongela en una hora', () => {
		const carne = enElTile(4, 4, 0, null);
		Tiempo.avanzar(DIA);
		expect(congelado(carne)).toBe(true);

		tile(5, 4, 0).feature = EntidadFactory.obtenerDefinicion('campfire');
		Tiempo.avanzar(DESCONGELAR - 1);
		expect(congelado(carne)).toBe(true);
		Tiempo.avanzar(1);
		expect(congelado(carne)).toBe(false);
		expect(carne.podredumbre).toBe(0);
	});

	test('la fogata que se apaga | lo vuelve a congelar', () => {
		tile(5, 4, 0).feature = EntidadFactory.obtenerDefinicion('campfire');
		const carne = enElTile(4, 4, 0, null);
		Tiempo.avanzar(4 * HORA);
		tile(5, 4, 0).feature = null;

		expect(congelado(carne)).toBe(false);
		// Al lado del fuego no hace menos de 0 °C.
		expect(carne.podredumbre).toBe(3600);
		Tiempo.avanzar(1);
		expect(congelado(carne)).toBe(true);
	});

	test('cuando sube la temperatura | tarda una hora en descongelarse y después se pudre', () => {
		usarMediaDePrueba((_posicion, momento) => (diaDeJuego(momento) === 0 ? -5 : 20));
		const carne = enElTile(4, 4, 0, null);

		Tiempo.avanzar(12.5 * HORA);
		expect(congelado(carne)).toBe(true);
		Tiempo.avanzar(1.5 * HORA);
		expect(congelado(carne)).toBe(false);
		expect(carne.podredumbre).toBe(3600);
	});

	test('bajo tierra | no se congela', () => {
		const carne = enElTile(4, 4, 1, null);
		Tiempo.avanzar(DIA);

		expect(congelado(carne)).toBe(false);
	});

	test('lo que ya estaba podrido | sigue podrido, no congelado', () => {
		const carne = agregarAlInventario(jugador, crear('chunk_of_raw_meat'));
		carne.podredumbre = carne.perecedero;
		Tiempo.avanzar(DIA);

		expect(carne.nombreConCantidad()).toBe('chunk of raw meat (rotten)');
	});

	test('en la partida, el jugador al lado de la fogata una hora | puede comerla', () => {
		const carne = agregarAlInventario(jugador, crear('chunk_of_raw_meat'));
		Tiempo.avanzar(DIA);
		expect(carne.congelado).toBe(true);
		tile(2, 1, 0).feature = EntidadFactory.obtenerDefinicion('campfire');
		jugador.carencias.hunger = 500;

		for (let i = 0; i < 61; i++) {
			Tiempo.avanzar(60_000);
			EventManager.accionDelJugador(() => true);
		}

		expect(motivoParaNoUsar(jugador, carne)).toBeUndefined();
	});

});

describe('guardar, cargar y descargar', () => {

	test('un item en un chunk descargado | se pone al día al volver', () => {
		const posicion = local(3, 3, 0);
		tile(3, 3, 0).agregarItem(crear('bread'));
		Tiempo.avanzar(DIA);
		const lejos = { cx: 100, cy: 100, cz: 0 };
		while (Mapa.existeChunk(posicion)) Mapa.descargarLejanos(lejos);
		Tiempo.avanzar(3 * DIA);

		const pan = Mapa.obtenerTile(posicion).items[0];

		expect(pan.podrido).toBe(false);
		expect(pan.podredumbre).toBe(4 * DIA / 1000);
		Tiempo.avanzar(DIA);
		expect(pan.podrido).toBe(true);
	});

	test('guardar y cargar | conserva la podredumbre y lo congelado', () => {
		usarMediaDePrueba((_posicion, momento) => (diaDeJuego(momento) < 2 ? 20 : -5));
		const pan = agregarAlInventario(jugador, crear('bread'));
		tile(3, 3, 0).agregarItem(crear('chunk_of_raw_meat'));
		Tiempo.avanzar(2 * DIA);
		expect(pan.congelado).toBe(true);
		const { podredumbre } = pan;

		const cargado = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		const panCargado = cargado.inventarioComp.items.find((item) => item.podredumbre === podredumbre);
		expect(podredumbre).toBe(1.5 * DIA / 1000);
		expect(panCargado.id).toBe('bread');
		expect(panCargado.congelado).toBe(true);
		expect(Mapa.obtenerTile(local(3, 3, 0)).items[0].podrido).toBe(true);
	});

	test('una partida de la versión 6 | carga con la misma frescura', () => {
		Tiempo.avanzar(10 * DIA);
		agregarAlInventario(jugador, crear('chunk_of_raw_meat'));
		tile(3, 3, 0).agregarItem(crear('berry', 3));
		const partida = JSON.parse(JSON.stringify(capturarPartida()));
		// Como se guardaba antes: cuándo se pudre, en ms de la partida.
		const comoAntes = (item: Record<string, unknown>, falta: number): void => {
			delete item.podredumbre;
			delete item.revisadoEn;
			item.vence = (10 * DIA) + falta;
		};
		partida.version = 6;
		const guardados = partida.actores[0].inventario as Record<string, unknown>[];
		guardados.filter(({ definicion }) => definicion === 'bread').forEach((item) => comoAntes(item, DIA));
		guardados.filter(({ definicion }) => definicion === 'chunk_of_raw_meat').forEach((item) => comoAntes(item, 6 * HORA));
		const conBayas = partida.chunks.flatMap(({ tiles }: { tiles: { items?: Record<string, unknown>[] }[] }) => tiles)
			.flatMap(({ items }: { items?: Record<string, unknown>[] }) => items ?? []).find(({ definicion }: { definicion?: string }) => definicion === 'berry');
		comoAntes(conBayas, -HORA);
		const copia = JSON.stringify(partida);

		const cargado = restaurarPartida(partida);

		const items = cargado.inventarioComp.items;
		expect(items.find(({ id }) => id === 'bread').restanteParaPudrirse).toBe(DIA);
		expect(items.find(({ id }) => id === 'chunk_of_raw_meat').restanteParaPudrirse).toBe(6 * HORA);
		expect(Mapa.obtenerTile(local(3, 3, 0)).items[0].podrido).toBe(true);
		// La migración no cambia lo que recibe, y no deja `vence`.
		expect(JSON.stringify(partida)).toBe(copia);
		expect(JSON.stringify(validarPartida(partida))).not.toContain('vence');
		expect(migrarDe6(partida).version).toBe(7);
	});

	test('un item que no se pudre | no guarda nada', () => {
		expect(serializarItem(crear('stone'))).not.toHaveProperty('podredumbre');
	});

});

describe('la despensa y el sótano de raíces (PUD-3)', () => {

	test('el sótano | en la superficie, solo en tierra; bajo tierra, en cualquier piso', () => {
		const receta = RegistroDeRecetas.obtener('root_cellar');
		const lugar = tile(2, 1, 0);

		expect(motivoParaConstruirEn(jugador, lugar, receta)).toBeUndefined();
		lugar.terreno = EntidadFactory.obtenerDefinicion('grass_floor');
		expect(motivoParaConstruirEn(jugador, lugar, receta)).toBe(SOLO_EN_TIERRA);
		expect(motivoParaConstruirEn(jugador, lugar)).toBeUndefined();

		tile(1, 1, 0).actor = null;
		tile(1, 1, 1).actor = jugador;
		tile(2, 1, 1).terreno = EntidadFactory.obtenerDefinicion('stone_floor');
		expect(motivoParaConstruirEn(jugador, tile(2, 1, 1), receta)).toBeUndefined();
	});

	test('lo que conservan | la despensa, la mitad; el sótano, la cuarta parte; el cofre, nada', () => {
		expect(ritmoDePudrirse(enElTile(3, 3, 0, 'pantry'))).toBe(0.5);
		expect(ritmoDePudrirse(enElTile(4, 3, 0, 'root_cellar'))).toBe(0.25);
		expect(ritmoDePudrirse(enElTile(5, 3, 0, 'wooden_chest'))).toBe(1);
	});

});

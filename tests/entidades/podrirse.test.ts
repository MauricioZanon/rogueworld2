import Acciones from '../../src/entidades/acciones/Acciones';
import { consumir } from '../../src/entidades/acciones/Usar';
import Morir from '../../src/entidades/acciones/Morir';
import Actor from '../../src/entidades/Actor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario, quitarDelInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { Necesidades } from '../../src/entidades/necesidades/Necesidades';
import { completarRecoleccion } from '../../src/entidades/recoleccion';
import { deserializar, deserializarItem, serializar, serializarItem } from '../../src/entidades/serializacion';
import Mapa from '../../src/mapa/Mapa';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from './AI-states/mapaDePrueba';

conTodoIluminado();

/** La comida que se pudre (spec `specs/archivo/19-heridas-y-enfermedades.md`, punto 3). */

const SEGUNDO = 1000;
const HORA = 3600 * SEGUNDO;
const DIA = 24 * HORA;

function crear(id: IdEntidad, cantidad = 1): Item {
	return EntidadFactory.crearItem(id, cantidad);
}

function pasar(milisegundos: number): void {
	Tiempo.avanzar(milisegundos);
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('podrirse');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 6, 6);
	jugador = actorEn('player', 2, 2);
});

describe('cuándo se pudre (POD-1)', () => {

	test('un pan nuevo | no está podrido; pasado su tiempo, sí', () => {
		const pan = crear('bread');

		expect(pan.vence).toBe(Tiempo.obtenerTranscurrido() + (pan.perecedero * SEGUNDO));
		expect(pan.podrido).toBe(false);
		expect(pan.restanteParaPudrirse).toBe(pan.perecedero * SEGUNDO);
		pasar(pan.perecedero * SEGUNDO);
		expect(pan.podrido).toBe(true);
		expect(pan.restanteParaPudrirse).toBe(0);
	});

	test('un item que no es perecedero | nunca se pudre', () => {
		const frasco = crear('flask_of_water');
		pasar(365 * DIA);

		expect(frasco.vence).toBeUndefined();
		expect(frasco.podrido).toBe(false);
		expect(frasco.restanteParaPudrirse).toBeUndefined();
	});

	test('el nombre | dice que está podrido', () => {
		const bayas = crear('berry', 3);
		pasar(bayas.perecedero * SEGUNDO);

		expect(bayas.nombreConCantidad()).toBe('3 berries (rotten)');
		expect(crear('bread').nombreConCantidad()).toBe('bread');
	});

});

describe('las pilas (POD-2)', () => {

	test('1 baya a punto de pudrirse con 3 frescas | una pila de 4 con el promedio pesado', () => {
		const vieja = crear('berry');
		pasar(DIA);
		const frescas = crear('berry', 3);
		const esperado = Math.round(((vieja.vence * 1) + (frescas.vence * 3)) / 4);

		const pila = agregarAlInventario(jugador, frescas);
		agregarAlInventario(jugador, vieja);

		expect(pila.cantidad).toBe(4);
		expect(pila.vence).toBe(esperado);
	});

	test('una baya podrida y una fresca | no se juntan, ni en el inventario ni en el tile', () => {
		const podrida = crear('berry');
		pasar(podrida.perecedero * SEGUNDO);
		const fresca = crear('berry');

		agregarAlInventario(jugador, podrida);
		agregarAlInventario(jugador, fresca);
		const suelo = tile(4, 4);
		suelo.agregarItem(crear('berry'));
		const otraPodrida = crear('berry');
		otraPodrida.vence = 0;
		suelo.agregarItem(otraPodrida);

		expect(jugador.inventarioComp.items.filter((item) => item.id === 'berry')).toHaveLength(2);
		expect(suelo.items).toHaveLength(2);
	});

	test('separar 2 de una pila | conserva su vence', () => {
		const bayas = crear('berry', 5);
		pasar(HORA);

		expect(bayas.separar(2).vence).toBe(bayas.vence);
		agregarAlInventario(jugador, bayas);
		expect(quitarDelInventario(jugador, bayas, 1).vence).toBe(bayas.vence);
	});

});

describe('guardar y cargar (POD-3)', () => {

	test('un pan en el inventario y una baya en el piso | conservan su vence y se pudren a la misma hora', () => {
		const pan = agregarAlInventario(jugador, crear('bread'));
		pasar(2 * DIA);
		const baya = crear('berry');
		const vencePan = pan.vence;

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));
		const bayaCopia = deserializarItem(JSON.parse(JSON.stringify(serializarItem(baya))), 'del tile de prueba');

		expect(copia.inventarioComp.items.find((item) => item.id === 'bread').vence).toBe(vencePan);
		expect(bayaCopia.vence).toBe(baya.vence);
	});

	test('un item perecedero guardado sin vence (una partida vieja) | se pudre como uno nuevo', () => {
		const datos = serializarItem(crear('bread'));
		delete datos.vence;

		expect(deserializarItem(datos, 'de prueba').podrido).toBe(false);
	});

});

describe('comer podrido (POD-4, POD-6)', () => {

	test('carne podrida | alivia el hambre, intoxica y el evento lo dice', () => {
		const usos: EventosDeJuego['usar'][] = [];
		Eventos.suscribir('usar', (datos) => usos.push(datos));
		const carne = agregarAlInventario(jugador, crear('chunk_of_raw_meat'));
		jugador.carencias.hunger = 500;
		pasar(DIA);

		consumir(jugador, carne);

		expect(Necesidades.carencia(jugador, 'hunger')).toBe(500 - 120);
		expect(Efectos.tiene(jugador, 'sick')).toBe(true);
		expect(usos[0].podrido).toBe(true);
	});

	test('carne fresca | no intoxica', () => {
		jugador.carencias.hunger = 500;

		consumir(jugador, agregarAlInventario(jugador, crear('chunk_of_raw_meat')));

		expect(Efectos.tiene(jugador, 'sick')).toBe(false);
	});

	test('el antídoto | quita la intoxicación', () => {
		Efectos.aplicar(jugador, 'sick');

		expect(Acciones.usar(jugador, agregarAlInventario(jugador, crear('antidote')))).toBe(true);

		expect(Efectos.tiene(jugador, 'sick')).toBe(false);
	});

});

describe('carnear un cadáver (POD-5)', () => {

	function ciervoMuerto(): Tile {
		Morir(actorEn('deer', 3, 2));
		return tile(3, 2);
	}

	test('un ciervo muerto hace más de un día | da carne podrida', () => {
		const elTile = ciervoMuerto();
		pasar(DIA + HORA);

		const { obtenidos, enElSuelo } = completarRecoleccion(jugador, elTile, 'item', 'deer_corpse');

		const carne = [...obtenidos, ...enElSuelo].find((item) => item.id === 'chunk_of_raw_meat');
		expect(carne.podrido).toBe(true);
	});

	test('un ciervo recién muerto | da carne fresca, que se pudre cuando se pudría el cadáver', () => {
		const elTile = ciervoMuerto();
		const vence = elTile.items.find((item) => item.id === 'deer_corpse').vence;
		pasar(HORA);

		const { obtenidos, enElSuelo } = completarRecoleccion(jugador, elTile, 'item', 'deer_corpse');

		const carne = [...obtenidos, ...enElSuelo].find((item) => item.id === 'chunk_of_raw_meat');
		expect(carne.podrido).toBe(false);
		expect(carne.vence).toBe(vence);
		expect([...obtenidos, ...enElSuelo].find((item) => item.id === 'hide').vence).toBeUndefined();
	});

});

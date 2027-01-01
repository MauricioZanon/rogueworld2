import Acciones from '../../src/entidades/acciones/Acciones';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import type Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import { esCria, mediodiaDe } from '../../src/entidades/ganado';
import { ganadoDe, jefeDe } from '../../src/entidades/registroDeSeguidores';
import { corralAlQueDa, corralDe, diasDeForraje, NovedadDelGanado } from '../../src/mapa/corrales';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { diaDeJuego } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { ausentarse, campo, corral, cuantos, darle, dejar, DIA, INVIERNO, mansoEn, poner, quedarse, soltarElTiempo, tile, VERANO } from './corralDePrueba';

/** El corral, el forraje, lo que dan y las crías (spec `specs/archivo/68-domar-y-criar.md`, puntos 2 y 3). */

let jugador: Actor;
let novedades: NovedadDelGanado[];

beforeAll(() => Definiciones.recargar());
beforeEach(() => {
	jugador = campo();
	novedades = [];
	Eventos.suscribir('novedadesDelGanado', (datos) => novedades.push(...datos.novedades));
});
afterEach(soltarElTiempo);

const ESQUINAS = [[2, 2], [6, 2], [2, 6], [6, 6]];

/** Cuatro ovejas en un corral de 5 × 5 desde (2, 2), con un comedero en el medio. */
function cuatroOvejas(fardos = 0, piso: Parameters<typeof poner>[2] = 'grass_floor'): Actor[] {
	corral(2, 2, 5, 5, piso);
	poner(4, 4, piso, 'trough');
	if (fardos) dejar(4, 4, 'bundle_of_hay', fardos);
	return ESQUINAS.map(([x, y]) => mansoEn(jugador, 'sheep', x, y));
}

test('el mediodía de un día cae en ese día', () => {
	[0, 1, 15, 200].forEach((dia) => expect(diaDeJuego(mediodiaDe(dia))).toBe(dia));
});

describe('el corral (COR-1, COR-2)', () => {

	test('encierra lo que rodean el cerco y la tranquera; abierta, no está cerrado; sin un tramo, es campo', () => {
		const tranquera = corral(2, 2, 5, 5);
		expect(corralDe(tile(3, 3))).toMatchObject({ cerrado: true });
		expect(corralDe(tile(3, 3)).tiles.size).toBe(25);
		expect(corralDe(tile(12, 12))).toBeNull();
		tile(8, 4).actor = jugador;
		tile(12, 12).actor = null;
		expect(Acciones.abrir(jugador, tranquera)).toBe(true);
		expect(tranquera.terreno.id).toBe('open_fence_gate');
		expect(corralDe(tile(3, 3))).toMatchObject({ cerrado: false });
		poner(1, 3, 'dirt_floor');
		expect(corralDe(tile(3, 3))).toBeNull();
	});

	test('mirar la tranquera da el corral con ganado', () => {
		const tranquera = corral(2, 2, 5, 5);
		mansoEn(jugador, 'goat', 3, 3);
		expect(corralAlQueDa(tranquera)).toBe(corralDe(tile(3, 3)));
	});

	test('un manso deambula por su corral y no sale, tampoco con la tranquera abierta', () => {
		const tranquera = corral(2, 2, 5, 5);
		const oveja = mansoEn(jugador, 'sheep', 6, 4);
		tranquera.terreno = Definiciones.obtener('open_fence_gate');
		const adentro = corralDe(tile(3, 3)).tiles;
		const visitados = new Set();
		for (let i = 0; i < 200; i++) {
			oveja.aiComp.estados.idle.actuar(oveja);
			visitados.add(Mapa.obtenerTile(oveja.posicion));
		}
		expect([...visitados].every((uno) => adentro.has(uno as never))).toBe(true);
		expect(visitados.size).toBeGreaterThan(5);
	});
});

describe('comer (COR-3 a COR-7)', () => {

	test('5 × 5 de pasto alimenta 4 ovejas en verano, sin comedero', () => {
		Tiempo.fijarTranscurrido(VERANO);
		corral(2, 2, 5, 5);
		const ovejas = ESQUINAS.map(([x, y]) => mansoEn(jugador, 'sheep', x, y));
		quedarse(ovejas, 15);
		expect(ovejas.map(({ corral: estado }) => estado.sinComer)).toEqual([0, 0, 0, 0]);
		expect(novedades).toEqual([]);
	});

	test.each([['bajo techo', 'roofed_dirt_floor', 7], ['a la intemperie', 'grass_floor', 3]] as const)('en invierno, %s, 30 fardos alcanzan para los días justos', (_caso, piso, dias) => {
		Tiempo.fijarTranscurrido(INVIERNO);
		const ovejas = cuatroOvejas(30, piso);
		expect(diasDeForraje(corralDe(tile(3, 3)))).toBe(dias);
		const hambre: number[] = [];
		quedarse(ovejas, dias + 1, () => hambre.push(Math.max(...ovejas.map(({ corral: estado }) => estado.sinComer))));
		expect(hambre).toEqual([...new Array(dias).fill(0), 1]);
	});

	test('volver a los 40 días da lo mismo que haberse quedado', () => {
		const resultado = (pasar: typeof quedarse): unknown => {
			jugador = campo();
			Tiempo.fijarTranscurrido(INVIERNO - (20 * DIA));
			const ovejas = cuatroOvejas(50);
			const antes = JSON.stringify(RNG.obtenerEstado());
			pasar(ovejas, 40);
			expect(JSON.stringify(RNG.obtenerEstado())).toBe(antes);
			return {
				fardos: cuantos(tile(4, 4), 'bundle_of_hay'),
				vivos: ganadoDe(jugador).map(({ id, corral: estado }) => [id, estado]),
				cadaveres: [...corralDe(tile(3, 3)).tiles].flatMap(({ items }) => items.map(({ id, revisadoEn }) => [id, revisadoEn])),
			};
		};
		const quedandose = resultado(quedarse);
		expect(resultado(ausentarse)).toEqual(quedandose);
		expect(quedandose).toMatchObject({ fardos: 0, cadaveres: expect.arrayContaining([['sheep_corpse', expect.any(Number)]]) });
	});

	test('a los 10 días sin comer muere y deja el cadáver', () => {
		Tiempo.fijarTranscurrido(INVIERNO);
		const ovejas = cuatroOvejas();
		quedarse(ovejas, 9);
		expect(ganadoDe(jugador)).toHaveLength(4);
		quedarse(ovejas, 1);
		expect(ganadoDe(jugador)).toEqual([]);
		expect(ESQUINAS.map(([x, y]) => cuantos(tile(x, y), 'sheep_corpse'))).toEqual([1, 1, 1, 1]);
		expect(novedades).toEqual([{ tipo: 'murio', especie: Definiciones.obtener('sheep'), cantidad: 4 }]);
	});

	test('con la tranquera abierta se van si tienen hambre y se quedan si comieron', () => {
		Tiempo.fijarTranscurrido(INVIERNO);
		const ovejas = cuatroOvejas(16);
		tile(7, 4).terreno = Definiciones.obtener('open_fence_gate');
		const adentro = corralDe(tile(3, 3)).tiles;
		ausentarse(ovejas, 2);
		expect(ovejas.every(({ posicion }) => adentro.has(Mapa.obtenerTile(posicion)))).toBe(true);
		ausentarse(ovejas, 1);
		expect(ovejas.some(({ posicion }) => adentro.has(Mapa.obtenerTile(posicion)))).toBe(false);
		expect(ovejas.every((oveja) => jefeDe(oveja) === jugador && Mapa.obtenerTile(oveja.posicion).actor === oveja)).toBe(true);
		expect(novedades).toEqual([{ tipo: 'seFue', especie: Definiciones.obtener('sheep'), cantidad: 4 }]);
	});

	test('una gallina come medio nabo por día en invierno', () => {
		Tiempo.fijarTranscurrido(INVIERNO);
		corral(2, 2, 3, 3, 'roofed_dirt_floor');
		poner(3, 3, 'roofed_dirt_floor', 'trough');
		dejar(3, 3, 'turnip', 3);
		const gallina = mansoEn(jugador, 'hen', 2, 2);
		quedarse([gallina], 4);
		expect(cuantos(tile(3, 3), 'turnip')).toBe(1);
		expect(gallina.corral.sinComer).toBe(0);
	});
});

describe('lo que dan (GAN-1, GAN-2)', () => {

	test('una cabra da 5 de leche en 5 días si se la ordeña cada día, y como mucho 2 si no', () => {
		Tiempo.fijarTranscurrido(VERANO);
		corral(2, 2, 5, 5);
		const cabra = mansoEn(jugador, 'goat', 6, 4);
		tile(12, 12).actor = null;
		tile(6, 5).actor = jugador;
		darle(jugador, 'empty_flask', 10);
		quedarse([cabra], 5, () => expect(Acciones.sacar(jugador, cabra)).toBe(true));
		expect(cuantos(jugador.inventarioComp, 'flask_of_milk')).toBe(5);
		expect(cuantos(jugador.inventarioComp, 'empty_flask')).toBe(5);
		quedarse([cabra], 5);
		expect(Acciones.sacar(jugador, cabra)).toBe(true);
		expect(cuantos(jugador.inventarioComp, 'flask_of_milk')).toBe(7);
		expect(Acciones.sacar(jugador, cabra)).toBe(false);
	});

	test('ordeñar es una actividad de 2 minutos', () => {
		Tiempo.fijarTranscurrido(VERANO);
		corral(2, 2, 5, 5);
		const cabra = mansoEn(jugador, 'goat', 6, 4);
		tile(12, 12).actor = null;
		tile(6, 5).actor = jugador;
		darle(jugador, 'empty_flask', 1);
		quedarse([cabra], 1);
		const antes = Tiempo.obtenerTranscurrido();
		expect(Actividades.empezar(jugador, 'sacar', { origen: tile(6, 4).posicion })).toBeTruthy();
		for (let i = 0; i < 400 && jugador.actividad; i++) EventManager.avanzar();
		expect(cuantos(jugador.inventarioComp, 'flask_of_milk')).toBe(1);
		expect(Tiempo.obtenerTranscurrido() - antes).toBeGreaterThanOrEqual(120_000);
	});

	test('las gallinas dejan los huevos en el suelo del corral, hasta 5 cada una', () => {
		Tiempo.fijarTranscurrido(VERANO);
		corral(2, 2, 3, 3);
		const gallina = mansoEn(jugador, 'hen', 3, 3);
		quedarse([gallina], 8);
		expect([...corralDe(tile(3, 3)).tiles].reduce((total, uno) => total + cuantos(uno, 'egg'), 0)).toBe(5);
	});

	test('una oveja da 3 de lana a los 60 días, con algo que corte', () => {
		// Desde el principio de la primavera del segundo año: en otoño e invierno no le crece.
		Tiempo.fijarTranscurrido(106 * DIA);
		corral(2, 2, 5, 5);
		const oveja = mansoEn(jugador, 'sheep', 6, 4);
		tile(12, 12).actor = null;
		tile(6, 5).actor = jugador;
		quedarse([oveja], 59);
		expect(oveja.corral.listo).toBe(0);
		quedarse([oveja], 1);
		expect(oveja.corral.listo).toBe(1);
		expect(Acciones.sacar(jugador, oveja)).toBe(false);
		darle(jugador, 'stone_knife');
		expect(Acciones.sacar(jugador, oveja)).toBe(true);
		expect(cuantos(jugador.inventarioComp, 'wool')).toBe(3);
	});
});

describe('las crías (GAN-3)', () => {

	test('dos ovejas tienen una cría a los 40 días', () => {
		corral(2, 2, 5, 5);
		const ovejas = [mansoEn(jugador, 'sheep', 2, 2), mansoEn(jugador, 'sheep', 6, 6)];
		quedarse(ovejas, 39);
		expect(ganadoDe(jugador)).toHaveLength(2);
		quedarse(ovejas, 1);
		expect(ganadoDe(jugador)).toHaveLength(3);
		expect(novedades).toEqual([{ tipo: 'nacio', especie: Definiciones.obtener('sheep'), cantidad: 1 }]);
		expect(ganadoDe(jugador).filter((animal) => esCria(animal))).toHaveLength(1);
	});

	test('en un corral de 9 tiles no pasan de 2', () => {
		corral(2, 2, 3, 3);
		poner(3, 3, 'grass_floor', 'trough');
		dejar(3, 3, 'bundle_of_hay', 200);
		const ovejas = [mansoEn(jugador, 'sheep', 2, 2), mansoEn(jugador, 'sheep', 4, 4)];
		ausentarse(ovejas, 60);
		expect(ganadoDe(jugador)).toHaveLength(2);
	});

	test('a los 10 días no da lana y a los 30 es adulta; faenada de chica, deja la mitad', () => {
		corral(2, 2, 5, 5);
		const cordero = mansoEn(jugador, 'sheep', 6, 4);
		cordero.nacioEn = Tiempo.obtenerTranscurrido();
		cordero.corral.listo = 1;
		tile(12, 12).actor = null;
		tile(6, 5).actor = jugador;
		darle(jugador, 'stone_knife');
		Tiempo.avanzar(10 * DIA);
		expect(esCria(cordero)).toBe(true);
		expect(Acciones.sacar(jugador, cordero)).toBe(false);
		Tiempo.avanzar(20 * DIA);
		expect(esCria(cordero)).toBe(false);
		expect(Acciones.sacar(jugador, cordero)).toBe(true);
		const otro = mansoEn(jugador, 'sheep', 5, 5);
		otro.nacioEn = Tiempo.obtenerTranscurrido();
		expect(Acciones.faenar(jugador, otro)).toBe(true);
		expect(cuantos(tile(5, 5), 'lamb_corpse')).toBe(1);
	});
});

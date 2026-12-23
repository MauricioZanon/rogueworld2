import Acciones from '../../src/entidades/acciones/Acciones';
import { accionesPosibles, accionPorDefecto, buscarAccion, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import { motivoParaNoLlenar } from '../../src/entidades/acciones/Llenar';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { aguaDe } from '../../src/entidades/agua';
import { completarCrafteo, motivoParaNoCraftear } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import { dolorDe } from '../../src/entidades/dolor';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { Necesidades } from '../../src/entidades/necesidades/Necesidades';
import { Stats } from '../../src/entidades/stats/stats';
import { usarMediaDePrueba } from '../../src/mapa/invierno';
import Mapa from '../../src/mapa/Mapa';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { aguaCerca } from '../../src/vistas/gamescreen/controllers/accionesDelJugador';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';

/** El agua hervida (spec `specs/archivo/55-agricultura-y-conservacion.md`, punto 2). */

let jugador: Actor;

conTodoIluminado();

function poner(x: number, y: number, terreno: string, feature: string | null = null, z = 1): Tile {
	const elTile = tile(x, y, z);
	elTile.terreno = Definiciones.obtener(terreno);
	elTile.feature = feature ? Definiciones.obtener(feature) : null;
	return elTile;
}

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

/** Bebe del tile hasta no tener sed, con el dado en ese valor. */
function beberDe(origen: Tile, dado: number): void {
	jugador.carencias.thirst = 100;
	jest.spyOn(RNG, 'getRandom').mockReturnValue(dado);
	expect(Actividades.empezar(jugador, 'beber', { origen: origen.posicion })).toBe(true);
	Actividades.avanzar(jugador, 60_000);
	expect(jugador.actividad).toBeUndefined();
	expect(jugador.carencias.thirst).toBe(0);
	jest.restoreAllMocks();
}

function cuantos(id: string): number {
	return jugador.inventarioComp.items.filter((item) => item.id === id).reduce((total, { cantidad }) => total + cantidad, 0);
}

beforeEach(() => {
	RNG.setSemilla('agua');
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

afterEach(() => {
	jest.restoreAllMocks();
	usarMediaDePrueba(null);
});

describe('el agua de cada lugar (HRV-1)', () => {

	test.each([
		['shallow_water', 0.1], ['deep_water', 0.1], ['mud', 0.4], ['cursed_mire', 0.4],
	])('%s | enferma con una chance de %p', (terreno, suciedad) => {
		expect(aguaDe(poner(3, 2, terreno))).toMatchObject({ suciedad, salada: false });
	});

	test('el pozo | agua limpia, sobre cualquier piso; la tierra no tiene agua', () => {
		expect(aguaDe(poner(3, 2, 'dirt_floor', 'well'))).toMatchObject({ suciedad: 0, llenaFrascos: true });
		expect(aguaDe(tile(4, 4))).toBeNull();
	});

	test('el agua de la costa | no se bebe, con o sin sed', () => {
		const mar = poner(3, 2, 'salt_water');

		[0, 500].forEach((sed) => {
			jugador.carencias.thirst = sed;
			expect(buscarAccion(jugador, mar, 'beber').motivo).toBe('It\'s salt water.');
		});
		expect(ejecutarAccion(jugador, mar, 'beber')).toBe(false);
	});

});

describe('beber (HRV-2)', () => {

	test('del lago, con el dado a enfermar | stomach_sick; con uno más alto, no', () => {
		beberDe(poner(3, 2, 'shallow_water'), 0.09);
		expect(Efectos.tiene(jugador, 'stomach_sick')).toBe(true);

		Efectos.quitar(jugador, 'stomach_sick');
		beberDe(tile(3, 2), 0.1);
		expect(Efectos.tiene(jugador, 'stomach_sick')).toBe(false);
	});

	test('interrumpir después del primer trago | ya corrió el riesgo; retomar no lo vuelve a tirar, y beber de nuevo sí', () => {
		const { posicion: origen } = poner(3, 2, 'shallow_water');
		jugador.carencias.thirst = 500;
		const dado = jest.spyOn(RNG, 'getRandom').mockReturnValue(0.09);

		Actividades.empezar(jugador, 'beber', { origen });
		expect(dado).not.toHaveBeenCalled();
		Actividades.avanzar(jugador, 1000);
		Actividades.detener(jugador);

		expect(jugador.carencias.thirst).toBe(490);
		expect(Efectos.tiene(jugador, 'stomach_sick')).toBe(true);
		expect(dado).toHaveBeenCalledTimes(1);

		Actividades.retomar(jugador);
		Actividades.avanzar(jugador, 60_000);
		expect(jugador.carencias.thirst).toBe(0);
		expect(dado).toHaveBeenCalledTimes(1);

		jugador.carencias.thirst = 100;
		Actividades.empezar(jugador, 'beber', { origen });
		Actividades.avanzar(jugador, 1000);
		expect(dado).toHaveBeenCalledTimes(2);
	});

	test('interrumpir antes de tomar nada | no baja la sed ni enferma', () => {
		jugador.carencias.thirst = 500;
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0);

		Actividades.empezar(jugador, 'beber', { origen: poner(3, 2, 'shallow_water').posicion });
		Actividades.detener(jugador);

		expect(jugador.carencias.thirst).toBe(500);
		expect(Efectos.tiene(jugador, 'stomach_sick')).toBe(false);
	});

	test('del barro | enferma más', () => {
		beberDe(poner(3, 2, 'mud'), 0.39);
		expect(Efectos.tiene(jugador, 'stomach_sick')).toBe(true);
	});

	test('del pozo | nunca, y no usa el RNG', () => {
		const pozo = poner(3, 2, 'dirt_floor', 'well');
		const dado = jest.spyOn(RNG, 'getRandom').mockReturnValue(0);
		jugador.carencias.thirst = 100;

		Actividades.empezar(jugador, 'beber', { origen: pozo.posicion });
		Actividades.avanzar(jugador, 60_000);

		expect(jugador.carencias.thirst).toBe(0);
		expect(Efectos.tiene(jugador, 'stomach_sick')).toBe(false);
		expect(dado).not.toHaveBeenCalled();
	});

	test('el comando beber | elige el agua más limpia de alrededor, y el mar solo si no hay otra', () => {
		poner(1, 1, 'salt_water');
		expect(aguaCerca(jugador)).toBe(tile(1, 1));
		poner(2, 1, 'mud');
		expect(aguaCerca(jugador)).toBe(tile(2, 1));
		poner(3, 1, 'shallow_water');
		expect(aguaCerca(jugador)).toBe(tile(3, 1));
		poner(3, 3, 'dirt_floor', 'well');
		expect(aguaCerca(jugador)).toBe(tile(3, 3));
	});

	test('el clic en el pantano de al lado | camina, no bebe', () => {
		jugador.carencias.thirst = 100;
		expect(accionPorDefecto(accionesPosibles(jugador, poner(3, 2, 'cursed_mire'))).id).toBe('caminar');
	});

});

describe('enfermo del estómago (HRV-5)', () => {

	test('6 horas, −2 de constitución, dolor y hambre y sed una vez y media más rápidas; el antídoto lo quita', () => {
		const con = Stats.valor(jugador, 'CON');
		const antes = { hambre: Necesidades.cambioPorMinuto(jugador, 'hunger', false), sed: Necesidades.cambioPorMinuto(jugador, 'thirst', false) };
		const descanso = Necesidades.eficaciaDelDescanso(jugador);

		Efectos.aplicar(jugador, 'stomach_sick');

		expect(Efectos.obtener('stomach_sick').duracion).toBe(6 * 3600);
		expect(Stats.valor(jugador, 'CON')).toBe(con - 2);
		expect(dolorDe(jugador)).toBe(10);
		expect(Necesidades.cambioPorMinuto(jugador, 'hunger', false)).toBeCloseTo(antes.hambre * 1.5);
		expect(Necesidades.cambioPorMinuto(jugador, 'thirst', false)).toBeCloseTo(antes.sed * 1.5);
		expect(Necesidades.cambioPorMinuto(jugador, 'fatigue', false)).toBeGreaterThan(0);
		expect(Necesidades.eficaciaDelDescanso(jugador)).toBeLessThan(descanso);

		Acciones.usar(jugador, darle('antidote'));
		expect(Efectos.tiene(jugador, 'stomach_sick')).toBe(false);
	});

});

describe('los frascos (HRV-3)', () => {

	test('beber un frasco de agua | deja uno vacío', () => {
		jugador.carencias.thirst = 300;
		Acciones.usar(jugador, darle('flask_of_water', 2));

		expect([cuantos('flask_of_water'), cuantos('empty_flask')]).toEqual([1, 1]);
	});

	test('llenar uno en el lago | agua sin hervir, en un turno, de a uno', () => {
		const lago = poner(3, 2, 'shallow_water');
		const llenados: EventosDeJuego['llenar'][] = [];
		Eventos.suscribir('llenar', (datos) => llenados.push(datos));
		darle('empty_flask', 2);

		expect(buscarAccion(jugador, lago, 'llenar')).toEqual({ id: 'llenar', texto: 'Fill the flask', motivo: undefined });
		expect(ejecutarAccion(jugador, lago, 'llenar')).toBe(true);

		expect([cuantos('empty_flask'), cuantos('flask_of_unboiled_water')]).toEqual([1, 1]);
		expect(llenados).toMatchObject([{ actor: jugador, id: 'flask_of_unboiled_water', tile: lago }]);
	});

	test('en el pozo | agua limpia', () => {
		expect(Acciones.llenar(jugador, darle('empty_flask'), poner(3, 2, 'dirt_floor', 'well'))).toBe(true);
		expect([cuantos('empty_flask'), cuantos('flask_of_water')]).toEqual([0, 1]);
	});

	test.each([
		['salt_water', 'It\'s salt water.'], ['mud', 'It\'s too thick to fill a flask.'], ['dirt_floor', 'There\'s no water there.'],
	])('en %s | no se puede', (terreno, motivo) => {
		const frasco = darle('empty_flask');
		const lugar = poner(3, 2, terreno);

		expect(motivoParaNoLlenar(jugador, frasco, lugar)).toBe(motivo);
		expect(Acciones.llenar(jugador, frasco, lugar)).toBe(false);
	});

	test('sin un frasco vacío, o lejos | dice por qué', () => {
		const lago = poner(5, 2, 'shallow_water');

		expect(accionesPosibles(jugador, lago).map(({ id }) => id)).not.toContain('llenar');
		expect(motivoParaNoLlenar(jugador, undefined, lago)).toBe('You have no empty flask.');
		expect(motivoParaNoLlenar(jugador, darle('empty_flask'), lago)).toBe('It\'s too far away.');
	});

	test('el agua helada | ni se bebe ni llena un frasco', () => {
		usarMediaDePrueba(-10);
		excavarArea(0, 0, 6, 6, 0);
		const jugadorAfuera = actorEn('player', 2, 2, 0);
		const lago = poner(3, 2, 'shallow_water', null, 0);
		const frasco = agregarAlInventario(jugadorAfuera, EntidadFactory.crearItem('empty_flask'));

		expect(motivoParaNoLlenar(jugadorAfuera, frasco, lago)).toBe('The water is frozen.');
	});

	test('beber agua sin hervir | puede enfermar como el lago', () => {
		jugador.carencias.thirst = 300;
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0.05);
		Acciones.usar(jugador, darle('flask_of_unboiled_water'));

		expect(Efectos.tiene(jugador, 'stomach_sick')).toBe(true);
		expect(cuantos('empty_flask')).toBe(1);
	});

});

describe('hervirla (HRV-4)', () => {

	test('con la olla, junto a la fogata | un frasco de agua, en 5 minutos', () => {
		const receta = RegistroDeRecetas.obtener('boil_water');
		darle('flask_of_unboiled_water');
		expect(motivoParaNoCraftear(jugador, receta)).toMatch(/^Missing: a tool to boil \(like a cooking pot\); to be next to a campfire/);

		darle('cooking_pot');
		poner(3, 3, 'dirt_floor', 'campfire');
		expect(motivoParaNoCraftear(jugador, receta)).toBeUndefined();
		expect(receta.tiempo).toBe(300);
		completarCrafteo(jugador, receta);

		expect([cuantos('flask_of_unboiled_water'), cuantos('flask_of_water')]).toEqual([0, 1]);
	});

	test('la olla | la forja un herrero de nivel 1 con un lingote, y la vende el mercader', () => {
		const receta = RegistroDeRecetas.obtener('cooking_pot');
		expect(receta).toMatchObject({ skill: 'smithing', nivel: 1, componentes: [[{ id: 'iron_ingot' }]] });
		const mercader = EntidadFactory.crearEntidad('merchant' as IdEntidad);
		const vende = mercader.inventarioComp.items.map(({ id }) => id);
		expect(vende).toEqual(expect.arrayContaining(['cooking_pot', 'empty_flask', 'salt', 'wheat_seed', 'turnip_seed', 'onion_seed']));
	});

});

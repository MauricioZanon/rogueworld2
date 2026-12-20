import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { ataqueDe, peligrosidad, rangoDeDaño, resolverAtaque } from '../../src/entidades/combate';
import { armaduraEn } from '../../src/entidades/cuerpo';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { COSTO_DE_RANURA, RANURAS, itemEn, ranuraDe, ranurasQueOcupa } from '../../src/entidades/equipo';
import { pesoCargado } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { dadosFijos } from '../dadosFijos';

/** El equipo (spec `specs/archivo/10-equipo.md`, puntos 1 a 3). */

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

/** Crea el item y lo pone en el inventario del actor. */
function darle(actor: Actor, id: string): Item {
	const item = EntidadFactory.crearItem(id as IdEntidad);
	actor.inventarioComp.items.push(item);
	return item;
}

function idsDelInventario(actor: Actor): string[] {
	return actor.inventarioComp.items.map((item) => item.id);
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('equipo');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 4; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	tile(1, 1).actor = jugador;
});

describe('las ranuras de cada item (EQD-3)', () => {

	// El cuello y el anillo, desde el punto 38 (MAGI-1 de `specs/archivo/38-contenido-magico.md`); los brazos, desde el 50 (PCD-3).
	test('diez ranuras', () => {
		expect(RANURAS).toEqual(['manoPrincipal', 'manoSecundaria', 'cabeza', 'torso', 'brazos', 'piernas', 'pies', 'espalda', 'cuello', 'anillo']);
	});

	test('un arma va en la mano principal; una a dos manos ocupa las dos; una armadura, su ranura; el pan, ninguna', () => {
		const espada = EntidadFactory.crearItem('short_sword');
		const lanza = EntidadFactory.crearItem('spear' as IdEntidad);
		const escudo = EntidadFactory.crearItem('wooden_shield');
		const cota = EntidadFactory.crearItem('chain_mail' as IdEntidad);

		expect(ranuraDe(espada)).toBe('manoPrincipal');
		expect(ranurasQueOcupa(espada)).toEqual(['manoPrincipal']);
		expect(ranuraDe(lanza)).toBe('manoPrincipal');
		expect(ranurasQueOcupa(lanza)).toEqual(['manoPrincipal', 'manoSecundaria']);
		expect(ranuraDe(escudo)).toBe('manoSecundaria');
		expect(ranuraDe(cota)).toBe('torso');
		expect(ranuraDe(EntidadFactory.crearItem('bread'))).toBeNull();
		expect(ranurasQueOcupa(EntidadFactory.crearItem('bread'))).toEqual([]);
	});

});

describe('el equipo inicial (EQD-4, EQD-5, EQC-3)', () => {

	test('un goblin nuevo tiene la daga en la mano principal, no entre los items, y su peso la cuenta', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		const daga = itemEn(goblin, 'manoPrincipal');

		expect(daga?.id).toBe('rusty_dagger');
		expect(idsDelInventario(goblin)).not.toContain('rusty_dagger');
		expect(pesoCargado(goblin)).toBeCloseTo(daga.peso + goblin.inventarioComp.items.reduce((total, item) => total + item.peso, 0));
	});

	test('un esqueleto nuevo tiene un garrote; el jugador, nada', () => {
		expect(itemEn(EntidadFactory.crearEntidad('skeleton'), 'manoPrincipal')?.id).toBe('club');
		RANURAS.forEach((ranura) => expect(itemEn(jugador, ranura)).toBeUndefined());
	});

	test('equipar al crear no emite eventos', () => {
		const oyente = jest.fn();
		Eventos.suscribir('equipar', oyente);

		EntidadFactory.crearEntidad('goblin');

		expect(oyente).not.toHaveBeenCalled();
	});

});

describe('equipar (EQA-1, EQA-3)', () => {

	test('la espada corta | queda en la mano principal, sale de los items y cuesta un turno', () => {
		const espada = darle(jugador, 'short_sword');

		expect(Acciones.equipar(jugador, espada)).toBe(true);

		expect(itemEn(jugador, 'manoPrincipal')).toBe(espada);
		expect(jugador.inventarioComp.items).not.toContain(espada);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(COSTO_DE_RANURA.manoPrincipal);
		expect(COSTO_DE_RANURA.manoPrincipal).toBe(1);
	});

	test('la daga con la espada puesta | la espada vuelve al final del inventario', () => {
		const espada = darle(jugador, 'short_sword');
		const daga = darle(jugador, 'rusty_dagger');
		Acciones.equipar(jugador, espada);

		Acciones.equipar(jugador, daga);

		expect(itemEn(jugador, 'manoPrincipal')).toBe(daga);
		expect(jugador.inventarioComp.items[jugador.inventarioComp.items.length - 1]).toBe(espada);
	});

	test('emite equipar con la ranura y lo que quitó', () => {
		const espada = darle(jugador, 'short_sword');
		const daga = darle(jugador, 'rusty_dagger');
		Acciones.equipar(jugador, espada);
		const eventos: EventosDeJuego['equipar'][] = [];
		Eventos.suscribir('equipar', (datos) => eventos.push(datos));

		Acciones.equipar(jugador, daga);

		expect(eventos).toEqual([{ actor: jugador, item: daga, ranura: 'manoPrincipal', quitados: [espada] }]);
	});

	test('la cota de malla | 2 de armadura en el torso y los brazos (no en el stat) y -4 a esquiva por el estorbo; cuesta 5 turnos', () => {
		const cota = darle(jugador, 'chain_mail');
		const esquiva = Stats.valor(jugador, 'esquiva');

		Acciones.equipar(jugador, cota);

		expect(['head', 'torso', 'left_arm', 'left_leg'].map((parte) => armaduraEn(jugador, parte))).toEqual([0, 2, 2, 0]);
		expect(Stats.valor(jugador, 'armadura')).toBe(0);
		expect(Stats.valor(jugador, 'esquiva')).toBe(esquiva - 4);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(5);
	});

	test('la lanza con el escudo puesto | el escudo vuelve al inventario y pierde su modificador', () => {
		const escudo = darle(jugador, 'wooden_shield');
		const lanza = darle(jugador, 'spear');
		const esquiva = Stats.valor(jugador, 'esquiva');
		Acciones.equipar(jugador, escudo);
		// +2 del escudo, -1 de su estorbo.
		expect(Stats.valor(jugador, 'esquiva')).toBe(esquiva + 1);

		Acciones.equipar(jugador, lanza);

		expect(itemEn(jugador, 'manoPrincipal')).toBe(lanza);
		expect(itemEn(jugador, 'manoSecundaria')).toBeUndefined();
		expect(jugador.inventarioComp.items).toContain(escudo);
		expect(Stats.valor(jugador, 'esquiva')).toBe(esquiva);
		// Las dos manos: la de la lanza y la del escudo que quitó.
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(COSTO_DE_RANURA.manoPrincipal + COSTO_DE_RANURA.manoSecundaria);
	});

	test('el escudo con la lanza puesta | la lanza vuelve al inventario', () => {
		const escudo = darle(jugador, 'wooden_shield');
		const lanza = darle(jugador, 'spear');
		Acciones.equipar(jugador, lanza);

		Acciones.equipar(jugador, escudo);

		expect(itemEn(jugador, 'manoSecundaria')).toBe(escudo);
		expect(itemEn(jugador, 'manoPrincipal')).toBeUndefined();
		expect(jugador.inventarioComp.items).toContain(lanza);
	});

	test('un item que no lleva o que no es equipable | false, sin cambiar nada', () => {
		const espada = EntidadFactory.crearItem('short_sword');
		const pan = jugador.inventarioComp.items.find((item) => item.id === 'bread');

		expect(Acciones.equipar(jugador, espada)).toBe(false);
		expect(Acciones.equipar(jugador, pan)).toBe(false);
		expect(itemEn(jugador, 'manoPrincipal')).toBeUndefined();
		expect(jugador.inventarioComp.items).toContain(pan);
	});

	test('equipar no cambia el peso cargado', () => {
		const cota = darle(jugador, 'chain_mail');
		const peso = pesoCargado(jugador);

		Acciones.equipar(jugador, cota);

		expect(pesoCargado(jugador)).toBeCloseTo(peso);
	});

});

describe('quitar (EQA-2, EQA-3)', () => {

	test('la cota de malla | vuelve al inventario, los stats quedan como estaban y cuesta 5 turnos', () => {
		const cota = darle(jugador, 'chain_mail');
		const esquiva = Stats.valor(jugador, 'esquiva');
		Acciones.equipar(jugador, cota);
		jugador.aiComp.multiplicadorDeCosto = 1;
		const eventos: EventosDeJuego['desequipar'][] = [];
		Eventos.suscribir('desequipar', (datos) => eventos.push(datos));

		expect(Acciones.desequipar(jugador, 'torso')).toBe(true);

		expect(itemEn(jugador, 'torso')).toBeUndefined();
		expect(jugador.inventarioComp.items[jugador.inventarioComp.items.length - 1]).toBe(cota);
		expect(Stats.valor(jugador, 'armadura')).toBe(0);
		expect(Stats.valor(jugador, 'esquiva')).toBe(esquiva);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(COSTO_DE_RANURA.torso);
		expect(eventos).toEqual([{ actor: jugador, item: cota, ranura: 'torso' }]);
	});

	test('una ranura vacía | false', () => {
		expect(Acciones.desequipar(jugador, 'cabeza')).toBe(false);
	});

});

describe('al morir (EQA-4)', () => {

	test('un goblin que muere deja su daga en el tile', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(3, 3).actor = goblin;

		Acciones.morir(goblin);

		expect(tile(3, 3).items.map((item) => item.id)).toContain('rusty_dagger');
		expect(itemEn(goblin, 'manoPrincipal')).toBeUndefined();
	});

});

describe('el arma en el combate (EQC-1, EQC-3)', () => {

	test('ataqueDe | sin arma, el natural; con arma, la del arma', () => {
		expect(ataqueDe(jugador)).toEqual({ daño: { min: 1, max: 4 }, tipoDeDaño: 'contundente', tipo: 'cuerpoACuerpo', conFuerza: true });
		const espada = darle(jugador, 'short_sword');
		Acciones.equipar(jugador, espada);

		expect(ataqueDe(jugador)).toEqual({ daño: { min: 3, max: 7 }, arma: espada, tipo: 'cuerpoACuerpo', conFuerza: true, alGolpear: espada.armaComp.alGolpear });
	});

	test('con dados fijos, un acierto con la espada corta y tirada 7 hace 7', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		Acciones.equipar(jugador, darle(jugador, 'short_sword'));
		const tiradas: [number, number][] = [];
		const dados = { ...dadosFijos({ tirada: 7 }), daño: (min: number, max: number) => {
			tiradas.push([min, max]);
			return 7;
		} };

		const resultado = resolverAtaque(jugador, goblin, dados);

		expect(tiradas).toEqual([[3, 7]]);
		expect(resultado.daño).toBe(7);
	});

	test('sin arma, la tirada es la de los puños: de 1 a 4', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		const tiradas: [number, number][] = [];
		const dados = { ...dadosFijos(), daño: (min: number, max: number) => {
			tiradas.push([min, max]);
			return min;
		} };

		resolverAtaque(jugador, goblin, dados);

		expect(tiradas).toEqual([[1, 4]]);
	});

	test('el goblin pega lo mismo que antes del equipo: de 1 a 4 con la daga y STR 6', () => {
		expect(rangoDeDaño(EntidadFactory.crearEntidad('goblin'))).toEqual({ min: 1, max: 4 });
	});

	test('el hacha resta 1 a la puntería', () => {
		const punteria = Stats.valor(jugador, 'punteria');

		Acciones.equipar(jugador, darle(jugador, 'axe'));

		expect(Stats.valor(jugador, 'punteria')).toBe(punteria - 1);
	});

	test('la peligrosidad de un goblin baja con la cota de malla y la espada', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		jugador.statsComp.salud.actual = 8;
		const antes = peligrosidad(goblin, jugador);

		Acciones.equipar(jugador, darle(jugador, 'chain_mail'));
		Acciones.equipar(jugador, darle(jugador, 'short_sword'));

		const orden = ['inofensivo', 'masDebil', 'parejo', 'masFuerte', 'mortal'];
		expect(orden.indexOf(peligrosidad(goblin, jugador))).toBeLessThan(orden.indexOf(antes));
	});

});

describe('guardar y cargar conserva el equipo (EQD-6)', () => {

	test('cada item en su ranura, con su id, y los stats que da', () => {
		const espada = darle(jugador, 'short_sword');
		const cota = darle(jugador, 'chain_mail');
		Acciones.equipar(jugador, espada);
		Acciones.equipar(jugador, cota);

		const datos = JSON.parse(JSON.stringify(serializar(jugador)));
		const copia = deserializar(datos);

		expect(itemEn(copia, 'manoPrincipal')).toMatchObject({ id: 'short_sword', idInstancia: espada.idInstancia });
		expect(itemEn(copia, 'torso')).toMatchObject({ id: 'chain_mail', idInstancia: cota.idInstancia });
		expect(armaduraEn(copia, 'torso')).toBe(2);
		expect(Stats.valor(copia, 'esquiva')).toBe(Stats.valor(jugador, 'esquiva'));
		expect(ataqueDe(copia).daño).toEqual({ min: 3, max: 7 });
		expect(pesoCargado(copia)).toBeCloseTo(pesoCargado(jugador));
	});

	test('un actor sin equipo no guarda el campo', () => {
		expect(serializar(jugador).equipo).toBeUndefined();
	});

	test('un item guardado en una ranura que no es la suya | error que nombra el item', () => {
		const datos = serializar(jugador);
		datos.equipo = { cabeza: { definicion: 'short_sword', idInstancia: 999 } };

		expect(() => deserializar(datos)).toThrow(/999.*short_sword|short_sword.*999/);
	});

});

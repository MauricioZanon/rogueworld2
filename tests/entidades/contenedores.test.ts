import Acciones from '../../src/entidades/acciones/Acciones';
import { accionPorDefecto, accionesPosibles, buscarAccion, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import { motivoParaNoAbrirConLlave } from '../../src/entidades/acciones/Cerraduras';
import { cerraduraDe } from '../../src/entidades/acciones/puertas';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import {
	cantidadQueEntra, capacidadLibre, contenedorDe, itemsAccesibles, lugaresCercanos, motivoParaNoAlcanzar, motivoParaNoGuardar,
	pesoGuardado
} from '../../src/entidades/contenedores';
import { motivoParaNoCraftear } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import { CARGA_MAXIMA } from '../../src/entidades/encumbrance';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { motivoParaNoQuitar } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';

conTodoIluminado();

/**
 * Los contenedores, los cofres cerrados con llave y las mochilas (spec `specs/archivo/24-contenedores.md`, puntos 2, 3 y 4). En
 * `z = 1`, un piso de tierra de 0 a 20: el jugador está en (10, 10) y el cofre, al norte, en (10, 9).
 */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function crear(id: string, cantidad = 1): Item {
	return EntidadFactory.crearItem(id as IdEntidad, cantidad);
}

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, crear(id, cantidad));
}

function feature(elTile: Tile, id: string): Tile {
	elTile.feature = EntidadFactory.obtenerDefinicion(id as IdEntidad);
	return elTile;
}

function cuantas(id: string): number {
	return jugador.inventarioComp.items.filter((item) => item.id === id).reduce((total, item) => total + item.cantidad, 0);
}

/** Hace la acción en el turno del jugador, como la interfaz. */
function enSuTurno(accion: (actor: Actor) => boolean): boolean {
	EventManager.avanzar();
	return EventManager.accionDelJugador(accion);
}

/** Como el game loop: avanza mientras el jugador tiene una actividad en curso (con un tope). */
function avanzarMientrasHaga(tope = 5000): void {
	for (let i = 0; i < tope && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

let jugador: Actor;
let cofre: Tile;

beforeEach(() => {
	RNG.setSemilla('contenedores');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	for (let x = 0; x <= 20; x++) {
		for (let y = 0; y <= 20; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	tile(10, 10).actor = jugador;
	cofre = feature(tile(10, 9), 'wooden_chest');
	conociendoTodasLasRecetas(jugador);
	calcularFOV(jugador);
});

describe('lo de adentro (CTN-1, CTN-2)', () => {

	test('un cofre con pan | se dibuja y se recuerda como cofre; mirar no nombra el pan', () => {
		cofre.agregarItem(crear('bread'));
		calcularFOV(jugador);

		expect(contenedorDe(cofre)?.id).toBe('wooden_chest');
		expect(cofre.itemsVisibles).toEqual([]);
		expect(cofre.simbolo).toBe(cofre.feature.renderComp.simbolo);
		expect(jugador.visionComp.memoria.get(cofre)).toBe(cofre.feature.renderComp.simbolo);
		const descripcion = describirTile(cofre, jugador.visionComp, jugador).join(' ');
		expect(descripcion).toContain('Wooden chest');
		expect(descripcion).not.toContain('bread');
	});

	test('en el suelo | los items se ven y la capacidad no tiene límite', () => {
		const suelo = tile(11, 10);
		suelo.agregarItem(crear('bread'));

		expect(contenedorDe(suelo)).toBeNull();
		expect(suelo.itemsVisibles).toHaveLength(1);
		expect(capacidadLibre(suelo)).toBe(Infinity);
	});

	test('el peso guardado, la capacidad libre y cuánto entra de una pila', () => {
		cofre.agregarItem(crear('log', 11));

		expect(pesoGuardado(cofre)).toBe(55);
		expect(capacidadLibre(cofre)).toBe(5);
		expect(cantidadQueEntra(cofre, crear('stone', 20))).toBe(10);
		expect(cantidadQueEntra(cofre, crear('stone', 3))).toBe(3);
	});

});

describe('sacar y guardar (CTN-3, CTN-4, CTN-5)', () => {

	test('sacar el pan de un cofre de al lado | lo pasa al inventario en un turno', () => {
		const pan = cofre.agregarItem(crear('bread'));
		const turno = jugador.aiComp.proximoTurno;

		expect(enSuTurno((actor) => Acciones.recoger(actor, pan, undefined, cofre))).toBe(true);

		expect(cuantas('bread')).toBe(1);
		expect(cofre.items).toEqual([]);
		expect(jugador.aiComp.proximoTurno).toBeGreaterThan(turno);
	});

	test('guardar una espada | queda en el cofre', () => {
		const espada = darle('short_sword');

		expect(enSuTurno((actor) => Acciones.soltar(actor, espada, undefined, cofre))).toBe(true);

		expect(cofre.items.map((item) => item.id)).toEqual(['short_sword']);
		expect(cuantas('short_sword')).toBe(0);
	});

	test('un cofre con 2 kg libres | no acepta 3 kg y sí 2 kg de una pila de 3', () => {
		cofre.agregarItem(crear('log', 11));
		cofre.agregarItem(crear('stone', 6));
		const piedras = darle('stone', 6);

		expect(capacidadLibre(cofre)).toBe(2);
		expect(motivoParaNoGuardar(jugador, cofre, piedras, 6)).toBe('The wooden chest is full.');
		expect(enSuTurno((actor) => Acciones.soltar(actor, piedras, 6, cofre))).toBe(false);
		expect(enSuTurno((actor) => Acciones.soltar(actor, piedras, 4, cofre))).toBe(true);
		expect(cuantas('stone')).toBe(2);
	});

	test('lo que cae adentro | cae aunque no entre (lo deja quien muere encima)', () => {
		cofre.agregarItem(crear('log', 12));

		cofre.agregarItem(crear('log', 2));

		expect(pesoGuardado(cofre)).toBe(70);
		expect(capacidadLibre(cofre)).toBe(0);
	});

	test('a 2 de distancia, con otro actor o detrás de una pared | no se toca, y dice por qué', () => {
		const lejos = feature(tile(10, 8), 'barrel');
		lejos.agregarItem(crear('bread'));
		const conGoblin = tile(11, 10);
		conGoblin.agregarItem(crear('bread'));
		conGoblin.actor = EntidadFactory.crearEntidad('goblin');
		const pared = tile(9, 10);
		pared.terreno = EntidadFactory.obtenerDefinicion('dirt_wall');
		pared.agregarItem(crear('bread'));

		expect(motivoParaNoAlcanzar(jugador, lejos)).toBe('It\'s too far away.');
		expect(motivoParaNoAlcanzar(jugador, conGoblin)).toBe('The goblin is in the way.');
		expect(motivoParaNoAlcanzar(jugador, pared)).toBe('You can\'t reach there.');
		[lejos, conGoblin, pared].forEach((elTile) => {
			expect(Acciones.recoger(jugador, elTile.items[0], undefined, elTile)).toBe(false);
		});
		expect(cuantas('bread')).toBe(0);
	});

	test('los lugares cercanos | el propio y los de al lado con un contenedor o items, en el orden de las direcciones', () => {
		tile(11, 10).agregarItem(crear('bread'));
		feature(tile(9, 9), 'barrel');
		tile(10, 11).feature = EntidadFactory.obtenerDefinicion('campfire');

		const posiciones = lugaresCercanos(jugador).map(({ posicion }) => `${ posicion.tx },${ posicion.ty }`);

		expect(posiciones).toEqual(['10,10', '10,9', '11,10', '9,9']);
	});

	test('con troncos en un cofre de al lado | se puede craftear lo que los pide', () => {
		const receta = RegistroDeRecetas.obtener('wooden_chest');
		darle('stone_hammer');
		darle('iron_saw' as IdEntidad);
		expect(motivoParaNoCraftear(jugador, receta)).toContain('log');

		cofre.agregarItem(crear('log', 4));

		expect(motivoParaNoCraftear(jugador, receta)).toBeUndefined();

		feature(cofre, 'locked_wooden_chest');

		expect(motivoParaNoCraftear(jugador, receta)).toContain('log');
	});

});

describe('abrir un cofre (CTN-7)', () => {

	test('un cofre de al lado | ofrece abrirlo, y es la acción por defecto del clic', () => {
		expect(buscarAccion(jugador, cofre, 'abrirContenedor')).toMatchObject({ texto: 'Open the wooden chest' });
		expect(buscarAccion(jugador, cofre, 'abrirContenedor').motivo).toBeUndefined();
		expect(accionPorDefecto(accionesPosibles(jugador, cofre))?.id).toBe('abrirContenedor');
		expect(ejecutarAccion(jugador, cofre, 'abrirContenedor')).toBe(false);
	});

	test('parado sobre un cofre | abrirlo reemplaza a recoger', () => {
		tile(10, 10).actor = null;
		cofre.agregarItem(crear('bread'));
		cofre.actor = jugador;

		expect(buscarAccion(jugador, cofre, 'abrirContenedor').motivo).toBeUndefined();
		expect(buscarAccion(jugador, cofre, 'recoger').motivo).toBeDefined();
	});

});

describe('cofres cerrados con llave (CTC-1, CTC-2, CTC-3)', () => {

	let pan: Item;

	beforeEach(() => {
		feature(cofre, 'locked_wooden_chest');
		pan = cofre.agregarItem(crear('bread'));
	});

	test('cerrado | no se abre ni se toca lo de adentro, y lo dice', () => {
		expect(itemsAccesibles(cofre)).toEqual([]);
		expect(motivoParaNoAlcanzar(jugador, cofre)).toBe('The wooden chest is locked.');
		expect(buscarAccion(jugador, cofre, 'abrirContenedor').motivo).toBe('The wooden chest is locked.');
		expect(Acciones.recoger(jugador, pan, undefined, cofre)).toBe(false);
		expect(cerraduraDe(cofre)).toMatchObject({ parte: 'feature' });
	});

	test('sin llave | dice que no tiene llave y cómo se fuerza', () => {
		expect(motivoParaNoAbrirConLlave(jugador, cofre)).toMatch(/^It's locked and has no key: you need something to force it open, like/);
		expect(buscarAccion(jugador, cofre, 'abrirConLlave').texto).toBe('Unlock the wooden chest');
	});

	test('con la ganzúa | al lograrlo es un cofre común y lo de adentro se saca', () => {
		darle('lockpick', 5);
		Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'DEX', tipo: 'suma', valor: 10 });

		expect(buscarAccion(jugador, cofre, 'forzarCerradura')).toMatchObject({ texto: 'Pick the lock' });
		EventManager.avanzar();
		expect(ejecutarAccion(jugador, cofre, 'forzarCerradura')).toBe(true);
		avanzarMientrasHaga();

		expect(cofre.feature.id).toBe('wooden_chest');
		expect(itemsAccesibles(cofre)).toEqual([pan]);
		expect(enSuTurno((actor) => Acciones.recoger(actor, pan, undefined, cofre))).toBe(true);
		expect(cuantas('bread')).toBe(1);
	});

	test('con la pata de cabra | queda roto, sin cerradura', () => {
		darle('crowbar');

		expect(buscarAccion(jugador, cofre, 'forzarConPalanca')).toMatchObject({ texto: 'Pry the wooden chest open' });
		EventManager.avanzar();
		expect(ejecutarAccion(jugador, cofre, 'forzarConPalanca')).toBe(true);
		const nombres = Actividades.nombres(jugador.actividad);
		avanzarMientrasHaga();

		expect(nombres.gerundio).toBe('Prying the wooden chest open');
		expect(cofre.feature.id).toBe('broken_chest');
		expect(cofre.feature.cerradura).toBeUndefined();
		expect(itemsAccesibles(cofre)).toEqual([pan]);
	});

	test('un cofre de más lejos | no se fuerza', () => {
		darle('crowbar');
		const lejos = feature(tile(10, 8), 'locked_wooden_chest');

		expect(buscarAccion(jugador, lejos, 'forzarConPalanca').motivo).toBeDefined();
	});

});

describe('mochilas (MOC-1, MOC-2)', () => {

	test('con la mochila de cuero puesta | el peso máximo sube 15 kg y se recoge lo que antes no entraba', () => {
		const antes = Stats.valor(jugador, 'pesoMaximo');
		const troncos = tile(10, 11).agregarItem(crear('log', Math.floor((CARGA_MAXIMA * antes) / 5) + 2));
		expect(Acciones.recoger(jugador, troncos, troncos.cantidad, tile(10, 11))).toBe(false);

		expect(enSuTurno((actor) => Acciones.equipar(actor, darle('leather_backpack')))).toBe(true);

		expect(Stats.valor(jugador, 'pesoMaximo')).toBe(antes + 15);
		expect(enSuTurno((actor) => Acciones.recoger(actor, troncos, troncos.cantidad, tile(10, 11)))).toBe(true);
	});

	test('cargando más de lo que podría sin ella | no se la quita, y lo dice; soltando algo, sí', () => {
		Acciones.equipar(jugador, darle('leather_backpack'));
		const maximoSin = Stats.valor(jugador, 'pesoMaximo') - 15;
		const troncos = darle('log', Math.floor((CARGA_MAXIMA * maximoSin) / 5) + 1);

		const motivo = motivoParaNoQuitar(jugador, 'espalda');
		expect(motivo).toBe('You\'d be carrying too much without the leather backpack.');
		expect(enSuTurno((actor) => Acciones.desequipar(actor, 'espalda'))).toBe(false);
		expect(jugador.inventarioComp.equipo.espalda?.id).toBe('leather_backpack');

		expect(enSuTurno((actor) => Acciones.soltar(actor, troncos, 2))).toBe(true);
		expect(motivoParaNoQuitar(jugador, 'espalda')).toBeUndefined();
		expect(enSuTurno((actor) => Acciones.desequipar(actor, 'espalda'))).toBe(true);
	});

	test('cambiarla por la bolsa, que da menos, cargando de más | no se puede', () => {
		Acciones.equipar(jugador, darle('leather_backpack'));
		darle('log', Math.floor((CARGA_MAXIMA * (Stats.valor(jugador, 'pesoMaximo') - 10)) / 5) + 1);
		const bolsa = darle('fiber_sack');

		expect(enSuTurno((actor) => Acciones.equipar(actor, bolsa))).toBe(false);
		expect(jugador.inventarioComp.equipo.espalda?.id).toBe('leather_backpack');
	});

});

describe('guardar y cargar (CTN, CTC, MOC)', () => {

	test('lo que hay en un cofre, un cofre forzado y la mochila puesta | se conservan', () => {
		cofre.agregarItem(crear('bread'));
		cofre.agregarItem(crear('arrow', 12));
		const roto = feature(tile(11, 10), 'broken_chest');
		roto.agregarItem(crear('coin', 20));
		Acciones.equipar(jugador, darle('leather_backpack'));
		const maximo = Stats.valor(jugador, 'pesoMaximo');

		const cargado = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		const elCofre = tile(10, 9);
		expect(elCofre.feature.id).toBe('wooden_chest');
		expect(elCofre.items.map((item) => [item.id, item.cantidad])).toEqual([['bread', 1], ['arrow', 12]]);
		expect(tile(11, 10).feature.id).toBe('broken_chest');
		expect(tile(11, 10).items.map((item) => [item.id, item.cantidad])).toEqual([['coin', 20]]);
		expect(cargado.inventarioComp.equipo.espalda?.id).toBe('leather_backpack');
		expect(Stats.valor(cargado, 'pesoMaximo')).toBe(maximo);
	});

});

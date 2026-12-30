import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { chanceDeAcertar } from '../../src/entidades/combate';
import {
	alcanceDeArrojar, algoParaArrojar, motivoParaNoArrojar, motivoParaNoDisparar, municionPara, vistaDelAtaque
} from '../../src/entidades/distancia';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';
import { Skills } from '../../src/entidades/skills/Skills';
import { Stats } from '../../src/entidades/stats/stats';
import { Tipo } from '../../src/entidades/Tipos';
import Mapa from '../../src/mapa/Mapa';
import { PosicionGlobal, obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { trayectoria } from '../../src/utils/FOV/FOV';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { dadosFijos } from '../dadosFijos';

/** Disparar y arrojar (spec `specs/archivo/13-ataques-a-distancia.md`, punto 2). */

const Z = 1;

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: Z }));
}

function global(t: Tile): Omit<PosicionGlobal, 'z'> {
	const { x, y } = obtenerGlobal(t.posicion);
	return { x, y };
}

function pared(x: number, y: number): void {
	tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_wall');
}

function darle(actor: Actor, id: string, cantidad = 1): Item {
	return agregarAlInventario(actor, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function ponerle(actor: Actor, id: string): Item {
	const item = EntidadFactory.crearItem(id as IdEntidad);
	ponerEquipo(actor, item);
	return item;
}

function cambiarStat(actor: Entidad, stat: 'STR' | 'esquiva' | 'punteria', valor: number): void {
	Stats.agregarModificador(actor, { fuente: 'test', nombre: 'test', stat, tipo: 'suma', valor: valor - Stats.valor(actor, stat) });
}

/** El jugador ve exactamente esos tiles (además del suyo). */
function ve(...tiles: Tile[]): void {
	jugador.visionComp.tilesVisibles = new Set([tile(1, 1), ...tiles]);
}

function escuchar<T extends keyof EventosDeJuego>(tipo: T): EventosDeJuego[T][] {
	const eventos: EventosDeJuego[T][] = [];
	Eventos.suscribir(tipo, (datos) => eventos.push(datos));
	return eventos;
}

function colocar(id: string, x: number, y: number): Actor {
	const actor = EntidadFactory.crearEntidad(id as IdEntidad);
	tile(x, y).actor = actor;
	return actor;
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('distancia');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 14; x++) {
		for (let y = 0; y <= 6; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = colocar('player', 1, 1);
});

describe('trayectoria (DIS-1)', () => {

	test('de (0,0) a (3,1) | tres tiles, el último el destino', () => {
		const tiles = trayectoria(tile(0, 0).posicion, tile(3, 1).posicion);

		expect(tiles.map(global)).toEqual([{ x: 1, y: 0 }, { x: 2, y: 1 }, { x: 3, y: 1 }]);
	});

	test('con una pared en el camino de ida y no en el de vuelta | la de vuelta', () => {
		expect(trayectoria(tile(0, 0).posicion, tile(2, 1).posicion).map(global)).toEqual([{ x: 1, y: 1 }, { x: 2, y: 1 }]);

		pared(1, 1);

		expect(trayectoria(tile(0, 0).posicion, tile(2, 1).posicion).map(global)).toEqual([{ x: 1, y: 0 }, { x: 2, y: 1 }]);
	});

	test('en distintos niveles o en la misma posición | null', () => {
		const otroNivel = Mapa.obtenerTile(obtenerLocal({ x: 3, y: 1, z: Z + 1 }));

		expect(trayectoria(tile(0, 0).posicion, otroNivel.posicion)).toBeNull();
		expect(trayectoria(tile(0, 0).posicion, tile(0, 0).posicion)).toBeNull();
	});

});

describe('la chance con la distancia (DIS-2)', () => {

	test('con la misma puntería y esquiva | 75 % a 1, 72 % a 2, 54 % a 8, nunca menos de 5 %', () => {
		const goblin = colocar('goblin', 5, 1);
		cambiarStat(goblin, 'esquiva', Stats.valor(jugador, 'punteria'));

		expect(chanceDeAcertar(jugador, goblin)).toBeCloseTo(0.75);
		expect(chanceDeAcertar(jugador, goblin, 2)).toBeCloseTo(0.72);
		expect(chanceDeAcertar(jugador, goblin, 8)).toBeCloseTo(0.54);
		expect(chanceDeAcertar(jugador, goblin, 100)).toBeCloseTo(0.05);
	});

});

describe('disparar (DIS-4, DIS-6, DIS-8)', () => {

	let flechas: Item;
	let goblin: Actor;

	beforeEach(() => {
		ponerle(jugador, 'short_bow');
		flechas = darle(jugador, 'arrow', 10);
		goblin = colocar('goblin', 5, 1);
		ve(tile(2, 1), tile(3, 1), tile(4, 1), tile(5, 1));
	});

	test('a un goblin a 4 tiles | gasta una flecha, que queda en su tile, con el daño del disparo sin la fuerza', () => {
		cambiarStat(jugador, 'STR', 14);
		const ataques = escuchar('ataque');
		const saludAntes = goblin.statsComp.salud.actual;

		expect(motivoParaNoDisparar(jugador, tile(5, 1))).toBeUndefined();
		expect(Acciones.disparar(jugador, tile(5, 1), dadosFijos({ tirada: 5 }))).toBe(true);

		expect(flechas.cantidad).toBe(9);
		expect(tile(5, 1).itemDeArriba.idDefinicion).toBe('arrow');
		expect(goblin.statsComp.salud.actual).toBe(saludAntes - 5);
		expect(ataques).toHaveLength(1);
		expect(ataques[0]).toMatchObject({ atacante: jugador, objetivo: goblin, tipo: 'disparo', acerto: true, daño: 5 });
		expect(ataques[0].proyectil.idDefinicion).toBe('arrow');
		expect(ataques[0].proyectil.cantidad).toBe(1);
	});

	test('practica la skill del arco, no la del ataque sin arma', () => {
		Acciones.disparar(jugador, tile(5, 1), dadosFijos({ acierto: 0.99 }));

		expect(Skills.experiencia(jugador, 'bows')).toBe(1);
		expect(Skills.experiencia(jugador, 'unarmed')).toBe(0);
	});

	test('un disparo fallado | la flecha también queda en su tile', () => {
		Acciones.disparar(jugador, tile(5, 1), dadosFijos({ acierto: 0.99 }));

		expect(tile(5, 1).itemDeArriba.idDefinicion).toBe('arrow');
		expect(flechas.cantidad).toBe(9);
	});

	test('con dados fijos | no consume números del RNG', () => {
		const antes = RNG.obtenerEstado();

		Acciones.disparar(jugador, tile(5, 1), dadosFijos());

		expect(RNG.obtenerEstado()).toEqual(antes);
	});

	test('la munición es la pila del inventario', () => {
		expect(municionPara(jugador)).toBe(flechas);
	});

	test.each([
		['sin flechas', () => jugador.inventarioComp.items.splice(0), (): Tile => tile(5, 1), 'You have no arrows.'],
		['sin arco', () => {
			jugador.inventarioComp.equipo = {};
			jugador.modificadores = [];
		}, (): Tile => tile(5, 1), 'You aren\'t holding a ranged weapon.'],
		['a sí mismo', () => undefined, (): Tile => tile(1, 1), 'You can\'t shoot yourself.'],
		['a un tile que no ve', () => ve(), (): Tile => tile(5, 1), 'You can\'t see there.'],
		['a un tile sin nadie', () => ve(tile(3, 3)), (): Tile => tile(3, 3), 'There\'s nobody there.'],
		['a 9 tiles', () => {
			tile(5, 1).actor = null;
			tile(10, 1).actor = goblin;
			ve(tile(10, 1));
		}, (): Tile => tile(10, 1), 'It\'s out of range (8 tiles).'],
		['con una pared en el camino', () => pared(3, 1), (): Tile => tile(5, 1), 'Something is in the way.'],
		['con otro goblin en el camino', () => colocar('goblin', 3, 1), (): Tile => tile(5, 1), 'The goblin is in the way.'],
	])('%s | no dispara, no gasta nada y dice por qué', (_caso, preparar, objetivo, motivo) => {
		preparar();
		const cantidadAntes = flechas.cantidad;

		expect(motivoParaNoDisparar(jugador, objetivo())).toBe(motivo);
		expect(Acciones.disparar(jugador, objetivo(), dadosFijos())).toBe(false);

		expect(flechas.cantidad).toBe(cantidadAntes);
	});

	test('a un neutral | se puede: es una ofensa (REP-3 de `specs/archivo/32-aldeas-npc-y-comercio.md`)', () => {
		const aldeano = new Entidad('villager', Tipo.ACTOR);
		aldeano.faccion = 'villagers';
		aldeano.nombreComp = { nombre: 'villager' };
		aldeano.renderComp = { simbolo: 'v', colorSimbolo: '#fff' };
		tile(4, 3).actor = aldeano;
		ve(tile(4, 3), tile(2, 1), tile(3, 2));

		expect(motivoParaNoDisparar(jugador, tile(4, 3))).toBeUndefined();
	});

	test('el motivo general, sin tile', () => {
		expect(motivoParaNoDisparar(jugador)).toBeUndefined();
		jugador.inventarioComp.items.splice(0);
		expect(motivoParaNoDisparar(jugador)).toBe('You have no arrows.');
	});

});

describe('arrojar (DIS-3, DIS-5, DIS-7)', () => {

	let piedras: Item;
	let goblin: Actor;

	beforeEach(() => {
		piedras = darle(jugador, 'stone', 5);
		goblin = colocar('goblin', 4, 1);
		ve(tile(2, 1), tile(3, 1), tile(4, 1), tile(2, 2), tile(7, 1));
	});

	test('una piedra a un goblin | quedan 4, la piedra queda en su tile, suma la fuerza y practica arrojar', () => {
		cambiarStat(jugador, 'STR', 14);
		const ataques = escuchar('ataque');
		const arrojados = escuchar('arrojar');
		const saludAntes = goblin.statsComp.salud.actual;

		expect(Acciones.arrojar(jugador, piedras, tile(4, 1), dadosFijos({ tirada: 2 }))).toBe(true);

		expect(piedras.cantidad).toBe(4);
		expect(tile(4, 1).itemDeArriba.idDefinicion).toBe('stone');
		expect(goblin.statsComp.salud.actual).toBe(saludAntes - 4);
		expect(ataques[0]).toMatchObject({ tipo: 'arrojar', daño: 4 });
		expect(arrojados).toHaveLength(1);
		expect(arrojados[0]).toMatchObject({ actor: jugador, objetivo: goblin, tile: tile(4, 1) });
		expect(Skills.experiencia(jugador, 'throwing')).toBe(1);
	});

	test('la puntería del ataque arrojado | tiene la bonificación de arrojar y no la del arma en la mano', () => {
		ponerle(jugador, 'rusty_dagger');
		jugador.skills = { throwing: experienciaParaNivel(3), short_blades: experienciaParaNivel(2) };

		const fuentes = Stats.explicar(vistaDelAtaque(jugador, 'arrojar'), 'punteria').partes
			.flatMap((parte) => ('fuente' in parte ? [`${ parte.fuente } ${ parte.valor }`] : []));

		expect(fuentes).toEqual(['skill:throwing 3']);
		expect(vistaDelAtaque(jugador, 'cuerpoACuerpo')).toBe(jugador);
	});

	test('el pan a un tile vacío | cae ahí, sin objetivo y sin tirar dados', () => {
		const pan = jugador.inventarioComp.items.find((item) => item.idDefinicion === 'bread');
		const arrojados = escuchar('arrojar');
		const antes = RNG.obtenerEstado();

		expect(Acciones.arrojar(jugador, pan, tile(2, 2))).toBe(true);

		expect(tile(2, 2).itemDeArriba).toBe(pan);
		expect(jugador.inventarioComp.items).not.toContain(pan);
		expect(arrojados[0].objetivo).toBeUndefined();
		expect(RNG.obtenerEstado()).toEqual(antes);
	});

	test('el alcance | ⌊STR / 2⌋ − ⌊peso⌋, como mínimo 1', () => {
		expect(alcanceDeArrojar(jugador, piedras)).toBe(5);
		expect(alcanceDeArrojar(jugador, EntidadFactory.crearItem('spear'))).toBe(3);
		cambiarStat(jugador, 'STR', 2);
		expect(alcanceDeArrojar(jugador, EntidadFactory.crearItem('spear'))).toBe(1);
	});

	test('la cota de malla | muy pesada', () => {
		const cota = darle(jugador, 'chain_mail');

		expect(motivoParaNoArrojar(jugador, cota)).toBe('It\'s too heavy to throw.');
	});

	test('lo que tiene puesto | no se arroja', () => {
		const daga = ponerle(jugador, 'rusty_dagger');

		expect(motivoParaNoArrojar(jugador, daga)).toBe('You aren\'t carrying it.');
	});

	test('una piedra a 6 tiles | fuera de alcance', () => {
		expect(motivoParaNoArrojar(jugador, piedras, tile(7, 1))).toBe('It\'s out of range (5 tiles).');
		expect(Acciones.arrojar(jugador, piedras, tile(7, 1))).toBe(false);
		expect(piedras.cantidad).toBe(5);
	});

	test('a los propios pies | no', () => {
		expect(motivoParaNoArrojar(jugador, piedras, tile(1, 1))).toBe('You can\'t throw it at your feet.');
	});

	test('algo para arrojar | si lleva algo que puede arrojar', () => {
		expect(algoParaArrojar(jugador)).toBe(true);
		jugador.inventarioComp.items.splice(0);
		expect(algoParaArrojar(jugador)).toBe(false);
		darle(jugador, 'chain_mail');
		expect(algoParaArrojar(jugador)).toBe(false);
	});

});

describe('la IA atacada de lejos (DIS-9)', () => {

	test.each([
		['acierta', 0],
		['falla', 0.99],
	])('un esqueleto quieto al que le disparan desde fuera de su visión y %s | pasa a combat y va hacia el jugador', (_caso, acierto) => {
		ponerle(jugador, 'short_bow');
		darle(jugador, 'arrow', 5);
		const esqueleto = colocar('skeleton', 9, 1);
		ve(...[2, 3, 4, 5, 6, 7, 8, 9].map((x) => tile(x, 1)));

		Acciones.disparar(jugador, tile(9, 1), dadosFijos({ acierto, tirada: 3 }));

		expect(esqueleto.aiComp.estadoActual).toBe('combat');
		expect(esqueleto.aiComp.ultimaPosicionVista).toEqual(jugador.posicion);

		esqueleto.aiComp.estados.combat.actuar(esqueleto);

		expect(global(Mapa.obtenerTile(esqueleto.posicion)).x).toBe(8);
	});

});

describe('guardar y cargar', () => {

	test('una flecha arrojada en el suelo | se conserva', () => {
		RNG.setSemilla('flechas en el suelo');
		comenzarNuevaPartida();
		const jugadorDeLaPartida = useStore.getState().player;
		const flecha = agregarAlInventario(jugadorDeLaPartida, EntidadFactory.crearItem('arrow', 3));
		const destino = Mapa.obtenerTile({ ...jugadorDeLaPartida.posicion, ty: jugadorDeLaPartida.posicion.ty - 2 });
		EventManager.avanzar();
		EventManager.accionDelJugador((actor) => Acciones.arrojar(actor, flecha, destino));

		const cargado = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		const tileCargado = Mapa.obtenerTile(destino.posicion);
		expect(tileCargado.itemDeArriba.idDefinicion).toBe('arrow');
		expect(cargado.inventarioComp.items.find((item) => item.idDefinicion === 'arrow').cantidad).toBe(2);
	});

});

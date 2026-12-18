import Acciones from '../../src/entidades/acciones/Acciones';
import { motivoParaNoUsar } from '../../src/entidades/acciones/Usar';
import { comoAtravesar } from '../../src/entidades/acciones/puertas';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { motivoParaNoRecolectar } from '../../src/entidades/recoleccion';
import { sensacionTermica } from '../../src/entidades/temperatura/temperatura';
import { esPeligroso, peligroPara, puedePisar } from '../../src/entidades/transitabilidad';
import { Direccion, ESTE, OESTE } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from './AI-states/mapaDePrueba';

conTodoIluminado();

/** Las barreras mágicas (spec `specs/archivo/37-barreras-magicas.md`, puntos 1 a 4). En `z = 1`, todo pared salvo lo excavado. */

const SALE_BIEN = { lanzar: 0 };

function poner(x: number, y: number, id: string): Tile {
	const elTile = tile(x, y);
	elTile.terreno = Definiciones.obtener(id);
	return elTile;
}

function darItem(actor: Actor, id: string, cantidad = 1): Item {
	return agregarAlInventario(actor, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function nadador(x: number, y: number): Actor {
	const actor = EntidadFactory.crearEntidad('player', { traits: ['swimmer'] });
	tile(x, y).actor = actor;
	return actor;
}

function vida(actor: Actor): number {
	return actor.statsComp.salud.actual;
}

function escuchar<T extends keyof EventosDeJuego>(tipo: T): EventosDeJuego[T][] {
	const eventos: EventosDeJuego[T][] = [];
	Eventos.suscribir(tipo, (datos) => eventos.push(datos));
	return eventos;
}

/** Un turno del jugador con el `EventManager`, como lo juega la vista. */
function jugar(accion: (jugador: Actor) => boolean): void {
	EventManager.avanzar();
	EventManager.accionDelJugador((jugador) => accion(jugador as Actor));
}

function paso(direccion: Direccion): void {
	jugar((jugador) => Acciones.bump(jugador, direccion));
}

beforeEach(() => {
	EventManager.reiniciar();
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	RNG.setSemilla('barreras magicas');
});

describe('sellos y roca viva (BMS-1 a BMS-5)', () => {

	test('romper sello | la puerta sellada queda cerrada y después se abre como siempre', () => {
		excavarArea(0, 0, 4, 2);
		const puerta = poner(2, 1, 'sealed_door');
		const jugador = actorEn('player', 1, 1);
		const pergamino = darItem(jugador, 'scroll_of_break_seal');

		expect(Acciones.abrir(jugador, puerta)).toBe(false);
		expect(Acciones.lanzar(jugador, { hechizo: 'break_seal', pergamino }, puerta, SALE_BIEN)).toBe(true);
		expect(puerta.terreno.id).toBe('closed_door');
		expect(Acciones.abrir(jugador, puerta)).toBe(true);
		expect(puerta.terreno.id).toBe('open_door');
	});

	test('romper sello | el rastrillo sellado queda cerrado, y la palanca ya lo levanta', () => {
		excavarArea(0, 0, 6, 2);
		const rastrillo = poner(2, 1, 'sealed_portcullis');
		tile(4, 1).feature = Definiciones.obtener('lever_up');
		const jugador = actorEn('player', 3, 1);
		const pergamino = darItem(jugador, 'scroll_of_break_seal');

		Acciones.accionar(jugador, tile(4, 1));
		expect(rastrillo.terreno.id).toBe('sealed_portcullis');
		tile(4, 1).feature = Definiciones.obtener('lever_up');

		Acciones.lanzar(jugador, { hechizo: 'break_seal', pergamino }, rastrillo, SALE_BIEN);
		expect(rastrillo.terreno.id).toBe('portcullis');
		Acciones.accionar(jugador, tile(4, 1));
		expect(rastrillo.terreno.id).toBe('raised_portcullis');
	});

	test('moldear piedra | la roca viva queda piso de piedra (de un pergamino, sin el nivel)', () => {
		excavarArea(0, 0, 4, 2);
		const roca = poner(2, 1, 'living_rock');
		const jugador = actorEn('player', 1, 1);
		const pergamino = darItem(jugador, 'scroll_of_shape_stone');

		expect(Acciones.lanzar(jugador, { hechizo: 'shape_stone', pergamino }, roca, SALE_BIEN)).toBe(true);
		expect(roca.terreno.id).toBe('stone_floor');
	});

	test('un zombi no atraviesa una puerta sellada y un pico no cava la roca viva', () => {
		excavarArea(0, 0, 4, 2);
		const puerta = poner(2, 1, 'sealed_door');
		const roca = poner(2, 0, 'living_rock');
		const zombi = actorEn('zombie', 1, 1);

		expect(comoAtravesar(zombi, puerta)).toBeNull();
		expect(puedePisar(zombi, puerta.terreno)).toBe(false);
		// La cava el pico rúnico (MAGI-4 de `specs/archivo/38-contenido-magico.md`), no el pico.
		const minero = actorEn('player', 1, 0);
		agregarAlInventario(minero, EntidadFactory.crearItem('pickaxe'));
		expect(motivoParaNoRecolectar(minero, roca)).toMatch(/dig/);
	});

	test('guardar y cargar conserva una puerta cuyo sello se rompió', () => {
		excavarArea(0, 0, 4, 2);
		const puerta = poner(2, 1, 'sealed_door');
		const jugador = actorEn('player', 1, 1);
		Acciones.lanzar(jugador, { hechizo: 'break_seal', pergamino: darItem(jugador, 'scroll_of_break_seal') }, puerta, SALE_BIEN);

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(tile(2, 1).terreno.id).toBe('closed_door');
	});

});

describe('bajo el agua (BMA-1 a BMA-5)', () => {

	/** Un pasaje inundado de `x = 2` a `x = 8` en `y = 1`, con piso a los dos lados. */
	function pasaje(): void {
		excavarArea(0, 0, 10, 2);
		for (let x = 2; x <= 8; x++) poner(x, 1, 'flooded_passage');
	}

	test('aguantar la respiración | el primer daño a los 10 s bajo el agua, y después cada 10 s; al salir se termina', () => {
		pasaje();
		const jugador = nadador(1, 1);
		EventManager.agregar(jugador);
		const inicial = vida(jugador);

		[1, 2, 3].forEach(() => paso(ESTE));
		expect(Efectos.tiene(jugador, 'drowning')).toBe(true);
		expect(inicial - vida(jugador)).toBeLessThan(1);

		paso(ESTE);
		expect(Math.round(inicial - vida(jugador))).toBe(8);

		[1, 2, 3].forEach(() => paso(ESTE));
		expect(Math.round(inicial - vida(jugador))).toBe(16);

		paso(ESTE);
		expect(tile(9, 1).actor).toBe(jugador);
		[1, 2, 3, 4].forEach(() => jugar((actor) => Acciones.esperar(actor)));
		expect(Efectos.tiene(jugador, 'drowning')).toBe(false);
		const afuera = vida(jugador);

		// Vuelve a aguantar la respiración entero.
		[1, 2, 3].forEach(() => paso(OESTE));
		expect(afuera - vida(jugador)).toBeLessThan(1);
	});

	test('un nadador que se queda en el pasaje muere ahogado', () => {
		pasaje();
		const jugador = nadador(2, 1);
		EventManager.agregar(jugador);
		const muertes = escuchar('muerte');

		for (let i = 0; i < 200 && !EventManager.partidaTerminada(); i++) jugar((actor) => Acciones.esperar(actor));

		expect(muertes).toEqual([expect.objectContaining({ objetivo: jugador, causa: 'drowning' })]);
	});

	test('con respirar bajo el agua | quien no nada no se ahoga en el agua profunda ni en el pasaje (AGU-2)', () => {
		pasaje();
		poner(1, 2, 'deep_water');
		const jugador = actorEn('player', 1, 1);
		const profunda = Definiciones.obtener('deep_water');
		const sumergida = Definiciones.obtener('flooded_passage');

		expect(puedePisar(jugador, profunda)).toBe(true);
		expect(puedePisar(jugador, sumergida)).toBe(true);
		expect(peligroPara(jugador, tile(1, 2)).efecto).toBe('drowning');
		expect(peligroPara(jugador, tile(2, 1)).efecto).toBe('drowning');
		expect(Acciones.usar(jugador, darItem(jugador, 'water_breathing_potion'))).toBe(true);
		expect(Efectos.tiene(jugador, 'water_breathing')).toBe(true);
		expect(puedePisar(jugador, profunda)).toBe(true);
		expect(puedePisar(jugador, sumergida)).toBe(true);
		expect(peligroPara(jugador, tile(2, 1))).toBeUndefined();
		expect(peligroPara(jugador, tile(1, 2)).efecto).toBe('wet');
	});

	test('el hechizo respirar bajo el agua aplica el efecto', () => {
		excavarArea(0, 0, 2, 2);
		const jugador = actorEn('player', 1, 1);
		const pergamino = darItem(jugador, 'scroll_of_water_breathing');

		Acciones.lanzar(jugador, { hechizo: 'water_breathing', pergamino }, undefined, SALE_BIEN);

		expect(Efectos.tiene(jugador, 'water_breathing')).toBe(true);
	});

	test('un NPC que nada no entra al pasaje (es dañino); con respirar bajo el agua, sí', () => {
		pasaje();
		const lobo = actorEn('wolf', 1, 1);

		expect(esPeligroso(lobo, tile(2, 1))).toBe(true);
		expect(Acciones.avanzar(lobo, tile(1, 1), tile(2, 1))).toBe(false);
		Efectos.aplicar(lobo, 'water_breathing');
		expect(Acciones.avanzar(lobo, tile(1, 1), tile(2, 1))).toBe(true);
	});

	test('guardar y cargar conserva al nadador en el pasaje, con lo que lleva aguantando', () => {
		pasaje();
		const jugador = nadador(1, 1);
		EventManager.agregar(jugador);
		[1, 2].forEach(() => paso(ESTE));
		const antes = Efectos.activos(jugador).find(({ id }) => id === 'drowning');

		const cargado = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(tile(3, 1).actor).toBe(cargado);
		expect(Efectos.activos(cargado).find(({ id }) => id === 'drowning')).toEqual(antes);
	});

});

describe('el pantano maldito (BMP-1 a BMP-6)', () => {

	const SEIS_HORAS = 6 * 60 * 60 * 1000;

	test('el barro contagia la fiebre, que no se renueva; a las 6 h es podredumbre, que daña y no deja descansar', () => {
		excavarArea(0, 0, 4, 2);
		poner(2, 1, 'cursed_mire');
		poner(3, 1, 'cursed_mire');
		const jugador = actorEn('player', 1, 1);
		EventManager.agregar(jugador);

		paso(ESTE);
		expect(Efectos.tiene(jugador, 'marsh_sick')).toBe(true);
		const restante = Efectos.activos(jugador).find(({ id }) => id === 'marsh_sick').restante;
		paso(ESTE);
		expect(Efectos.activos(jugador).find(({ id }) => id === 'marsh_sick').restante).toBeLessThan(restante);

		Efectos.avanzar(jugador, SEIS_HORAS);
		expect(Efectos.tiene(jugador, 'marsh_sick')).toBe(false);
		expect(Efectos.tiene(jugador, 'rotting')).toBe(true);
		const antes = vida(jugador);
		Efectos.avanzar(jugador, 90 * 1000);
		expect(antes - vida(jugador)).toBe(1);
		expect(Actividades.motivoParaEmpezar(jugador, 'descansar')).toContain('rotting');
	});

	test('el tónico amargo vuelve la podredumbre a fiebre; sin estar enfermo, no se toma', () => {
		excavarArea(0, 0, 2, 2);
		const jugador = actorEn('player', 1, 1);
		const tonico = darItem(jugador, 'bitter_tonic');
		const otro = darItem(jugador, 'bitter_tonic');

		expect(motivoParaNoUsar(jugador, tonico)).toBe('It wouldn\'t do anything: you aren\'t rotting or marsh-sick.');

		Efectos.aplicar(jugador, 'rotting');
		expect(motivoParaNoUsar(jugador, tonico)).toBeUndefined();
		expect(Acciones.usar(jugador, tonico)).toBe(true);
		expect(Efectos.tiene(jugador, 'rotting')).toBe(false);
		expect(Efectos.tiene(jugador, 'marsh_sick')).toBe(true);
		// Con la fiebre, también: la vuelve a empezar.
		expect(motivoParaNoUsar(jugador, otro)).toBeUndefined();
	});

	test('un item que aplica un efecto que no es perjudicial se sigue usando siempre', () => {
		excavarArea(0, 0, 2, 2);
		const jugador = actorEn('player', 1, 1);

		expect(motivoParaNoUsar(jugador, darItem(jugador, 'water_breathing_potion'))).toBeUndefined();
	});

	test('purificar cura la fiebre y la podredumbre', () => {
		excavarArea(0, 0, 2, 2);
		const jugador = actorEn('player', 1, 1);
		Efectos.aplicar(jugador, 'marsh_sick');
		Efectos.aplicar(jugador, 'rotting');
		const pergamino = darItem(jugador, 'scroll_of_cleanse');

		expect(Acciones.lanzar(jugador, { hechizo: 'cleanse', pergamino }, tile(1, 1), SALE_BIEN)).toBe(true);

		expect(Efectos.tiene(jugador, 'marsh_sick')).toBe(false);
		expect(Efectos.tiene(jugador, 'rotting')).toBe(false);
	});

	test('es dañino por la evolución: un NPC sano no entra; para el jugador enfermo deja de ser peligroso', () => {
		excavarArea(0, 0, 4, 2);
		poner(2, 1, 'cursed_mire');
		const goblin = actorEn('goblin', 1, 1);
		const jugador = actorEn('player', 3, 1);

		expect(esPeligroso(goblin, tile(2, 1))).toBe(true);
		expect(Acciones.avanzar(goblin, tile(1, 1), tile(2, 1))).toBe(false);
		expect(esPeligroso(jugador, tile(2, 1))).toBe(true);
		Efectos.aplicar(jugador, 'marsh_sick');
		expect(esPeligroso(jugador, tile(2, 1))).toBe(false);
	});

	test('guardar y cargar conserva la fiebre con el tiempo que le queda', () => {
		excavarArea(0, 0, 2, 2);
		const jugador = actorEn('player', 1, 1);
		Efectos.aplicar(jugador, 'marsh_sick');
		Efectos.avanzar(jugador, 60 * 1000);

		const cargado = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(Efectos.activos(cargado).find(({ id }) => id === 'marsh_sick').restante).toBe(SEIS_HORAS - (60 * 1000));
	});

});

describe('calor interior (BMC-1)', () => {

	test('sube 10 °C la sensación térmica', () => {
		excavarArea(0, 0, 2, 2);
		const jugador = actorEn('player', 1, 1);
		const antes = sensacionTermica(jugador);
		const pergamino = darItem(jugador, 'scroll_of_inner_warmth');

		Acciones.lanzar(jugador, { hechizo: 'inner_warmth', pergamino }, undefined, SALE_BIEN);

		expect(sensacionTermica(jugador)).toBe(antes + 10);
	});

});

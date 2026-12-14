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
import { esDañino, esPeligroso, peligroPara, puedePisar } from '../../src/entidades/transitabilidad';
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

/** Las barreras mágicas (spec `specs/archivo/barreras-magicas.md`, puntos 1 a 4). En `z = 1`, todo pared salvo lo excavado. */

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
	const actor = EntidadFactory.crearEntidad('jugador', { traits: ['nadador'] });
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
		const puerta = poner(2, 1, 'puerta_sellada');
		const jugador = actorEn('jugador', 1, 1);
		const pergamino = darItem(jugador, 'pergamino_romper_sello');

		expect(Acciones.abrir(jugador, puerta)).toBe(false);
		expect(Acciones.lanzar(jugador, { hechizo: 'romper_sello', pergamino }, puerta, SALE_BIEN)).toBe(true);
		expect(puerta.terreno.id).toBe('puerta_cerrada');
		expect(Acciones.abrir(jugador, puerta)).toBe(true);
		expect(puerta.terreno.id).toBe('puerta_abierta');
	});

	test('romper sello | el rastrillo sellado queda cerrado, y la palanca ya lo levanta', () => {
		excavarArea(0, 0, 6, 2);
		const rastrillo = poner(2, 1, 'rastrillo_sellado');
		tile(4, 1).feature = Definiciones.obtener('palanca_arriba');
		const jugador = actorEn('jugador', 3, 1);
		const pergamino = darItem(jugador, 'pergamino_romper_sello');

		Acciones.accionar(jugador, tile(4, 1));
		expect(rastrillo.terreno.id).toBe('rastrillo_sellado');
		tile(4, 1).feature = Definiciones.obtener('palanca_arriba');

		Acciones.lanzar(jugador, { hechizo: 'romper_sello', pergamino }, rastrillo, SALE_BIEN);
		expect(rastrillo.terreno.id).toBe('rastrillo_cerrado');
		Acciones.accionar(jugador, tile(4, 1));
		expect(rastrillo.terreno.id).toBe('rastrillo_abierto');
	});

	test('moldear piedra | la roca viva queda piso de piedra (de un pergamino, sin el nivel)', () => {
		excavarArea(0, 0, 4, 2);
		const roca = poner(2, 1, 'roca_viva');
		const jugador = actorEn('jugador', 1, 1);
		const pergamino = darItem(jugador, 'pergamino_moldear_piedra');

		expect(Acciones.lanzar(jugador, { hechizo: 'moldear_piedra', pergamino }, roca, SALE_BIEN)).toBe(true);
		expect(roca.terreno.id).toBe('piso_piedra');
	});

	test('un zombi no atraviesa una puerta sellada y un pico no cava la roca viva', () => {
		excavarArea(0, 0, 4, 2);
		const puerta = poner(2, 1, 'puerta_sellada');
		const roca = poner(2, 0, 'roca_viva');
		const zombi = actorEn('zombi', 1, 1);

		expect(comoAtravesar(zombi, puerta)).toBeNull();
		expect(puedePisar(zombi, puerta.terreno)).toBe(false);
		// La cava el pico rúnico (MAGI-4 de `specs/archivo/contenido-magico.md`), no el pico.
		const minero = actorEn('jugador', 1, 0);
		agregarAlInventario(minero, EntidadFactory.crearItem('pico'));
		expect(motivoParaNoRecolectar(minero, roca)).toMatch(/dig/);
	});

	test('guardar y cargar conserva una puerta cuyo sello se rompió', () => {
		excavarArea(0, 0, 4, 2);
		const puerta = poner(2, 1, 'puerta_sellada');
		const jugador = actorEn('jugador', 1, 1);
		Acciones.lanzar(jugador, { hechizo: 'romper_sello', pergamino: darItem(jugador, 'pergamino_romper_sello') }, puerta, SALE_BIEN);

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(tile(2, 1).terreno.id).toBe('puerta_cerrada');
	});

});

describe('bajo el agua (BMA-1 a BMA-5)', () => {

	/** Un pasaje inundado de `x = 2` a `x = 8` en `y = 1`, con piso a los dos lados. */
	function pasaje(): void {
		excavarArea(0, 0, 10, 2);
		for (let x = 2; x <= 8; x++) poner(x, 1, 'agua_sumergida');
	}

	test('aguantar la respiración | el primer daño a los 10 s bajo el agua, y después cada 10 s; al salir se termina', () => {
		pasaje();
		const jugador = nadador(1, 1);
		EventManager.agregar(jugador);
		const inicial = vida(jugador);

		[1, 2, 3].forEach(() => paso(ESTE));
		expect(Efectos.tiene(jugador, 'ahogo')).toBe(true);
		expect(inicial - vida(jugador)).toBeLessThan(1);

		paso(ESTE);
		expect(Math.round(inicial - vida(jugador))).toBe(8);

		[1, 2, 3].forEach(() => paso(ESTE));
		expect(Math.round(inicial - vida(jugador))).toBe(16);

		paso(ESTE);
		expect(tile(9, 1).actor).toBe(jugador);
		[1, 2, 3, 4].forEach(() => jugar((actor) => Acciones.esperar(actor)));
		expect(Efectos.tiene(jugador, 'ahogo')).toBe(false);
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

	test('con respirar bajo el agua | quien no nada pisa el agua profunda y el pasaje, y no se ahoga', () => {
		pasaje();
		poner(1, 2, 'agua_profunda');
		const jugador = actorEn('jugador', 1, 1);
		const profunda = Definiciones.obtener('agua_profunda');
		const sumergida = Definiciones.obtener('agua_sumergida');

		expect(puedePisar(jugador, profunda)).toBe(false);
		expect(puedePisar(jugador, sumergida)).toBe(false);
		expect(Acciones.usar(jugador, darItem(jugador, 'pocion_respirar_agua'))).toBe(true);
		expect(Efectos.tiene(jugador, 'respirar_agua')).toBe(true);
		expect(puedePisar(jugador, profunda)).toBe(true);
		expect(puedePisar(jugador, sumergida)).toBe(true);
		expect(peligroPara(jugador, tile(2, 1))).toBeUndefined();
	});

	test('el hechizo respirar bajo el agua aplica el efecto', () => {
		excavarArea(0, 0, 2, 2);
		const jugador = actorEn('jugador', 1, 1);
		const pergamino = darItem(jugador, 'pergamino_respirar_bajo_el_agua');

		Acciones.lanzar(jugador, { hechizo: 'respirar_bajo_el_agua', pergamino }, undefined, SALE_BIEN);

		expect(Efectos.tiene(jugador, 'respirar_agua')).toBe(true);
	});

	test('un NPC que nada no entra al pasaje (es dañino); con respirar bajo el agua, sí', () => {
		pasaje();
		const lobo = actorEn('lobo', 1, 1);

		expect(esPeligroso(lobo, tile(2, 1))).toBe(true);
		expect(Acciones.avanzar(lobo, tile(1, 1), tile(2, 1))).toBe(false);
		Efectos.aplicar(lobo, 'respirar_agua');
		expect(Acciones.avanzar(lobo, tile(1, 1), tile(2, 1))).toBe(true);
	});

	test('guardar y cargar conserva al nadador en el pasaje, con lo que lleva aguantando', () => {
		pasaje();
		const jugador = nadador(1, 1);
		EventManager.agregar(jugador);
		[1, 2].forEach(() => paso(ESTE));
		const antes = Efectos.activos(jugador).find(({ id }) => id === 'ahogo');

		const cargado = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(tile(3, 1).actor).toBe(cargado);
		expect(Efectos.activos(cargado).find(({ id }) => id === 'ahogo')).toEqual(antes);
	});

});

describe('el pantano maldito (BMP-1 a BMP-6)', () => {

	const SEIS_HORAS = 6 * 60 * 60 * 1000;

	test('el barro contagia la fiebre, que no se renueva; a las 6 h es podredumbre, que daña y no deja descansar', () => {
		excavarArea(0, 0, 4, 2);
		poner(2, 1, 'barro_maldito');
		poner(3, 1, 'barro_maldito');
		const jugador = actorEn('jugador', 1, 1);
		EventManager.agregar(jugador);

		paso(ESTE);
		expect(Efectos.tiene(jugador, 'fiebre_del_pantano')).toBe(true);
		const restante = Efectos.activos(jugador).find(({ id }) => id === 'fiebre_del_pantano').restante;
		paso(ESTE);
		expect(Efectos.activos(jugador).find(({ id }) => id === 'fiebre_del_pantano').restante).toBeLessThan(restante);

		Efectos.avanzar(jugador, SEIS_HORAS);
		expect(Efectos.tiene(jugador, 'fiebre_del_pantano')).toBe(false);
		expect(Efectos.tiene(jugador, 'podredumbre')).toBe(true);
		const antes = vida(jugador);
		Efectos.avanzar(jugador, 90 * 1000);
		expect(antes - vida(jugador)).toBe(1);
		expect(Actividades.motivoParaEmpezar(jugador, 'descansar')).toContain('rotting');
	});

	test('el tónico amargo vuelve la podredumbre a fiebre; sin estar enfermo, no se toma', () => {
		excavarArea(0, 0, 2, 2);
		const jugador = actorEn('jugador', 1, 1);
		const tonico = darItem(jugador, 'tonico_amargo');
		const otro = darItem(jugador, 'tonico_amargo');

		expect(motivoParaNoUsar(jugador, tonico)).toBe('It wouldn\'t do anything: you aren\'t rotting or marsh-sick.');

		Efectos.aplicar(jugador, 'podredumbre');
		expect(motivoParaNoUsar(jugador, tonico)).toBeUndefined();
		expect(Acciones.usar(jugador, tonico)).toBe(true);
		expect(Efectos.tiene(jugador, 'podredumbre')).toBe(false);
		expect(Efectos.tiene(jugador, 'fiebre_del_pantano')).toBe(true);
		// Con la fiebre, también: la vuelve a empezar.
		expect(motivoParaNoUsar(jugador, otro)).toBeUndefined();
	});

	test('un item que aplica un efecto que no es perjudicial se sigue usando siempre', () => {
		excavarArea(0, 0, 2, 2);
		const jugador = actorEn('jugador', 1, 1);

		expect(motivoParaNoUsar(jugador, darItem(jugador, 'pocion_respirar_agua'))).toBeUndefined();
	});

	test('purificar cura la fiebre y la podredumbre', () => {
		excavarArea(0, 0, 2, 2);
		const jugador = actorEn('jugador', 1, 1);
		Efectos.aplicar(jugador, 'fiebre_del_pantano');
		Efectos.aplicar(jugador, 'podredumbre');
		const pergamino = darItem(jugador, 'pergamino_purificar');

		expect(Acciones.lanzar(jugador, { hechizo: 'purificar', pergamino }, tile(1, 1), SALE_BIEN)).toBe(true);

		expect(Efectos.tiene(jugador, 'fiebre_del_pantano')).toBe(false);
		expect(Efectos.tiene(jugador, 'podredumbre')).toBe(false);
	});

	test('es dañino por la evolución: un NPC sano no entra; para el jugador enfermo deja de ser peligroso', () => {
		excavarArea(0, 0, 4, 2);
		poner(2, 1, 'barro_maldito');
		const goblin = actorEn('goblin', 1, 1);
		const jugador = actorEn('jugador', 3, 1);

		expect(esDañino(Definiciones.obtener('barro_maldito').peligro)).toBe(true);
		expect(esDañino(Definiciones.obtener('agua_poco_profunda').peligro)).toBe(false);
		expect(Acciones.avanzar(goblin, tile(1, 1), tile(2, 1))).toBe(false);
		expect(esPeligroso(jugador, tile(2, 1))).toBe(true);
		Efectos.aplicar(jugador, 'fiebre_del_pantano');
		expect(esPeligroso(jugador, tile(2, 1))).toBe(false);
	});

	test('guardar y cargar conserva la fiebre con el tiempo que le queda', () => {
		excavarArea(0, 0, 2, 2);
		const jugador = actorEn('jugador', 1, 1);
		Efectos.aplicar(jugador, 'fiebre_del_pantano');
		Efectos.avanzar(jugador, 60 * 1000);

		const cargado = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(Efectos.activos(cargado).find(({ id }) => id === 'fiebre_del_pantano').restante).toBe(SEIS_HORAS - (60 * 1000));
	});

});

describe('calor interior (BMC-1)', () => {

	test('sube 10 °C la sensación térmica', () => {
		excavarArea(0, 0, 2, 2);
		const jugador = actorEn('jugador', 1, 1);
		const antes = sensacionTermica(jugador);
		const pergamino = darItem(jugador, 'pergamino_calor_interior');

		Acciones.lanzar(jugador, { hechizo: 'calor_interior', pergamino }, undefined, SALE_BIEN);

		expect(sensacionTermica(jugador)).toBe(antes + 10);
	});

});

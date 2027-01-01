import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import {
	CHANCE_DE_LA_TORMENTA, CHANCE_DE_PESCAR, CHANCE_DEL_CREPUSCULO, CHANCE_MAXIMA, CHANCE_MINIMA, chanceDePescar, HELADA, motivoParaNoPescar, NADA_PICA,
	SE_FUERON, SIN_CAÑA
} from '../../src/entidades/pesca';
import { Skills } from '../../src/entidades/skills/Skills';
import { Stats } from '../../src/entidades/stats/stats';
import Definiciones from '../../src/entidades/Definiciones';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { peces, poblacionEntera, sacarPez } from '../../src/mapa/pesca/pesca';
import { ChunkPos } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { conTodoIluminado } from '../luzDePrueba';
import { chunkCon, HORA, irA, jugadorEn, pintarLago, reiniciar, tileDe } from './aguaDePrueba';

conTodoIluminado();

/** La caña y la skill (spec `specs/archivo/67-pesca-y-botes.md`, punto 2). */

const MINUTO = 60_000;

let lago: ChunkPos;
let jugador: Actor;
/** Agua profunda, a 2 tiles del jugador, que está en el agua poco profunda. */
let agua: Tile;
let sacados: EventosDeJuego['pescar'][];

beforeEach(() => {
	reiniciar();
	lago = chunkCon('lake');
	pintarLago(lago);
	irA('verano');
	jugador = jugadorEn(tileDe(lago, 6, 12));
	agua = tileDe(lago, 8, 12);
	sacados = [];
	Eventos.suscribir('pescar', (datos) => sacados.push(datos));
});

afterEach(() => {
	usarTiempo(null);
	jest.restoreAllMocks();
});

function dar(id: string, cantidad = 1): void {
	agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function cuantos(id: string): number {
	return jugador.inventarioComp.items.filter((item) => item.id === id).reduce((suma, { cantidad }) => suma + cantidad, 0);
}

function pescar(horas: number, donde = agua): boolean {
	return Actividades.empezar(jugador, 'pescar', { duracion: horas * HORA, origen: donde.posicion });
}

/** Hace pasar el tiempo de la actividad de a un minuto, como los pasos grandes, sin mover el reloj. */
function pasar(minutos: number): void {
	for (let i = 0; i < minutos && Actividades.continuar(jugador); i++) Actividades.avanzar(jugador, MINUTO);
}

describe('cuándo se puede (PSC-5)', () => {

	test('sin caña | lo dice; con ella, puede', () => {
		expect(motivoParaNoPescar(jugador, agua)).toBe(SIN_CAÑA);
		dar('fishing_rod');
		expect(motivoParaNoPescar(jugador, agua)).toBeUndefined();
	});

	test('sin agua, o a más de 2 tiles | no', () => {
		dar('fishing_rod');
		expect(motivoParaNoPescar(jugador, tileDe(lago, 4, 12))).toBe('There\'s no water there.');
		expect(motivoParaNoPescar(jugador, tileDe(lago, 9, 12))).toBe('It\'s too far away.');
	});

	test('montado | primero hay que desmontar', () => {
		dar('fishing_rod');
		jugador.montando = EntidadFactory.crearEntidad('horse' as IdEntidad);
		expect(motivoParaNoPescar(jugador, agua)).toBe('Dismount first.');
	});

	test('en invierno | el lago pide un hoyo y el pantano no tiene peces', () => {
		dar('fishing_rod');
		irA('invierno');
		expect(motivoParaNoPescar(jugador, agua)).toBe(HELADA);
		agua.feature = Definiciones.obtener('ice_hole');
		expect(motivoParaNoPescar(jugador, agua)).toBeUndefined();

		const pantano = chunkCon('swamp');
		pintarLago(pantano);
		const otro = jugadorEn(tileDe(pantano, 6, 12));
		agregarAlInventario(otro, EntidadFactory.crearItem('fishing_rod' as IdEntidad));
		expect(motivoParaNoPescar(otro, tileDe(pantano, 8, 12))).toBe(SE_FUERON);
	});

	test('sin peces | hay que darle unos días', () => {
		dar('fishing_rod');
		while (sacarPez(lago));
		expect(motivoParaNoPescar(jugador, agua)).toBe(NADA_PICA);
	});

});

describe('la chance (PSC-4)', () => {

	test('la skill, la carnada, la hora y la tormenta', () => {
		expect(chanceDePescar(jugador, agua)).toBe(CHANCE_DE_PESCAR);

		Skills.fijarNivel(jugador, 'fishing', 3);
		const pesca = Stats.valor(jugador, 'pesca');
		expect(chanceDePescar(jugador, agua)).toBe(CHANCE_DE_PESCAR + pesca);

		dar('worm');
		expect(chanceDePescar(jugador, agua)).toBe(CHANCE_DE_PESCAR + pesca + 10);

		usarTiempo('tormenta');
		expect(chanceDePescar(jugador, agua)).toBe(CHANCE_DE_PESCAR + pesca + 10 + CHANCE_DE_LA_TORMENTA);

		usarTiempo('despejado');
		irA('verano', 15, 6);
		expect(chanceDePescar(jugador, agua)).toBe(CHANCE_DE_PESCAR + pesca + 10 + CHANCE_DEL_CREPUSCULO);
	});

	test('con pocos peces | baja con los que quedan, hasta un cuarto', () => {
		const entera = poblacionEntera(lago);
		sacarPez(lago);
		expect(chanceDePescar(jugador, agua)).toBeCloseTo(CHANCE_DE_PESCAR * (entera - 1) / entera);
		while (sacarPez(lago));
		expect(chanceDePescar(jugador, agua)).toBeCloseTo(CHANCE_DE_PESCAR / 4);
	});

	test('nunca menos del mínimo ni más del máximo', () => {
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'prueba', stat: 'pesca', tipo: 'suma', valor: 500 });
		expect(chanceDePescar(jugador, agua)).toBe(CHANCE_MAXIMA);
		Stats.quitarModificadores(jugador, 'prueba');
		while (sacarPez(lago));
		usarTiempo('tormenta');
		expect(chanceDePescar(jugador, agua)).toBe(CHANCE_MINIMA);
	});

	test('desde un hoyo en invierno | la misma que en el agua en verano', () => {
		dar('worm');
		const enVerano = chanceDePescar(jugador, agua);
		irA('invierno');
		agua.feature = Definiciones.obtener('ice_hole');
		expect(chanceDePescar(jugador, agua)).toBe(enVerano);
	});

	test('la carne de pescado | solo sirve si puede picar un lucio', () => {
		dar('chunk_of_raw_fish');
		expect(chanceDePescar(jugador, agua)).toBe(CHANCE_DE_PESCAR);
		irA('otono');
		expect(chanceDePescar(jugador, agua)).toBe(CHANCE_DE_PESCAR + 15);
	});

});

describe('pescar (PSC-2, PSC-3, PSC-4)', () => {

	beforeEach(() => dar('fishing_rod'));

	test('8 horas con carnada en un lago lleno | saca peces y cada uno baja la población', () => {
		dar('worm', 40);
		const entera = peces(lago);

		expect(pescar(8)).toBe(true);
		pasar(8 * 60);

		expect(jugador.actividad).toBeUndefined();
		expect(sacados.length).toBeGreaterThan(1);
		expect(peces(lago)).toBe(entera - sacados.length);
		expect(['trout', 'dead_fish']).toEqual(expect.arrayContaining(sacados.map(({ pez }) => pez.id)));
		expect(cuantos('worm')).toBeLessThan(40);
	});

	test('sin que pique | gasta una carnada cada tres intentos', () => {
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0.99);
		dar('worm', 10);
		pescar(24);
		pasar(29);
		expect(cuantos('worm')).toBe(9);
		pasar(1);
		expect(cuantos('worm')).toBe(8);
	});

	test('hasta el último pez | termina y dice por qué', () => {
		const sinPeces = jest.fn();
		const terminada = jest.fn();
		Eventos.suscribir('sinPeces', sinPeces);
		Eventos.suscribir('actividadTerminada', terminada);
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'prueba', stat: 'pesca', tipo: 'suma', valor: 500 });
		while (peces(lago) > 2) sacarPez(lago);

		pescar(24);
		pasar(24 * 60);

		expect(peces(lago)).toBe(0);
		expect(terminada).toHaveBeenCalledTimes(1);
		expect(sinPeces).toHaveBeenCalledWith({ actor: jugador, tile: agua });
	});

	test('interrumpida y retomada | no vuelve a gastar la carnada del intento en curso', () => {
		dar('worm', 5);
		pescar(4);
		expect(cuantos('worm')).toBe(4);
		pasar(3);

		const lobo = EntidadFactory.crearEntidad('wolf' as IdEntidad);
		tileDe(lago, 2, 12).actor = lobo;
		jugador.visionComp.tilesVisibles = new Set([tileDe(lago, 2, 12)]);
		expect(Actividades.continuar(jugador)).toBe(false);
		expect(jugador.actividad.pausa).toMatch(/wolf/);

		tileDe(lago, 2, 12).actor = null;
		expect(Actividades.retomar(jugador)).toBe(true);
		expect(cuantos('worm')).toBe(4);
		expect(jugador.actividad.pesca).toMatchObject({ carnada: 'worm', intento: 3 * MINUTO });
	});

	test('practica | un punto cada 18 minutos, pique o no', () => {
		const practicar = jest.spyOn(Skills, 'practicar');
		pescar(1);
		pasar(18);
		const puntos = practicar.mock.calls.filter(([, id]) => id === 'fishing').reduce((suma, [, , cuanto]) => suma + cuanto, 0);
		expect(puntos).toBeCloseTo(1);
	});

	test('guardar y cargar | conserva las piezas y el anzuelo', () => {
		dar('worm', 5);
		pescar(4);
		pasar(25);
		const { pesca } = jugador.actividad;
		EventManager.reiniciar();
		EventManager.agregar(jugador);

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(EventManager.obtenerJugador().actividad.pesca).toEqual(pesca);
	});

});

import { Actividades } from '../../src/entidades/actividades/Actividades';
import Avanzar from '../../src/entidades/acciones/Avanzar';
import { motivoParaNoIncendiar } from '../../src/entidades/acciones/Incendiar';
import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Fuego } from '../../src/entidades/fuego/Fuego';
import { Necesidades } from '../../src/entidades/necesidades/Necesidades';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Stats } from '../../src/entidades/stats/stats';
import {
	avanzarTemperatura, calorCercano, EFECTO_MOJADO, reiniciarTiempoDelJugador, sensacionTermica,
} from '../../src/entidades/temperatura/temperatura';
import { biomaDeLaZona } from '../../src/mapa/biomas/biomas';
import Mapa from '../../src/mapa/Mapa';
import { temperaturaDelAire, usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV, puedeVer, refrescarVisionSiCambioLaLuz } from '../../src/utils/FOV/FOV';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';

/** Lo que cambia el tiempo y la temperatura que siente el jugador (spec `specs/archivo/clima-y-temperatura.md`, puntos 4 y 5). */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

/** Un tile de la zona de prueba, en el nivel `z` (0: la superficie, en el chunk del inicio, que es pradera; 1: bajo tierra). */
function tile(x: number, y: number, z = 0): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z }));
}

function prepararZona(z: number, terreno = 'piso_tierra'): void {
	for (let x = 0; x <= 20; x++) {
		for (let y = 0; y <= 20; y++) {
			tile(x, y, z).terreno = EntidadFactory.obtenerDefinicion(terreno as 'piso_tierra');
			tile(x, y, z).feature = null;
			tile(x, y, z).actor = null;
		}
	}
}

let jugador: Actor;
let cambiosDelTiempo: EventosDeJuego['cambioDelTiempo'][];
let muertes: EventosDeJuego['muerte'][];

function ponerJugador(x: number, y: number, z = 0, opciones = {}): Actor {
	const actor = EntidadFactory.crearEntidad('jugador', opciones);
	tile(x, y, z).actor = actor;
	// Sin hambre, sed ni cansancio: que solo cuente la temperatura.
	actor.carencias = { ...actor.carencias, hambre: 0, sed: 0, cansancio: 0 };
	return actor;
}

/** Un modificador de abrigo de prueba, para fijar la sensación térmica. */
function conAbrigo(actor: Actor, valor: number): void {
	Stats.quitarModificadores(actor, 'prueba');
	Stats.agregarModificador(actor, { fuente: 'prueba', nombre: 'prueba', stat: 'abrigo', tipo: 'suma', valor });
}

beforeAll(() => Definiciones.recargar());

beforeEach(() => {
	RNG.setSemilla('temperatura');
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	usarTiempo('despejado');
	cambiosDelTiempo = [];
	muertes = [];
	Eventos.suscribir('cambioDelTiempo', (datos) => cambiosDelTiempo.push(datos));
	Eventos.suscribir('muerte', (datos) => muertes.push(datos));
	prepararZona(0);
	prepararZona(1);
	jugador = ponerJugador(5, 5);
});

afterEach(() => {
	usarTiempo(null);
});

describe('la vista (TIEE-1)', () => {

	test('con niebla | el jugador no ve más allá de 5 tiles, aunque sea de día; despejado, sí', () => {
		usarTiempo('niebla');
		calcularFOV(jugador);
		expect(jugador.visionComp.tilesVisibles.has(tile(9, 5))).toBe(true);
		expect(jugador.visionComp.tilesVisibles.has(tile(13, 5))).toBe(false);

		usarTiempo('despejado');
		calcularFOV(jugador);
		expect(jugador.visionComp.tilesVisibles.has(tile(13, 5))).toBe(true);
	});

	test('con niebla | un goblin a 8 tiles no ve al jugador; despejado, sí', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		tile(13, 5).actor = goblin;
		calcularFOV(jugador);
		expect(puedeVer(goblin, jugador)).toBe(true);

		usarTiempo('niebla');
		calcularFOV(jugador);
		expect(puedeVer(goblin, jugador)).toBe(false);
	});

	test('cuando llega la niebla | el FOV del jugador se recalcula', () => {
		calcularFOV(jugador);
		const antes = jugador.visionComp.tilesVisibles;

		refrescarVisionSiCambioLaLuz();
		expect(jugador.visionComp.tilesVisibles).toBe(antes);

		usarTiempo('niebla');
		refrescarVisionSiCambioLaLuz();
		expect(jugador.visionComp.tilesVisibles).not.toBe(antes);
		expect(jugador.visionComp.tilesVisibles.has(tile(13, 5))).toBe(false);
	});

});

describe('el fuego (TIEE-2)', () => {

	function pasto(): void {
		prepararZona(0, 'piso_pasto');
	}

	function segundosQueArde(): { segundos: number, prendidos: number } {
		const centro = tile(10, 10);
		Fuego.prender(centro);
		let segundos = 0;
		let prendidos = 0;
		while (Fuego.estaArdiendo(centro) && segundos < 100) {
			Fuego.avanzar(1000, () => true);
			segundos++;
		}
		Mapa.obtenerTilesAdyacentes(centro.posicion).forEach((vecino) => {
			if (Fuego.estaArdiendo(vecino) || vecino.terreno.id !== 'piso_pasto') prendidos++;
		});
		return { segundos, prendidos };
	}

	test('bajo la lluvia | no se propaga y se apaga cuatro veces antes', () => {
		pasto();
		usarTiempo('lluvia');
		const { segundos, prendidos } = segundosQueArde();

		expect(prendidos).toBe(0);
		expect(segundos).toBe(Math.ceil(15 / 4));
	});

	test('despejado | se propaga como siempre', () => {
		pasto();
		const { segundos, prendidos } = segundosQueArde();

		expect(segundos).toBe(15);
		expect(prendidos).toBeGreaterThan(0);
	});

	test('con lluvia | no se puede prender fuego, con el motivo', () => {
		pasto();
		usarTiempo('lluvia');
		expect(motivoParaNoIncendiar(jugador, tile(6, 5))).toBe('It\'s too wet to start a fire.');

		usarTiempo('despejado');
		expect(motivoParaNoIncendiar(jugador, tile(6, 5))).toBeUndefined();
	});

});

describe('el movimiento (TIEE-3)', () => {

	test('con ventisca | moverse en la superficie cuesta 1,5 veces más; bajo tierra, lo de siempre', () => {
		usarTiempo('ventisca');
		Avanzar(jugador, tile(5, 5), tile(6, 5));
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(1.5);

		const abajo = ponerJugador(5, 5, 1);
		Avanzar(abajo, tile(5, 5, 1), tile(6, 5, 1));
		expect(abajo.aiComp.multiplicadorDeCosto).toBe(1);
	});

	test('con tormenta en el barro | se multiplican los dos', () => {
		usarTiempo('tormenta');
		tile(6, 5).terreno = EntidadFactory.obtenerDefinicion('piso_barro' as 'piso_tierra');
		Avanzar(jugador, tile(5, 5), tile(6, 5));
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(2.5);
	});

});

describe('mojarse (TIEE-4)', () => {

	test('bajo la lluvia | queda mojado y su abrigo baja 5', () => {
		usarTiempo('lluvia');
		avanzarTemperatura(jugador, 1000);

		expect(Efectos.tiene(jugador, EFECTO_MOJADO)).toBe(true);
		expect(Stats.valor(jugador, 'abrigo')).toBe(-5);
	});

	/** Los minutos (de a segundos, como los turnos) hasta que se seca. */
	function minutosHastaSecarse(): number {
		let segundos = 0;
		while (Efectos.tiene(jugador, EFECTO_MOJADO) && segundos < 2 * 3600) {
			Efectos.avanzar(jugador, 1000);
			avanzarTemperatura(jugador, 1000);
			segundos++;
		}
		return segundos / 60;
	}

	test('al salir de la lluvia | se seca en 30 min', () => {
		usarTiempo('lluvia');
		avanzarTemperatura(jugador, 1000);
		usarTiempo('despejado');

		expect(minutosHastaSecarse()).toBeCloseTo(30, 0);
	});

	test('junto a una fogata | se seca en menos de 10 min', () => {
		usarTiempo('lluvia');
		avanzarTemperatura(jugador, 1000);
		usarTiempo('despejado');
		tile(6, 5).feature = EntidadFactory.obtenerDefinicion('fogata');

		expect(minutosHastaSecarse()).toBeLessThan(10);
	});

	test('un goblin bajo la lluvia | no se moja: no siente el frío', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(8, 8).actor = goblin;
		usarTiempo('lluvia');
		avanzarTemperatura(goblin, 1000);

		expect(Efectos.tiene(goblin, EFECTO_MOJADO)).toBe(false);
	});

});

describe('el aviso del cambio del tiempo (TIEE-5)', () => {

	test('al empezar a llover donde está el jugador | se emite una vez', () => {
		avanzarTemperatura(jugador, 1000);
		expect(cambiosDelTiempo).toHaveLength(0);

		usarTiempo('lluvia');
		avanzarTemperatura(jugador, 1000);
		avanzarTemperatura(jugador, 1000);

		expect(cambiosDelTiempo).toHaveLength(1);
		expect(cambiosDelTiempo[0]).toMatchObject({ actor: jugador, anterior: 'despejado', actual: 'lluvia' });
	});

	test('al bajar al subsuelo y volver | no avisa', () => {
		avanzarTemperatura(jugador, 1000);
		const abajo = ponerJugador(5, 5, 1);
		avanzarTemperatura(abajo, 1000);
		usarTiempo('lluvia');
		avanzarTemperatura(jugador, 1000);

		expect(cambiosDelTiempo).toHaveLength(0);
	});

	test('después de reiniciar la partida (cargar) | la primera vez no avisa', () => {
		avanzarTemperatura(jugador, 1000);
		reiniciarTiempoDelJugador();
		usarTiempo('lluvia');
		avanzarTemperatura(jugador, 1000);

		expect(cambiosDelTiempo).toHaveLength(0);
	});

});

describe('el calor de un fuego y la sensación térmica (TEMP-2, TEMP-3)', () => {

	test('al lado de una fogata | la sensación sube 15 °C', () => {
		const antes = sensacionTermica(jugador);
		tile(6, 6).feature = EntidadFactory.obtenerDefinicion('fogata');

		expect(calorCercano(jugador)).toBe(15);
		expect(sensacionTermica(jugador)).toBeCloseTo(antes + 15);
	});

	test('a 3 tiles | menos; detrás de una pared, nada', () => {
		tile(8, 5).feature = EntidadFactory.obtenerDefinicion('fogata');
		expect(calorCercano(jugador)).toBeCloseTo(5);

		tile(7, 5).terreno = EntidadFactory.obtenerDefinicion('pared_tierra');
		tile(7, 4).terreno = EntidadFactory.obtenerDefinicion('pared_tierra');
		tile(7, 6).terreno = EntidadFactory.obtenerDefinicion('pared_tierra');
		expect(calorCercano(jugador)).toBe(0);
	});

	test('la sensación | es el aire más el abrigo más el fuego', () => {
		conAbrigo(jugador, 4);

		expect(sensacionTermica(jugador)).toBeCloseTo(temperaturaDelAire(jugador.posicion) + 4);
	});

});

describe('el frío y el calor (TEMP-4, TEMP-5)', () => {

	beforeEach(() => {
		// Bajo tierra el aire está siempre a 12 °C. Un solo jugador en la cola.
		EventManager.quitar(jugador);
		tile(5, 5).actor = null;
		jugador = ponerJugador(5, 5, 1);
	});

	test('con la sensación 5 °C bajo el límite | el frío crece 0,5 por minuto: a los 120 min, chilled', () => {
		conAbrigo(jugador, -12);
		expect(sensacionTermica(jugador)).toBe(0);
		expect(Necesidades.cambioPorMinuto(jugador, 'frio')).toBeCloseTo(0.5);

		Necesidades.avanzar(jugador, 119 * MINUTO);
		expect(Efectos.tiene(jugador, 'con_frio')).toBe(false);
		Necesidades.avanzar(jugador, MINUTO);
		expect(Necesidades.carencia(jugador, 'frio')).toBeCloseTo(60);
		expect(Efectos.tiene(jugador, 'con_frio')).toBe(true);
		expect(Efectos.obtener('con_frio').nombre).toBe('chilled');
	});

	test('si se calienta | el frío baja', () => {
		conAbrigo(jugador, -12);
		Necesidades.avanzar(jugador, 2 * HORA);
		conAbrigo(jugador, 0);

		expect(Necesidades.cambioPorMinuto(jugador, 'frio')).toBeCloseTo(-(1 + 0.7));
		Necesidades.avanzar(jugador, 10 * MINUTO);
		expect(Necesidades.carencia(jugador, 'frio')).toBeCloseTo(60 - 17);
		expect(Efectos.tiene(jugador, 'con_frio')).toBe(false);
	});

	test('con mucho abrigo | crece el calor, no el frío', () => {
		conAbrigo(jugador, 25);

		expect(Necesidades.cambioPorMinuto(jugador, 'calor')).toBeCloseTo(0.7);
		expect(Necesidades.cambioPorMinuto(jugador, 'frio')).toBeLessThan(0);
		Necesidades.avanzar(jugador, 90 * MINUTO);
		expect(Efectos.tiene(jugador, 'acalorado')).toBe(true);
	});

	test('un enano | siente la mitad del frío (CLIN-6)', () => {
		const enano = ponerJugador(8, 8, 1, { raza: 'enano' });
		conAbrigo(enano, -12);

		expect(Necesidades.cambioPorMinuto(enano, 'frio')).toBeCloseTo(0.25);
	});

	test('sin crecer | no se muere: Infinity', () => {
		expect(Necesidades.minutosParaMorir(jugador, 'frio')).toBe(Infinity);
	});

	test('dormir con frío | se interrumpe al cruzar el primer umbral', () => {
		jugador.carencias.cansancio = 2100;
		conAbrigo(jugador, -12);
		calcularFOV(jugador);
		const interrumpidas: EventosDeJuego['actividadInterrumpida'][] = [];
		Eventos.suscribir('actividadInterrumpida', (datos) => interrumpidas.push(datos));

		expect(Actividades.empezar(jugador, 'dormir')).toBe(true);
		for (let i = 0; i < 5000 && Actividades.enCurso(jugador); i++) EventManager.avanzar({ pasosDeActividad: 20 });

		expect(interrumpidas).toHaveLength(1);
		expect(Necesidades.nivel(jugador, 'frio')).toBe(1);
		expect(Necesidades.carencia(jugador, 'cansancio')).toBeGreaterThan(0);
	});

	test('guardar y cargar | conserva el frío, el calor y el efecto mojado', () => {
		conAbrigo(jugador, -12);
		Necesidades.avanzar(jugador, 6 * HORA);
		Efectos.aplicar(jugador, EFECTO_MOJADO);
		jugador.carencias.calor = 12;

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.carencias.frio).toBeCloseTo(jugador.carencias.frio);
		expect(copia.carencias.calor).toBe(12);
		expect(Efectos.tiene(copia, 'hipotermia')).toBe(true);
		expect(Efectos.tiene(copia, EFECTO_MOJADO)).toBe(true);
	});

});

describe('morir de frío (TEMP-5)', () => {

	/** Un lugar de la tundra, lejos del inicio. */
	function lugarDeTundra(): { x: number, y: number } {
		for (let i = 0; i < 4000; i++) {
			const x = 300 + ((i % 60) * 97);
			const y = 300 + (Math.floor(i / 60) * 97);
			if (biomaDeLaZona(obtenerLocal({ x, y, z: 0 })).id === 'tundra') return { x, y };
		}
		throw new Error('No hay tundra cerca');
	}

	test('sin abrigo y mojado, en una noche de invierno de la tundra | muere de hipotermia; bajo tierra, nada', () => {
		const { x, y } = lugarDeTundra();
		// La mitad del invierno, a las 3.
		Tiempo.fijarTranscurrido(((90 + 15 - 1 - 14) * DIA) - (9 * HORA));
		const enLaTundra = obtenerLocal({ x, y, z: 0 });
		Mapa.obtenerTile(enLaTundra).terreno = EntidadFactory.obtenerDefinicion('piso_nieve' as 'piso_tierra');
		Mapa.obtenerTile(enLaTundra).actor = null;
		const helado = EntidadFactory.crearEntidad('jugador');
		Mapa.obtenerTile(enLaTundra).actor = helado;
		Efectos.aplicar(helado, EFECTO_MOJADO);
		const abajo = ponerJugador(5, 5, 1);
		Efectos.aplicar(abajo, EFECTO_MOJADO);
		expect(sensacionTermica(helado)).toBeLessThan(-20);

		for (let minuto = 0; minuto < 8 * 60 && muertes.length === 0; minuto++) {
			Efectos.aplicar(helado, EFECTO_MOJADO);
			Necesidades.avanzar(helado, MINUTO);
			Necesidades.avanzar(abajo, MINUTO);
		}

		expect(muertes).toHaveLength(1);
		expect(muertes[0]).toMatchObject({ objetivo: helado, causa: 'hypothermia' });
		expect(Necesidades.carencia(abajo, 'frio')).toBe(0);
	});

});

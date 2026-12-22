import { gzipSync } from 'zlib';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import { MAXIMO_DE_ESPERA, MINIMO_DE_ESPERA } from '../../src/entidades/actividades/esperar';
import Actor from '../../src/entidades/Actor';
import { chunksExplorados } from '../../src/entidades/mapaDelMundo/conocimiento';
import { viajarA } from '../../src/entidades/mapaDelMundo/viaje';
import { Necesidades } from '../../src/entidades/necesidades/Necesidades';
import Mapa from '../../src/mapa/Mapa';
import { ChunkPos } from '../../src/mapa/Posicion';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { TAMAÑO_MAXIMO_DEL_GUARDADO, capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import {
	CHUNKS_EXPLORADOS_ANTES, NIVEL, PUNTOS, abrirPasillo, construirFogata, crearMundoDePrueba, punto, terminarMundoDePrueba
} from './mundoDePrueba';

/**
 * Los presupuestos de una partida larga (spec `specs/archivo/52-partidas-largas.md`, punto 6, PLP-1 y PLP-2). En el proyecto `balance`
 * de Jest (`npm run test:balance`), no en `npm test`: el jugador viaja con `viajar` entre los `PUNTOS` del mundo de prueba
 * (`mundoDePrueba.ts`), construye una fogata en cada uno y espera una semana. Después, en el último, se mide el guardado,
 * dormir 8 horas y que cargar y seguir dé lo mismo que no haber guardado.
 */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;
const SEMANA = 7 * DIA;
const MAXIMO_DE_CHUNKS_CARGADOS = ((2 * Mapa.RADIO_DE_CARGA) + 1) ** 2;

let jugador: Actor;
/** Lo más que hubo cargado del nivel del jugador, revisado después de cada llamada a `avanzar`. */
let maximoDeCargados = 0;
/** Los puntos a los que llegó: el chunk del jugador al terminar cada viaje. */
const llegadas: ChunkPos[] = [];
let fogatas = 0;
let tamañoDelGuardado = 0;
let explorados = 0;
let msDeDormir = 0;
let horasDormidas = 0;
let despuesDeCargar = '';
let sinGuardar = '';

function medir(): void {
	maximoDeCargados = Math.max(maximoDeCargados, Mapa.cantidadDeChunksCargados(jugador.posicion.cz));
}

/** Como el game loop: avanza mientras el jugador hace su actividad (con un tope). */
function avanzarMientrasHaga(): void {
	for (let i = 0; i < 100_000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
		medir();
	}
}

/** Sin hambre, sed ni cansancio: si no, esperar se interrumpe (como debe) y el test no mide lo que quiere. */
function sinNecesidades(): void {
	Necesidades.fijar(jugador, 'hunger', 0);
	Necesidades.fijar(jugador, 'thirst', 0);
	Necesidades.fijar(jugador, 'fatigue', 0);
}

/** Espera de a un día como mucho hasta el momento `hasta`; si algo la interrumpe, vuelve a empezar. */
function esperarHasta(hasta: number): void {
	for (let vueltas = 0; vueltas < 1000; vueltas++) {
		const falta = hasta - Tiempo.obtenerTranscurrido();
		if (falta < MINIMO_DE_ESPERA) return;
		sinNecesidades();
		EventManager.avanzar();
		if (!Actividades.empezar(jugador, 'esperar', { objetivo: 'horas', duracion: Math.min(MAXIMO_DE_ESPERA, falta) })) {
			throw new Error(`No puede esperar: ${ Actividades.motivoParaEmpezar(jugador, 'esperar', { objetivo: 'horas', duracion: falta }) }`);
		}
		avanzarMientrasHaga();
	}
}

function guardado(): string {
	return JSON.stringify(capturarPartida());
}

beforeAll(() => {
	jugador = crearMundoDePrueba();
	medir();
	for (let i = 0; i < PUNTOS; i++) {
		if (i > 0) {
			abrirPasillo(jugador, punto(i - 1), punto(i));
			EventManager.avanzar();
			if (!viajarA(jugador, punto(i))) throw new Error(`No puede viajar al punto ${ i }`);
			avanzarMientrasHaga();
		}
		const { cx, cy, cz } = jugador.posicion;
		llegadas.push({ cx, cy, cz });
		if (construirFogata(jugador)) {
			avanzarMientrasHaga();
			if (!jugador.actividad && Mapa.obtenerTile({ cx, cy, cz, tx: jugador.posicion.tx, ty: jugador.posicion.ty - 1 }).feature?.id === 'campfire') fogatas++;
		}
		esperarHasta(Tiempo.obtenerTranscurrido() + SEMANA);
	}

	explorados = chunksExplorados(jugador, 0).size + chunksExplorados(jugador, NIVEL).size;
	const texto = guardado();
	tamañoDelGuardado = gzipSync(texto).length;

	// Ida y vuelta: seis horas de espera sin guardar, y las mismas seis después de cargar lo guardado.
	const hasta = Tiempo.obtenerTranscurrido() + (6 * HORA);
	esperarHasta(hasta);
	sinGuardar = guardado();
	jugador = restaurarPartida(JSON.parse(texto));
	esperarHasta(hasta);
	despuesDeCargar = guardado();

	// Dormir 8 horas en el último punto (sin hambre ni sed, con cansancio para 8 horas: se recupera de a 3 minutos por minuto).
	sinNecesidades();
	Necesidades.fijar(jugador, 'fatigue', 24 * 60);
	EventManager.avanzar();
	if (!Actividades.empezar(jugador, 'dormir')) throw new Error('No puede dormir');
	const inicio = Tiempo.obtenerTranscurrido();
	const desde = performance.now();
	avanzarMientrasHaga();
	msDeDormir = performance.now() - desde;
	horasDormidas = (Tiempo.obtenerTranscurrido() - inicio) / HORA;
}, 3 * 60_000);

afterAll(() => {
	terminarMundoDePrueba();
});

describe('una partida larga (PLP-1)', () => {

	test(`viaja con viajar a los ${ PUNTOS } puntos y construye una fogata en cada uno`, () => {
		expect(llegadas).toEqual(Array.from({ length: PUNTOS }, (_, i) => punto(i)));
		expect(fogatas).toBe(PUNTOS);
	});

	test('pasan las semanas de espera', () => {
		expect(Tiempo.obtenerTranscurrido()).toBeGreaterThan(PUNTOS * SEMANA);
	});

});

describe('los presupuestos (PLP-2)', () => {

	test(`nunca hay más de ${ MAXIMO_DE_CHUNKS_CARGADOS } chunks cargados del nivel del jugador`, () => {
		expect(maximoDeCargados).toBeGreaterThan(0);
		expect(maximoDeCargados).toBeLessThanOrEqual(MAXIMO_DE_CHUNKS_CARGADOS);
		expect(jugador.posicion.cz).toBe(NIVEL);
	});

	test(`con ${ CHUNKS_EXPLORADOS_ANTES } chunks explorados o más, el guardado comprimido pesa menos de TAMAÑO_MAXIMO_DEL_GUARDADO`, () => {
		expect(explorados).toBeGreaterThanOrEqual(CHUNKS_EXPLORADOS_ANTES);
		expect(tamañoDelGuardado).toBeLessThan(TAMAÑO_MAXIMO_DEL_GUARDADO);
	});

	test('dormir 8 horas en el último punto | menos de 1 s de cálculo', () => {
		expect(horasDormidas).toBeGreaterThanOrEqual(7.9);
		expect(msDeDormir).toBeLessThan(1000);
	});

	test('cargar el guardado y seguir | da el mismo estado que no haberlo guardado', () => {
		expect(despuesDeCargar).toBe(sinGuardar);
	});

});

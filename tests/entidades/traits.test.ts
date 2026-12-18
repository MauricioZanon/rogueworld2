import { DORMIR } from '../../src/entidades/actividades/dormir';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { motivoParaNoLeer, NO_SABE_LEER } from '../../src/entidades/lectura';
import { Necesidades } from '../../src/entidades/necesidades/Necesidades';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Stats } from '../../src/entidades/stats/stats';
import {
	MAXIMO_DE_PUNTOS_POR_DEFECTOS, motivoContraLaEleccion, motivoParaElegir, motivoParaQuitar, puntosPorDefectos, puntosRestantes
} from '../../src/entidades/traits/eleccion';
import { modificadoresDeTraits, traitsDe } from '../../src/entidades/traits/traits';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { PUNTOS_DE_CREACION } from '../../src/entidades/creacion/puntos';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { describirStat, marcaDeCambio } from '../../src/vistas/gamescreen/utils/describirStat';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from './AI-states/mapaDePrueba';

conTodoIluminado();

/** Los traits de un actor y cómo se eligen (spec `specs/archivo/27-traits.md`, puntos 2 y 3). */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;

function jugadorCon(traits: string[], raza?: string): Actor {
	return EntidadFactory.crearEntidad('player', { traits, ...(raza ? { raza } : {}) });
}

beforeEach(() => {
	RNG.setSemilla('traits');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
});

describe('dar los traits al crear (TRA-1)', () => {

	test('con la opción | el actor tiene esos traits, en el orden de los datos y sin repetir', () => {
		const jugador = jugadorCon(['near_sighted', 'robust', 'near_sighted']);

		expect(jugador.traits).toEqual(['robust', 'near_sighted']);
		expect(traitsDe(jugador).map(({ id }) => id)).toEqual(['robust', 'near_sighted']);
	});

	test('sin la opción | no tiene traits', () => {
		const jugador = EntidadFactory.crearEntidad('player');

		expect(jugador.traits).toEqual([]);
		expect(traitsDe(jugador)).toEqual([]);
		expect(modificadoresDeTraits(jugador)).toEqual([]);
	});

	test('un trait que no existe | crearEntidad lanza un error que lo nombra', () => {
		expect(() => jugadorCon(['dragon'])).toThrow('Trait desconocido: dragon');
	});

	test('un enano | tiene la visión en la oscuridad innata, primero, aunque no la eligió', () => {
		const enano = jugadorCon(['hawk_eye'], 'dwarf');

		expect(enano.traits).toEqual(['hawk_eye']);
		expect(traitsDe(enano).map(({ id }) => id)).toEqual(['dark_sight', 'hawk_eye']);
	});

});

describe('los stats de los traits (TRA-2)', () => {

	test('ojo de halcón | ve 4 tiles más, explicado con el trait y sin marca de cambio', () => {
		const jugador = jugadorCon(['hawk_eye']);

		expect(Stats.valor(jugador, 'rangoVision')).toBe(23);
		expect(describirStat(jugador, 'rangoVision')).toBe('Vision 23: base 19, +4 (hawk eye)');
		expect(marcaDeCambio(Stats.explicar(jugador, 'rangoVision'))).toBe('');
	});

	test('robusto | empieza con 10 de vida más, la máxima', () => {
		const jugador = jugadorCon(['robust']);

		expect(Stats.valor(jugador, 'saludMaxima')).toBe(60);
		expect(jugador.statsComp.salud.actual).toBe(60);
	});

	test('un enano | ve 5 tiles en la oscuridad, por su trait innato', () => {
		const enano = jugadorCon([], 'dwarf');

		expect(Stats.valor(enano, 'visionEnLaOscuridad')).toBe(5);
		expect(describirStat(enano, 'visionEnLaOscuridad')).toBe('Dark vision 5: base 1, +4 (dark sight)');
	});

	test('los de la raza van antes que los de los traits', () => {
		const enano = jugadorCon(['near_sighted'], 'dwarf');

		expect(describirStat(enano, 'rangoVision')).toBe('Vision 8: base 19, -5 (dwarf), -6 (near-sighted)');
	});

	test('sin traits | los valores de la definición', () => {
		const jugador = EntidadFactory.crearEntidad('player');

		expect(Stats.valor(jugador, 'rangoVision')).toBe(19);
		expect(Stats.valor(jugador, 'CON')).toBe(10);
	});

});

describe('las necesidades de los traits (TRA-3)', () => {

	test('metabolismo rápido | 150 % del hambre de uno sin traits; con elfo, 112,5 %', () => {
		const comun = jugadorCon([]);
		const rapido = jugadorCon(['fast_metabolism']);
		const elfo = jugadorCon(['fast_metabolism'], 'elf');

		[comun, rapido, elfo].forEach((actor) => Necesidades.avanzar(actor, 4 * HORA));

		expect(Necesidades.ritmo(rapido, 'hunger')).toBe(1.5);
		expect(Necesidades.ritmo(elfo, 'hunger')).toBeCloseTo(1.125);
		expect(rapido.carencias.hunger - 180).toBeCloseTo(1.5 * (comun.carencias.hunger - 180));
		expect(elfo.carencias.hunger - 180).toBeCloseTo(1.125 * (comun.carencias.hunger - 180));
		expect(rapido.carencias.thirst - 120).toBeCloseTo(1.25 * (comun.carencias.thirst - 120));
	});

});

describe('los flags de los traits (TRA-4)', () => {

	test('analfabeto | no tiene LEE: no lee el manual, sí el patrón', () => {
		const jugador = jugadorCon(['illiterate']);

		expect(jugador.flags.has('LEE')).toBe(false);
		expect(jugador.flags.has('JUGADOR')).toBe(true);
		expect(motivoParaNoLeer(jugador, EntidadFactory.crearItem('fletchers_handbook'))).toBe(NO_SABE_LEER);
		expect(motivoParaNoLeer(jugador, EntidadFactory.crearItem('leather_armor_pattern'))).not.toBe(NO_SABE_LEER);
	});

	test('analfabeto | los flags de la definición no cambian, y son inmutables', () => {
		const jugador = jugadorCon(['illiterate']);

		expect(jugador.definicion.flags.has('LEE')).toBe(true);
		expect(jugadorCon([]).flags.has('LEE')).toBe(true);
		expect(() => jugador.flags.add('LEE')).toThrow(TypeError);
	});

	test('sin traits que cambien flags | el conjunto de la definición', () => {
		const jugador = jugadorCon(['robust']);

		expect(jugador.flags).toBe(jugador.definicion.flags);
	});

});

describe('el sueño (TRA-5)', () => {

	test('alerta | vale la WIS; con el sueño liviano, 30 más; con el pesado, la mitad', () => {
		expect(Stats.valor(jugadorCon([]), 'alerta')).toBe(10);
		expect(Stats.valor(jugadorCon(['light_sleeper']), 'alerta')).toBe(40);
		expect(Stats.valor(jugadorCon(['heavy_sleeper']), 'alerta')).toBe(5);
	});

	describe('dormido con un enemigo cerca', () => {

		function dormidoCercaDeUnGoblin(alerta: number): Actor {
			excavarArea(0, 0, 10, 10);
			const jugador = jugadorCon([]);
			tile(2, 2).actor = jugador;
			actorEn('goblin', 5, 2);
			const ajuste = alerta - Stats.valor(jugador, 'alerta');
			Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'test', stat: 'alerta', tipo: 'suma', valor: ajuste });
			return jugador;
		}

		test('con alerta 0 | no se despierta nunca', () => {
			const jugador = dormidoCercaDeUnGoblin(0);

			const motivos = Array.from({ length: 200 }, () => DORMIR.paso?.(jugador, { id: 'dormir', transcurrido: 0 }));

			expect(motivos.every((motivo) => motivo === undefined)).toBe(true);
		});

		test('con alerta 100 | se despierta en el primer paso', () => {
			const jugador = dormidoCercaDeUnGoblin(100);

			expect(DORMIR.paso?.(jugador, { id: 'dormir', transcurrido: 0 })).toBe('something woke you up');
		});

	});

});

describe('guardar y cargar los traits (TRA-6)', () => {

	test('un miope robusto | conserva los traits y sus stats', () => {
		const jugador = jugadorCon(['robust', 'near_sighted']);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.traits).toEqual(['robust', 'near_sighted']);
		expect(Stats.valor(copia, 'rangoVision')).toBe(13);
		expect(Stats.valor(copia, 'saludMaxima')).toBe(60);
	});

	test('sin traits | no guarda el campo y queda sin traits', () => {
		const datos = serializar(jugadorCon([], 'dwarf'));

		expect(datos).not.toHaveProperty('traits');
		expect(deserializar(datos).traits).toEqual([]);
	});

	test('un trait que ya no existe | error que nombra al actor y el trait', () => {
		const datos = { ...serializar(jugadorCon(['near_sighted'])), traits: ['dragon'] };

		expect(() => deserializar(datos)).toThrow(/actor \d+.*dragon/);
	});

});

describe('elegir: puntos y restricciones (TRE)', () => {

	test('los puntos (los de la creación, CRC-1 de specs/archivo/28-creacion-de-personaje.md) | 6 sin traits; con ojo de halcón y frágil, 7', () => {
		expect(PUNTOS_DE_CREACION).toBe(6);
		expect(MAXIMO_DE_PUNTOS_POR_DEFECTOS).toBe(4);
		expect(puntosRestantes({ raza: 'human', traits: [] })).toBe(6);
		expect(puntosRestantes({ raza: 'human', traits: ['hawk_eye', 'frail'] })).toBe(7);
		expect(puntosPorDefectos({ raza: 'human', traits: ['hawk_eye', 'frail'] })).toBe(2);
	});

	test('las exclusiones | valen en los dos sentidos', () => {
		expect(motivoParaElegir({ raza: 'human', traits: ['near_sighted'] }, 'hawk_eye')).toBe('It can\'t go with near-sighted.');
		expect(motivoParaElegir({ raza: 'human', traits: ['hawk_eye'] }, 'near_sighted')).toBe('It can\'t go with hawk eye.');
		expect(motivoParaElegir({ raza: 'human', traits: ['frail'] }, 'robust')).toBe('It can\'t go with frail.');
	});

	test('las razas | solo para unas, no para otras, innato', () => {
		expect(motivoParaElegir({ raza: 'half_elf', traits: [] }, 'light_sleeper')).toBe('Not available to the half-elf race.');
		expect(motivoParaElegir({ raza: 'human', traits: [] }, 'forge_blooded')).toBe('Only available to the dwarf race.');
		expect(motivoParaElegir({ raza: 'dwarf', traits: [] }, 'forge_blooded')).toBeUndefined();
		expect(motivoParaElegir({ raza: 'dwarf', traits: [] }, 'dark_sight')).toBe('Your race already has it.');
	});

	test('ya elegido | no se vuelve a agregar', () => {
		expect(motivoParaElegir({ raza: 'human', traits: ['near_sighted'] }, 'near_sighted')).toBe('You already have it.');
	});

	test('los puntos | no alcanzan; los defectos ya dan el máximo', () => {
		expect(motivoParaElegir({ raza: 'human', traits: ['hawk_eye'], atributos: { STR: 3 } }, 'robust')).toBe('Not enough points: it costs 2 and you have 1 left.');
		expect(motivoParaElegir({ raza: 'human', traits: ['frail', 'clumsy'] }, 'near_sighted')).toBe('Drawbacks can\'t give more than 4 points.');
		expect(motivoParaElegir({ raza: 'human', traits: ['frail'] }, 'clumsy')).toBeUndefined();
	});

	test('quitar | un defecto cuyos puntos ya se gastaron, no', () => {
		const eleccion = { raza: 'human', traits: ['quick_learner', 'thick_skin', 'frail'], atributos: { STR: 3 } };

		expect(puntosRestantes(eleccion)).toBe(0);
		expect(motivoParaQuitar(eleccion, 'frail')).toBe('You\'ve spent the points it gives: remove an advantage first.');
		expect(motivoParaQuitar(eleccion, 'thick_skin')).toBeUndefined();
		expect(motivoParaQuitar({ raza: 'human', traits: ['frail'] }, 'frail')).toBeUndefined();
	});

	test('una elección completa (TRE-4) | el primer problema, o nada', () => {
		expect(motivoContraLaEleccion({ raza: 'human', traits: ['hawk_eye', 'frail'] })).toBeUndefined();
		expect(motivoContraLaEleccion({ raza: 'human', traits: ['hawk_eye', 'near_sighted'] })).toBe('It can\'t go with near-sighted.');
		expect(motivoContraLaEleccion({ raza: 'human', traits: ['dark_sight'], atributos: { STR: 4 } })).toBe('Not enough points: it costs 3 and you have 0 left.');
		expect(motivoContraLaEleccion({ raza: 'human', traits: ['dragon'] })).toBe('Trait desconocido: dragon');
		expect(motivoContraLaEleccion({ raza: 'human', traits: ['near_sighted', 'near_sighted'] })).toBe('You already have it.');
	});

	test('comenzarNuevaPartida | con los traits; con una elección inválida, lanza un error y no la empieza', () => {
		comenzarNuevaPartida('normal', { raza: 'human', traits: ['hawk_eye'] });
		const jugador = useStore.getState().player;
		expect(jugador.traits).toEqual(['hawk_eye']);

		expect(() => comenzarNuevaPartida('normal', { raza: 'human', traits: ['robust', 'thick_skin', 'dark_sight'] })).toThrow(/Personaje inválido: Not enough points/);
		expect(useStore.getState().player).toBe(jugador);
	});

});

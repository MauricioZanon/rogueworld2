import Definiciones from '../../../src/entidades/Definiciones';
import { biomaDeLaZona } from '../../../src/mapa/biomas/biomas';
import { RegistroDeBiomas } from '../../../src/mapa/biomas/RegistroDeBiomas';
import Mapa from '../../../src/mapa/Mapa';
import {
	AMPLITUD_DIARIA, HORAS_DE_BUEN_TIEMPO_AL_EMPEZAR, IdTiempo, TEMPERATURA_BAJO_TIERRA, temperaturaDelAire, temperaturaSinElTiempo, tiempoEn,
	TIPOS_DE_TIEMPO, usarTiempo,
} from '../../../src/mapa/meteorologia/meteorologia';
import { obtenerLocal, PosicionLocal } from '../../../src/mapa/Posicion';
import RNG from '../../../src/utils/RNG/RNG';

/** El tiempo que hace y la temperatura del aire (spec `specs/archivo/clima-y-temperatura.md`, puntos 3 y 5). */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

/** El momento de la partida (en ms desde el principio) del día de la estación (0 la primavera), a esa hora. */
function momento(estacion: number, dia: number, hora: number): number {
	return ((((estacion * 30) + dia - 1 - 14) * DIA) + ((hora - 12) * HORA));
}

function lugar(x: number, y: number, z = 0): PosicionLocal {
	return obtenerLocal({ x, y, z });
}

/** El centro de la celda de 5 tiles en que se calcula el tiempo, para comparar con la temperatura de ese punto. */
function centroDeCelda(x: number, y: number): PosicionLocal {
	return lugar((Math.floor(x / 5) * 5) + 2, (Math.floor(y / 5) * 5) + 2);
}

const PRECIPITA: readonly IdTiempo[] = ['lluvia', 'tormenta', 'nieve', 'ventisca'];

beforeAll(() => Definiciones.recargar());

beforeEach(() => {
	RNG.setSemilla('meteorologia');
	Mapa.reiniciar();
	usarTiempo(null);
});

describe('el tiempo que hace (TIEM-1 a TIEM-3)', () => {

	test('con una semilla fija | es siempre el mismo y no consume el RNG; bajo tierra, null', () => {
		const estado = RNG.obtenerEstado();
		const lugares = Array.from({ length: 50 }, (_, i) => lugar(i * 137, i * -91));
		const primera = lugares.map((posicion, i) => tiempoEn(posicion, DIA + (i * HORA)));
		const segunda = lugares.map((posicion, i) => tiempoEn(posicion, DIA + (i * HORA)));

		expect(segunda).toEqual(primera);
		expect(RNG.obtenerEstado()).toEqual(estado);
		expect(tiempoEn(lugar(10, 10, 1), DIA)).toBeNull();
	});

	test('con otra semilla | es otro', () => {
		const lugares = Array.from({ length: 200 }, (_, i) => lugar(i * 137, i * -91));
		const primera = lugares.map((posicion, i) => tiempoEn(posicion, DIA + (i * HORA)));
		RNG.setSemilla('otra semilla');

		expect(lugares.map((posicion, i) => tiempoEn(posicion, DIA + (i * HORA)))).not.toEqual(primera);
	});

	test('las primeras 6 horas | en ningún lugar llueve ni hay niebla', () => {
		for (let i = 0; i < 400; i++) {
			const tiempo = tiempoEn(lugar(i * 263, i * 151), (i % 36) * 10 * MINUTO);
			expect(['despejado', 'nublado']).toContain(tiempo);
		}
		expect(HORAS_DE_BUEN_TIEMPO_AL_EMPEZAR).toBe(6);
	});

	/** Muchos lugares (lejos del inicio) y momentos, separados para que sean casi independientes, con su bioma y su tiempo. */
	function muestras(): { bioma: string, tiempo: IdTiempo, posicion: PosicionLocal, transcurrido: number }[] {
		const lista = [];
		for (let i = 0; i < 100; i++) {
			for (let j = 0; j < 100; j++) {
				const x = 400 + (i * 293) + 2 - ((400 + (i * 293)) % 5);
				const y = 400 + (j * 311) + 2 - ((400 + (j * 311)) % 5);
				const posicion = lugar(x, y);
				const transcurrido = DIA + (((i * 61) + (j * 17)) % 360) * DIA / 3 + (j * 7 * HORA);
				lista.push({ bioma: biomaDeLaZona(posicion).id, tiempo: tiempoEn(posicion, transcurrido), posicion, transcurrido });
			}
		}
		return lista;
	}

	test('sobre muchos lugares y momentos | la fracción que precipita en cada bioma está cerca de su precipitación', () => {
		const lista = muestras();
		const biomas = [...new Set(lista.map(({ bioma }) => bioma))];
		let comparados = 0;
		biomas.forEach((id) => {
			const delBioma = lista.filter(({ bioma }) => bioma === id);
			if (delBioma.length < 400) return;
			comparados++;
			const fraccion = delBioma.filter(({ tiempo }) => PRECIPITA.includes(tiempo)).length / delBioma.length;
			expect({ id, fraccion, cerca: Math.abs(fraccion - fraccionDe(id)) <= 0.05 }).toEqual({ id, fraccion, cerca: true });
		});
		expect(comparados).toBeGreaterThanOrEqual(3);
	});

	test('la niebla | es más frecuente en un bioma con más niebla', () => {
		const lista = muestras();
		const fraccionDeNiebla = (id: string): number => {
			const delBioma = lista.filter(({ bioma }) => bioma === id);
			return delBioma.filter(({ tiempo }) => tiempo === 'niebla').length / delBioma.length;
		};

		expect(fraccionDeNiebla('lago')).toBeGreaterThan(fraccionDeNiebla('pradera'));
	});

	test('con la temperatura bajo cero | precipita nieve o ventisca, nunca lluvia; sobre 0 °C, nunca nieve', () => {
		const lista = muestras().filter(({ tiempo }) => PRECIPITA.includes(tiempo));
		let nieves = 0;
		lista.forEach(({ tiempo, posicion, transcurrido }) => {
			const frio = temperaturaSinElTiempo(posicion, transcurrido) <= 0;
			expect([tiempo, frio]).toEqual([tiempo, tiempo === 'nieve' || tiempo === 'ventisca']);
			if (frio) nieves++;
		});
		expect(nieves).toBeGreaterThan(0);
		expect(lista.length - nieves).toBeGreaterThan(0);
	});

	test('en un lugar fijo | el tiempo dura horas: cambia menos de una vez cada 2 h en promedio', () => {
		let cambios = 0;
		let horas = 0;
		[lugar(500, 500), lugar(-1200, 800), lugar(3000, -2500)].forEach((posicion) => {
			let anterior = tiempoEn(posicion, DIA);
			for (let t = DIA; t < 31 * DIA; t += 10 * MINUTO) {
				const actual = tiempoEn(posicion, t);
				if (actual !== anterior) cambios++;
				anterior = actual;
			}
			horas += 30 * 24;
		});

		expect(cambios / horas).toBeLessThan(0.5);
	});

	test('dos tiles vecinos | tienen el mismo tiempo casi siempre', () => {
		let iguales = 0;
		let total = 0;
		for (let i = 0; i < 2000; i++) {
			const x = 300 + (i * 173);
			const y = -200 + (i * 59);
			const transcurrido = DIA + (i * 37 * MINUTO);
			total++;
			if (tiempoEn(lugar(x, y), transcurrido) === tiempoEn(lugar(x + 1, y + 1), transcurrido)) iguales++;
		}

		expect(iguales / total).toBeGreaterThan(0.95);
	});

	test('usarTiempo | fija el tiempo de la superficie; bajo tierra sigue sin haber', () => {
		usarTiempo('niebla');

		expect(tiempoEn(lugar(5, 5))).toBe('niebla');
		expect(tiempoEn(lugar(5, 5, 1))).toBeNull();
		expect(TIPOS_DE_TIEMPO.niebla.alcance).toBe(5);
	});

});

/** La fracción del tiempo con precipitación del bioma en los datos. */
function fraccionDe(id: string): number {
	return RegistroDeBiomas.obtener(id).tiempo.precipitacion;
}

describe('la temperatura del aire (TEMP-1)', () => {

	const INICIO = lugar(12, 12);

	test('bajo tierra | 12 °C a cualquier hora y en cualquier estación', () => {
		[0, momento(1, 15, 15), momento(3, 15, 3)].forEach((transcurrido) => {
			expect(temperaturaDelAire(lugar(12, 12, 1), transcurrido)).toBe(TEMPERATURA_BAJO_TIERRA);
		});
		expect(TEMPERATURA_BAJO_TIERRA).toBe(12);
	});

	test('en la pradera | a las 15 h está 10 °C más cálido que a las 3 h', () => {
		const diferencia = temperaturaSinElTiempo(INICIO, momento(0, 20, 15)) - temperaturaSinElTiempo(INICIO, momento(0, 20, 3));
		expect(diferencia).toBeCloseTo(2 * AMPLITUD_DIARIA, 0);
	});

	test('a mediodía | la mitad del verano está más cálida que la mitad del invierno', () => {
		expect(temperaturaSinElTiempo(INICIO, momento(1, 15, 12))).toBeGreaterThan(temperaturaSinElTiempo(INICIO, momento(3, 15, 12)) + 20);
	});

	test('el primer día del verano | está entre la primavera y el verano', () => {
		const primavera = temperaturaSinElTiempo(INICIO, momento(0, 15, 12));
		const verano = temperaturaSinElTiempo(INICIO, momento(1, 15, 12));
		const primerDia = temperaturaSinElTiempo(INICIO, momento(1, 1, 12));

		expect(primerDia).toBeGreaterThan(primavera + 2);
		expect(primerDia).toBeLessThan(verano - 2);
	});

	test('la ventisca | enfría 8 °C; despejado, nada', () => {
		usarTiempo('ventisca');
		expect(temperaturaDelAire(INICIO, DIA)).toBeCloseTo(temperaturaSinElTiempo(INICIO, DIA) - 8);
		usarTiempo('despejado');
		expect(temperaturaDelAire(INICIO, DIA)).toBeCloseTo(temperaturaSinElTiempo(INICIO, DIA));
	});

});

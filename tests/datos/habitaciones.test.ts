import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import '../../src/entidades/Definiciones';
import { dibujoDeRectangulo, gruposDePisos, LADOS, plantaDe } from '../../src/mapa/dungeon/planta';
import { RegistroDeHabitaciones } from '../../src/mapa/dungeon/RegistroDeHabitaciones';

/** Las formas de las habitaciones del dungeon (spec `specs/archivo/47-variantes-de-locaciones.md`, punto 1). */

const CUADRADA = { id: 'square', peso: 1, planta: ['...', '...', '...'] };
const ORIENTACIONES = [0, 1, 2, 3, 4, 5, 6, 7];

/** Todos los datos del juego, con estas formas en lugar de las de `habitaciones.json`. */
function cargar(habitaciones: unknown[]): ReturnType<typeof cargarDefiniciones> {
	return cargarDefiniciones([
		...ARCHIVOS_DE_DATOS.filter(({ ruta }) => ruta !== 'habitaciones.json'),
		{ ruta: 'habitaciones.json', datos: habitaciones },
	]);
}

function dibujosDe(forma: ReturnType<typeof RegistroDeHabitaciones.todas>[number]): string[][] {
	const { planta, lados } = forma;
	return planta ? [planta] : [dibujoDeRectangulo(lados.min, lados.max), dibujoDeRectangulo(lados.min, lados.min), dibujoDeRectangulo(lados.max, lados.max)];
}

describe('habitaciones.json (FOR-1, FOR-1b)', () => {

	test('formas válidas | las devuelve en orden', () => {
		const formas = [CUADRADA, { id: 'box', peso: 2, lados: { min: 3, max: 5 } }];

		expect(cargar(formas).habitaciones).toEqual(formas);
	});

	test('una fila más corta | se completa con espacios', () => {
		expect(() => cargar([{ ...CUADRADA, planta: ['...', '.....', '...'] }])).not.toThrow();
	});

	test.each([
		['otro carácter', { planta: ['...', '.x.', '...'] }, /planta/],
		['dos grupos de pisos', { planta: ['.. ..', '.. ..'] }, /planta: los pisos no están conectados: hay 2 grupos/],
		['dos grupos que solo se tocan en diagonal', { planta: ['.. ', '  .'] }, /2 grupos/],
		['vacía', { planta: [] }, /planta: no tiene ningún piso/],
		['sin pisos', { planta: ['  ', '# '] }, /planta: no tiene ningún piso/],
		['12 tiles de ancho', { planta: ['............'] }, /planta/],
		['12 tiles de alto', { planta: Array.from({ length: 12 }, () => '.') }, /planta/],
		['sin lugar para una puerta de un lado', { planta: ['###', '...', '...'] }, /planta: no hay lugar para una puerta del lado norte/],
		['planta y lados', { lados: { min: 3, max: 5 } }, /planta o lados/],
		['ni planta ni lados', { planta: undefined }, /planta o lados/],
		['lados al revés', { planta: undefined, lados: { min: 5, max: 3 } }, /lados\.min/],
		['un peso de 0', { peso: 0 }, /peso/],
	])('%s | error de carga con el archivo, el id y el problema', (_caso, cambio, problema) => {
		const rara = JSON.parse(JSON.stringify({ ...CUADRADA, ...cambio }));

		expect(() => cargar([rara])).toThrow(/habitaciones\.json: square: /);
		expect(() => cargar([rara])).toThrow(problema);
	});

	test('un id repetido | error que lo nombra', () => {
		expect(() => cargar([CUADRADA, CUADRADA])).toThrow(/square: id repetido/);
	});

	test('las del juego | el rectángulo y trece plantas (FOR-1d)', () => {
		const formas = RegistroDeHabitaciones.todas();

		expect(formas.filter(({ planta }) => planta)).toHaveLength(13);
		expect(formas.filter(({ lados }) => lados)).toEqual([{ id: 'rectangle', peso: 4, lados: { min: 3, max: 8 } }]);
	});

});

describe('plantaDe (FOR-1c, FOR-2)', () => {

	const CASOS = RegistroDeHabitaciones.todas().flatMap((forma) => ORIENTACIONES.map((orientacion) => [forma.id, orientacion, forma] as const));

	test.each(CASOS)('%s, orientación %i | pisos conectados, cerrada también en diagonal y con lugar para una puerta en cada lado', (_id, orientacion, forma) => {
		dibujosDe(forma).forEach((dibujo) => {
			const planta = plantaDe(dibujo, orientacion);
			const clave = ({ x, y }: { x: number, y: number }): string => `${ x },${ y }`;
			const pisos = new Set(planta.pisos.map(clave));
			const solidos = new Set([...planta.paredes, ...planta.macizos].map(clave));

			expect(planta.pisos).toHaveLength(dibujo.join('').split('.').length - 1);
			expect(gruposDePisos(planta)).toBe(1);
			planta.pisos.forEach(({ x, y }) => {
				for (let dx = -1; dx <= 1; dx++) {
					for (let dy = -1; dy <= 1; dy++) {
						const vecino = clave({ x: x + dx, y: y + dy });
						expect(pisos.has(vecino) !== solidos.has(vecino)).toBe(true);
					}
				}
			});
			LADOS.forEach((lado) => {
				expect(planta.puertas.some(({ haciaElPiso }) => haciaElPiso === lado)).toBe(true);
			});
		});
	});

	test('una L | sus 8 orientaciones son distintas', () => {
		const dibujos = ORIENTACIONES.map((orientacion) => (
			plantaDe(['..   ', '..   ', '.....'], orientacion).pisos.map(({ x, y }) => `${ x },${ y }`).sort().join(' ')
		));

		expect(new Set(dibujos).size).toBe(8);
	});

	test('una columna | es un macizo: no es una pared de afuera ni lleva puerta', () => {
		const planta = plantaDe(['...', '.#.', '...']);

		expect(planta.macizos).toEqual([{ x: 1, y: 1 }]);
		expect(planta.paredes).toHaveLength(16);
		expect(planta.paredes).not.toContainEqual({ x: 1, y: 1 });
		expect(planta.puertas).toHaveLength(12);
	});

});

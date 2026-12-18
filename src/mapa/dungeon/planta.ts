/**
 * La geometría de las habitaciones del dungeon (spec `specs/archivo/47-variantes-de-locaciones.md`, FOR-2): del dibujo de
 * `habitaciones.json` a los pisos, los macizos y las paredes. Sin dependencias (tampoco de `Direcciones`, que depende del
 * mapa), para que la validación de los datos la use sin ciclos.
 */

/** Un tile de la planta, relativo a la esquina del dibujo: las paredes pueden estar en -1 o justo después del último. */
export type Punto = Readonly<{ x: number, y: number }>;

/** Una pared que da a un solo piso, y hacia dónde está ese piso: ahí puede ir una puerta. */
export type LugarDePuerta = Readonly<{ pared: Punto, haciaElPiso: Lado }>;

/** Una de las cuatro direcciones sin diagonales, con su nombre para los errores de los datos. */
export type Lado = Punto & Readonly<{ nombre: string }>;

export type Planta = {
	pisos: Punto[],
	/** Las columnas y los bloques de adentro (`#`): pared en el mapa, pero nunca con una puerta. */
	macizos: Punto[],
	/** Las de afuera: todo lo que no es piso ni macizo y toca un piso, también en diagonal. */
	paredes: Punto[],
	/** Las paredes en las que entra una puerta. */
	puertas: LugarDePuerta[],
};

/** Las rotadas y espejadas de un dibujo: cada número de 0 a 7 es una. */
export const CANTIDAD_DE_ORIENTACIONES = 8;

export const PISO = '.';
export const MACIZO = '#';

export const LADOS: readonly Lado[] = [
	{ nombre: 'norte', x: 0, y: -1 },
	{ nombre: 'sur', x: 0, y: 1 },
	{ nombre: 'este', x: 1, y: 0 },
	{ nombre: 'oeste', x: -1, y: 0 },
];

/** El dibujo de un rectángulo de ese tamaño interior. */
export function dibujoDeRectangulo(ancho: number, alto: number): string[] {
	return Array.from({ length: alto }, () => PISO.repeat(ancho));
}

/**
 * La planta de un dibujo (una línea por fila: `.` es piso, `#` un macizo y un espacio, lo de afuera; una fila más corta se
 * completa con espacios) en una de sus orientaciones: de 0 a 3, rotado esa cantidad de cuartos de vuelta; de 4 a 7, lo mismo
 * espejado.
 */
export function plantaDe(dibujo: readonly string[], orientacion = 0): Planta {
	const alto = dibujo.length;
	const ancho = Math.max(0, ...dibujo.map((fila) => fila.length));
	const pisos: Punto[] = [];
	const macizos: Punto[] = [];
	dibujo.forEach((fila, y) => [...fila].forEach((caracter, x) => {
		if (caracter === PISO) pisos.push(orientar({ x, y }, ancho, alto, orientacion));
		if (caracter === MACIZO) macizos.push(orientar({ x, y }, ancho, alto, orientacion));
	}));

	const esPiso = new Set(pisos.map(clave));
	const ocupados = new Set([...pisos, ...macizos].map(clave));
	const paredes: Punto[] = [];
	pisos.forEach(({ x, y }) => {
		for (let dx = -1; dx <= 1; dx++) {
			for (let dy = -1; dy <= 1; dy++) {
				const vecino = { x: x + dx, y: y + dy };
				if (ocupados.has(clave(vecino))) continue;
				ocupados.add(clave(vecino));
				paredes.push(vecino);
			}
		}
	});

	const puertas = paredes.flatMap((pared) => {
		const lados = LADOS.filter((lado) => esPiso.has(clave({ x: pared.x + lado.x, y: pared.y + lado.y })));
		return lados.length === 1 ? [{ pared, haciaElPiso: lados[0] }] : [];
	});
	return { pisos, macizos, paredes, puertas };
}

/** En cuántos grupos sin contacto (en 4 direcciones) están los pisos. */
export function gruposDePisos({ pisos }: Planta): number {
	const pendientes = new Map(pisos.map((piso) => [clave(piso), piso]));
	let grupos = 0;
	while (pendientes.size) {
		grupos++;
		const [[primera, primero]] = pendientes;
		pendientes.delete(primera);
		const cola = [primero];
		while (cola.length) {
			const { x, y } = cola.pop();
			LADOS.forEach((lado) => {
				const vecina = clave({ x: x + lado.x, y: y + lado.y });
				if (!pendientes.has(vecina)) return;
				cola.push(pendientes.get(vecina));
				pendientes.delete(vecina);
			});
		}
	}
	return grupos;
}

/** El punto del dibujo (de `ancho` × `alto`) en esa orientación. */
function orientar(punto: Punto, ancho: number, alto: number, orientacion: number): Punto {
	let { x, y } = orientacion >= 4 ? { x: ancho - 1 - punto.x, y: punto.y } : punto;
	let [anchoActual, altoActual] = [ancho, alto];
	for (let giro = 0; giro < orientacion % 4; giro++) {
		[x, y] = [altoActual - 1 - y, x];
		[anchoActual, altoActual] = [altoActual, anchoActual];
	}
	return { x, y };
}

function clave({ x, y }: Punto): string {
	return `${ x },${ y }`;
}

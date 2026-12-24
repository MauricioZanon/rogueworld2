import { PROFUNDIDAD_MAXIMA } from '../../datos/esquemas/biomas';
import EntidadFactory from '../../entidades/EntidadFactory';
import RNG from '../../utils/RNG/RNG';
import { RegistroDeBiomas } from '../biomas/RegistroDeBiomas';
import { biomaDelTerreno, CANAL_DE_RECURSOS, Recurso, recursoNatural, terrenoDelBioma } from '../builder/terrenoNatural';
import { TAMAÑO_CHUNK } from '../Chunk';
import { llegaAlSegundoSubsuelo, locacionDeLaRegion } from '../locaciones/locacionDeLaRegion';
import { primerChunkDe, regionDe, RegionPos, TAMAÑO_REGION } from '../locaciones/regiones';
import { RegistroDeLocaciones } from '../locaciones/RegistroDeLocaciones';
import { obtenerGlobal, obtenerLocal, PosicionGlobal, PosicionLocal } from '../Posicion';

/**
 * Las escaleras naturales del subsuelo profundo (spec `specs/archivo/63-subsuelo-profundo.md`, SUD-1): del nivel 2 al 4, cada región tiene una
 * bajada (`chasm_descent`) cerca de su centro, y el nivel de abajo, la subida (`chasm_ascent`) en el mismo tile. Salen de la semilla: son parte de lo
 * que genera `ChunkFactory`, así que no se guardan ni usan el `RNG`.
 */

/** El primer nivel con bajadas naturales: al 2 se llega desde algunas locaciones. */
const PRIMER_NIVEL = 2;
/** El canal de `RNG.getAleatorioDePosicion` de cuánto se aparta del centro de la región el lugar donde se busca. */
const CANAL_DE_DESCENSOS = 15;
/** Cuánto se aparta, como mucho, en cada eje. */
const DESVIO_DEL_CENTRO = 10;
/** Hasta cuántos tiles de ahí se busca lugar: sin salir de la región. */
const RADIO_DE_BUSQUEDA = (TAMAÑO_REGION * TAMAÑO_CHUNK / 2) - DESVIO_DEL_CENTRO - 2;
/** Cuántos tiles hay, como mínimo, entre la subida y la bajada de una región en el mismo nivel. */
const SEPARACION = 6;
/** Cuántos tiles comunicados tiene, como mínimo, una caverna: en un hueco más chico, sin un pico no se sale. */
const TILES_DE_UNA_CAVERNA = 250;
/** Hasta dónde llega el segundo nivel de una locación de la superficie, desde su centro: ahí no hay una natural. */
const ALCANCE_DEL_SEGUNDO_NIVEL = 26;
/** El piso de la escalera si no se encontró un lugar transitable. */
const PISO_DE_LA_ESCALERA = 'stone_floor';

const cache: { clave: string, descensos: Map<string, PosicionGlobal> } = { clave: '', descensos: new Map() };

/**
 * Dónde está la bajada natural de esa región en ese nivel (SUD-1), o `null` si en ese nivel no hay: el lugar transitable, en él y en el de abajo, más
 * cercano al centro de la región. Con lugar alrededor y en una caverna (`daAUnaCaverna`) en los dos, así nadie queda encerrado.
 */
export function descensoDeLaRegion(region: RegionPos, cz: number): PosicionLocal | null {
	const descenso = descensoEn(region, cz);
	return descenso && obtenerLocal(descenso);
}

/** Las escaleras naturales de esa región en ese nivel, en posiciones globales: la subida y la bajada que haya. */
export function escalerasDeLaRegion(region: RegionPos, cz: number): PosicionGlobal[] {
	return [descensoEn(region, cz - 1), descensoEn(region, cz)].flatMap((escalera) => (escalera ? [{ ...escalera, z: cz }] : []));
}

/** Lo que genera la semilla en esa posición si es la de una escalera natural, o `null`. Lo pregunta cada tile del subsuelo profundo al generarse. */
export function escaleraNaturalEn(posicion: PosicionGlobal): Recurso | null {
	const { x, y, z } = posicion;
	const region = regionDe({ cx: Math.floor(x / TAMAÑO_CHUNK), cy: Math.floor(y / TAMAÑO_CHUNK) });
	const es = (escalera: PosicionGlobal | null): boolean => escalera?.x === x && escalera.y === y;
	const baja = es(descensoEn(region, z));
	if (!baja && !es(descensoEn(region, z - 1))) return null;
	const terreno = terrenoDelBioma(biomaDelTerreno(posicion), posicion);
	return {
		terreno: esIntransitable(terreno) ? PISO_DE_LA_ESCALERA : terreno,
		feature: baja ? 'chasm_descent' : 'chasm_ascent',
		item: null,
	};
}

function descensoEn({ rx, ry }: RegionPos, cz: number): PosicionGlobal | null {
	if (cz < PRIMER_NIVEL || cz >= PROFUNDIDAD_MAXIMA) return null;
	const vigente = `${ RNG.obtenerSemilla() }|${ RegistroDeBiomas.version }|${ RegistroDeLocaciones.version }`;
	if (cache.clave !== vigente) {
		cache.clave = vigente;
		cache.descensos.clear();
	}
	const clave = `${ rx },${ ry },${ cz }`;
	let descenso = cache.descensos.get(clave);
	if (!descenso) {
		descenso = buscarDescenso({ rx, ry }, cz);
		cache.descensos.set(clave, descenso);
	}
	return descenso;
}

function buscarDescenso(region: RegionPos, cz: number): PosicionGlobal {
	const primero = obtenerGlobal({ ...primerChunkDe(region), cz, tx: 0, ty: 0 });
	const desvio = (eje: number): number => (
		Math.floor(RNG.getAleatorioDePosicion((region.rx * 2) + eje, region.ry, cz, CANAL_DE_DESCENSOS) * ((2 * DESVIO_DEL_CENTRO) + 1)) - DESVIO_DEL_CENTRO
	);
	const mitad = TAMAÑO_REGION * TAMAÑO_CHUNK / 2;
	const centro = { x: primero.x + mitad + desvio(0), y: primero.y + mitad + desvio(1), z: cz };
	const subida = descensoEn(region, cz - 1);
	// En el segundo nivel, lejos de lo que construye ahí la locación de arriba (el salón enano, la fortaleza).
	const arriba = cz === PRIMER_NIVEL ? locacionDeLaRegion(region) : null;
	const ocupado = arriba && llegaAlSegundoSubsuelo(arriba) ? obtenerGlobal(arriba.centro) : null;
	const seTransita = conMemoria(esTransitable);
	const daALasCavernas = daAUnaCaverna();
	const sirve = (x: number, y: number): boolean => {
		if (subida && distancia(subida, x, y) < SEPARACION) return false;
		if (ocupado && distancia(ocupado, x, y) <= ALCANCE_DEL_SEGUNDO_NIVEL) return false;
		return [cz, cz + 1].every((z) => ALREDEDOR.every(([dx, dy]) => seTransita({ x: x + dx, y: y + dy, z })))
			&& [cz, cz + 1].every((z) => daALasCavernas({ x, y, z }));
	};
	for (let radio = 0; radio <= RADIO_DE_BUSQUEDA; radio++) {
		for (const [dx, dy] of anillo(radio)) {
			if (sirve(centro.x + dx, centro.y + dy)) return { ...centro, x: centro.x + dx, y: centro.y + dy };
		}
	}
	// Una región sin un solo lugar así (todo lago): en el centro mismo, con un piso de piedra en los dos niveles.
	return centro;
}

function distancia(desde: PosicionGlobal, x: number, y: number): number {
	return Math.max(Math.abs(desde.x - x), Math.abs(desde.y - y));
}

/** El tile y los ocho de alrededor. */
const ALREDEDOR = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [dx, dy] as const));

/** Los desplazamientos a esa distancia (Chebyshev), siempre en el mismo orden. */
function anillo(radio: number): (readonly [number, number])[] {
	if (radio === 0) return [[0, 0]];
	const lados: [number, number][] = [];
	for (let i = -radio; i < radio; i++) lados.push([i, -radio], [radio, i], [-i, radio], [-radio, -i]);
	return lados;
}

/**
 * Una función que dice si, desde una posición transitable, se llega caminando o nadando a `TILES_DE_UNA_CAVERNA` tiles de los que genera la semilla, sin
 * pasar por los que no cumplen `pasa`. Recuerda lo que ya recorrió: sirve para preguntar por muchas posiciones cercanas. No crea ningún tile.
 */
export function daAUnaCaverna(pasa: (posicion: PosicionGlobal) => boolean = () => true): (posicion: PosicionGlobal) => boolean {
	const respuestas = new Map<string, boolean>();
	const claveDe = ({ x, y, z }: PosicionGlobal): string => `${ x },${ y },${ z }`;
	const sePasa = conMemoria((posicion) => pasa(posicion) && sePasaNadando(posicion));
	return (desde) => {
		const conocida = respuestas.get(claveDe(desde));
		if (conocida !== undefined) return conocida;
		const vistas = new Set([claveDe(desde)]);
		const pendientes = [desde];
		for (let i = 0; i < pendientes.length && vistas.size < TILES_DE_UNA_CAVERNA; i++) {
			const { x, y, z } = pendientes[i];
			ALREDEDOR.forEach(([dx, dy]) => {
				const vecina = { x: x + dx, y: y + dy, z };
				if (vistas.has(claveDe(vecina)) || !sePasa(vecina)) return;
				vistas.add(claveDe(vecina));
				pendientes.push(vecina);
			});
		}
		const alcanza = vistas.size >= TILES_DE_UNA_CAVERNA;
		// Todas las que recorrió están comunicadas: la respuesta es la misma.
		vistas.forEach((clave) => respuestas.set(clave, alcanza));
		return alcanza;
	};
}

function sePasaNadando(posicion: PosicionGlobal): boolean {
	const { flags } = EntidadFactory.obtenerDefinicion(terrenoSinEscaleras(posicion));
	return !flags.has('INTRANSITABLE') || flags.has('AGUA');
}

/** Si lo que pone el bioma en esa posición (sin contar las escaleras) se transita y no tiene nada encima. No crea el tile. */
export function esTransitable(posicion: PosicionGlobal): boolean {
	return !esIntransitable(terrenoSinEscaleras(posicion));
}

function terrenoSinEscaleras(posicion: PosicionGlobal): Recurso['terreno'] {
	const { x, y, z } = posicion;
	return recursoNatural(biomaDelTerreno(posicion), posicion, RNG.getAleatorioDePosicion(x, y, z, CANAL_DE_RECURSOS)).terreno;
}

function esIntransitable(terreno: Recurso['terreno']): boolean {
	return EntidadFactory.obtenerDefinicion(terreno).flags.has('INTRANSITABLE');
}

function conMemoria(pregunta: (posicion: PosicionGlobal) => boolean): (posicion: PosicionGlobal) => boolean {
	const respuestas = new Map<string, boolean>();
	return (posicion) => {
		const clave = `${ posicion.x },${ posicion.y },${ posicion.z }`;
		if (!respuestas.has(clave)) respuestas.set(clave, pregunta(posicion));
		return respuestas.get(clave);
	};
}

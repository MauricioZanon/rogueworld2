import EntidadFactory from '../../entidades/EntidadFactory';
import { IdEntidad } from '../../types/types';
import { ALCANCE_EN_EL_SUBSUELO, locacionDelSubsuelo } from '../locaciones/locacionDeLaRegion';
import Mapa from '../Mapa';
import { obtenerGlobal, obtenerLocal, PosicionGlobal } from '../Posicion';
import Tile from '../Tile';
import { daAUnaCaverna, esTransitable } from './descensos';

/**
 * Las entradas al subsuelo profundo que construyen las locaciones (spec `specs/archivo/63-subsuelo-profundo.md`, SUD-2): la escalera del fondo de una
 * mina o de una cueva y las salidas de lo que ya está en el segundo subsuelo (el salón enano, la fortaleza) a las cavernas de alrededor.
 */

/** El nivel al que se baja. */
const SEGUNDO_SUBSUELO = 2;
/** Hasta cuántos tiles se busca un lugar abierto para llegar desde una salida. */
const RADIO_DE_LA_SALIDA = 45;
const PISO = 'stone_floor';

/** El tile y los ocho de alrededor. */
const ALREDEDOR = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => [dx, dy] as const));

/**
 * Pone una escalera al segundo subsuelo en el primero de esos tiles que está vacío y debajo del que hay lugar, con la de subida en el mismo tile de
 * abajo. Si debajo de ninguno hay, la pone en el primero que está vacío y cava abajo hasta un lugar abierto. Devuelve el tile de la escalera, o `null` si no
 * hay ninguno vacío. No usa el `RNG`.
 */
export function bajarAlProfundo(candidatos: readonly Tile[]): Tile | null {
	const vacios = candidatos.filter((tile) => tile.estaLibre() && !tile.feature && !tile.items.length);
	if (!vacios.length) return null;
	const daALasCavernas = daAUnaCaverna();
	const conLugar = vacios.find((tile) => hayLugarDebajo(debajoDe(tile)) && daALasCavernas(debajoDe(tile)));
	const bajada = conLugar ?? vacios.find((tile) => !esDeOtraLocacion(debajoDe(tile))) ?? vacios[0];
	const debajo = debajoDe(bajada);
	if (!conLugar) {
		ALREDEDOR.forEach(([dx, dy]) => cavar({ ...debajo, x: debajo.x + dx, y: debajo.y + dy }));
		abrirPaso(debajo);
	}
	bajada.feature = EntidadFactory.obtenerDefinicion('downstairs');
	tileEn(debajo).feature = EntidadFactory.obtenerDefinicion('upstairs');
	return bajada;
}

/**
 * Cava desde esa posición, en ángulo recto, hasta el lugar abierto más cercano que genera la semilla (con lugar alrededor, en una caverna) y que `sirve`: el que está
 * del lado de afuera de lo construido. Lo que ya se transita no cambia. Devuelve los tiles del paso.
 */
export function abrirPaso(desde: PosicionGlobal, sirve: (posicion: PosicionGlobal) => boolean = () => true): Tile[] {
	const hasta = lugarAbiertoCerca(desde, sirve);
	const paso: Tile[] = [cavar(desde)];
	if (!hasta) return paso;
	const actual = { ...desde };
	while (actual.x !== hasta.x) {
		actual.x += Math.sign(hasta.x - actual.x);
		paso.push(cavar(actual));
	}
	while (actual.y !== hasta.y) {
		actual.y += Math.sign(hasta.y - actual.y);
		paso.push(cavar(actual));
	}
	return paso;
}

function debajoDe(tile: Tile): PosicionGlobal {
	return { ...obtenerGlobal(tile.posicion), z: SEGUNDO_SUBSUELO };
}

function tileEn(posicion: PosicionGlobal): Tile {
	return Mapa.obtenerTile(obtenerLocal(posicion));
}

/** Si se llega bien ahí: se transita con los de alrededor, no hay nada encima y no es donde va otra locación. */
function hayLugarDebajo(posicion: PosicionGlobal): boolean {
	if (esDeOtraLocacion(posicion) || !hayLugar(posicion)) return false;
	const tile = tileEn(posicion);
	return tile.estaLibre() && !tile.feature;
}

/** Si lo que genera la semilla se transita en el tile y en todos los de alrededor. */
function hayLugar({ x, y, z }: PosicionGlobal): boolean {
	return ALREDEDOR.every(([dx, dy]) => esTransitable({ x: x + dx, y: y + dy, z }));
}

/** Si la posición queda en lo que construye la locación de esa región del subsuelo (o muy cerca). */
function esDeOtraLocacion(posicion: PosicionGlobal): boolean {
	const locacion = locacionDelSubsuelo(obtenerLocal(posicion));
	if (!locacion) return false;
	const { x, y } = obtenerGlobal(locacion.centro);
	return Math.max(Math.abs(x - posicion.x), Math.abs(y - posicion.y)) <= ALCANCE_EN_EL_SUBSUELO + 1;
}

/** Lo que no se transita pasa a ser un piso, sin nada encima. */
function cavar(posicion: PosicionGlobal): Tile {
	const tile = tileEn(posicion);
	if (tile.terreno.flags.has('INTRANSITABLE')) {
		// La referencia de pisoEquivalente ya se validó al cargar los datos.
		tile.terreno = EntidadFactory.obtenerDefinicion((tile.terreno.pisoEquivalente ?? PISO) as IdEntidad);
	}
	return tile;
}

function lugarAbiertoCerca(desde: PosicionGlobal, sirve: (posicion: PosicionGlobal) => boolean): PosicionGlobal | null {
	const daALasCavernas = daAUnaCaverna(sirve);
	for (let radio = 1; radio <= RADIO_DE_LA_SALIDA; radio++) {
		for (let dx = -radio; dx <= radio; dx++) {
			for (let dy = -radio; dy <= radio; dy++) {
				if (Math.max(Math.abs(dx), Math.abs(dy)) !== radio) continue;
				const posicion = { x: desde.x + dx, y: desde.y + dy, z: desde.z };
				if (sirve(posicion) && hayLugar(posicion) && daALasCavernas(posicion)) return posicion;
			}
		}
	}
	return null;
}

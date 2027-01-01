import EntidadFactory from '../../entidades/EntidadFactory';
import type Entidad from '../../entidades/Entidad';
import type { IdEntidad } from '../../types/types';
import { Eventos } from '../../utils/eventos/Eventos';
import { porPeso } from '../../utils/porPeso';
import RNG from '../../utils/RNG/RNG';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import type Chunk from '../Chunk';
import { alCargarUnChunk } from '../chunksCargados';
import { terrenoEfectivoEn } from '../invierno';
import { distanciaEntre, obtenerGlobal, toString } from '../Posicion';
import { RegistroDeRebrotes } from '../registroDeRebrotes';
import type Tile from '../Tile';
import { CANAL_DE_PESCA, especiesEn, sacarPez } from './pesca';

/**
 * Las nasas (spec `specs/archivo/67-pesca-y-botes.md`, NAS-1 a NAS-3): pescan solas, sin que el jugador esté. Se calculan por fecha
 * (`Tile.cambioEn`: hasta cuándo se revisó), como los lazos: al cargar el chunk y, en los cargados, cada hora de juego. No usan la
 * secuencia del `RNG`: cada tirada depende de la posición y de la hora.
 */

const MS_POR_HORA = 3_600_000;
/** A menos de esta distancia de una nasa con peces, el jugador se entera aunque no la vea. */
export const DISTANCIA_DEL_AVISO = 10;

/** Los números de cada tirada: si cae uno, y cuál. */
enum Tirada { CAE, ESPECIE }

function tirada({ posicion }: Tile, momento: number, cual: Tirada): number {
	const { x, y } = obtenerGlobal(posicion);
	// Lejos del 0 de `poblacionEntera`: la coordenada de la hora no repite la de un nivel.
	return RNG.getAleatorioDePosicion(x, y, 1000 + (Math.floor(momento / MS_POR_HORA) * 2) + cual, CANAL_DE_PESCA);
}

/** El momento de la próxima tirada de la nasa. */
function proximaTirada({ cambioEn, feature }: Tile): number {
	return cambioEn + (feature.nasa.horas * MS_POR_HORA);
}

/** La tirada de ese momento (NAS-1): si sale, uno de los peces que andan por ahí entra. Llena o con el agua helada, no. */
function tirar(tile: Tile, momento: number): void {
	const { chance, maximo } = tile.feature.nasa;
	tile.cambioEn = momento;
	if (tile.items.length >= maximo || tirada(tile, momento, Tirada.CAE) >= chance) return;
	if (!terrenoEfectivoEn(tile.terreno, tile.posicion, momento).flags.has('AGUA')) return;
	const especies = especiesEn(tile, momento);
	if (!especies.length || !sacarPez(tile.posicion, momento)) return;
	const pez = EntidadFactory.crearItem(porPeso(especies, tirada(tile, momento, Tirada.ESPECIE)).id as IdEntidad);
	if (pez.revisadoEn !== undefined) pez.revisadoEn = momento;
	tile.agregarItem(pez);
}

/**
 * Revisa las nasas de esos tiles hasta `ahora`. Las de un mismo chunk comparten sus peces, así que sus tiradas van en orden: da lo mismo
 * revisarlas cada hora que de una vez.
 */
export function revisarNasas(tiles: readonly Tile[], ahora = Tiempo.obtenerTranscurrido()): void {
	const porChunk = new Map<string, Tile[]>();
	tiles.filter(({ feature, cambioEn }) => feature?.nasa && cambioEn !== undefined).forEach((tile) => {
		const clave = toString(tile.posicion);
		porChunk.set(clave, [...(porChunk.get(clave) ?? []), tile]);
	});
	porChunk.forEach((nasas) => {
		// A igual momento, siempre en el mismo orden.
		nasas.sort((a, b) => (a.posicion.tx - b.posicion.tx) || (a.posicion.ty - b.posicion.ty));
		for (;;) {
			const primera = nasas.reduce((mejor, nasa) => (proximaTirada(nasa) < proximaTirada(mejor) ? nasa : mejor));
			const momento = proximaTirada(primera);
			if (momento > ahora) return;
			tirar(primera, momento);
		}
	});
}

/** Revisa las nasas de los chunks cargados: lo llama el `EventManager` cada hora de juego. */
export function revisarNasasCargadas(ahora = Tiempo.obtenerTranscurrido()): void {
	revisarNasas(RegistroDeRebrotes.todos(), ahora);
}

/** Cuántos peces tenía cada nasa cuando el jugador se enteró por última vez. No se guarda: al volver a cargar se le dice de nuevo. */
const avisadas = new WeakMap<Tile, number>();

/**
 * Le avisa al jugador de las nasas que atraparon algo desde la última vez (PEI-5): si ve el tile o está a menos de `DISTANCIA_DEL_AVISO`, emite
 * `nasaConPeces`. Lo llama el `EventManager` al terminar su turno.
 */
export function avisarDeLasNasas(jugador: Entidad): void {
	RegistroDeRebrotes.todos().forEach((tile) => {
		if (!tile.feature?.nasa) return;
		const cuantos = tile.items.length;
		if (cuantos <= (avisadas.get(tile) ?? 0)) {
			avisadas.set(tile, cuantos);
			return;
		}
		if (!jugador.visionComp?.tilesVisibles?.has(tile) && distanciaEntre(jugador.posicion, tile.posicion) >= DISTANCIA_DEL_AVISO) return;
		avisadas.set(tile, cuantos);
		Eventos.emitir('nasaConPeces', { tile, cuantos });
	});
}

/** Las del chunk que se acaba de cargar. */
alCargarUnChunk((chunk: Chunk) => revisarNasas(chunk.obtenerTiles()));

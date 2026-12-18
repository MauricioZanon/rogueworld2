import { EspecieDelBioma } from '../../datos/esquemas/biomas';
import Definiciones from '../../entidades/Definiciones';
import EntidadFactory from '../../entidades/EntidadFactory';
import { Facciones } from '../../entidades/Facciones';
import { esPeligroso } from '../../entidades/transitabilidad';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { biomaDelChunk } from '../biomas/biomas';
import { TAMAÑO_CHUNK } from '../Chunk';
import Mapa from '../Mapa';
import { ChunkPos, PosicionLocal } from '../Posicion';
import { RegistroDeFauna } from '../registroDeFauna';

/**
 * La fauna de la superficie (spec `specs/archivo/18-fauna-y-caza.md`, punto 5): cada chunk de la superficie tiene, o no, un grupo de
 * animales, que aparece la primera vez que el chunk entra en la zona activa (`poblar`, que llama el `EventManager`). Qué
 * grupo es depende del bioma del chunk (spec `specs/archivo/29-biomas.md`, BIOF-1) y sale de un número por chunk
 * (`getAleatorioDePosicion` con su canal), así que no consume el `RNG` ni depende de cuándo se pobló; dónde queda cada
 * animal depende de qué tiles estén libres en ese momento.
 */

/** El canal de `RNG.getAleatorioDePosicion` de la fauna: independiente del fondo (0) y de los recursos (1). */
export const CANAL_DE_FAUNA = 2;
/** A cuántos chunks del chunk 0,0 (Chebyshev) empieza a haber especies hostiles al jugador: fuera de la zona activa del principio. */
export const DISTANCIA_DE_DEPREDADORES = 3;

/** Si los de esa especie son hostiles al jugador por su facción (los depredadores). */
export function esHostilAlJugador(id: string): boolean {
	return Facciones.relacion(Definiciones.obtener(id).faccion, 'player') === 'hostil';
}

/** El grupo de un chunk: qué especie, cuántos y alrededor de qué tile. */
export type GrupoDeFauna = { id: IdEntidad; cantidad: number; centro: PosicionLocal };

/** Los números del chunk, uno por pregunta: la chance de grupo, la especie, la cantidad y el centro. */
enum Tirada { GRUPO, ESPECIE, CANTIDAD, CENTRO_X, CENTRO_Y }

function tirada({ cx, cy, cz }: ChunkPos, cual: Tirada): number {
	return RNG.getAleatorioDePosicion((cx * TAMAÑO_CHUNK) + cual, cy * TAMAÑO_CHUNK, cz, CANAL_DE_FAUNA);
}

/**
 * El grupo de animales del chunk (FAUM-1, BIOF-1), o `null`: con la chance de su bioma, una de sus especies por su peso
 * (las hostiles al jugador, solo a `DISTANCIA_DE_DEPREDADORES` chunks o más del 0,0), una cantidad en su rango y un
 * centro. El chunk del inicio, los del subsuelo y los de un bioma sin fauna no tienen. No consume el `RNG`.
 */
export function grupoDelChunk(chunk: ChunkPos): GrupoDeFauna | null {
	const { cx, cy, cz } = chunk;
	if (cz !== 0 || (cx === 0 && cy === 0)) return null;
	const { fauna } = biomaDelChunk(chunk);
	if (!fauna || tirada(chunk, Tirada.GRUPO) >= fauna.chance) return null;
	const lejos = Math.max(Math.abs(cx), Math.abs(cy)) >= DISTANCIA_DE_DEPREDADORES;
	const especies = fauna.especies.filter((especie) => lejos || !esHostilAlJugador(especie.id));
	if (especies.length === 0) return null;
	const especie = porPeso(especies, tirada(chunk, Tirada.ESPECIE));
	const { min, max } = typeof especie.cantidad === 'number' ? { min: especie.cantidad, max: especie.cantidad } : especie.cantidad;
	return {
		id: especie.id as IdEntidad,
		cantidad: min + Math.floor(tirada(chunk, Tirada.CANTIDAD) * ((max - min) + 1)),
		centro: {
			cx, cy, cz,
			tx: Math.floor(tirada(chunk, Tirada.CENTRO_X) * TAMAÑO_CHUNK),
			ty: Math.floor(tirada(chunk, Tirada.CENTRO_Y) * TAMAÑO_CHUNK),
		},
	};
}

/** La especie que le toca a `valor` (entre 0 y 1) según los pesos. */
function porPeso(especies: readonly EspecieDelBioma[], valor: number): EspecieDelBioma {
	const total = especies.reduce((suma, especie) => suma + especie.peso, 0);
	let acumulado = 0;
	for (const especie of especies) {
		acumulado += especie.peso / total;
		if (valor < acumulado) return especie;
	}
	return especies[especies.length - 1];
}

/**
 * Pone su grupo a cada chunk de la superficie que todavía no se pobló (FAUM-2) y lo marca: cada animal, en el tile libre
 * más cercano al centro que no quema. Los chunks del subsuelo se ignoran.
 */
export function poblar(chunks: readonly ChunkPos[]): void {
	for (const chunk of chunks) {
		if (chunk.cz !== 0 || RegistroDeFauna.estaPoblado(chunk)) continue;
		RegistroDeFauna.marcar(chunk);
		const grupo = grupoDelChunk(chunk);
		if (!grupo) continue;
		const especie = Definiciones.obtener(grupo.id);
		for (let i = 0; i < grupo.cantidad; i++) {
			// Libre para su especie y sin peligro para ella (TRAI-4 de `specs/archivo/36-transitabilidad-por-actor.md`): un pez, en el agua.
			const tile = Mapa.buscarTileLibreCercano(grupo.centro, TAMAÑO_CHUNK, (candidato) => !esPeligroso(especie, candidato), especie);
			if (!tile) break;
			tile.actor = EntidadFactory.crearEntidad(grupo.id);
		}
	}
}

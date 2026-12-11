import EntidadFactory from '../../entidades/EntidadFactory';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { TAMAÑO_CHUNK } from '../Chunk';
import Mapa from '../Mapa';
import { ChunkPos, PosicionLocal } from '../Posicion';
import { RegistroDeFauna } from '../registroDeFauna';

/**
 * La fauna de la superficie (spec `specs/archivo/fauna-y-caza.md`, punto 5): cada chunk de la superficie tiene, o no, un grupo de
 * animales, que aparece la primera vez que el chunk entra en la zona activa (`poblar`, que llama el `EventManager`). Qué
 * grupo es sale de un número por chunk (`getAleatorioDePosicion` con su canal), así que no consume el `RNG` ni depende
 * de cuándo se pobló; dónde queda cada animal depende de qué tiles estén libres en ese momento.
 */

/** El canal de `RNG.getAleatorioDePosicion` de la fauna: independiente del fondo (0) y de los recursos (1). */
export const CANAL_DE_FAUNA = 2;
/** La chance de que un chunk de la superficie tenga un grupo de animales. */
export const CHANCE_DE_GRUPO = 0.35;
/** A cuántos chunks del chunk 0,0 (Chebyshev) empieza a haber depredadores: fuera de la zona activa del principio. */
export const DISTANCIA_DE_DEPREDADORES = 3;

/** Una especie que puede formar un grupo: su peso entre las demás y cuántos van juntos. */
export type EspecieDeFauna = { id: IdEntidad; peso: number; cantidad: { min: number; max: number }; depredador?: true };

/** Las especies de la superficie. Con los biomas (punto 29 de la hoja de ruta) pasan a depender del bioma. */
export const GRUPOS_DE_FAUNA: readonly EspecieDeFauna[] = [
	{ id: 'conejo', peso: 35, cantidad: { min: 1, max: 3 } },
	{ id: 'ciervo', peso: 30, cantidad: { min: 2, max: 4 } },
	{ id: 'jabali', peso: 15, cantidad: { min: 1, max: 2 } },
	{ id: 'lobo', peso: 12, cantidad: { min: 2, max: 4 }, depredador: true },
	{ id: 'oso', peso: 8, cantidad: { min: 1, max: 1 }, depredador: true },
];

/** El grupo de un chunk: qué especie, cuántos y alrededor de qué tile. */
export type GrupoDeFauna = { id: IdEntidad; cantidad: number; centro: PosicionLocal };

/** Los números del chunk, uno por pregunta: la chance de grupo, la especie, la cantidad y el centro. */
enum Tirada { GRUPO, ESPECIE, CANTIDAD, CENTRO_X, CENTRO_Y }

function tirada({ cx, cy, cz }: ChunkPos, cual: Tirada): number {
	return RNG.getAleatorioDePosicion((cx * TAMAÑO_CHUNK) + cual, cy * TAMAÑO_CHUNK, cz, CANAL_DE_FAUNA);
}

/**
 * El grupo de animales del chunk (FAUM-1), o `null`: con chance `CHANCE_DE_GRUPO`, una especie por su peso (los
 * depredadores, solo a `DISTANCIA_DE_DEPREDADORES` chunks o más del 0,0), una cantidad en su rango y un centro. El chunk
 * del inicio y los del subsuelo no tienen. No consume el `RNG`.
 */
export function grupoDelChunk(chunk: ChunkPos): GrupoDeFauna | null {
	const { cx, cy, cz } = chunk;
	if (cz !== 0 || (cx === 0 && cy === 0)) return null;
	if (tirada(chunk, Tirada.GRUPO) >= CHANCE_DE_GRUPO) return null;
	const lejos = Math.max(Math.abs(cx), Math.abs(cy)) >= DISTANCIA_DE_DEPREDADORES;
	const especies = GRUPOS_DE_FAUNA.filter((especie) => lejos || !especie.depredador);
	const especie = porPeso(especies, tirada(chunk, Tirada.ESPECIE));
	const { min, max } = especie.cantidad;
	return {
		id: especie.id,
		cantidad: min + Math.floor(tirada(chunk, Tirada.CANTIDAD) * ((max - min) + 1)),
		centro: {
			cx, cy, cz,
			tx: Math.floor(tirada(chunk, Tirada.CENTRO_X) * TAMAÑO_CHUNK),
			ty: Math.floor(tirada(chunk, Tirada.CENTRO_Y) * TAMAÑO_CHUNK),
		},
	};
}

/** La especie que le toca a `valor` (entre 0 y 1) según los pesos. */
function porPeso(especies: readonly EspecieDeFauna[], valor: number): EspecieDeFauna {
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
		for (let i = 0; i < grupo.cantidad; i++) {
			const tile = Mapa.buscarTileLibreCercano(grupo.centro, TAMAÑO_CHUNK, (candidato) => !candidato.quema());
			if (!tile) break;
			tile.actor = EntidadFactory.crearEntidad(grupo.id);
		}
	}
}

import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { biomaDelTileEn } from '../../src/mapa/biomas/biomas';
import Mapa from '../../src/mapa/Mapa';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { ChunkPos, obtenerLocal, PosicionGlobal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { fechaDelJuego } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';

/** Lugares con agua de verdad, para los tests de la pesca: el bioma sale de la semilla, y el terreno se pone a mano. */

export const HORA = 3_600_000;
export const DIA = 24 * HORA;
const LADO = 25;

/** Un chunk de la superficie con el bioma en todo su terreno y en el de alrededor. */
export function chunkCon(bioma: string): ChunkPos {
	const es = (cx: number, cy: number): boolean => [-3, 6, 12, 18, 27].every((dx) => [-3, 6, 12, 18, 27]
		.every((dy) => biomaDelTileEn((cx * LADO) + dx, (cy * LADO) + dy).id === bioma));
	for (let radio = 6; radio < 260; radio++) {
		for (let i = -radio; i <= radio; i++) {
			for (const [cx, cy] of [[i, -radio], [i, radio], [-radio, i], [radio, i]]) {
				if (es(cx, cy)) return { cx, cy, cz: 0 };
			}
		}
	}
	throw new Error(`No hay un chunk de ${ bioma }`);
}

/** El tile del chunk; con números fuera de 0 a 24, el del vecino. */
export function tileDe({ cx, cy, cz }: ChunkPos, x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x: (cx * LADO) + x, y: (cy * LADO) + y, z: cz } as PosicionGlobal));
}

/** Pinta el chunk entero: tierra a la izquierda (`x` < 5), agua poco profunda en 5 y 6 y profunda en lo demás. Sin nada encima. */
export function pintarLago(chunk: ChunkPos): void {
	for (let x = 0; x < LADO; x++) {
		for (let y = 0; y < LADO; y++) {
			const tile = tileDe(chunk, x, y);
			const agua = x < 7 ? 'shallow_water' : 'deep_water';
			tile.terreno = Definiciones.obtener(x < 5 ? 'dirt_floor' : agua);
			tile.feature = null;
			tile.actor = null;
			tile.quitarItemsNaturales();
			[...tile.items].forEach((item) => tile.quitarItem(item));
		}
	}
}

/** Adelanta el reloj hasta esa hora de ese día de la estación. */
export function irA(estacion: string, dia = 15, hora = 12): void {
	for (let i = 0; i < 400 && !(fechaDelJuego().estacion === estacion && fechaDelJuego().dia === dia); i++) Tiempo.avanzar(DIA);
	Tiempo.avanzar((((hora - horaActual()) + 24) % 24) * HORA);
}

export function horaActual(): number {
	return ((Tiempo.obtenerTranscurrido() / HORA) + 12) % 24;
}

export function reiniciar(semilla = 'pesca'): void {
	RNG.setSemilla(semilla);
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	usarTiempo('despejado');
}

/** Un jugador sin nada en ese tile. */
export function jugadorEn(tile: Tile): Actor {
	const jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	tile.actor = jugador;
	return jugador;
}

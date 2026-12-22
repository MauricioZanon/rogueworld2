import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { resumirMemoria } from '../../src/entidades/mapaDelMundo/conocimiento';
import { MemoriaDeTiles } from '../../src/entidades/vision/memoria';
import { TAMAÑO_CHUNK } from '../../src/mapa/Chunk';
import { contenidoNatural } from '../../src/mapa/builder/ChunkFactory';
import { ChunksDescargados } from '../../src/mapa/chunksDescargados';
import Mapa from '../../src/mapa/Mapa';
import { ChunkPos, PosicionLocal, obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import type { TileSerializado } from '../../src/mapa/serializacionMapa';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';

/**
 * El mundo de prueba de los presupuestos (spec `specs/archivo/52-partidas-largas.md`, punto 6): un pasillo bajo tierra (`z = 1`, sin
 * locaciones ni fauna: no hay poblador) que une `PUNTOS` salas, a `CHUNKS_ENTRE_PUNTOS` chunks una de otra, de oeste a este. Antes
 * de cada tramo, el jugador "conoce el camino": se abre el pasillo y queda en su memoria, sin cargar los chunks (la diferencia va
 * directo a `ChunksDescargados`, como la de un chunk que se descargó). Empieza con `CHUNKS_EXPLORADOS_ANTES` chunks de la
 * superficie recordados enteros, vistos al empezar la partida: el guardado con todo eso explorado.
 */

export const NIVEL = 1;
export const PUNTOS = 12;
export const CHUNKS_ENTRE_PUNTOS = 20;
export const CHUNKS_EXPLORADOS_ANTES = 2000;

/** La sala de cada punto: de `centro − RADIO_DE_LA_SALA` a `centro + RADIO_DE_LA_SALA`, en el centro del chunk. */
const RADIO_DE_LA_SALA = 2;
const CENTRO = Math.floor(TAMAÑO_CHUNK / 2);
const PISO: IdEntidad = 'dirt_floor';

export function punto(indice: number): ChunkPos {
	return { cx: indice * CHUNKS_ENTRE_PUNTOS, cy: 0, cz: NIVEL };
}

export function centroDe(chunk: ChunkPos): PosicionLocal {
	return { ...chunk, tx: CENTRO, ty: CENTRO };
}

/** Una partida nueva en el mundo de prueba, con el jugador en la sala del primer punto. */
export function crearMundoDePrueba(): Actor {
	RNG.setSemilla('partida larga');
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	// Como `WorldBuilder`, sin el poblador: ni fauna ni locaciones.
	EventManager.usarAlCambiarDeZona(resumirMemoria);
	usarLuzNatural(() => 1);
	const jugador = EntidadFactory.crearEntidad('player');
	conociendoTodasLasRecetas(jugador);
	jugador.visionComp.memoria = new MemoriaDeTiles();
	explorarLaSuperficie(jugador);
	abrirSala(jugador, punto(0));
	Mapa.obtenerTile(centroDe(punto(0))).actor = jugador;
	EventManager.actualizarCercania();
	calcularFOV(jugador);
	return jugador;
}

/** Deja el mundo como estaba antes de `crearMundoDePrueba`. */
export function terminarMundoDePrueba(): void {
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	usarLuzNatural(null);
}

/** `CHUNKS_EXPLORADOS_ANTES` chunks de la superficie, al norte, recordados tile por tile en el momento 0. */
function explorarLaSuperficie(jugador: Actor): void {
	const lado = Math.ceil(Math.sqrt(CHUNKS_EXPLORADOS_ANTES));
	const memoria = jugador.visionComp.memoria;
	for (let i = 0; i < CHUNKS_EXPLORADOS_ANTES; i++) {
		const chunk = { cx: i % lado, cy: -10 - Math.floor(i / lado), cz: 0 };
		for (let tx = 0; tx < TAMAÑO_CHUNK; tx++) {
			for (let ty = 0; ty < TAMAÑO_CHUNK; ty++) memoria.set({ ...chunk, tx, ty }, (tx + ty) % 7 ? '.' : '"', 0);
		}
	}
}

/** El pasillo del punto `desde` al `hasta` (en la fila del centro) y la sala de `hasta`, abiertos y recordados ahora. */
export function abrirPasillo(jugador: Actor, desde: ChunkPos, hasta: ChunkPos): void {
	const inicio = obtenerGlobal(centroDe(desde));
	const fin = obtenerGlobal(centroDe(hasta));
	const paso = Math.sign(fin.x - inicio.x);
	for (let x = inicio.x; x !== fin.x + paso; x += paso) abrir(jugador, obtenerLocal({ x, y: inicio.y, z: inicio.z }));
	abrirSala(jugador, hasta);
}

function abrirSala(jugador: Actor, chunk: ChunkPos): void {
	for (let tx = CENTRO - RADIO_DE_LA_SALA; tx <= CENTRO + RADIO_DE_LA_SALA; tx++) {
		for (let ty = CENTRO - RADIO_DE_LA_SALA; ty <= CENTRO + RADIO_DE_LA_SALA; ty++) abrir(jugador, { ...chunk, tx, ty });
	}
}

/** Piso sin feature en la posición, recordado por el jugador. Un chunk que no está cargado no se carga. */
function abrir(jugador: Actor, posicion: PosicionLocal): void {
	jugador.visionComp.memoria.set(posicion, '.');
	if (Mapa.existeChunk(posicion)) {
		const tile = Mapa.obtenerTile(posicion);
		tile.terreno = EntidadFactory.obtenerDefinicion(PISO);
		tile.feature = null;
		return;
	}
	const natural = contenidoNatural(posicion);
	const datos: TileSerializado = { tx: posicion.tx, ty: posicion.ty };
	if (natural.terreno.id !== PISO) datos.terreno = PISO;
	if (natural.feature) datos.feature = null;
	if (datos.terreno === undefined && datos.feature === undefined) return;
	const { cx, cy, cz } = posicion;
	const anterior = ChunksDescargados.obtener(posicion)?.tiles ?? [];
	const tiles = anterior.filter(({ tx, ty }) => tx !== posicion.tx || ty !== posicion.ty);
	ChunksDescargados.guardar({ cx, cy, cz, tiles: [...tiles, { ...anterior.find(({ tx, ty }) => tx === posicion.tx && ty === posicion.ty), ...datos }] });
}

/** Le da al jugador lo que pide la fogata (y el yesquero, si no lo tiene) y la construye al norte de donde está. */
export function construirFogata(jugador: Actor): boolean {
	agregarAlInventario(jugador, EntidadFactory.crearItem('log'));
	agregarAlInventario(jugador, EntidadFactory.crearItem('stone', 3));
	if (!jugador.inventarioComp.items.some(({ id }) => id === 'tinderbox')) agregarAlInventario(jugador, EntidadFactory.crearItem('tinderbox'));
	const { cx, cy, cz, tx, ty } = jugador.posicion;
	const lugar = { cx, cy, cz, tx, ty: ty - 1 };
	EventManager.avanzar();
	return Actividades.empezar(jugador, 'craftear', { receta: 'campfire', origen: lugar });
}

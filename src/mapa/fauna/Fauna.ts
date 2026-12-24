import { aceptaNivel } from '../../datos/esquemas/niveles';
import Definiciones from '../../entidades/Definiciones';
import EntidadFactory from '../../entidades/EntidadFactory';
import { esPeligroso } from '../../entidades/transitabilidad';
import { IdEntidad } from '../../types/types';
import type Entidad from '../../entidades/Entidad';
import { EventManager } from '../../utils/event-manager/eventManager';
import { cantidadAlAzar, porPeso } from '../../utils/porPeso';
import RNG from '../../utils/RNG/RNG';
import { estacionEn } from '../../utils/tiempo/calendario';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import { biomaDelChunk } from '../biomas/biomas';
import { TAMAÑO_CHUNK } from '../Chunk';
import { estaTechado } from '../habitaciones';
import Mapa from '../Mapa';
import { distanciaAlInicio, nivelDelMundo } from '../nivelDelMundo';
import { ChunkPos, obtenerGlobal, obtenerLocal, PosicionLocal, toString } from '../Posicion';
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
/** El canal de `RNG.getAleatorioDePosicion` de dónde aparece una cría (RNF-3 de `specs/archivo/53-renovacion-del-mundo.md`). */
export const CANAL_DE_CRIA = 12;
/** Cada cuántos días se reproduce un grupo (RNF-3); en invierno, el doble. */
export const DIAS_DE_CRIA = 10;
/** Cuántos tiles, como mucho, se aparta del centro del grupo el lugar donde aparece una cría. */
const DISPERSION_DE_LA_CRIA = 3;
const MS_POR_DIA = 24 * 3_600_000;
/** Cuántos más tiene un grupo de depredadores de un chunk que se puebla en invierno (AMS-1 de `specs/archivo/58-amenaza-creciente.md`). */
export const EXTRA_DE_DEPREDADORES_EN_INVIERNO = 1;

/** El grupo de un chunk: qué especie, cuántos y alrededor de qué tile. */
export type GrupoDeFauna = { id: IdEntidad; cantidad: number; centro: PosicionLocal };

/** Los números del chunk, uno por pregunta: la chance de grupo, la especie, la cantidad y el centro. */
enum Tirada { GRUPO, ESPECIE, CANTIDAD, CENTRO_X, CENTRO_Y }

function tirada({ cx, cy, cz }: ChunkPos, cual: Tirada): number {
	return RNG.getAleatorioDePosicion((cx * TAMAÑO_CHUNK) + cual, cy * TAMAÑO_CHUNK, cz, CANAL_DE_FAUNA);
}

/**
 * El grupo de animales del chunk (FAUM-1, BIOF-1) si se puebla en esa fecha, o `null`: con la chance de su bioma, una de sus especies por su peso
 * (entre las que aceptan el nivel del mundo del chunk en esa fecha y están a su `distanciaMinima` del inicio o más: NVA-1 y NVA-2 de
 * `specs/archivo/57-niveles-del-mundo.md`), una cantidad en su rango y un centro. Si la fecha es de invierno, los
 * depredadores son `EXTRA_DE_DEPREDADORES_EN_INVIERNO` más (AMS-1 de `specs/archivo/58-amenaza-creciente.md`). El grupo de un chunk ya poblado
 * es el de su `pobladoEn` (AME-2). El chunk del inicio, los del subsuelo y los de un bioma sin fauna no tienen. No consume el `RNG`.
 */
export function grupoDelChunk(chunk: ChunkPos, fecha = Tiempo.obtenerTranscurrido()): GrupoDeFauna | null {
	const { cx, cy, cz } = chunk;
	if (cz !== 0 || (cx === 0 && cy === 0)) return null;
	const { fauna } = biomaDelChunk(chunk);
	if (!fauna || tirada(chunk, Tirada.GRUPO) >= fauna.chance) return null;
	const nivel = nivelDelMundo(chunk, fecha);
	const distancia = distanciaAlInicio(chunk);
	const especies = fauna.especies.filter(({ niveles, distanciaMinima = 0 }) => aceptaNivel(niveles, nivel) && distancia >= distanciaMinima);
	if (especies.length === 0) return null;
	const especie = porPeso(especies, tirada(chunk, Tirada.ESPECIE));
	const id = especie.id as IdEntidad;
	const extra = estacionEn(fecha) === 'invierno' && Definiciones.obtener(id).faccion === 'predators' ? EXTRA_DE_DEPREDADORES_EN_INVIERNO : 0;
	return {
		id,
		cantidad: cantidadAlAzar(especie.cantidad, () => tirada(chunk, Tirada.CANTIDAD)) + extra,
		centro: {
			cx, cy, cz,
			tx: Math.floor(tirada(chunk, Tirada.CENTRO_X) * TAMAÑO_CHUNK),
			ty: Math.floor(tirada(chunk, Tirada.CENTRO_Y) * TAMAÑO_CHUNK),
		},
	};
}

/**
 * Pone su grupo a cada chunk de la superficie que todavía no se pobló (FAUM-2) y lo marca: cada animal, en el tile libre
 * más cercano al centro que no quema, con el chunk como su `origen` (RNF-1 de `specs/archivo/53-renovacion-del-mundo.md`). A los que ya
 * estaban poblados, les cría su grupo (`criar`). Los chunks del subsuelo se ignoran.
 */
export function poblar(chunks: readonly ChunkPos[]): void {
	let vivos: Map<string, number> | null = null;
	for (const chunk of chunks) {
		if (chunk.cz !== 0) continue;
		if (RegistroDeFauna.estaPoblado(chunk)) {
			vivos ??= contarVivos();
			criar(chunk, vivos);
			continue;
		}
		const ahora = Tiempo.obtenerTranscurrido();
		RegistroDeFauna.marcar(chunk, ahora, ahora);
		const grupo = grupoDelChunk(chunk, ahora);
		if (!grupo) continue;
		for (let i = 0; i < grupo.cantidad; i++) {
			if (!ponerAnimal(grupo, chunk, grupo.centro)) break;
		}
	}
}

/** Pone un animal del grupo en el tile libre más cercano a `cerca` que pueda pisar sin peligro, con su `origen`. Devuelve si pudo. */
function ponerAnimal(grupo: GrupoDeFauna, chunk: ChunkPos, cerca: PosicionLocal): Entidad | null {
	const especie = Definiciones.obtener(grupo.id);
	// Libre para su especie y sin peligro para ella (TRAI-4 de `specs/archivo/36-transitabilidad-por-actor.md`): un pez, en el agua.
	// Tampoco bajo un techo: no aparece un conejo adentro de la posada de un pueblo (`specs/archivo/62-locaciones-por-nivel.md`).
	const tile = Mapa.buscarTileLibreCercano(cerca, TAMAÑO_CHUNK, (candidato) => !esPeligroso(especie, candidato) && !estaTechado(candidato), especie);
	if (!tile) return null;
	const animal = EntidadFactory.crearEntidad(grupo.id);
	animal.origen = toString(chunk);
	tile.actor = animal;
	return animal;
}

/** Cuántos vivos hay de cada especie por zona de origen, en todo el `EventManager` (activos y dormidos): `clave|id`. */
function contarVivos(): Map<string, number> {
	const vivos = new Map<string, number>();
	EventManager.obtenerActores().forEach((actor) => {
		if (actor.origen === undefined || !actor.aiComp?.estaActivo) return;
		const clave = claveDeCria(actor.origen, actor.id);
		vivos.set(clave, (vivos.get(clave) ?? 0) + 1);
	});
	return vivos;
}

function claveDeCria(origen: string, id: string): string {
	return `${ origen }|${ id }`;
}

/** Cada cuánto se reproduce un grupo a partir de esa fecha (RNF-3): `DIAS_DE_CRIA` días, o el doble si empieza en invierno. */
export function periodoDeCria(desde: number): number {
	return DIAS_DE_CRIA * MS_POR_DIA * (estacionEn(desde) === 'invierno' ? 2 : 1);
}

/**
 * La cría de un chunk ya poblado (RNF-3, RNF-4): por cada período de cría desde la última (`RegistroDeFauna.criaEn`), si de la especie de
 * su grupo quedan vivos 2 o más con ese origen, y menos que los del grupo, aparece uno más cerca del centro del grupo. Con 0 o 1, no
 * aparece nunca más. El grupo es el de la fecha en que se pobló (AME-2 de `specs/archivo/58-amenaza-creciente.md`). Anota la fecha del último período. `vivos` es `contarVivos`, que actualiza. Sin el `RNG`: el lugar sale de
 * `getAleatorioDePosicion` con la fecha.
 */
export function criar(chunk: ChunkPos, vivos: Map<string, number> = contarVivos(), ahora = Tiempo.obtenerTranscurrido()): void {
	const desde = RegistroDeFauna.criaEn(chunk);
	// Un chunk poblado antes de que hubiera cría: empieza a contar ahora.
	if (desde === undefined) {
		RegistroDeFauna.fijarCria(chunk, ahora);
		return;
	}
	const grupo = grupoDelChunk(chunk, RegistroDeFauna.pobladoEn(chunk));
	if (!grupo) {
		RegistroDeFauna.fijarCria(chunk, ahora);
		return;
	}
	const clave = claveDeCria(toString(chunk), grupo.id);
	let momento = desde;
	for (let periodo = periodoDeCria(momento); momento + periodo <= ahora; periodo = periodoDeCria(momento)) {
		momento += periodo;
		const cuantos = vivos.get(clave) ?? 0;
		if (cuantos < 2 || cuantos >= grupo.cantidad) continue;
		if (ponerAnimal(grupo, chunk, lugarDeLaCria(grupo, momento))) vivos.set(clave, cuantos + 1);
	}
	RegistroDeFauna.fijarCria(chunk, momento);
}

/** Dónde busca lugar la cría de ese momento: cerca del centro del grupo, apartado según la posición y el día (sin el `RNG`). */
function lugarDeLaCria({ centro }: GrupoDeFauna, momento: number): PosicionLocal {
	const { x, y, z } = obtenerGlobal(centro);
	const dia = Math.floor(momento / MS_POR_DIA);
	const desvio = (eje: number): number => Math.floor(RNG.getAleatorioDePosicion(x + eje, y + dia, z, CANAL_DE_CRIA) * ((2 * DISPERSION_DE_LA_CRIA) + 1)) - DISPERSION_DE_LA_CRIA;
	return obtenerLocal({ x: x + desvio(0), y: y + desvio(1), z });
}

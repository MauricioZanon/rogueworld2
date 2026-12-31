import { Actividades } from '../../../entidades/actividades/Actividades';
import type Entidad from '../../../entidades/Entidad';
import { progresoDe } from '../../../entidades/encargos/encargos';
import { chunkDelObjetivo } from '../../../entidades/encargos/lugares';
import { enFrase, nombreDelEncargo } from '../../../entidades/encargos/textos';
import { LocacionConocida, chunksExplorados, claveDeChunk, escalerasConocidas, locacionesConocidas } from '../../../entidades/mapaDelMundo/conocimiento';
import { notaEn } from '../../../entidades/mapaDelMundo/notas';
import { YA_ESTA } from '../../../entidades/mapaDelMundo/caminoDelViaje';
import { destinoEnElChunk, motivoParaViajar, viajarA } from '../../../entidades/mapaDelMundo/viaje';
import { presentacionDe } from '../../../entidades/mapaDelMundo/variantes';
import { nombreDeDireccion } from '../../../entidades/rumores';
import type { EscalerasVistas } from '../../../entidades/vision/memoria';
import { biomaDelChunk } from '../../../mapa/biomas/biomas';
import { TAMAÑO_CHUNK } from '../../../mapa/Chunk';
import { llegaAlSegundoSubsuelo, Locacion } from '../../../mapa/locaciones/locaciones';
import { ChunkPos, obtenerGlobal } from '../../../mapa/Posicion';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { seguidoresDe } from '../../../entidades/seguidores';
import { dondeEspera } from '../utils/describirSeguidor';
import { COLORES_CONSOLA } from '../utils/MensajeConsola';
import { textoDelPeligro } from '../utils/describirZona';
import { PARTIDA_TERMINADA } from './accionesDelJugador';

/**
 * El mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, punto 5): qué se dibuja en cada celda (un chunk), la leyenda, la descripción del chunk
 * del cursor y viajar. Sin React: lo usa `VentanaMapa`. El juego está en pausa mientras la ventana está abierta, así que
 * lo que el jugador conoce se calcula una vez al abrirla (`conocimientoDelMapa`).
 */

/** Cuántos chunks se ven a lo ancho y a lo alto (impares: el jugador queda en el medio). */
export const ANCHO_DEL_MAPA = 39;
export const ALTO_DEL_MAPA = 23;
/** Cuántos chunks corre la vista cada botón de las flechas. */
export const VISTA_POR_BOTON = 10;

export const SIMBOLO_DEL_JUGADOR = '@';
export const SIMBOLO_DE_RUMOR = '?';
export const SIMBOLO_DE_NOTA = '!';
/** Donde hay que ir por un encargo (ENI-3 de `specs/archivo/59-encargos.md`). */
export const SIMBOLO_DE_ENCARGO = '*';
/** Donde espera un seguidor (SEI-5 de `specs/archivo/66-seguidores.md`), en cualquier nivel. */
export const SIMBOLO_DE_SEGUIDOR = '&';
/** Un chunk explorado del primer subsuelo, que es igual en todo el mundo. */
export const SIMBOLO_DEL_SUBSUELO = '▒';
/** Un chunk bajo tierra con una bajada o, si no, una subida que encontró (SUU-2 de `specs/archivo/63-subsuelo-profundo.md`). */
export const SIMBOLO_DE_BAJADA = '>';
export const SIMBOLO_DE_SUBIDA = '<';
const COLOR_DE_ESCALERA = '#f0dc9c';
const COLOR_DEL_JUGADOR = '#ffffff';
const COLOR_DE_NOTA = '#ffeb3b';
const COLOR_DE_ENCARGO = '#ff9d3b';
const COLOR_DE_SEGUIDOR = COLORES_CONSOLA.aliado;
const COLOR_DEL_SUBSUELO = '#8a7f70';

/** Un punto del mapa: la columna de un chunk (el nivel es el del mapa). */
export type PuntoDelMapa = { cx: number, cy: number };

/** Lo que el jugador conoce, para dibujar el mapa de su nivel. */
export type ConocimientoDelMapa = {
	cz: number,
	jugador: PuntoDelMapa,
	/** Los chunks explorados del nivel, por `claveDeChunk`, con cuántos tiles recuerda. */
	explorados: Map<string, number>,
	/** Los chunks de la superficie que descubrió sin verlos (ver `mapaDelMundo/descubiertos.ts`); bajo tierra, ninguno. */
	descubiertos: ReadonlySet<string>,
	/** Bajo tierra, las escaleras que encontró en cada chunk; en la superficie, ninguna. */
	escaleras: Map<string, EscalerasVistas>,
	/** Las locaciones conocidas que están en el nivel, por la clave del chunk de su centro. */
	locaciones: Map<string, LocacionConocida>,
	/** Lo que hay que hacer en cada chunk por los encargos sin cumplir, por su clave: `kill the wolves`. */
	encargos: Map<string, string[]>,
	/** Los seguidores que esperan en cada chunk, en cualquier nivel, por su clave: `Oda is waiting here.` */
	seguidores: Map<string, string[]>,
};

/** Una celda dibujada: su chunk, el carácter y su color (sin color: no explorado, en blanco). */
export type CeldaDelMapa = PuntoDelMapa & { simbolo: string, color?: string };

/** Una entrada de la leyenda: `@ you`. */
export type EntradaDeLeyenda = { simbolo: string, color: string, texto: string };

/** Lo que el actor conoce del mundo en su nivel: se calcula al abrir el mapa. */
export function conocimientoDelMapa(actor: Entidad): ConocimientoDelMapa {
	const { cx, cy, cz } = actor.posicion;
	const locaciones = new Map<string, LocacionConocida>();
	locacionesConocidas(actor).filter(({ locacion }) => estaEnElNivelDelMapa(locacion, cz))
		.forEach((conocida) => locaciones.set(claveDeChunk(conocida.locacion.centro), conocida));
	const descubiertos = cz === 0 ? new Set(actor.chunksDescubiertos) : new Set<string>();
	return {
		cz, jugador: { cx, cy }, explorados: chunksExplorados(actor, cz), descubiertos,
		escaleras: cz === 0 ? new Map() : escalerasConocidas(actor, cz), locaciones, encargos: objetivosDeLosEncargos(actor),
		seguidores: dondeEsperanLosSeguidores(actor, cz),
	};
}

/** Las de la superficie, también en el primer subsuelo (y en el segundo, las que llegan hasta ahí); las del subsuelo profundo, solo en su nivel. */
function estaEnElNivelDelMapa(locacion: Locacion, cz: number): boolean {
	if (locacion.centro.cz > 0) return locacion.centro.cz === cz;
	return cz < 2 || (cz === 2 && llegaAlSegundoSubsuelo(locacion));
}

/** Adónde hay que ir por cada encargo activo: los de matar ya hechos y los de traer no tienen un lugar. */
function objetivosDeLosEncargos(actor: Entidad): Map<string, string[]> {
	const objetivos = new Map<string, string[]>();
	(actor.encargos ?? []).forEach((encargo) => {
		const chunk = chunkDelObjetivo(encargo);
		if (!chunk || (encargo.tipo !== 'llevar' && progresoDe(actor, encargo).hecho)) return;
		const clave = claveDeChunk(chunk);
		objetivos.set(clave, [...(objetivos.get(clave) ?? []), enFrase(nombreDelEncargo(actor, encargo))]);
	});
	return objetivos;
}

/** Dónde quedaron los seguidores que esperan (SEM-5). */
function dondeEsperanLosSeguidores(actor: Entidad, cz: number): Map<string, string[]> {
	const lugares = new Map<string, string[]>();
	seguidoresDe(actor).filter(({ seguidor, posicion }) => posicion && seguidor.orden === 'esperar').forEach((seguidor) => {
		const clave = claveDeChunk(seguidor.posicion);
		lugares.set(clave, [...(lugares.get(clave) ?? []), dondeEspera(seguidor, cz)]);
	});
	return lugares;
}

/** Si el jugador conoce el terreno del chunk: lo exploró o, en la superficie, lo descubrió. */
function conoceElTerreno(conocimiento: ConocimientoDelMapa, clave: string): boolean {
	return conocimiento.explorados.has(clave) || conocimiento.descubiertos.has(clave);
}

/** El chunk del punto en el nivel del mapa. */
export function chunkDelPunto(conocimiento: ConocimientoDelMapa, { cx, cy }: PuntoDelMapa): ChunkPos {
	return { cx, cy, cz: conocimiento.cz };
}

/** El primer chunk que se ve (arriba a la izquierda) con la vista centrada en `centro`. */
function esquinaDeLaVista(centro: PuntoDelMapa): PuntoDelMapa {
	return { cx: centro.cx - Math.floor(ANCHO_DEL_MAPA / 2), cy: centro.cy - Math.floor(ALTO_DEL_MAPA / 2) };
}

/** Si el punto se ve con la vista centrada en `centro`. */
export function seVe(centro: PuntoDelMapa, punto: PuntoDelMapa): boolean {
	const esquina = esquinaDeLaVista(centro);
	return punto.cx >= esquina.cx && punto.cx < esquina.cx + ANCHO_DEL_MAPA && punto.cy >= esquina.cy && punto.cy < esquina.cy + ALTO_DEL_MAPA;
}

/** El centro de la vista corrido lo justo para que se vea el cursor (MAPI-3). */
export function vistaConElCursor(centro: PuntoDelMapa, cursor: PuntoDelMapa): PuntoDelMapa {
	const esquina = esquinaDeLaVista(centro);
	const corrimiento = (valor: number, desde: number, largo: number): number => {
		if (valor < desde) return valor - desde;
		if (valor >= desde + largo) return valor - (desde + largo - 1);
		return 0;
	};
	return {
		cx: centro.cx + corrimiento(cursor.cx, esquina.cx, ANCHO_DEL_MAPA),
		cy: centro.cy + corrimiento(cursor.cy, esquina.cy, ALTO_DEL_MAPA),
	};
}

/**
 * Lo que se dibuja en el chunk (MAPI-2), por prioridad: el jugador, un seguidor que espera (`&`), el objetivo de un encargo (`*`), la locación conocida (su letra, o `?`
 * de oídas), la escalera que encontró, la nota y el bioma (en el primer subsuelo, `SIMBOLO_DEL_SUBSUELO`); sin nada de eso y sin explorar, en blanco.
 */
export function celdaDelMapa(actor: Entidad, conocimiento: ConocimientoDelMapa, punto: PuntoDelMapa): CeldaDelMapa {
	const { cx, cy } = punto;
	const clave = claveDeChunk(punto);
	if (cx === conocimiento.jugador.cx && cy === conocimiento.jugador.cy) return { cx, cy, simbolo: SIMBOLO_DEL_JUGADOR, color: COLOR_DEL_JUGADOR };
	if (conocimiento.seguidores.has(clave)) return { cx, cy, simbolo: SIMBOLO_DE_SEGUIDOR, color: COLOR_DE_SEGUIDOR };
	if (conocimiento.encargos.has(clave)) return { cx, cy, simbolo: SIMBOLO_DE_ENCARGO, color: COLOR_DE_ENCARGO };
	const conocida = conocimiento.locaciones.get(clave);
	if (conocida) {
		const { mapa } = conocida.locacion.tipo;
		return { cx, cy, simbolo: conocida.estado === 'rumor' ? SIMBOLO_DE_RUMOR : mapa.simbolo, color: mapa.color };
	}
	const escaleras = conocimiento.escaleras.get(clave);
	if (escaleras) return { cx, cy, simbolo: escaleras.bajada ? SIMBOLO_DE_BAJADA : SIMBOLO_DE_SUBIDA, color: COLOR_DE_ESCALERA };
	if (notaEn(actor, chunkDelPunto(conocimiento, punto)) !== null) return { cx, cy, simbolo: SIMBOLO_DE_NOTA, color: COLOR_DE_NOTA };
	if (!conoceElTerreno(conocimiento, clave)) return { cx, cy, simbolo: ' ' };
	if (conocimiento.cz === 1) return { cx, cy, simbolo: SIMBOLO_DEL_SUBSUELO, color: COLOR_DEL_SUBSUELO };
	const { mapa } = biomaDelChunk(chunkDelPunto(conocimiento, punto));
	return { cx, cy, simbolo: mapa.simbolo, color: mapa.color };
}

/** Las filas de celdas de la vista centrada en `centro` (MAPI-2), de arriba hacia abajo. */
export function celdasDelMapa(actor: Entidad, conocimiento: ConocimientoDelMapa, centro: PuntoDelMapa): CeldaDelMapa[][] {
	const esquina = esquinaDeLaVista(centro);
	return Array.from({ length: ALTO_DEL_MAPA }, (_fila, dy) => Array.from({ length: ANCHO_DEL_MAPA }, (_columna, dx) => (
		celdaDelMapa(actor, conocimiento, { cx: esquina.cx + dx, cy: esquina.cy + dy })
	)));
}

/**
 * La leyenda de lo que se ve (MAPI-2): el jugador, los biomas (o el subsuelo), las locaciones con el nombre de su tipo (no el de su variante), las de oídas,
 * las escaleras, las notas y los objetivos de los encargos, una vez cada uno, en ese orden.
 */
export function leyendaDelMapa(conocimiento: ConocimientoDelMapa, celdas: CeldaDelMapa[][]): EntradaDeLeyenda[] {
	const entradas: EntradaDeLeyenda[] = [{ simbolo: SIMBOLO_DEL_JUGADOR, color: COLOR_DEL_JUGADOR, texto: 'you' }];
	const vistos = new Set<string>([SIMBOLO_DEL_JUGADOR]);
	const biomas: EntradaDeLeyenda[] = [];
	const locaciones: EntradaDeLeyenda[] = [];
	const extras: EntradaDeLeyenda[] = [];
	const agregar = (lista: EntradaDeLeyenda[], entrada: EntradaDeLeyenda): void => {
		const clave = `${ entrada.simbolo }|${ entrada.texto }`;
		if (vistos.has(clave)) return;
		vistos.add(clave);
		lista.push(entrada);
	};
	celdas.flat().forEach((celda) => {
		const clave = claveDeChunk(celda);
		if (celda.simbolo === SIMBOLO_DE_SEGUIDOR && conocimiento.seguidores.has(clave)) {
			agregar(extras, { simbolo: SIMBOLO_DE_SEGUIDOR, color: COLOR_DE_SEGUIDOR, texto: 'companion waiting' });
			return;
		}
		// Por el chunk y no por el símbolo: la tundra también es un `*`, de otro color.
		if (conocimiento.encargos.has(clave) && celda.simbolo !== SIMBOLO_DEL_JUGADOR) {
			agregar(extras, { simbolo: SIMBOLO_DE_ENCARGO, color: COLOR_DE_ENCARGO, texto: 'Job target' });
			return;
		}
		const conocida = conocimiento.locaciones.get(clave);
		if (conocida && celda.simbolo !== SIMBOLO_DEL_JUGADOR) {
			const { nombre, mapa } = conocida.locacion.tipo;
			if (conocida.estado === 'rumor') {
				agregar(extras, { simbolo: SIMBOLO_DE_RUMOR, color: mapa.color, texto: 'heard of' });
			} else {
				agregar(locaciones, { simbolo: mapa.simbolo, color: mapa.color, texto: nombre });
			}
			return;
		}
		const escaleras = conocimiento.escaleras.get(clave);
		if (escaleras && celda.simbolo !== SIMBOLO_DEL_JUGADOR) {
			agregar(extras, { simbolo: celda.simbolo, color: COLOR_DE_ESCALERA, texto: escaleras.bajada ? 'way down' : 'way up' });
		} else if (celda.simbolo === SIMBOLO_DE_NOTA) {
			agregar(extras, { simbolo: SIMBOLO_DE_NOTA, color: COLOR_DE_NOTA, texto: 'note' });
		} else if (celda.simbolo === SIMBOLO_DEL_SUBSUELO) {
			agregar(biomas, { simbolo: SIMBOLO_DEL_SUBSUELO, color: COLOR_DEL_SUBSUELO, texto: 'underground' });
		} else if (celda.color && celda.simbolo !== SIMBOLO_DEL_JUGADOR) {
			agregar(biomas, { simbolo: celda.simbolo, color: celda.color, texto: biomaDelChunk(chunkDelPunto(conocimiento, celda)).nombre });
		}
	});
	return [...entradas, ...biomas, ...locaciones, ...extras];
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Dónde queda el chunk desde el actor: `You are here.` o `About 80 tiles to the northeast.` */
export function textoDeDondeQueda(actor: Entidad, chunk: ChunkPos): string {
	if (chunk.cx === actor.posicion.cx && chunk.cy === actor.posicion.cy) return 'You are here.';
	const mitad = Math.floor(TAMAÑO_CHUNK / 2);
	const desde = obtenerGlobal(actor.posicion);
	const hasta = obtenerGlobal({ ...chunk, tx: mitad, ty: mitad });
	const tiles = Math.max(Math.abs(hasta.x - desde.x), Math.abs(hasta.y - desde.y));
	return `About ${ tiles } tiles to the ${ nombreDeDireccion(desde, hasta) }.`;
}

/**
 * Por qué el jugador no puede viajar al chunk desde el mapa, o nada: la partida terminó, los motivos del viaje (MAPV-3) o
 * los de empezar la actividad (un enemigo a la vista).
 */
export function motivoParaViajarDesdeElMapa(actor: Entidad, chunk: ChunkPos): string | undefined {
	if (EventManager.partidaTerminada()) return PARTIDA_TERMINADA;
	const motivo = motivoParaViajar(actor, chunk);
	if (motivo) return motivo;
	return Actividades.motivoParaEmpezar(actor, 'viajar', { origen: destinoEnElChunk(actor, chunk) });
}

/**
 * La descripción del chunk (MAPI-3): el bioma (o `Underground`, o `Unexplored`; en el subsuelo profundo, con la profundidad), las escaleras que encontró, la locación conocida (con su descripción,
 * o `(heard of)`), los encargos que se cumplen ahí, el peligro (NVU-2 de `specs/archivo/57-niveles-del-mundo.md`, también de lo inexplorado), la nota, dónde queda y, si no se puede viajar, por qué. `motivo` es el de `motivoParaViajarDesdeElMapa`.
 */
export function describirChunk(actor: Entidad, conocimiento: ConocimientoDelMapa, punto: PuntoDelMapa, motivo?: string): string[] {
	const chunk = chunkDelPunto(conocimiento, punto);
	const clave = claveDeChunk(punto);
	const lineas: string[] = [];
	if (!conoceElTerreno(conocimiento, clave)) {
		lineas.push('Unexplored');
	} else if (conocimiento.cz === 1) {
		lineas.push('Underground');
	} else {
		lineas.push(mayuscula(biomaDelChunk(chunk).nombre) + (conocimiento.cz > 1 ? `, depth ${ conocimiento.cz }` : ''));
	}
	const { bajada, subida } = conocimiento.escaleras.get(clave) ?? {};
	if (bajada) lineas.push('You found a way down here.');
	if (subida) lineas.push('You found a way up here.');
	const conocida = conocimiento.locaciones.get(clave);
	if (conocida) {
		const { nombre, descripcion } = presentacionDe(conocida.locacion, actor);
		if (conocida.estado === 'rumor') {
			lineas.push(`${ mayuscula(nombre) } (heard of)`, 'Somebody told you about it.');
		} else {
			lineas.push(mayuscula(nombre), descripcion);
		}
	}
	lineas.push(...(conocimiento.seguidores.get(clave) ?? []));
	(conocimiento.encargos.get(clave) ?? []).forEach((encargo) => lineas.push(`Job: ${ encargo }`));
	lineas.push(textoDelPeligro(chunk));
	const nota = notaEn(actor, chunk);
	if (nota !== null) lineas.push(`Note: ${ nota }`);
	lineas.push(textoDeDondeQueda(actor, chunk));
	if (motivo && motivo !== YA_ESTA) lineas.push(motivo);
	return lineas;
}

/**
 * Viaja al chunk desde el mapa (MAPI-4): si se puede, cierra la ventana y empieza la actividad en el turno del jugador;
 * devuelve el motivo si no se puede (y no hace nada).
 */
export function viajarDesdeElMapa(chunk: ChunkPos): string | undefined {
	const { player, setVentana } = useStore.getState();
	const motivo = motivoParaViajarDesdeElMapa(player, chunk);
	if (motivo) return motivo;
	setVentana(null);
	EventManager.accionDelJugador((jugador) => {
		viajarA(jugador, chunk);
		// Como caminar: empezar no consume el turno; los pasos los da el `EventManager`.
		return false;
	});
	return undefined;
}

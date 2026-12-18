import { z } from '../../datos/esquemas/zod';
import Actor from '../../entidades/Actor';
import { ContadorDeInstancias } from '../../entidades/contadorDeInstancias';
import { Fuego, FuegosGuardados } from '../../entidades/fuego/Fuego';
import { RANURAS } from '../../entidades/ranuras';
import { ActorSerializado, deserializar, serializar } from '../../entidades/serializacion';
import { TAMAÑO_CHUNK } from '../../mapa/Chunk';
import { descubrirLaVariante, poblarMundo } from '../../mapa/locaciones/locaciones';
import Mapa from '../../mapa/Mapa';
import { ChunkPos } from '../../mapa/Posicion';
import { RegistroDeFauna } from '../../mapa/registroDeFauna';
import { RegionesConstruidas } from '../../mapa/regionesConstruidas';
import { ChunkSerializado, restaurarChunks, serializarChunks } from '../../mapa/serializacionMapa';
import { EventManager } from '../event-manager/eventManager';
import { calcularFOV } from '../FOV/FOV';
import RNG, { EstadoDelRNG } from '../RNG/RNG';
import { Tiempo } from '../tiempo/Tiempo';
import { MODOS_DE_PARTIDA, ModoDePartida, obtenerModo, usarModo } from './modo';
import { reiniciarEstadoDePartida } from './reiniciarPartida';

/**
 * Capturar y restaurar la partida en memoria (parte 1 de `specs/archivo/08-guardar-y-cargar.md`). Dónde se guarda el texto es
 * cosa de `almacen.ts`; cuándo, de `Partida.ts`.
 */

/** Cambia si lo guardado deja de ser compatible: lo guardado con otra versión no se carga (EST-7). */
export const VERSION_DEL_GUARDADO = 5;

/** La partida como datos planos (EST-1). */
export type PartidaGuardada = {
	version: number,
	modo: ModoDePartida,
	/** La semilla (de la que salen el terreno y el ruido) y el punto de la secuencia en que estaba. */
	rng: EstadoDelRNG,
	/** Los milisegundos de juego desde la fecha inicial. */
	transcurrido: number,
	/** El turno actual del `EventManager`: los dormidos se ponen al día hasta él al despertar. */
	turnoActual: number,
	/** El id de la próxima instancia: puede ser mayor que todos los guardados (un item que se juntó con otra pila). */
	siguienteId: number,
	/** `EventManager.obtenerActores()`: los activos en el orden de la cola y después los dormidos, por chunk. */
	actores: ActorSerializado[],
	/** Las diferencias de los chunks modificados con lo que genera la semilla. */
	chunks: ChunkSerializado[],
	/** Los fuegos que arden (sus features están en `chunks`) y el tiempo desde su último pulso, si hay alguno. */
	fuego?: FuegosGuardados,
	/** Los chunks de la superficie que ya tienen su fauna, si hay alguno (FAUM-4 de `specs/archivo/18-fauna-y-caza.md`). */
	fauna?: ChunkPos[],
	/**
	 * Las regiones cuya locación ya se construyó, si hay alguna (LOCG-5 de `specs/archivo/30-locaciones-procedurales.md`), y con qué variante (VAR-4
	 * de `specs/archivo/47-variantes-de-locaciones.md`): sin el campo, se construyó antes de que hubiera variantes.
	 */
	locaciones?: RegionesConstruidas.RegionConstruida[],
};

const entero = z.number().int();
const esquemaPosicion = z.object({
	cx: entero, cy: entero, cz: entero,
	tx: entero.min(0).max(TAMAÑO_CHUNK - 1), ty: entero.min(0).max(TAMAÑO_CHUNK - 1),
});
const esquemaItem = z.object({
	definicion: z.string(),
	/** Negativo en los que generó la semilla (ver `ChunkFactory`). */
	idInstancia: entero,
	cantidad: entero.positive().optional(),
	encendida: z.literal(true).optional(),
	restante: z.number().min(0).optional(),
	vence: z.number().optional(),
});
/** Solo lo que necesita la carga para ubicar al actor: el resto lo revisa `deserializar`. */
const esquemaActor = z.looseObject({
	definicion: z.string(),
	idInstancia: entero.positive(),
	posicion: esquemaPosicion,
	inventario: z.array(esquemaItem).optional(),
	equipo: z.partialRecord(z.enum(RANURAS), esquemaItem).optional(),
});
const esquemaTile = z.object({
	tx: entero.min(0).max(TAMAÑO_CHUNK - 1),
	ty: entero.min(0).max(TAMAÑO_CHUNK - 1),
	terreno: z.string().optional(),
	feature: z.string().nullable().optional(),
	items: z.array(esquemaItem).optional(),
});
const esquemaPartida = z.object({
	version: z.literal(VERSION_DEL_GUARDADO),
	modo: z.enum(MODOS_DE_PARTIDA),
	rng: z.object({ semilla: z.union([z.string(), z.number()]), estado: entero }),
	transcurrido: z.number().min(0),
	turnoActual: z.number().min(0),
	siguienteId: entero.positive(),
	actores: z.array(esquemaActor),
	chunks: z.array(z.object({ cx: entero, cy: entero, cz: entero, tiles: z.array(esquemaTile) })),
	fuego: z.object({
		acumulado: z.number().min(0),
		fuegos: z.array(z.object({ posicion: z.object({ x: entero, y: entero, z: entero }), restante: z.number() })),
	}).optional(),
	fauna: z.array(z.object({ cx: entero, cy: entero, cz: entero })).optional(),
	locaciones: z.array(z.object({ rx: entero, ry: entero, variante: z.string().nullable().optional() })).optional(),
});

/** La partida en curso como datos planos, listos para `JSON.stringify` (EST-1). */
export function capturarPartida(): PartidaGuardada {
	const fuego = Fuego.capturar();
	return {
		version: VERSION_DEL_GUARDADO,
		modo: obtenerModo(),
		rng: RNG.obtenerEstado(),
		transcurrido: Tiempo.obtenerTranscurrido(),
		turnoActual: EventManager.obtenerTurnoActual(),
		siguienteId: ContadorDeInstancias.obtenerSiguiente(),
		// Todos los actores con IA son instancias de `Actor` (los crea `crearEntidad` o `deserializar`).
		actores: EventManager.obtenerActores().map((actor) => serializar(actor as Actor)),
		chunks: serializarChunks(),
		...(fuego.fuegos.length ? { fuego } : {}),
		...(RegistroDeFauna.todos().length ? { fauna: RegistroDeFauna.todos() } : {}),
		...(RegionesConstruidas.todas().length ? { locaciones: RegionesConstruidas.todas() } : {}),
	};
}

/**
 * Valida los datos (EST-7) sin cambiar nada: devuelve la partida, o lanza un error que dice qué falla. Sirve para
 * saber si se puede cargar sin cargarla (el menú).
 */
export function validarPartida(datos: unknown): PartidaGuardada {
	if (typeof datos !== 'object' || datos === null || Array.isArray(datos)) {
		throw new Error('The saved game data is not in the expected format');
	}
	const { version } = datos as { version?: unknown };
	if (version !== VERSION_DEL_GUARDADO) {
		throw new Error(`The game was saved with another format version (${ String(version) }); this version of the game loads version ${ VERSION_DEL_GUARDADO }`);
	}
	const resultado = esquemaPartida.safeParse(datos);
	if (!resultado.success) {
		const problemas = resultado.error.issues.map((problema) => `${ problema.path.join('.') }: ${ problema.message }`);
		throw new Error(`The saved game is not in the expected format: ${ problemas.join('; ') }`);
	}
	return resultado.data as PartidaGuardada;
}

/**
 * Reemplaza la partida en curso por la guardada (EST-4) y devuelve el jugador, con su FOV calculado. Si los datos no
 * sirven (EST-7), lanza un error que dice qué falla y la partida queda reiniciada, vacía: nunca a medio cargar. No toca
 * la vista (ver `cargarPartida`).
 */
export function restaurarPartida(datos: unknown): Actor {
	try {
		const partida = validarPartida(datos);
		reiniciarEstadoDePartida();
		// La semilla primero: los chunks se generan con ella antes de aplicarles las diferencias.
		RNG.setSemilla(partida.rng.semilla);
		restaurarChunks(partida.chunks);
		// Después de los chunks: las features de los fuegos ya están en sus tiles.
		if (partida.fuego) Fuego.restaurar(partida.fuego);
		// Antes de cualquier revisión de la cercanía: los chunks que ya tenían fauna no se vuelven a poblar.
		partida.fauna?.forEach((chunk) => RegistroDeFauna.marcar(chunk));
		// Lo mismo con las locaciones: lo que construyeron está en los chunks.
		partida.locaciones?.forEach((region) => RegionesConstruidas.marcar(region, region.variante));
		const actores = partida.actores.map(ubicarActor);
		const jugador = actores.find((actor) => actor.flags.has('JUGADOR'));
		if (!jugador) {
			throw new Error('The saved game has no player');
		}
		EventManager.restaurar(actores, partida.turnoActual);
		EventManager.usarPoblador(poblarMundo);
		Tiempo.fijarTranscurrido(partida.transcurrido);
		// `deserializar` reservó los ids que reconstruyó; el guardado puede tener uno mayor.
		ContadorDeInstancias.fijarSiguiente(Math.max(partida.siguienteId, ContadorDeInstancias.obtenerSiguiente()));
		usarModo(partida.modo);
		calcularFOV(jugador);
		// El poblador no corre al cargar: un guardado de antes de las variantes, con el jugador ya adentro de la cueva.
		descubrirLaVariante(jugador);
		// Al final: nada de lo anterior puede mover la secuencia.
		RNG.restaurarEstado(partida.rng);
		return jugador;
	} catch (error) {
		reiniciarEstadoDePartida();
		throw error;
	}
}

/** Reconstruye al actor y lo pone en su tile (que le asigna la posición). */
function ubicarActor(datos: ActorSerializado): Actor {
	const actor = deserializar(datos);
	const tile = Mapa.obtenerTile(datos.posicion);
	if (tile.actor) {
		throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: su tile ya tiene al actor ${ (tile.actor as Actor).idInstancia }`);
	}
	tile.actor = actor;
	return actor;
}

import { z } from '../../datos/esquemas/zod';
import Actor from '../../entidades/Actor';
import { ContadorDeInstancias } from '../../entidades/contadorDeInstancias';
import { Fuego, FuegosGuardados } from '../../entidades/fuego/Fuego';
import { RANURAS } from '../../entidades/ranuras';
import Definiciones from '../../entidades/Definiciones';
import { ActorSerializado, deserializar, serializar } from '../../entidades/serializacion';
import { MemoriaDeTiles } from '../../entidades/vision/memoria';
import { TAMAÑO_CHUNK } from '../../mapa/Chunk';
import { descubrirLaVariante, poblarMundo } from '../../mapa/locaciones/locaciones';
import Mapa from '../../mapa/Mapa';
import { ChunkPos, PosicionLocal } from '../../mapa/Posicion';
import { ChunkPescado, RegistroDePesca } from '../../mapa/pesca/registroDePesca';
import { ChunkPoblado, RegistroDeFauna } from '../../mapa/registroDeFauna';
import { RegionesConstruidas } from '../../mapa/regionesConstruidas';
import { ChunkSerializado, restaurarChunks, serializarChunks } from '../../mapa/serializacionMapa';
import { EventManager } from '../event-manager/eventManager';
import { calcularFOV } from '../FOV/FOV';
import RNG, { EstadoDelRNG } from '../RNG/RNG';
import { Tiempo } from '../tiempo/Tiempo';
import { MODOS_DE_PARTIDA, ModoDePartida, obtenerModo, usarModo } from './modo';
import { reiniciarEstadoDePartida } from './reiniciarPartida';
import { pasarLaHoraEnLasAldeas } from '../../mapa/locaciones/llegadas';
import { resumirMemoria } from '../../entidades/mapaDelMundo/conocimiento';

/**
 * Capturar y restaurar la partida en memoria (parte 1 de `specs/archivo/08-guardar-y-cargar.md`). Dónde se guarda el texto es
 * cosa de `almacen.ts`; cuándo, de `Partida.ts`.
 */

/**
 * Cambia si lo guardado deja de ser compatible: lo guardado con otra versión no se carga (EST-7), salvo las que se
 * convierten (`migrarDe5`, `migrarDe6`).
 */
export const VERSION_DEL_GUARDADO = 7;

/**
 * Lo más que puede pesar el guardado comprimido (`partida.json.gz`) de una partida larga, con 2 000 chunks explorados (PLP-2 de
 * `specs/archivo/52-partidas-largas.md`): lo verifica `tests/rendimiento/partidaLarga.test.ts`.
 */
export const TAMAÑO_MAXIMO_DEL_GUARDADO = 5 * 1024 * 1024;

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
	/** Las diferencias de los chunks modificados con lo que genera la semilla: los descargados y los cargados (PLD-5). */
	chunks: ChunkSerializado[],
	/** Los fuegos que arden (sus features están en `chunks`) y el tiempo desde su último pulso, si hay alguno. */
	fuego?: FuegosGuardados,
	/**
	 * Los chunks de la superficie que ya tienen su fauna, si hay alguno (FAUM-4 de `specs/archivo/18-fauna-y-caza.md`), con la fecha de su
	 * última cría (RNF-2 de `specs/archivo/53-renovacion-del-mundo.md`).
	 */
	fauna?: ChunkPoblado[],
	/** Los chunks donde se pescó y que todavía no se recuperaron, si hay alguno (PEZ-3 de `specs/archivo/67-pesca-y-botes.md`). */
	pesca?: ChunkPescado[],
	/**
	 * Las regiones cuya locación ya se construyó, si hay alguna (LOCG-5 de `specs/archivo/30-locaciones-procedurales.md`), y con qué variante (VAR-4
	 * de `specs/archivo/47-variantes-de-locaciones.md`): sin el campo, se construyó antes de que hubiera variantes. Y con qué nivel (NVM-2 de
	 * `specs/archivo/57-niveles-del-mundo.md`).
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
	podredumbre: z.number().min(0).optional(),
	revisadoEn: z.number().optional(),
	porDescongelar: z.number().positive().optional(),
	compradoEn: z.number().optional(),
	durabilidad: entero.min(0).optional(),
	// Un cadáver del que se va a levantar una criatura (CRR-4 de `specs/archivo/61-criaturas.md`).
	seLevantaEn: z.number().optional(),
	quienSeLevanta: z.string().optional(),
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
	cambioEn: z.number().optional(),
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
	fauna: z.array(z.object({ cx: entero, cy: entero, cz: entero, pobladoEn: z.number().optional(), criaEn: z.number().optional() })).optional(),
	pesca: z.array(z.object({ cx: entero, cy: entero, cz: entero, quedan: entero.min(0), desde: z.number() })).optional(),
	locaciones: z.array(z.object({ rx: entero, ry: entero, cz: entero.optional(), variante: z.string().nullable().optional(), nivel: entero.optional() })).optional(),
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
		...(RegistroDePesca.todos().length ? { pesca: RegistroDePesca.todos() } : {}),
		...(RegionesConstruidas.todas().length ? { locaciones: RegionesConstruidas.todas() } : {}),
	};
}

/**
 * Convierte una partida de la versión 5 (antes de `specs/archivo/52-partidas-largas.md`) a la 6: la memoria del FOV de cada actor pasa
 * de una lista de tiles a una por chunk, vista en el momento en que se guardó. Lo demás no cambió. No modifica los datos
 * recibidos. Lo que no tiene la forma de la versión 5 lo deja como está: lo rechaza la validación.
 */
export function migrarDe5(datos: Record<string, unknown>): Record<string, unknown> {
	const { actores, transcurrido } = datos;
	if (!Array.isArray(actores)) return { ...datos, version: 6 };
	const momento = typeof transcurrido === 'number' ? transcurrido : 0;
	return {
		...datos,
		version: 6,
		actores: actores.map((actor: Record<string, unknown>) => {
			if (!Array.isArray(actor?.memoria)) return actor;
			const memoria = new MemoriaDeTiles();
			for (const recordado of actor.memoria as unknown[]) {
				if (!Array.isArray(recordado) || typeof recordado[1] !== 'string' || !esPosicion(recordado[0])) continue;
				memoria.set(recordado[0], recordado[1], momento);
			}
			return { ...actor, memoria: memoria.serializar() };
		}),
	};
}

/**
 * Convierte una partida de la versión 6 (antes de `specs/archivo/55-agricultura-y-conservacion.md`) a la 7: los items perecederos guardaban
 * cuándo se pudrían (`vence`) y pasan a guardar cuánto se pudrieron, contado hasta el momento en que se guardó (PUD-5): cargan con la
 * misma frescura. No modifica los datos recibidos, y lo que no tiene la forma esperada lo deja como está: lo rechaza la validación.
 */
export function migrarDe6(datos: Record<string, unknown>): Record<string, unknown> {
	const { actores, chunks, transcurrido } = datos;
	const momento = typeof transcurrido === 'number' ? transcurrido : 0;
	const deItems = (items: unknown): unknown => (Array.isArray(items) ? items.map((item) => sinVence(item, momento)) : items);
	const deActor = (actor: unknown): unknown => {
		if (!esObjeto(actor)) return actor;
		const { inventario, equipo, montando } = actor;
		return {
			...actor,
			...(inventario ? { inventario: deItems(inventario) } : {}),
			...(esObjeto(equipo) ? { equipo: Object.fromEntries(Object.entries(equipo).map(([ranura, item]) => [ranura, sinVence(item, momento)])) } : {}),
			...(montando ? { montando: deActor(montando) } : {}),
		};
	};
	const deTile = (tile: unknown): unknown => (esObjeto(tile) && tile.items ? { ...tile, items: deItems(tile.items) } : tile);
	const deChunk = (chunk: unknown): unknown => (
		esObjeto(chunk) && Array.isArray(chunk.tiles) ? { ...chunk, tiles: chunk.tiles.map(deTile) } : chunk
	);
	return {
		...datos,
		version: 7,
		...(Array.isArray(actores) ? { actores: actores.map(deActor) } : {}),
		...(Array.isArray(chunks) ? { chunks: chunks.map(deChunk) } : {}),
	};
}

/** El item guardado sin `vence`, con su podredumbre al momento de guardar. */
function sinVence(item: unknown, momento: number): unknown {
	if (!esObjeto(item) || typeof item.vence !== 'number') return item;
	const { vence, ...resto } = item;
	const perecedero = typeof item.definicion === 'string' && Definiciones.existe(item.definicion) ? Definiciones.obtener(item.definicion).perecedero : undefined;
	if (perecedero === undefined) return resto;
	return { ...resto, podredumbre: Math.max(0, perecedero - ((vence - momento) / 1000)), revisadoEn: momento };
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
	return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esPosicion(valor: unknown): valor is PosicionLocal {
	return esquemaPosicion.safeParse(valor).success;
}

/**
 * Valida los datos (EST-7) sin cambiar nada: devuelve la partida, o lanza un error que dice qué falla. Una partida de una
 * versión que se convierte (`migrarDe5`, `migrarDe6`) la devuelve convertida. Sirve para saber si se puede cargar sin cargarla (el menú).
 */
export function validarPartida(datos: unknown): PartidaGuardada {
	if (typeof datos !== 'object' || datos === null || Array.isArray(datos)) {
		throw new Error('The saved game data is not in the expected format');
	}
	if ((datos as { version?: unknown }).version === 5) {
		datos = migrarDe5(datos as Record<string, unknown>);
	}
	if ((datos as { version?: unknown }).version === 6) {
		datos = migrarDe6(datos as Record<string, unknown>);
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
		// Y el reloj: lo que se pudre y lo que crece se cuenta hasta ahora al generar los chunks.
		Tiempo.fijarTranscurrido(partida.transcurrido);
		restaurarChunks(partida.chunks);
		// Después de los chunks: las features de los fuegos ya están en sus tiles.
		if (partida.fuego) Fuego.restaurar(partida.fuego);
		// Antes de cargar ningún chunk: al cargarlo se revisan sus nasas, que sacan peces.
		partida.pesca?.forEach((chunk) => RegistroDePesca.fijar(chunk, chunk.quedan, chunk.desde));
		// Antes de cualquier revisión de la cercanía: los chunks que ya tenían fauna no se vuelven a poblar.
		partida.fauna?.forEach((chunk) => RegistroDeFauna.marcar(chunk, chunk.pobladoEn, chunk.criaEn));
		// Lo mismo con las locaciones: lo que construyeron está en los chunks.
		partida.locaciones?.forEach((region) => RegionesConstruidas.marcar(region, region.variante, region.nivel));
		const cerca = chunkDelJugador(partida.actores);
		const actores = partida.actores.map((datosActor) => ubicarActor(datosActor, cerca));
		const jugador = actores.find((actor) => actor.flags.has('JUGADOR'));
		if (!jugador) {
			throw new Error('The saved game has no player');
		}
		EventManager.restaurar(actores, partida.turnoActual);
		EventManager.usarAlPasarLaHora(pasarLaHoraEnLasAldeas);
		EventManager.usarPoblador(poblarMundo);
		EventManager.usarAlCambiarDeZona(resumirMemoria);
		// `deserializar` reservó los ids que reconstruyó; el guardado puede tener uno mayor.
		ContadorDeInstancias.fijarSiguiente(Math.max(partida.siguienteId, ContadorDeInstancias.obtenerSiguiente()));
		usarModo(partida.modo);
		// Sin recordar: la memoria está guardada, y recordar ahora cambiaría cuándo se vio cada chunk.
		calcularFOV(jugador, { recordar: false });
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

/** El chunk del jugador guardado, o `null` si no hay. */
function chunkDelJugador(actores: ActorSerializado[]): ChunkPos | null {
	const jugador = actores.find((datos) => Definiciones.existe(datos.definicion) && Definiciones.obtener(datos.definicion).flags.has('JUGADOR'));
	return jugador?.posicion ? { cx: jugador.posicion.cx, cy: jugador.posicion.cy, cz: jugador.posicion.cz } : null;
}

/**
 * Reconstruye al actor y lo pone en su tile (que le asigna la posición). Los que están a `Mapa.RADIO_DE_CARGA` chunks del
 * jugador o menos, en su nivel (los activos y los que pueden despertar), cargan su chunk; los demás quedan anotados para
 * cuando se genere (PLD-5 de `specs/archivo/52-partidas-largas.md`): cargar no genera los chunks de todos los dormidos.
 */
function ubicarActor(datos: ActorSerializado, cerca: ChunkPos | null): Actor {
	const actor = deserializar(datos);
	const { posicion } = datos;
	const enRadio = !cerca || (posicion.cz === cerca.cz
		&& Math.max(Math.abs(posicion.cx - cerca.cx), Math.abs(posicion.cy - cerca.cy)) <= Mapa.RADIO_DE_CARGA);
	try {
		if (enRadio) {
			const tile = Mapa.obtenerTile(posicion);
			if (tile.actor) throw new Error(`su tile ya tiene al actor ${ (tile.actor as Actor).idInstancia }`);
			tile.actor = actor;
		} else {
			Mapa.ubicarSinCargar(actor, posicion);
		}
	} catch (error) {
		throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: ${ (error as Error).message }`);
	}
	return actor;
}

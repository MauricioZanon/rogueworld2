import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { estadoDeParte, partesDe } from '../../src/entidades/cuerpo';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { SOSPECHA_MAXIMA } from '../../src/entidades/sigilo';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import BotAI, { Politica } from './BotAI';
import { jugadorDePerfil, Perfil } from './perfiles';

/**
 * La arena (HBA de `specs/archivo/48-herramientas-de-balance.md`): una sala de prueba bajo tierra, con turnos de verdad (el `EventManager`,
 * la IA de los enemigos y las acciones de siempre) y el jugador jugado por un bot (`BotAI`). No dibuja ni toca el store: lo que pasa sale
 * del resultado.
 */

/** Los turnos del jugador después de los cuales una pelea es un empate. */
export const MAX_TURNOS_DE_ARENA = 2000;
/** Los turnos seguidos sin rivales a la vista ni nada que explorar después de los cuales la pelea es un empate (ver `BotAI`). */
export const TURNOS_SIN_NADA_QUE_HACER = 50;
/** Las veces que el prudente se retira de una pelea como mucho: después, la da por perdida (un empate). */
export const MAX_RETIRADAS = 10;

export type Punto = { x: number, y: number };
/** Un enemigo: su id (va en el lado de los enemigos) o su id y dónde, en las coordenadas de la sala. */
export type EnemigoDeArena = IdEntidad | { id: IdEntidad, x: number, y: number };

export type OpcionesDeArena = {
	/** El tamaño del piso, sin las paredes (por defecto 15 × 15). */
	ancho?: number,
	alto?: number,
	enemigos?: readonly EnemigoDeArena[],
	/** Un nivel del mundo (su perfil, `perfiles.json`), un perfil o una función que crea al jugador. Por defecto, el perfil de nivel 1. */
	jugador?: number | Perfil | (() => Actor),
	/** Dónde empieza el jugador; por defecto, en el medio del lado oeste. */
	posicionDelJugador?: Punto,
	politica?: Politica,
	/**
	 * Los tiles de la pared que quedan abiertos (con `x` en -1 o `ancho`, o `y` en -1 o `alto`), cada uno con un pasillo recto de
	 * `LARGO_DEL_PASILLO_DE_SALIDA` tiles hacia afuera: por ahí se sale de la sala.
	 */
	salidas?: readonly Punto[],
	/** Una pared que cruza la sala de norte a sur en esa `x`, con un paso de un tile en esa `y`: desde ahí se puede pelear de a uno. */
	tabique?: { x: number, paso: number },
	/** La luz natural de la sala, de 0 a 1 (por defecto 1: se ve todo). */
	luz?: number,
	/** Si los enemigos ya descubrieron al jugador (por defecto, sí: es una pelea, no una prueba del sigilo). */
	alerta?: boolean,
	/** Cuántos turnos del jugador dura como mucho (por defecto `MAX_TURNOS_DE_ARENA`). */
	maxTurnos?: number,
};

/**
 * Una pelea armada, en la arena o en un escenario: el jugador (con su bot), los enemigos, la zona de la pelea (quien sale de ella está
 * fuera de la pelea: un enemigo que huyó, el jugador que escapó) y el límite de turnos.
 */
export type Pelea = {
	jugador: Actor,
	enemigos: readonly Actor[],
	bot: BotAI,
	dentro: (entidad: Entidad) => boolean,
	maxTurnos: number,
	/**
	 * En un escenario, cómo se retira el jugador (BES-2 de `specs/archivo/64-balance-del-combate.md`): si ya está afuera, y lo que pasa mientras
	 * descansa, hasta que vuelve a la entrada.
	 */
	retirada?: { afuera: () => boolean, descansar: () => void },
};

export type Arena = Pelea & {
	ancho: number,
	alto: number,
	/** El tile en esas coordenadas de la sala: el piso va de (0, 0) a (ancho − 1, alto − 1); las paredes, alrededor. */
	tile: (x: number, y: number) => Tile,
	posicion: (x: number, y: number) => PosicionLocal,
	/** Le pone ese terreno al tile de la sala (también fuera de ella: un pasillo detrás de una salida). */
	terreno: (x: number, y: number, id: IdEntidad) => Tile,
};

/** El largo del pasillo que sale de cada salida de la sala. */
export const LARGO_DEL_PASILLO_DE_SALIDA = 6;

/** Dónde está el tile (0, 0) de la sala: bajo tierra, lejos del borde del chunk. */
const ORIGEN = { x: 2, y: 2, z: 1 };

/** Le pone al jugador el bot en todos sus estados: el `EventManager` lo hace actuar en lugar del `PlayerAI`. */
export function ponerBot(jugador: Entidad, bot: BotAI): void {
	const { estados } = jugador.aiComp;
	estados.idle = bot;
	estados.combat = bot;
	estados.searching = bot;
	estados.flee = bot;
}

/** El jugador de las opciones: su perfil, uno armado o el que crea la función. */
export function crearJugador(jugador: OpcionesDeArena['jugador'] = 1): Actor {
	return typeof jugador === 'function' ? jugador() : jugadorDePerfil(jugador);
}

/** Los enemigos ya descubrieron al jugador (`SOSPECHA_MAXIMA`): no hay golpes a traición. Ninguno está al acecho, oculto. */
export function alertar(enemigos: readonly Entidad[]): void {
	enemigos.forEach((enemigo) => {
		if (!enemigo.aiComp) return;
		enemigo.aiComp.sospecha = SOSPECHA_MAXIMA;
		enemigo.aiComp.oculto = false;
	});
}

/**
 * Arma la arena (HBA-1): reinicia la partida (el `Mapa`, el `EventManager`, el reloj y los ids), levanta una sala de piso con paredes y
 * pone al jugador en el lado oeste y a los enemigos en el este (o donde se diga), todos en la cola de turnos, el jugador primero. No
 * fija la semilla: lo hace quien la llama (`simular`).
 */
export function crearArena(opciones: OpcionesDeArena = {}): Arena {
	const { ancho = 15, alto = 15, enemigos = [], politica = 'temerario', salidas = [], tabique, luz = 1, alerta = true } = opciones;
	reiniciarEstadoDePartida();
	usarLuzNatural(() => luz);
	const posicion = (x: number, y: number): PosicionLocal => obtenerLocal({ x: ORIGEN.x + x, y: ORIGEN.y + y, z: ORIGEN.z });
	const tile = (x: number, y: number): Tile => Mapa.obtenerTile(posicion(x, y));
	const terreno = (x: number, y: number, id: IdEntidad): Tile => {
		const elegido = tile(x, y);
		elegido.terreno = EntidadFactory.obtenerDefinicion(id);
		elegido.feature = null;
		return elegido;
	};
	for (let x = -1; x <= ancho; x++) {
		for (let y = -1; y <= alto; y++) {
			const borde = x === -1 || y === -1 || x === ancho || y === alto;
			const abierto = salidas.some((salida) => salida.x === x && salida.y === y);
			const pared = (borde && !abierto) || (tabique?.x === x && tabique.paso !== y);
			terreno(x, y, pared ? 'dirt_wall' : 'dirt_floor');
			[...tile(x, y).items].forEach((item) => tile(x, y).quitarItem(item));
		}
	}
	// Detrás de cada salida, un pasillo recto hacia afuera: por ahí se va quien huye.
	salidas.forEach(({ x, y }) => {
		const dx = haciaAfuera(x, ancho);
		const dy = haciaAfuera(y, alto);
		for (let paso = 1; paso <= LARGO_DEL_PASILLO_DE_SALIDA; paso++) {
			terreno(x + (dx * paso), y + (dy * paso), 'dirt_floor');
			if (dx) [-1, 1].forEach((lado) => terreno(x + (dx * paso), y + lado, 'dirt_wall'));
			if (dy) [-1, 1].forEach((lado) => terreno(x + lado, y + (dy * paso), 'dirt_wall'));
		}
	});
	const jugador = crearJugador(opciones.jugador);
	const inicio = opciones.posicionDelJugador ?? { x: 1, y: Math.floor(alto / 2) };
	tile(inicio.x, inicio.y).actor = jugador;
	const creados = enemigos.map((enemigo, indice) => {
		const { id, x, y } = typeof enemigo === 'string' ? { id: enemigo, ...ladoDeLosEnemigos(indice, ancho, alto) } : enemigo;
		const libre = Mapa.buscarTileLibreCercano(posicion(x, y), Math.max(ancho, alto), (candidato) => dentroDeLaSala(candidato.posicion));
		if (!libre) throw new Error(`No hay lugar en la arena para ${ id }`);
		const actor = EntidadFactory.crearEntidad(id);
		libre.actor = actor;
		return actor;
	});
	if (alerta) alertar(creados);
	function dentroDeLaSala(posicionDelTile: PosicionLocal): boolean {
		const { x, y, z } = obtenerGlobal(posicionDelTile);
		return z === ORIGEN.z && x >= ORIGEN.x && y >= ORIGEN.y && x < ORIGEN.x + ancho && y < ORIGEN.y + alto;
	}
	// La salida es el final del pasillo de la primera.
	const [salida] = salidas;
	const bot = new BotAI(politica, {
		rivales: () => creados,
		...(salida ? { salida: posicion(salida.x + haciaAfuera(salida.x, ancho), salida.y + haciaAfuera(salida.y, alto)) } : {}),
	});
	ponerBot(jugador, bot);
	calcularFOV(jugador);
	return {
		jugador,
		enemigos: creados,
		bot,
		dentro: (entidad) => !!entidad.posicion && dentroDeLaSala(entidad.posicion),
		maxTurnos: opciones.maxTurnos ?? MAX_TURNOS_DE_ARENA,
		ancho,
		alto,
		tile,
		posicion,
		terreno,
	};
}

/** Para qué lado sale de la sala una salida en esa coordenada: −1 antes del piso, 1 después, 0 en el medio. */
function haciaAfuera(coordenada: number, largo: number): number {
	if (coordenada < 0) return -1;
	return coordenada >= largo ? 1 : 0;
}

/** Los enemigos sin posición, en el lado este: el primero en el medio y los demás, alternando arriba y abajo. */
function ladoDeLosEnemigos(indice: number, ancho: number, alto: number): Punto {
	const desplazamiento = Math.ceil(indice / 2) * (indice % 2 === 0 ? 1 : -1) * 2;
	return { x: ancho - 2, y: Math.min(alto - 1, Math.max(0, Math.floor(alto / 2) + desplazamiento)) };
}

/** Cómo terminó una pelea (HBA-2). */
export type ResultadoDePelea = {
	gano: boolean,
	murio: boolean,
	empate: boolean,
	/** El jugador salió de la zona de la pelea con vida (solo si la zona tiene salida). */
	escapo: boolean,
	/** La vida que le falta al terminar, como fracción de la máxima: 0 ileso, 1 muerto. */
	vidaPerdida: number,
	/** Los turnos del jugador. */
	turnos: number,
	/** Los milisegundos de juego que duró. */
	tiempo: number,
	/** Lo que usó el jugador: cuántas veces cada item. */
	consumibles: Record<string, number>,
	/** Los golpes que acertaron al jugador. */
	golpesRecibidos: number,
	/** Cuántas veces se retiró a descansar, en un escenario. */
	retiradas: number,
	/** Las partes del cuerpo del jugador que terminaron malheridas o peor. */
	partesDañadas: string[],
};

export type OpcionesDePelea = {
	/** El límite de turnos del jugador, si no es el de la pelea. */
	maxTurnos?: number,
};

function estaVivo(actor: Entidad): boolean {
	return actor.aiComp?.estaActivo !== false;
}

/**
 * Hace avanzar el `EventManager` hasta que muere el jugador, quedan fuera de la pelea (muertos o fuera de la zona) todos los enemigos, el
 * jugador escapa o pasan los turnos del límite o `TURNOS_SIN_NADA_QUE_HACER` turnos sin que el bot tenga a quién buscar o `MAX_RETIRADAS` retiradas (empate). En el turno del jugador actúa su bot (`accionDelJugador`); si no hace nada que
 * consuma el turno, espera. Los golpes y lo que usa los cuenta escuchando el bus de eventos.
 */
export function pelear(pelea: Pelea, opciones: OpcionesDePelea = {}): ResultadoDePelea {
	const { jugador, enemigos, bot, dentro } = pelea;
	const maxTurnos = opciones.maxTurnos ?? pelea.maxTurnos;
	const consumibles: Record<string, number> = {};
	let golpesRecibidos = 0;
	const desuscribir = [
		Eventos.suscribir('ataque', ({ objetivo, acerto }) => {
			if (objetivo === jugador && acerto) golpesRecibidos++;
		}),
		Eventos.suscribir('usar', ({ actor, item }) => {
			if (actor === jugador) consumibles[item.idDefinicion] = (consumibles[item.idDefinicion] ?? 0) + 1;
		}),
	];
	const inicio = Tiempo.obtenerTranscurrido();
	const murio = (): boolean => !estaVivo(jugador) || EventManager.partidaTerminada();
	const ganó = (): boolean => enemigos.every((enemigo) => !estaVivo(enemigo) || !dentro(enemigo));
	const escapó = (): boolean => !murio() && !dentro(jugador);
	let turnos = 0;
	let retiradas = 0;
	const terminó = (): boolean => murio() || ganó() || escapó() || bot.turnosSinNadaQueHacer >= TURNOS_SIN_NADA_QUE_HACER || retiradas > MAX_RETIRADAS;
	try {
		while (!terminó() && turnos < maxTurnos) {
			EventManager.avanzar();
			if (terminó()) break;
			// Le toca al jugador: `avanzar` corta antes de su turno si no tiene camino ni actividad.
			if (!EventManager.esTurnoDelJugador()) throw new Error('La arena esperaba el turno del jugador');
			turnos++;
			const estado = jugador.aiComp.estados[jugador.aiComp.estadoActual];
			if (!EventManager.accionDelJugador((actor) => estado.actuar(actor))) {
				EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
			}
			if (bot.retirandose && !murio() && pelea.retirada?.afuera()) {
				retiradas++;
				pelea.retirada.descansar();
				bot.volver();
			}
		}
	} finally {
		desuscribir.forEach((quitar) => quitar());
	}
	const muerto = murio();
	const maxima = Stats.valor(jugador, 'saludMaxima');
	const vida = muerto ? 0 : Math.max(0, jugador.statsComp.salud.actual);
	const gano = !muerto && ganó();
	const escapo = !muerto && !gano && escapó();
	return {
		gano,
		murio: muerto,
		empate: !muerto && !gano && !escapo,
		escapo,
		vidaPerdida: Math.min(1, Math.max(0, (maxima - vida) / maxima)),
		turnos,
		tiempo: Tiempo.obtenerTranscurrido() - inicio,
		consumibles,
		golpesRecibidos,
		retiradas,
		partesDañadas: partesDe(jugador).filter(({ id }) => ['malherida', 'inutilizada'].includes(estadoDeParte(jugador, id))).map(({ id }) => id),
	};
}

/** Un valor de muchas peleas: el promedio y la mediana. */
export type Medida = { promedio: number, mediana: number };

/** Lo que dan muchas peleas (HBA-4): las fracciones de cada final, las medidas y lo que se usó por pelea, en promedio. */
export type ResumenDeSimulacion = {
	peleas: number,
	victorias: number,
	muertes: number,
	empates: number,
	escapes: number,
	vidaPerdida: Medida,
	turnos: Medida,
	tiempo: Medida,
	golpesRecibidos: Medida,
	/** Las partes que terminaron malheridas o peor. */
	partesMalheridas: Medida,
	retiradas: Medida,
	/** Cuántas veces se usó cada item por pelea, en promedio. */
	consumibles: Record<string, number>,
	resultados: ResultadoDePelea[],
};

function medir(valores: number[]): Medida {
	if (!valores.length) return { promedio: 0, mediana: 0 };
	const ordenados = [...valores].sort((a, b) => a - b);
	const medio = Math.floor(ordenados.length / 2);
	return {
		promedio: valores.reduce((total, valor) => total + valor, 0) / valores.length,
		mediana: ordenados.length % 2 ? ordenados[medio] : (ordenados[medio - 1] + ordenados[medio]) / 2,
	};
}

/** La semilla de la pelea `n` de una simulación: cada pelea se puede reproducir suelta. */
export function semillaDePelea(semilla: string, n: number): string {
	return `${ semilla }:${ n }`;
}

/**
 * Repite la pelea `veces` veces (HBA-4): antes de armar la pelea `n` fija la semilla `semilla:n`, así que el resultado de cada una se
 * reproduce suelto con `RNG.setSemilla(semillaDePelea(semilla, n))`.
 */
export function simular(armar: (n: number) => Pelea, veces: number, semilla: string, opciones: OpcionesDePelea = {}): ResumenDeSimulacion {
	const resultados: ResultadoDePelea[] = [];
	for (let n = 0; n < veces; n++) {
		RNG.setSemilla(semillaDePelea(semilla, n));
		resultados.push(pelear(armar(n), opciones));
	}
	const fraccion = (cumple: (resultado: ResultadoDePelea) => boolean): number => (
		veces ? resultados.filter(cumple).length / veces : 0
	);
	const consumibles: Record<string, number> = {};
	resultados.forEach((resultado) => Object.entries(resultado.consumibles).forEach(([id, cantidad]) => {
		consumibles[id] = (consumibles[id] ?? 0) + (cantidad / veces);
	}));
	return {
		peleas: veces,
		victorias: fraccion(({ gano }) => gano),
		muertes: fraccion(({ murio }) => murio),
		empates: fraccion(({ empate }) => empate),
		escapes: fraccion(({ escapo }) => escapo),
		vidaPerdida: medir(resultados.map(({ vidaPerdida }) => vidaPerdida)),
		turnos: medir(resultados.map(({ turnos }) => turnos)),
		tiempo: medir(resultados.map(({ tiempo }) => tiempo)),
		golpesRecibidos: medir(resultados.map(({ golpesRecibidos }) => golpesRecibidos)),
		partesMalheridas: medir(resultados.map(({ partesDañadas }) => partesDañadas.length)),
		retiradas: medir(resultados.map(({ retiradas }) => retiradas)),
		consumibles,
		resultados,
	};
}

import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { curarDelTodo } from '../../src/entidades/debug/jugador';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { sonEnemigos } from '../../src/entidades/Facciones';
import { agregarAlInventario } from '../../src/entidades/inventario';
import FortalezaGoblinFactory from '../../src/mapa/fortaleza/FortalezaGoblinFactory';
import FortinFactory from '../../src/mapa/fortin/FortinFactory';
import { aplicarContenido } from '../../src/mapa/locaciones/aplicarContenido';
import { FABRICAS } from '../../src/mapa/locaciones/fabricas';
import { Plano } from '../../src/mapa/locaciones/plano';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';
import Mapa from '../../src/mapa/Mapa';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { distanciaEntre, obtenerGlobal, PosicionLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import TumuloFactory from '../../src/mapa/tumulo/TumuloFactory';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { crearJugador, OpcionesDeArena, Pelea, ponerBot } from './arena';
import BotAI, { PARA_ARROJAR } from './BotAI';

/**
 * Los escenarios (HBE de `specs/archivo/48-herramientas-de-balance.md`): peleas en un lugar con forma, una locación construida por su fábrica
 * (`FABRICAS`) con el nivel que se pida, en un mundo de prueba (sin el resto del mundo: ni otras locaciones ni fauna). El jugador empieza
 * en la entrada y gana al matar o hacer huir a todos sus enemigos: salir del radio de la locación en la superficie o, bajo tierra, de sus
 * pisos (subir la escalera). El jugador no escapa: el escenario termina como la pelea.
 */

/** Los turnos del jugador después de los cuales un escenario es un empate (HBE-3). */
export const MAX_TURNOS_DE_ESCENARIO = 20000;

export const ESCENARIOS = ['campamento', 'cueva', 'cripta', 'manada', 'capitan', 'fortin', 'fortaleza', 'tumulo'] as const;
export type IdEscenario = typeof ESCENARIOS[number];

/** Los nombres para el reporte. */
export const NOMBRES_DE_ESCENARIOS: Record<IdEscenario, string> = {
	campamento: 'bandit camp',
	cueva: 'goblin cave',
	cripta: 'graveyard crypt',
	manada: 'wolf pack at night',
	capitan: 'bandit captain\'s camp',
	fortin: 'deserter fort',
	fortaleza: 'goblin warchief\'s hall',
	tumulo: 'royal barrow',
};

export type OpcionesDeEscenario = Pick<OpcionesDeArena, 'jugador' | 'politica' | 'maxTurnos'>;

export type Escenario = Pelea & {
	id: IdEscenario,
	nivel: number,
	/** El centro de la locación: en la superficie, el radio de la zona de la pelea se mide desde ahí. */
	centro: PosicionLocal,
};

/** Dónde se construye: el medio del chunk 0, 0 de la superficie. */
const CENTRO: PosicionLocal = Object.freeze({ cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 });

/** La manada: el radio del claro, a cuántos tiles al norte del jugador están y cuántos lobos hay en el nivel 1 (uno más por nivel). */
const RADIO_DE_LA_PRADERA = 15;
const DISTANCIA_DE_LA_MANADA = 9;
const LOBOS_EN_EL_NIVEL_1 = 3;
/** La manada ataca de noche: a las 22 h (la partida empieza a las 12 h). */
const HORAS_HASTA_LA_NOCHE = 10;

/** El primer nivel del mundo de cada jefe: con un nivel más bajo, el escenario se arma con ese (el jugador sigue siendo el de su nivel). */
const NIVEL_DEL_CAPITAN = 4;
const NIVEL_DEL_FORTIN = 3;
const NIVEL_DE_LA_FORTALEZA = 5;
const NIVEL_DEL_TUMULO = 6;

/**
 * El límite de los de un jefe en su locación: se resuelven en menos de 300 turnos. El prudente a veces va y viene delante de un enemigo que no
 * lo alcanza, y cada turno en un lugar grande cuesta: sin este límite, esa pelea lleva minutos.
 */
const MAX_TURNOS_CONTRA_UN_JEFE = 2000;
/** Hasta cuántos tiles más allá de la locación se retira el prudente, y a cuántos no puede tener a nadie para darse por a salvo. */
const DISTANCIA_DE_RETIRADA = 12;
const DISTANCIA_SIN_PERSEGUIDORES = 4;
/** Hasta dónde llega, en tiles desde el centro, lo que se construye bajo tierra. */
const ALCANCE_BAJO_TIERRA = 30;

/**
 * Lo que arma cada escenario: dónde empieza el jugador y la zona de la pelea, el radio de la locación en la superficie o, bajo tierra,
 * sus pisos (los de la estructura: quien sube la escalera, se fue).
 */
type Armado = { entrada: PosicionLocal, radio: number, pisos?: ReadonlySet<Tile>, maxTurnos?: number };

const ARMAR: Record<IdEscenario, (nivel: number) => Armado> = {
	campamento: (nivel) => {
		FABRICAS.campamento({ centro: { ...CENTRO }, nivel });
		// Al sur del portón, afuera de la empalizada.
		return { entrada: new Plano(CENTRO).posicion(0, 10), radio: RegistroDeLocaciones.obtener('bandit_camp').radio };
	},
	cueva: (nivel) => locacionSubterranea('cave', 'goblin_cave', nivel),
	cripta: (nivel) => locacionSubterranea('graveyard', null, nivel),
	manada: (nivel) => {
		const plano = new Plano(CENTRO);
		for (let dx = -RADIO_DE_LA_PRADERA; dx <= RADIO_DE_LA_PRADERA; dx++) {
			for (let dy = -RADIO_DE_LA_PRADERA; dy <= RADIO_DE_LA_PRADERA; dy++) {
				plano.piso(dx, dy, 'grass_floor');
			}
		}
		for (let i = 0; i < LOBOS_EN_EL_NIVEL_1 + nivel - 1; i++) {
			plano.actor((i % 3) - 1, -DISTANCIA_DE_LA_MANADA - Math.floor(i / 3), 'wolf', 0, 4);
		}
		Tiempo.avanzar(HORAS_HASTA_LA_NOCHE, 'hour');
		return { entrada: { ...CENTRO }, radio: RADIO_DE_LA_PRADERA };
	},
	// Desde el nivel 4, el grupo del campamento es el de un capitán.
	capitan: (nivel) => ARMAR.campamento(Math.max(nivel, NIVEL_DEL_CAPITAN)),
	// El fortín, por la brecha ya despejada (LPI-2 de `specs/archivo/62-locaciones-por-nivel.md`): el portón está trabado por dentro.
	fortin: (nivel) => {
		const fortin = new FortinFactory({ centro: { ...CENTRO }, nivel: Math.max(nivel, NIVEL_DEL_FORTIN), faccion: 'bandits' });
		fortin.construir();
		fortin.brecha.forEach((tile) => {
			tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		});
		return { entrada: new Plano(CENTRO).posicion(15, 1), radio: RegistroDeLocaciones.obtener('deserter_fort').radio, maxTurnos: MAX_TURNOS_CONTRA_UN_JEFE };
	},
	// El nivel de abajo de la fortaleza, desde la escalera: el de arriba, ya despejado.
	fortaleza: (nivel) => {
		const fortaleza = new FortalezaGoblinFactory({ centro: { ...CENTRO }, nivel: Math.max(nivel, NIVEL_DE_LA_FORTALEZA), faccion: 'goblins' });
		fortaleza.construir();
		fortaleza.enemigos.forEach((enemigo) => {
			EventManager.quitar(enemigo);
			Mapa.obtenerTile(enemigo.posicion).actor = null;
		});
		return bajoTierra(fortaleza.subidaDelFondo, 2);
	},
	// El túmulo entero, por la entrada lateral.
	tumulo: (nivel) => {
		const tumulo = new TumuloFactory({ centro: { ...CENTRO }, nivel: Math.max(nivel, NIVEL_DEL_TUMULO), faccion: 'undead' });
		tumulo.construir();
		// Sin los pozos del pasillo: los caminos los evitan (el jugador los pisa solo a propósito) y el bot se quedaría ahí.
		tumulo.pozos.forEach((tile) => {
			tile.feature = null;
		});
		return bajoTierra(tumulo.subidaLateral, 1);
	},
};

/** Un subsuelo `dz` niveles abajo del centro, desde la escalera de subida: sus pisos son todos los que se pueden pisar en él. */
function bajoTierra(subida: Tile, dz: number): Armado {
	const plano = new Plano(CENTRO);
	const pisos = new Set<Tile>();
	for (let dx = -ALCANCE_BAJO_TIERRA; dx <= ALCANCE_BAJO_TIERRA; dx++) {
		for (let dy = -ALCANCE_BAJO_TIERRA; dy <= ALCANCE_BAJO_TIERRA; dy++) {
			const tile = plano.tile(dx, dy, dz);
			// La puerta de la cámara, cerrada, también es parte.
			if (tile.terreno && (!tile.terreno.flags.has('INTRANSITABLE') || tile.terreno.abrir)) pisos.add(tile);
		}
	}
	return { entrada: { ...subida.posicion }, radio: ALCANCE_BAJO_TIERRA, pisos, maxTurnos: MAX_TURNOS_CONTRA_UN_JEFE };
}

/** Una locación con subsuelo (la cueva, el cementerio): con lo de su variante (o de su tipo) y el jugador al lado de la escalera de subida. */
function locacionSubterranea(tipo: string, variante: string | null, nivel: number): Armado {
	const datos = RegistroDeLocaciones.obtener(tipo);
	const contenido = variante ? RegistroDeLocaciones.variante(variante) : datos;
	const estructura = FABRICAS[datos.fabrica]({ centro: { ...CENTRO }, nivel, factor: contenido.habitantes?.factor });
	if (!estructura) throw new Error(`La fábrica de ${ tipo } no devuelve su estructura`);
	aplicarContenido(estructura, contenido, nivel);
	return { entrada: { ...estructura.subida.posicion }, radio: datos.radio, pisos: new Set([...estructura.pisos, estructura.subida]) };
}

/** El tile libre más cercano a la entrada, sin fuego. */
function lugarDelJugador(entrada: PosicionLocal): Tile {
	const tile = Mapa.buscarTileLibreCercano(entrada, 6, (candidato) => !candidato.quema() && candidato !== Mapa.obtenerTile(entrada));
	if (!tile) throw new Error(`No hay lugar para el jugador cerca de la entrada ${ JSON.stringify(entrada) }`);
	return tile;
}

/** El jugador enciende una antorcha, si lleva una: en la oscuridad, es lo que haría cualquiera. */
function encenderUnaLuz(jugador: Actor): void {
	const antorcha = jugador.inventarioComp.items.find((item) => item.idDefinicion === 'torch');
	if (antorcha) Acciones.encender(jugador, antorcha);
}

/**
 * Arma el escenario (HBE-1): reinicia la partida, construye la locación con ese nivel (con el `RNG` en curso: la misma semilla, la misma
 * locación), pone al jugador en su entrada con su bot y, bajo tierra o de noche, una antorcha encendida. Los enemigos son los actores
 * que son enemigos del jugador; los que están lejos quedan dormidos, como en el juego.
 */
export function escenario(id: IdEscenario, nivel: number, opciones: OpcionesDeEscenario = {}): Escenario {
	reiniciarEstadoDePartida();
	usarLuzNatural(null);
	// El tiempo que hace no es parte del escenario: siempre despejado.
	usarTiempo('despejado');
	const { entrada, radio, pisos, maxTurnos } = ARMAR[id](nivel);
	const jugador = crearJugador(opciones.jugador ?? nivel);
	lugarDelJugador(entrada).actor = jugador;
	if (pisos || id === 'manada') encenderUnaLuz(jugador);
	const enemigos = EventManager.obtenerActores().filter((actor): actor is Actor => actor !== jugador && sonEnemigos(actor, jugador));
	const centro = obtenerGlobal(CENTRO);
	const lejos = radio + DISTANCIA_DE_RETIRADA;
	// Bajo tierra se va por la escalera de entrada, por la que ningún enemigo lo sigue; en la superficie, por donde vino.
	const salida = pisos ? entrada : new Plano(CENTRO).posicion(...haciaAfuera(entrada, lejos));
	const bot = new BotAI(opciones.politica ?? 'temerario', { rivales: () => enemigos, salida });
	ponerBot(jugador, bot);
	EventManager.actualizarCercania();
	calcularFOV(jugador);
	return {
		id,
		nivel,
		centro: { ...CENTRO },
		jugador,
		enemigos,
		bot,
		dentro: (entidad) => {
			// El jugador no escapa de un escenario: termina como la pelea, ganando, muriendo o empatando.
			if (entidad === jugador) return true;
			if (!entidad.posicion) return false;
			if (pisos) return pisos.has(Mapa.obtenerTile(entidad.posicion));
			const { x, y, z } = obtenerGlobal(entidad.posicion);
			return z === centro.z && Math.max(Math.abs(x - centro.x), Math.abs(y - centro.y)) <= radio;
		},
		retirada: {
			afuera: () => {
				if (pisos) return distanciaEntre(jugador.posicion, salida) === 0;
				const { x, y } = obtenerGlobal(jugador.posicion);
				const persiguen = enemigos.some((enemigo) => enemigo.aiComp.estaActivo && enemigo.posicion && distanciaEntre(enemigo.posicion, jugador.posicion) <= DISTANCIA_SIN_PERSEGUIDORES);
				return !persiguen && Math.max(Math.abs(x - centro.x), Math.abs(y - centro.y)) > radio;
			},
			descansar: descansoEntre(jugador, enemigos),
		},
		maxTurnos: opciones.maxTurnos ?? maxTurnos ?? MAX_TURNOS_DE_ESCENARIO,
	};
}

/** El punto a `lejos` tiles del centro, del lado de la entrada, como desplazamiento desde el centro. */
function haciaAfuera(entrada: PosicionLocal, lejos: number): [number, number] {
	const desde = obtenerGlobal(entrada);
	const centro = obtenerGlobal(CENTRO);
	const [dx, dy] = [desde.x - centro.x, desde.y - centro.y];
	return Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx) * lejos, dy] : [dx, (Math.sign(dy) || 1) * lejos];
}

/**
 * Lo que pasa mientras el jugador descansa lejos (BES-2 de `specs/archivo/64-balance-del-combate.md`), unos días: se cura del todo, junta lo que arroja y
 * vuelve a la entrada. No repone los consumibles. Los que quedan se curan y vuelven a su lugar, sin saber que anda cerca; los muertos, muertos.
 */
function descansoEntre(jugador: Actor, enemigos: readonly Actor[]): () => void {
	const inicio = { ...jugador.posicion };
	const puestos = new Map(enemigos.map((enemigo) => [enemigo, { ...enemigo.posicion }]));
	const cuantos = (id: string): number => jugador.inventarioComp.items.filter(({ idDefinicion }) => idDefinicion === id).reduce((total, { cantidad }) => total + cantidad, 0);
	const arrojadizas = PARA_ARROJAR.map((id) => [id as IdEntidad, cuantos(id)] as const);
	const mudar = (actor: Actor, posicion: PosicionLocal): void => {
		Mapa.obtenerTile(actor.posicion).actor = null;
		const lugar = Mapa.buscarTileLibreCercano(posicion, 6, (tile) => !tile.quema());
		if (!lugar) throw new Error(`No hay lugar para ${ actor.idDefinicion } al volver`);
		lugar.actor = actor;
	};
	return () => {
		curarDelTodo(jugador);
		enemigos.filter(({ aiComp, posicion }) => aiComp.estaActivo && posicion).forEach((enemigo) => {
			curarDelTodo(enemigo);
			mudar(enemigo, puestos.get(enemigo));
			enemigo.aiComp.estadoActual = 'idle';
			enemigo.aiComp.sospecha = 0;
			enemigo.aiComp.ultimaPosicionVista = undefined;
			enemigo.aiComp.busqueda = undefined;
		});
		mudar(jugador, inicio);
		arrojadizas.forEach(([id, habia]) => {
			for (let falta = habia - cuantos(id); falta > 0; falta--) agregarAlInventario(jugador, EntidadFactory.crearItem(id));
		});
		EventManager.actualizarCercania();
		calcularFOV(jugador);
	};
}

/** Los ids de los enemigos del escenario, con cuántos hay de cada uno: `{ bandit: 3, bandit_archer: 1 }`. */
export function enemigosDelEscenario(armado: Escenario): Record<string, number> {
	const cuenta: Record<string, number> = {};
	armado.enemigos.forEach(({ idDefinicion }) => {
		cuenta[idDefinicion] = (cuenta[idDefinicion] ?? 0) + 1;
	});
	return cuenta;
}


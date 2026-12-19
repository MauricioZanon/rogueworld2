import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { sonEnemigos } from '../../src/entidades/Facciones';
import { aplicarContenido } from '../../src/mapa/locaciones/aplicarContenido';
import { FABRICAS } from '../../src/mapa/locaciones/fabricas';
import { Plano } from '../../src/mapa/locaciones/plano';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';
import Mapa from '../../src/mapa/Mapa';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { obtenerGlobal, PosicionLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { crearJugador, OpcionesDeArena, Pelea, ponerBot } from './arena';
import BotAI from './BotAI';

/**
 * Los escenarios (HBE de `specs/archivo/48-herramientas-de-balance.md`): peleas en un lugar con forma, una locación construida por su fábrica
 * (`FABRICAS`) con el nivel que se pida, en un mundo de prueba (sin el resto del mundo: ni otras locaciones ni fauna). El jugador empieza
 * en la entrada y gana al matar o hacer huir a todos sus enemigos: salir del radio de la locación en la superficie o, bajo tierra, de sus
 * pisos (subir la escalera). El jugador no escapa: el escenario termina como la pelea.
 */

/** Los turnos del jugador después de los cuales un escenario es un empate (HBE-3). */
export const MAX_TURNOS_DE_ESCENARIO = 20000;

export const ESCENARIOS = ['campamento', 'cueva', 'cripta', 'manada'] as const;
export type IdEscenario = typeof ESCENARIOS[number];

/** Los nombres para el reporte. */
export const NOMBRES_DE_ESCENARIOS: Record<IdEscenario, string> = {
	campamento: 'bandit camp',
	cueva: 'goblin cave',
	cripta: 'graveyard crypt',
	manada: 'wolf pack at night',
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

/**
 * Lo que arma cada escenario: dónde empieza el jugador y la zona de la pelea, el radio de la locación en la superficie o, bajo tierra,
 * sus pisos (los de la estructura: quien sube la escalera, se fue).
 */
type Armado = { entrada: PosicionLocal, radio: number, pisos?: ReadonlySet<Tile> };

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
};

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
	const { entrada, radio, pisos } = ARMAR[id](nivel);
	const jugador = crearJugador(opciones.jugador ?? nivel);
	lugarDelJugador(entrada).actor = jugador;
	if (pisos || id === 'manada') encenderUnaLuz(jugador);
	const enemigos = EventManager.obtenerActores().filter((actor): actor is Actor => actor !== jugador && sonEnemigos(actor, jugador));
	const bot = new BotAI(opciones.politica ?? 'temerario', { rivales: () => enemigos });
	ponerBot(jugador, bot);
	EventManager.actualizarCercania();
	calcularFOV(jugador);
	const centro = obtenerGlobal(CENTRO);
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
		maxTurnos: opciones.maxTurnos ?? MAX_TURNOS_DE_ESCENARIO,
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


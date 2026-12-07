import Mapa from '../mapa/Mapa';
import { PosicionLocal } from '../mapa/Posicion';
import Actor from './Actor';
import AIComp from './componentes/AIComp';
import { ContadorDeInstancias } from './contadorDeInstancias';
import Definiciones from './Definiciones';
import { Tipo } from './Tipos';

/**
 * Un actor guardado: el id de su definición, su id de instancia y su estado. Nada de la definición (render, stats
 * base, flags, rango de visión, estados de IA): al reconstruirlo se lee de los datos actuales.
 */
export type ActorSerializado = {
	definicion: string,
	idInstancia: number,
	posicion?: PosicionLocal,
	/** La salud actual. */
	salud?: number,
	ia?: {
		estadoActual: AIComp['estadoActual'],
		proximoTurno: number,
		estaActivo: boolean,
		/** Dónde vio al jugador por última vez, si lo está persiguiendo. */
		ultimaPosicionVista?: PosicionLocal,
	},
	/** Las posiciones de los tiles del camino que está siguiendo. */
	camino?: PosicionLocal[],
	/** La memoria del FOV: la posición de cada tile recordado y su símbolo. */
	memoria?: [PosicionLocal, string][],
	colorFondo?: string,
};

/**
 * El estado de un actor como datos planos (JSON). No guarda lo que se recalcula (los tiles visibles se recalculan al
 * moverse) ni la vigilancia del camino (se vuelve a tomar en su próximo turno).
 */
export function serializar(actor: Actor): ActorSerializado {
	const datos: ActorSerializado = { definicion: actor.idDefinicion, idInstancia: actor.idInstancia };
	if (actor.posicion) {
		datos.posicion = { ...actor.posicion };
	}
	if (actor.statsComp?.salud) {
		datos.salud = actor.statsComp.salud.actual;
	}
	if (actor.aiComp) {
		const { estadoActual, proximoTurno, estaActivo, ultimaPosicionVista } = actor.aiComp;
		datos.ia = { estadoActual, proximoTurno, estaActivo };
		if (ultimaPosicionVista) {
			datos.ia.ultimaPosicionVista = { ...ultimaPosicionVista };
		}
	}
	if (actor.movimientoComp?.path) {
		datos.camino = actor.movimientoComp.path.map((tile) => ({ ...tile.posicion }));
	}
	if (actor.visionComp?.memoria) {
		datos.memoria = [...actor.visionComp.memoria].map(([tile, simbolo]) => [{ ...tile.posicion }, simbolo]);
	}
	if (actor.colorFondoPropio) {
		datos.colorFondo = actor.colorFondoPropio;
	}
	return datos;
}

/**
 * Reconstruye un actor guardado con `serializar`, con los datos actuales de su definición. No lo ubica en el mapa ni
 * lo agrega a la cola de turnos: de eso se encarga quien carga la partida. Los tiles del camino y de la memoria se
 * buscan en el `Mapa` (se generan si hace falta). Lanza un error si la definición ya no existe.
 */
export function deserializar(datos: ActorSerializado): Actor {
	let tipo: Tipo;
	try {
		tipo = Definiciones.obtener(datos.definicion).tipo;
	} catch (error) {
		throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: ${ (error as Error).message }`);
	}
	if (tipo !== Tipo.ACTOR) {
		throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: ${ datos.definicion } ya no es un actor (es ${ tipo })`);
	}

	const actor = new Actor(datos.definicion, datos.idInstancia, datos.colorFondo);
	ContadorDeInstancias.reservar(datos.idInstancia);
	if (datos.posicion) {
		actor.posicion = { ...datos.posicion };
	}
	if (datos.salud !== undefined && actor.statsComp?.salud) {
		actor.statsComp.salud.actual = datos.salud;
	}
	if (datos.ia && actor.aiComp) {
		Object.assign(actor.aiComp, datos.ia);
	}
	if (datos.camino && actor.movimientoComp) {
		actor.movimientoComp.path = datos.camino.map((posicion) => Mapa.obtenerTile(posicion));
	}
	if (datos.memoria && actor.visionComp) {
		actor.visionComp.memoria = new Map(datos.memoria.map(([posicion, simbolo]) => [Mapa.obtenerTile(posicion), simbolo]));
	}
	return actor;
}

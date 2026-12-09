import Mapa from '../mapa/Mapa';
import { PosicionLocal } from '../mapa/Posicion';
import { Actividad, Actividades } from './actividades/Actividades';
import Actor from './Actor';
import AIComp from './componentes/AIComp';
import { ContadorDeInstancias } from './contadorDeInstancias';
import Definiciones from './Definiciones';
import { RegistroDeEfectos } from './efectos/RegistroDeEfectos';
import type { EfectoActivo } from './efectos/Efectos';
import Item from './Item';
import { RANURAS, Ranura, itemEn, ranuraDe } from './equipo';
import { RegistroDeSkills } from './skills/RegistroDeSkills';
import { Modificador } from './stats/stats';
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
		/** Si está buscando a un enemigo que perdió de vista: alrededor de dónde y cuántos turnos le quedan. */
		busqueda?: { centro: PosicionLocal, turnosRestantes: number },
	},
	/** Las posiciones de los tiles del camino que está siguiendo. */
	camino?: PosicionLocal[],
	/** La memoria del FOV: la posición de cada tile recordado y su símbolo. */
	memoria?: [PosicionLocal, string][],
	colorFondo?: string,
	/** Los items del inventario, en orden. */
	inventario?: ItemSerializado[],
	/** Lo que tiene puesto, por ranura (sin el campo, nada). Sus modificadores van en `modificadores`. */
	equipo?: Partial<Record<Ranura, ItemSerializado>>,
	/** Los modificadores de los stats, en orden (sin el campo, ninguno). */
	modificadores?: Modificador[],
	/** Los efectos, en orden (sin el campo, ninguno). Sus modificadores van en `modificadores`. */
	efectos?: EfectoActivo[],
	/** La actividad en curso o pausada, sin la vigilancia (sin el campo, ninguna). */
	actividad?: ActividadSerializada,
	/** La experiencia de cada skill que practicó (sin el campo, ninguna). Lo que dan se calcula: no va en `modificadores`. */
	skills?: Record<string, number>,
};

export type ActividadSerializada = Omit<Actividad, 'vigilancia'>;

/** Un item guardado: el id de su definición, su id de instancia y, si es una pila de más de uno, su cantidad. */
export type ItemSerializado = {
	definicion: string,
	idInstancia: number,
	cantidad?: number,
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
		const { estadoActual, proximoTurno, estaActivo, ultimaPosicionVista, busqueda } = actor.aiComp;
		datos.ia = { estadoActual, proximoTurno, estaActivo };
		if (ultimaPosicionVista) {
			datos.ia.ultimaPosicionVista = { ...ultimaPosicionVista };
		}
		if (busqueda) {
			datos.ia.busqueda = { centro: { ...busqueda.centro }, turnosRestantes: busqueda.turnosRestantes };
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
	if (actor.inventarioComp) {
		datos.inventario = actor.inventarioComp.items.map(serializarItem);
		const equipados = RANURAS.filter((ranura) => itemEn(actor, ranura));
		if (equipados.length > 0) {
			datos.equipo = Object.fromEntries(equipados.map((ranura) => [ranura, serializarItem(itemEn(actor, ranura))]));
		}
	}
	if (actor.modificadores.length > 0) {
		datos.modificadores = actor.modificadores.map((modificador) => ({ ...modificador }));
	}
	if (actor.efectos.length > 0) {
		datos.efectos = actor.efectos.map((efecto) => ({ ...efecto }));
	}
	if (actor.actividad) {
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		const { vigilancia, ...actividad } = actor.actividad;
		datos.actividad = actividad;
	}
	if (Object.keys(actor.skills).length > 0) {
		datos.skills = { ...actor.skills };
	}
	return datos;
}

/**
 * Reconstruye un actor guardado con `serializar`, con los datos actuales de su definición. No lo ubica en el mapa ni
 * lo agrega a la cola de turnos: de eso se encarga quien carga la partida. Los tiles del camino y de la memoria se
 * buscan en el `Mapa` (se generan si hace falta). Lanza un error si la definición del actor o de uno de sus items ya
 * no existe. Reserva los ids de instancia del actor y de sus items.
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
	if (datos.modificadores) {
		actor.modificadores = datos.modificadores.map((modificador) => ({ ...modificador }));
	}
	if (datos.efectos) {
		// No se aplican con `Efectos.aplicar`: sus modificadores ya vienen en `modificadores`.
		datos.efectos.forEach(({ id }) => {
			try {
				RegistroDeEfectos.obtener(id);
			} catch (error) {
				throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: ${ (error as Error).message }`);
			}
		});
		actor.efectos = datos.efectos.map((efecto) => ({ ...efecto }));
	}
	if (datos.actividad) {
		try {
			Actividades.obtener(datos.actividad.id);
		} catch (error) {
			throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: ${ (error as Error).message }`);
		}
		actor.actividad = { ...datos.actividad };
	}
	if (datos.skills) {
		Object.keys(datos.skills).forEach((id) => {
			if (!RegistroDeSkills.existe(id)) {
				throw new Error(`No se puede reconstruir el actor ${ datos.idInstancia }: Skill desconocida: ${ id }`);
			}
		});
		actor.skills = { ...datos.skills };
	}
	if (datos.inventario && actor.inventarioComp) {
		actor.inventarioComp.items.push(...datos.inventario.map((item) => deserializarItem(item, `del actor ${ datos.idInstancia }`)));
	}
	if (datos.equipo && actor.inventarioComp) {
		actor.inventarioComp.equipo = deserializarEquipo(datos.equipo, datos.idInstancia);
	}
	return actor;
}

/**
 * Reconstruye lo que tenía puesto. No se pone con `ponerEquipo`: sus modificadores ya vienen en `modificadores`. Lanza
 * un error que nombra el item si ya no va en la ranura en que estaba (los datos cambiaron).
 */
function deserializarEquipo(equipo: Partial<Record<Ranura, ItemSerializado>>, idActor: number): Partial<Record<Ranura, Item>> {
	const resultado: Partial<Record<Ranura, Item>> = {};
	Object.entries(equipo).forEach(([ranura, datosItem]) => {
		const item = deserializarItem(datosItem, `del actor ${ idActor }`);
		if (ranuraDe(item) !== ranura) {
			throw new Error(`No se puede reconstruir el item ${ item.idInstancia } (${ item.idDefinicion }) del actor ${ idActor }: ya no va en la ranura ${ ranura }`);
		}
		resultado[ranura as Ranura] = item;
	});
	return resultado;
}

export function serializarItem(item: Item): ItemSerializado {
	const datos: ItemSerializado = { definicion: item.idDefinicion, idInstancia: item.idInstancia };
	if (item.cantidad > 1) {
		datos.cantidad = item.cantidad;
	}
	return datos;
}

/**
 * Reconstruye un item (de un inventario o del piso), con su cantidad, y reserva su id. Lanza un error que nombra el id
 * y `donde` está (`del actor 3`, `del tile 0-0-0 4,5`) si ya no es un item o si la cantidad ya no es válida (un item que
 * dejó de ser apilable).
 */
export function deserializarItem(datos: ItemSerializado, donde: string): Item {
	let item: Item;
	try {
		item = new Item(datos.definicion, datos.idInstancia, datos.cantidad ?? 1);
	} catch (error) {
		throw new Error(`No se puede reconstruir el item ${ datos.idInstancia } ${ donde }: ${ (error as Error).message }`);
	}
	ContadorDeInstancias.reservar(datos.idInstancia);
	return item;
}

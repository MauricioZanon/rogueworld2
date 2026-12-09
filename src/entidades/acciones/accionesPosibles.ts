import Mapa from '../../mapa/Mapa';
import { distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { aStar } from '../../utils/path-finding/AStar';
import { Actividades } from '../actividades/Actividades';
import { algoParaArrojar, armaADistancia, ataqueParaApuntar, chanceADistancia, motivoParaNoDisparar } from '../distancia';
import Entidad from '../Entidad';
import { cantidadQuePuedeCargar, pesoCargado } from '../inventario';
import type Item from '../Item';
import { Stats } from '../stats/stats';
import Acciones from './Acciones';
import { motivoParaNoCerrar } from './Cerrar';
import { motivoParaNoAtacar } from './motivoParaNoAtacar';
import { puedeAbrir } from './puertas';

/**
 * Lo que el jugador puede intentar sobre un tile. `mirar` es un modo de la vista y `arrojar` necesita que el jugador
 * elija qué (el inventario): la lógica no los ejecuta.
 */
export type IdAccion = 'caminar' | 'atacar' | 'disparar' | 'arrojar' | 'abrir' | 'cerrar' | 'recoger' | 'subir' | 'bajar' | 'esperar' | 'descansar' | 'mirar';

/**
 * Las acciones que no consumen el turno al ejecutarse: preparan algo que el jugador hace en sus próximos turnos (el
 * camino del clic, una actividad).
 */
export const ACCIONES_SIN_TURNO: readonly IdAccion[] = ['caminar', 'descansar'];

/**
 * Una acción sobre un tile, con el texto para mostrarla. Si tiene `motivo`, no se puede hacer ahora, y el motivo
 * dice por qué, en una frase para el jugador.
 */
export type AccionPosible = { id: IdAccion; texto: string; motivo?: string };

const LEJOS = 'It\'s too far away.';
const ENCIMA = 'You have to stand on it.';

/** El motivo de `buscarAccion` para una acción que el tile no tiene. */
const NO_HAY: Record<IdAccion, AccionPosible> = {
	caminar: { id: 'caminar', texto: 'Walk here', motivo: 'You can\'t go there.' },
	atacar: { id: 'atacar', texto: 'Attack', motivo: 'There\'s nobody there.' },
	disparar: { id: 'disparar', texto: 'Shoot', motivo: 'There\'s nobody there.' },
	arrojar: { id: 'arrojar', texto: 'Throw something', motivo: 'There\'s nobody there.' },
	abrir: { id: 'abrir', texto: 'Open the door', motivo: 'There\'s no closed door there.' },
	cerrar: { id: 'cerrar', texto: 'Close the door', motivo: 'There\'s no open door there.' },
	recoger: { id: 'recoger', texto: 'Pick up', motivo: 'There\'s nothing to pick up here.' },
	subir: { id: 'subir', texto: 'Go up the stairs', motivo: 'There are no stairs going up here.' },
	bajar: { id: 'bajar', texto: 'Go down the stairs', motivo: 'There are no stairs going down here.' },
	esperar: { id: 'esperar', texto: 'Wait a turn', motivo: 'You can only wait where you stand.' },
	descansar: { id: 'descansar', texto: 'Rest until healed', motivo: 'You can only rest where you stand.' },
	mirar: { id: 'mirar', texto: 'Look' },
};

/**
 * Las acciones que el actor puede intentar sobre el tile, en orden de prioridad, las bloqueadas con su motivo. Usa
 * solo lo que el actor sabe del tile: de uno que no ve, solo caminar (si lo recuerda) y mirar, para no revelar lo que
 * hay ahí. La usan el clic, el menú contextual, los botones y las teclas, así que nunca se contradicen.
 * - En el tile del actor: recoger, subir, bajar, esperar.
 * - En uno adyacente: atacar, abrir, cerrar, caminar.
 * - En uno más lejano: caminar; lo que pide estar al lado o encima aparece bloqueado.
 * - En uno con otro actor, a cualquier distancia, después de atacar: disparar (si tiene un arma a distancia en la mano)
 *   y arrojar (spec `specs/archivo/ataques-a-distancia.md`, APU-1). Con un arco y un enemigo lejano, disparar es la acción por
 *   defecto.
 * - En cualquiera: mirar (al final).
 */
export function accionesPosibles(actor: Entidad, tile: Tile): AccionPosible[] {
	const distancia = distanciaEntre(actor.posicion, tile.posicion);
	const acciones: AccionPosible[] = [];
	if (!actor.visionComp?.tilesVisibles?.has(tile)) {
		if (distancia > 0) acciones.push(caminar(actor, tile));
	} else if (distancia === 0) {
		acciones.push(...enElPropioTile(actor, tile));
	} else {
		acciones.push(...enOtroTile(actor, tile, distancia));
	}
	acciones.push(NO_HAY.mirar);
	return acciones;
}

/** Las que nunca son la acción por defecto: piden algo más que el clic (un modo, elegir qué arrojar). */
const NUNCA_POR_DEFECTO: readonly IdAccion[] = ['mirar', 'arrojar'];

/** La primera acción disponible que no sea mirar ni arrojar (que nunca son la acción por defecto), o `null`. */
export function accionPorDefecto(acciones: AccionPosible[]): AccionPosible | null {
	return acciones.find((accion) => !accion.motivo && !NUNCA_POR_DEFECTO.includes(accion.id)) ?? null;
}

/**
 * La acción de ese tipo en el tile (la de `accionesPosibles`) o, si el tile no la tiene, una bloqueada con un motivo
 * que dice que no hay ("No hay nada para recoger aquí."). Para las teclas: siempre hay algo que explicar.
 */
export function buscarAccion(actor: Entidad, tile: Tile, id: IdAccion): AccionPosible {
	const accion = accionesPosibles(actor, tile).find((posible) => posible.id === id);
	if (accion) return accion;
	// Sin un arma a distancia, eso es lo que falta, haya alguien o no.
	if (id === 'disparar') return { ...NO_HAY.disparar, motivo: motivoParaNoDisparar(actor, tile) ?? NO_HAY.disparar.motivo };
	return NO_HAY[id];
}

/**
 * Hace la acción si está disponible. Devuelve si consumió el turno o, para las `ACCIONES_SIN_TURNO`, si asignó el
 * camino o empezó la actividad (el jugador los sigue en sus próximos turnos). Una acción bloqueada o que el tile no
 * tiene no hace nada. `mirar` no la ejecuta la lógica: devuelve `false`.
 */
export function ejecutarAccion(actor: Entidad, tile: Tile, id: IdAccion): boolean {
	if (buscarAccion(actor, tile, id).motivo) return false;
	switch (id) {
		case 'caminar': {
			const camino = caminoConocido(actor, tile);
			if (!camino) return false;
			actor.movimientoComp.path = camino;
			return true;
		}
		case 'atacar': return Acciones.atacar(actor, tile);
		case 'disparar': return Acciones.disparar(actor, tile);
		case 'arrojar': return false;
		case 'abrir': return Acciones.abrir(actor, tile);
		case 'cerrar': return Acciones.cerrar(actor, tile);
		case 'recoger': return Acciones.recoger(actor, tile.itemDeArriba, cantidadQuePuedeCargar(actor, tile.itemDeArriba));
		case 'subir': return Acciones.ascender(actor);
		case 'bajar': return Acciones.descender(actor);
		case 'esperar': return Acciones.esperar(actor);
		case 'descansar': return Actividades.empezar(actor, 'descansar');
		case 'mirar': return false;
	}
}

function enElPropioTile(actor: Entidad, tile: Tile): AccionPosible[] {
	const acciones: AccionPosible[] = [];
	const item = tile.itemDeArriba;
	if (item) {
		acciones.push(recoger(actor, item));
	}
	if (tile.feature?.flags.has('SUBIDA')) {
		acciones.push({ ...NO_HAY.subir, motivo: motivoParaNoUsarEscalera(tile, -1) });
	}
	if (tile.feature?.flags.has('BAJADA')) {
		acciones.push({ ...NO_HAY.bajar, motivo: motivoParaNoUsarEscalera(tile, 1) });
	}
	acciones.push({ id: 'esperar', texto: NO_HAY.esperar.texto });
	// Después de esperar: el clic sobre uno mismo sigue siendo esperar un turno.
	acciones.push({ id: 'descansar', texto: NO_HAY.descansar.texto, motivo: Actividades.motivoParaEmpezar(actor, 'descansar') });
	return acciones;
}

function enOtroTile(actor: Entidad, tile: Tile, distancia: number): AccionPosible[] {
	const adyacente = distancia === 1;
	const acciones: AccionPosible[] = [];
	if (tile.actor) {
		const nombre = tile.actor.nombreComp?.nombre ?? tile.actor.id;
		const motivo = adyacente ? motivoParaNoAtacar(actor, tile.actor) : LEJOS;
		acciones.push({ id: 'atacar', texto: `Attack the ${ nombre }`, motivo });
		if (armaADistancia(actor)) {
			acciones.push(disparar(actor, tile, nombre));
		}
		acciones.push({ id: 'arrojar', texto: `Throw something at the ${ nombre }…`, motivo: motivoParaArrojarle(actor, tile.actor) });
	}
	if (tile.terreno?.abrir) {
		acciones.push({ ...NO_HAY.abrir, motivo: adyacente ? motivoParaNoAbrir(actor, tile) : LEJOS });
	}
	if (tile.terreno?.cerrar) {
		acciones.push({ ...NO_HAY.cerrar, motivo: adyacente ? motivoParaNoCerrar(actor, tile) : LEJOS });
	}
	// Con alguien al lado no se camina hasta ahí: se lo ataca o se lo rodea. Lejos, el camino lleva hasta él.
	if (!adyacente || !tile.actor) {
		acciones.push(caminar(actor, tile));
	}
	if (!adyacente && tile.items.length) {
		acciones.push({ id: 'recoger', texto: `Pick up ${ tile.itemDeArriba.nombreConCantidad() }`, motivo: ENCIMA });
	}
	return acciones;
}

/** Por qué no puede arrojarle algo al otro actor: no es su enemigo o no lleva nada que pueda arrojar. */
function motivoParaArrojarle(actor: Entidad, otro: Entidad): string | undefined {
	return motivoParaNoAtacar(actor, otro) ?? (algoParaArrojar(actor) ? undefined : 'You have nothing to throw.');
}

/** Disparar al actor del tile: con la chance de acertar si se puede (`Shoot the goblin (62%)`), o con el motivo. */
function disparar(actor: Entidad, tile: Tile, nombre: string): AccionPosible {
	const motivo = motivoParaNoDisparar(actor, tile);
	if (motivo) return { id: 'disparar', texto: `Shoot the ${ nombre }`, motivo };
	const chance = chanceADistancia(actor, tile, ataqueParaApuntar(actor));
	return { id: 'disparar', texto: `Shoot the ${ nombre } (${ Math.round(chance * 100) }%)` };
}

function caminar(actor: Entidad, tile: Tile): AccionPosible {
	return { id: 'caminar', texto: NO_HAY.caminar.texto, motivo: motivoParaNoCaminar(actor, tile) };
}

function motivoParaNoCaminar(actor: Entidad, tile: Tile): string | undefined {
	if (!actor.visionComp?.memoria?.has(tile)) return 'You don\'t know what\'s there.';
	const puertaQuePuedeAbrir = puedeAbrir(actor, tile);
	if (tile.terreno?.flags.has('INTRANSITABLE') && !puertaQuePuedeAbrir) return 'You can\'t get through.';
	return caminoConocido(actor, tile) ? undefined : 'You don\'t know a way there.';
}

/**
 * Un camino hasta el tile solo por tiles que el actor recuerda (la memoria incluye los visibles): no revela el terreno
 * que no vio. Abre puertas si el actor puede. `null` si no hay.
 */
function caminoConocido(actor: Entidad, tile: Tile): Tile[] | null {
	const memoria = actor.visionComp?.memoria;
	if (!memoria) return null;
	const camino = aStar(obtenerGlobal(actor.posicion), obtenerGlobal(tile.posicion), {
		puedePasar: (paso) => memoria.has(paso),
		abrePuertas: actor.flags.has('ABRE_PUERTAS'),
	});
	return camino?.map((posicion) => Mapa.obtenerTile(obtenerLocal(posicion))) ?? null;
}

function motivoParaNoAbrir(actor: Entidad, tile: Tile): string | undefined {
	return puedeAbrir(actor, tile) ? undefined : 'You can\'t open doors.';
}

/**
 * Recoger el item de arriba del tile del actor: toda la pila si le entra; si no, la parte que le entra (el texto lo
 * dice, y `ejecutarAccion` recoge esa parte); si no le entra ninguna, bloqueada con el peso que lleva.
 */
function recoger(actor: Entidad, item: Item): AccionPosible {
	if (!actor.inventarioComp) {
		return { id: 'recoger', texto: `Pick up ${ item.nombreConCantidad() }`, motivo: 'You can\'t carry things.' };
	}
	const entran = cantidadQuePuedeCargar(actor, item);
	if (entran === 0) {
		const motivo = `You can't carry ${ item.nombreConCantidad(1) }: ${ redondear(pesoCargado(actor)) }/${ Stats.valor(actor, 'pesoMaximo') } kg.`;
		return { id: 'recoger', texto: `Pick up ${ item.nombreConCantidad() }`, motivo };
	}
	const texto = `Pick up ${ item.nombreConCantidad(entran) }${ entran < item.cantidad ? ' (you can\'t carry more)' : '' }`;
	return { id: 'recoger', texto };
}

/** `cambioDeNivel`: -1 para subir, 1 para bajar (como `Ascender` y `Descender`). */
function motivoParaNoUsarEscalera(tile: Tile, cambioDeNivel: number): string | undefined {
	const otroLado = Mapa.obtenerTile({ ...tile.posicion, cz: tile.posicion.cz + cambioDeNivel });
	return otroLado.estaLibre() ? undefined : 'The other side is blocked.';
}

/** El peso con un decimal como máximo: las sumas de decimales dejan restos (0.30000000000000004). */
function redondear(peso: number): number {
	return Math.round(peso * 10) / 10;
}

import Mapa from '../../mapa/Mapa';
import { distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { aStar } from '../../utils/path-finding/AStar';
import { Actividades } from '../actividades/Actividades';
import Entidad from '../Entidad';
import { Facciones } from '../Facciones';
import { cantidadQuePuedeCargar, pesoCargado } from '../inventario';
import type Item from '../Item';
import { Stats } from '../stats/stats';
import Acciones from './Acciones';
import { motivoParaNoCerrar } from './Cerrar';
import { puedeAbrir } from './puertas';

/** Lo que el jugador puede intentar sobre un tile. `mirar` es un modo de la vista: la lógica no lo ejecuta. */
export type IdAccion = 'caminar' | 'atacar' | 'abrir' | 'cerrar' | 'recoger' | 'subir' | 'bajar' | 'esperar' | 'descansar' | 'mirar';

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

const LEJOS = 'Está demasiado lejos.';
const ENCIMA = 'Tienes que estar encima.';

/** El motivo de `buscarAccion` para una acción que el tile no tiene. */
const NO_HAY: Record<IdAccion, AccionPosible> = {
	caminar: { id: 'caminar', texto: 'Caminar hasta aquí', motivo: 'No puedes ir ahí.' },
	atacar: { id: 'atacar', texto: 'Atacar', motivo: 'No hay nadie ahí.' },
	abrir: { id: 'abrir', texto: 'Abrir la puerta', motivo: 'No hay una puerta cerrada ahí.' },
	cerrar: { id: 'cerrar', texto: 'Cerrar la puerta', motivo: 'No hay una puerta abierta ahí.' },
	recoger: { id: 'recoger', texto: 'Recoger', motivo: 'No hay nada para recoger aquí.' },
	subir: { id: 'subir', texto: 'Subir la escalera', motivo: 'Aquí no hay una escalera que suba.' },
	bajar: { id: 'bajar', texto: 'Bajar la escalera', motivo: 'Aquí no hay una escalera que baje.' },
	esperar: { id: 'esperar', texto: 'Esperar un turno', motivo: 'Solo puedes esperar en tu lugar.' },
	descansar: { id: 'descansar', texto: 'Descansar hasta curarte', motivo: 'Solo puedes descansar en tu lugar.' },
	mirar: { id: 'mirar', texto: 'Mirar' },
};

/**
 * Las acciones que el actor puede intentar sobre el tile, en orden de prioridad, las bloqueadas con su motivo. Usa
 * solo lo que el actor sabe del tile: de uno que no ve, solo caminar (si lo recuerda) y mirar, para no revelar lo que
 * hay ahí. La usan el clic, el menú contextual, los botones y las teclas, así que nunca se contradicen.
 * - En el tile del actor: recoger, subir, bajar, esperar.
 * - En uno adyacente: atacar, abrir, cerrar, caminar.
 * - En uno más lejano: caminar; lo que pide estar al lado o encima aparece bloqueado.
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

/** La primera acción disponible que no sea mirar (que nunca es la acción por defecto), o `null`. */
export function accionPorDefecto(acciones: AccionPosible[]): AccionPosible | null {
	return acciones.find((accion) => !accion.motivo && accion.id !== 'mirar') ?? null;
}

/**
 * La acción de ese tipo en el tile (la de `accionesPosibles`) o, si el tile no la tiene, una bloqueada con un motivo
 * que dice que no hay ("No hay nada para recoger aquí."). Para las teclas: siempre hay algo que explicar.
 */
export function buscarAccion(actor: Entidad, tile: Tile, id: IdAccion): AccionPosible {
	return accionesPosibles(actor, tile).find((accion) => accion.id === id) ?? NO_HAY[id];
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
		const motivo = adyacente ? motivoParaNoAtacar(actor, tile.actor) : LEJOS;
		acciones.push({ id: 'atacar', texto: `Atacar a ${ tile.actor.nombreComp?.nombre ?? tile.actor.id }`, motivo });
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
		acciones.push({ id: 'recoger', texto: `Recoger ${ tile.itemDeArriba.nombreConCantidad() }`, motivo: ENCIMA });
	}
	return acciones;
}

function caminar(actor: Entidad, tile: Tile): AccionPosible {
	return { id: 'caminar', texto: NO_HAY.caminar.texto, motivo: motivoParaNoCaminar(actor, tile) };
}

function motivoParaNoCaminar(actor: Entidad, tile: Tile): string | undefined {
	if (!actor.visionComp?.memoria?.has(tile)) return 'No sabes qué hay ahí.';
	const puertaQuePuedeAbrir = puedeAbrir(actor, tile);
	if (tile.terreno?.flags.has('INTRANSITABLE') && !puertaQuePuedeAbrir) return 'No puedes pasar.';
	return caminoConocido(actor, tile) ? undefined : 'No conoces un camino hasta ahí.';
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
	return puedeAbrir(actor, tile) ? undefined : 'No puedes abrir puertas.';
}

function motivoParaNoAtacar(actor: Entidad, otro: Entidad): string | undefined {
	if (otro === actor) return 'No puedes atacarte.';
	const relacion = Facciones.relacion(actor.faccion, otro.faccion);
	if (relacion === 'aliado') return 'Es tu aliado.';
	if (relacion === 'neutral') return 'No es tu enemigo.';
	return undefined;
}

/**
 * Recoger el item de arriba del tile del actor: toda la pila si le entra; si no, la parte que le entra (el texto lo
 * dice, y `ejecutarAccion` recoge esa parte); si no le entra ninguna, bloqueada con el peso que lleva.
 */
function recoger(actor: Entidad, item: Item): AccionPosible {
	if (!actor.inventarioComp) {
		return { id: 'recoger', texto: `Recoger ${ item.nombreConCantidad() }`, motivo: 'No puedes llevar cosas.' };
	}
	const entran = cantidadQuePuedeCargar(actor, item);
	if (entran === 0) {
		const motivo = `No puedes cargar ${ item.nombreConCantidad(1) }: ${ redondear(pesoCargado(actor)) }/${ Stats.valor(actor, 'pesoMaximo') } kg.`;
		return { id: 'recoger', texto: `Recoger ${ item.nombreConCantidad() }`, motivo };
	}
	const texto = `Recoger ${ item.nombreConCantidad(entran) }${ entran < item.cantidad ? ' (no puedes cargar más)' : '' }`;
	return { id: 'recoger', texto };
}

/** `cambioDeNivel`: -1 para subir, 1 para bajar (como `Ascender` y `Descender`). */
function motivoParaNoUsarEscalera(tile: Tile, cambioDeNivel: number): string | undefined {
	const otroLado = Mapa.obtenerTile({ ...tile.posicion, cz: tile.posicion.cz + cambioDeNivel });
	return otroLado.estaLibre() ? undefined : 'El otro lado está bloqueado.';
}

/** El peso con un decimal como máximo: las sumas de decimales dejan restos (0.30000000000000004). */
function redondear(peso: number): number {
	return Math.round(peso * 10) / 10;
}

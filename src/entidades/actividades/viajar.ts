import { Direcciones } from '../../mapa/Direcciones';
import { RegistroDeLocaciones } from '../../mapa/locaciones/RegistroDeLocaciones';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, distanciaEntre, obtenerGlobal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import Acciones from '../acciones/Acciones';
import { puedeCambiarDeLugar } from '../acciones/CambiarDeLugar';
import { comoAtravesar } from '../acciones/puertas';
import type Entidad from '../Entidad';
import { sonDelMismoGrupo } from '../registroDeSeguidores';
import { esPeligroso } from '../transitabilidad';
import { caminoDelViaje, destinoCercaDe, motivoParaIrA, recuerda, seViajaPor, seViajaPorLaPosicion } from '../mapaDelMundo/caminoDelViaje';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, Progreso } from './Actividades';

/**
 * Viajar a un lugar del mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, MAPV-4 a MAPV-6): sigue el camino del viaje hasta el destino
 * (`origen`), un paso por turno, con los pasos por frame de las actividades. El camino (`camino`, posiciones) no se guarda:
 * se recalcula si falta (al retomar, al cargar), si el actor ya no está al lado de su próximo paso o si ve que algo lo
 * corta (el camino supone transitable lo que no vio, ver `caminoDelViaje.ts`). Si ve que no puede pisar el destino, lo
 * cambia por el lugar más cercano del chunk al que puede ir. No importa `Actividades` (sería un ciclo): solo sus tipos.
 */

export const CAMINO_BLOQUEADO = 'the way is blocked';
export const SIN_CAMINO_CONOCIDO = 'you don\'t know a way there';
export const FUEGO_EN_EL_CAMINO = 'there\'s fire in the way';

/** Cuántos pasos del camino revisa adelante, entre los que ve, para saber si algo lo corta: más que la vista. */
const PASOS_QUE_REVISA = 40;

function mismaPosicion(a: PosicionLocal, b: PosicionLocal): boolean {
	const ga = obtenerGlobal(a);
	const gb = obtenerGlobal(b);
	return ga.x === gb.x && ga.y === gb.y && ga.z === gb.z;
}

/** Llegó: está en el destino, o al lado de un destino ocupado o al que no puede entrar (o no sin dañarse). */
function llego(actor: Entidad, actividad: Actividad): boolean {
	if (!actividad.origen || !actor.posicion) return true;
	const distancia = distanciaEntre(actor.posicion, actividad.origen);
	if (distancia === 0) return true;
	if (distancia > 1) return false;
	const destino = Mapa.obtenerTile(actividad.origen);
	return (!!destino.actor && !puedeCambiarDeLugar(actor, destino)) || !seViajaPor(actor, destino);
}

/** Un tile con un actor que el viajero ve: lo rodea. */
function ocupadoALaVista(actor: Entidad): (tile: Tile) => boolean {
	const visibles = actor.visionComp?.tilesVisibles;
	return (tile) => !!tile.actorVisible && tile.actorVisible !== actor && !sonDelMismoGrupo(actor, tile.actorVisible) && !!visibles?.has(tile);
}

/** Un paso hacia el tile de al lado (o abrir la puerta que lo cierra): si consumió el turno. */
function darUnPaso(actor: Entidad, siguiente: Tile): boolean {
	const direccion = Direcciones.obtenerDireccionDesde(actor.posicion, siguiente.posicion);
	return !!direccion && Acciones.bump(actor, direccion);
}

/** Si el actor puede pasar por el tile: pisarlo sin dañarse o abrir lo que lo cierra (sin romperlo). */
function sePuedePasar(actor: Entidad, tile: Tile): boolean {
	if (seViajaPor(actor, tile)) return true;
	const forma = comoAtravesar(actor, tile);
	return !!forma && forma !== 'romper';
}

/**
 * Si el camino guardado sigue sirviendo: su próximo paso está al lado y se puede pasar, y ninguno de los que siguen y el
 * actor ve está cortado (lo supuesto que ya vio).
 */
function sirveElCamino(actor: Entidad, camino: PosicionLocal[] | undefined): boolean {
	if (!camino?.length) return false;
	if (distanciaEntre(actor.posicion, camino[0]) !== 1) return false;
	if (!sePuedePasar(actor, Mapa.obtenerTile(camino[0]))) return false;
	const visibles = actor.visionComp?.tilesVisibles;
	for (const posicion of camino.slice(1, PASOS_QUE_REVISA)) {
		if (!Mapa.existeChunk(posicion)) break;
		const tile = Mapa.obtenerTile(posicion);
		if (visibles?.has(tile) && !sePuedePasar(actor, tile)) return false;
	}
	return true;
}

/** Si el actor ya sabe que no puede pisar el destino (y no está al lado), lo cambia por el lugar más cercano del chunk. */
function reubicarDestino(actor: Entidad, actividad: Actividad): void {
	if (!recuerda(actor, actividad.origen) || seViajaPorLaPosicion(actor, actividad.origen)) return;
	if (distanciaEntre(actor.posicion, actividad.origen) <= 1) return;
	const nuevo = destinoCercaDe(actor, actividad.origen);
	if (!nuevo) return;
	actividad.origen = nuevo;
	delete actividad.camino;
}

function paso(actor: Entidad, actividad: Actividad): string | void {
	reubicarDestino(actor, actividad);
	const destino = actividad.origen;
	let camino = actividad.camino;
	if (!sirveElCamino(actor, camino)) {
		camino = caminoDelViaje(actor, destino);
		if (!camino?.length) {
			delete actividad.camino;
			return SIN_CAMINO_CONOCIDO;
		}
	}
	let siguiente = Mapa.obtenerTile(camino[0]);
	if (siguiente.actorVisible && !puedeCambiarDeLugar(actor, siguiente) && !mismaPosicion(camino[0], destino)) {
		camino = caminoDelViaje(actor, destino, ocupadoALaVista(actor));
		if (!camino?.length || (Mapa.obtenerTile(camino[0]).actorVisible && !puedeCambiarDeLugar(actor, Mapa.obtenerTile(camino[0])))) {
			delete actividad.camino;
			return CAMINO_BLOQUEADO;
		}
		siguiente = Mapa.obtenerTile(camino[0]);
	}
	actividad.camino = camino;
	const forma = comoAtravesar(actor, siguiente);
	if (forma && forma !== 'romper') {
		// Abrir la puerta (o su cerradura, o destrabarla) es el turno; el paso queda para el siguiente.
		if (darUnPaso(actor, siguiente)) return undefined;
		delete actividad.camino;
		return CAMINO_BLOQUEADO;
	}
	// El fuego se propagó al camino: no lo cruza sin que el jugador lo decida (como el camino del clic).
	if (esPeligroso(actor, siguiente) && !mismaPosicion(camino[0], destino)) return FUEGO_EN_EL_CAMINO;
	camino.shift();
	if (darUnPaso(actor, siguiente)) return undefined;
	delete actividad.camino;
	return CAMINO_BLOQUEADO;
}

function progreso(actor: Entidad, actividad: Actividad): Progreso {
	const restante = actividad.camino?.length ?? (actividad.origen && actor.posicion ? distanciaEntre(actor.posicion, actividad.origen) : 0);
	const total = Math.max(actividad.total ?? restante, restante);
	const enCamino = total > 0 ? Math.min(1, Math.max(0, 1 - (restante / total))) : 1;
	const fraccion = llego(actor, actividad) ? 1 : enCamino;
	return { tipo: 'camino', fraccion, restante, total };
}

export const VIAJAR: DefinicionDeActividad = {
	id: 'viajar',
	verbo: 'travel',
	gerundio: 'Traveling',
	nombresDe: (actividad) => {
		if (actividad.recurso === undefined || !RegistroDeLocaciones.existe(actividad.recurso)) return undefined;
		const nombre = RegistroDeLocaciones.nombreDe(actividad.recurso);
		return { verbo: `travel to the ${ nombre }`, gerundio: `Traveling to the ${ nombre }` };
	},
	motivoParaNoHacer: (actor, { origen }) => (origen ? motivoParaIrA(actor, origen) : 'You don\'t know where to go.'),
	terminada: llego,
	progreso,
	paso,
	alRitmoDelCamino: true,
	esperaAlGrupo: true,
};

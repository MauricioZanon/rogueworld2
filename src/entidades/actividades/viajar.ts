import { Direcciones } from '../../mapa/Direcciones';
import { RegistroDeLocaciones } from '../../mapa/locaciones/RegistroDeLocaciones';
import Mapa from '../../mapa/Mapa';
import { distanciaEntre } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import Acciones from '../acciones/Acciones';
import { comoAtravesar } from '../acciones/puertas';
import type Entidad from '../Entidad';
import { esPeligroso, puedePisar } from '../transitabilidad';
import { caminoDelViaje, motivoParaIrA } from '../mapaDelMundo/caminoDelViaje';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, Progreso } from './Actividades';

/**
 * Viajar a un lugar del mapa del mundo (spec `specs/archivo/mapa-del-mundo.md`, MAPV-4 a MAPV-6): sigue el camino del viaje hasta el destino
 * (`origen`), un paso por turno, con los pasos por frame de las actividades. El camino (`camino`) no se guarda: se recalcula
 * si falta (al retomar, al cargar) o si el actor ya no está al lado de su próximo paso. No importa `Actividades` (sería un
 * ciclo): solo sus tipos.
 */

export const CAMINO_BLOQUEADO = 'the way is blocked';
export const SIN_CAMINO_CONOCIDO = 'you don\'t know a way there';
export const FUEGO_EN_EL_CAMINO = 'there\'s fire in the way';

function destinoDe(actividad: Actividad): Tile {
	return Mapa.obtenerTile(actividad.origen);
}

/** Llegó: está en el destino, o al lado de un destino ocupado o que dejó de ser transitable. */
function llego(actor: Entidad, actividad: Actividad): boolean {
	if (!actividad.origen || !actor.posicion) return true;
	const distancia = distanciaEntre(actor.posicion, actividad.origen);
	if (distancia === 0) return true;
	if (distancia > 1) return false;
	const destino = destinoDe(actividad);
	return !!destino.actor || !puedePisar(actor, destino.terreno);
}

/** Un tile con un actor que el viajero ve: lo rodea. */
function ocupadoALaVista(actor: Entidad): (tile: Tile) => boolean {
	const visibles = actor.visionComp?.tilesVisibles;
	return (tile) => !!tile.actor && tile.actor !== actor && !!visibles?.has(tile);
}

/** Un paso hacia el tile de al lado (o abrir la puerta que lo cierra): si consumió el turno. */
function darUnPaso(actor: Entidad, siguiente: Tile): boolean {
	const direccion = Direcciones.obtenerDireccionDesde(actor.posicion, siguiente.posicion);
	return !!direccion && Acciones.bump(actor, direccion);
}

/** Si el camino guardado sigue sirviendo: su próximo paso está al lado y se puede pisar (o abrir). */
function sirveElCamino(actor: Entidad, camino: Tile[] | undefined): boolean {
	if (!camino?.length) return false;
	const [siguiente] = camino;
	if (distanciaEntre(actor.posicion, siguiente.posicion) !== 1) return false;
	if (puedePisar(actor, siguiente.terreno)) return true;
	const forma = comoAtravesar(actor, siguiente);
	return !!forma && forma !== 'romper';
}

function paso(actor: Entidad, actividad: Actividad): string | void {
	const destino = destinoDe(actividad);
	let camino = actividad.camino;
	if (!sirveElCamino(actor, camino)) {
		camino = caminoDelViaje(actor, destino);
		if (!camino?.length) {
			delete actividad.camino;
			return SIN_CAMINO_CONOCIDO;
		}
	}
	if (camino[0].actor && camino[0] !== destino) {
		camino = caminoDelViaje(actor, destino, ocupadoALaVista(actor));
		if (!camino?.length || camino[0].actor) {
			delete actividad.camino;
			return CAMINO_BLOQUEADO;
		}
	}
	actividad.camino = camino;
	const siguiente = camino[0];
	const forma = comoAtravesar(actor, siguiente);
	if (forma && forma !== 'romper') {
		// Abrir la puerta (o su cerradura, o destrabarla) es el turno; el paso queda para el siguiente.
		if (darUnPaso(actor, siguiente)) return undefined;
		delete actividad.camino;
		return CAMINO_BLOQUEADO;
	}
	// El fuego se propagó al camino: no lo cruza sin que el jugador lo decida (como el camino del clic).
	if (esPeligroso(actor, siguiente) && siguiente !== destino) return FUEGO_EN_EL_CAMINO;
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
		const nombre = RegistroDeLocaciones.obtener(actividad.recurso).nombre;
		return { verbo: `travel to the ${ nombre }`, gerundio: `Traveling to the ${ nombre }` };
	},
	motivoParaNoHacer: (actor, { origen }) => (origen ? motivoParaIrA(actor, Mapa.obtenerTile(origen)) : 'You don\'t know where to go.'),
	terminada: llego,
	progreso,
	paso,
};

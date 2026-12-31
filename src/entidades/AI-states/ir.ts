import { Direcciones } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { esPeligroso } from '../transitabilidad';
import { siguientePaso } from './MeleeCombatAI';

/**
 * A más tiles que estos va por tramos: el camino entero pasa de `MAX_NODOS_PERSECUCION`, y un guardia que persiguió a alguien lejos se quedaba ahí
 * para siempre, buscándolo de nuevo en cada turno.
 */
const TRAMO = 20;
/** Lo más corto que se achica un tramo si donde termina no se puede pisar. */
const TRAMO_MINIMO = 8;

/** Hasta dónde ir ahora: el destino o, si está lejos, el tile que se pueda pisar de un tramo en línea recta. */
export function finDelTramo(entidad: Entidad, destino: PosicionLocal): PosicionLocal {
	const distancia = distanciaEntre(entidad.posicion, destino);
	if (distancia <= TRAMO || entidad.posicion.cz !== destino.cz) return destino;
	const desde = obtenerGlobal(entidad.posicion);
	const hasta = obtenerGlobal(destino);
	for (let largo = TRAMO; largo >= TRAMO_MINIMO; largo--) {
		const parte = largo / distancia;
		const lugar = obtenerLocal({ x: Math.round(desde.x + ((hasta.x - desde.x) * parte)), y: Math.round(desde.y + ((hasta.y - desde.y) * parte)), z: desde.z });
		const tile = Mapa.obtenerTile(lugar);
		if (tile.estaLibre(entidad) && !esPeligroso(entidad, tile)) return lugar;
	}
	return destino;
}

/** Un paso hacia el destino (abriendo las puertas del camino); si ya llegó, si no hay camino o alguien lo tapa, espera. */
export function ir(entidad: Entidad, destino: PosicionLocal): boolean {
	if (distanciaEntre(entidad.posicion, destino) === 0) {
		return Acciones.esperar(entidad);
	}
	const paso = siguientePaso(entidad, finDelTramo(entidad, destino));
	if (!paso || paso.actor) {
		return Acciones.esperar(entidad);
	}
	return Acciones.bump(entidad, Direcciones.obtenerDireccionDesde(entidad.posicion, paso.posicion)) || Acciones.esperar(entidad);
}

import Mapa from '../../mapa/Mapa';
import Acciones from '../acciones/Acciones';
import Entidad from '../Entidad';
import { pelearADistancia } from './ADistanciaAI';
import AIState from './AIState';
import { curarAliado } from './CuranderoAI';
import { hechizoContra } from './magiaDeLaIA';
import { enemigoALaVista } from './percepcion';
import { reaccionar } from './reflejos';

/**
 * Pelea con hechizos (`mago`, MAGN-4 de `specs/archivo/38-contenido-magico.md`): el chamán goblin y el nigromante. Antes que nada, se cura
 * (con un item o un hechizo) o huye (`reaccionar`); después cura con items al aliado herido, como el `curandero`; después le
 * lanza al enemigo más cercano el primer hechizo que le sirve (`hechizoContra`) y, si no, pelea como `aDistancia`.
 */
export default class MagoAI implements AIState {

	public actuar(entidad: Entidad): boolean {
		return reaccionar(entidad) ?? curarAliado(entidad) ?? lanzarContraElEnemigo(entidad) ?? pelearADistancia(entidad);
	}

}

/** Le lanza al enemigo más cercano que ve el primer hechizo que le sirve (y devuelve si consumió el turno), o `null`. */
export function lanzarContraElEnemigo(entidad: Entidad): boolean | null {
	const enemigo = enemigoALaVista(entidad);
	if (!enemigo) return null;
	const hechizo = hechizoContra(entidad, enemigo);
	if (!hechizo) return null;
	entidad.aiComp.ultimaPosicionVista = { ...enemigo.posicion };
	return Acciones.lanzar(entidad, { hechizo: hechizo.id }, Mapa.obtenerTile(enemigo.posicion));
}

import datosEntidades from '../assets/entidades.json';
import Entidad from './Entidad';
import { normalizarEntidades } from './normalizarEntidades';

export default class EntidadRepository {

	/**
	 * Las entidades de `entidades.json`, validadas y normalizadas (ver `normalizarEntidades`).
	 * El JSON viene en el bundle (el renderer no tiene acceso a `fs`), así que no depende del directorio de trabajo.
	 */
	public static obtenerEntidades(): Entidad[] {
		// Copia profunda: el módulo del JSON es uno solo, y las entidades devueltas se pueden modificar.
		return normalizarEntidades(JSON.parse(JSON.stringify(datosEntidades)));
	}

}

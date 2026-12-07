import { ARCHIVOS_DE_DATOS } from '../datos';
import { cargarDefiniciones, DefinicionesCargadas } from '../datos/cargarDefiniciones';
import Entidad from './Entidad';

export default class EntidadRepository {

	/**
	 * Las definiciones de los archivos de `src/datos/`, validadas y con la herencia resuelta (ver
	 * `cargarDefiniciones`), y los ids de las abstractas. Los JSON vienen en el bundle (el renderer no tiene acceso
	 * a `fs`), así que no dependen del directorio de trabajo.
	 */
	public static obtenerDefiniciones(): DefinicionesCargadas {
		// Copia profunda: los módulos de los JSON son únicos, y las entidades devueltas se pueden modificar.
		return cargarDefiniciones(JSON.parse(JSON.stringify(ARCHIVOS_DE_DATOS)));
	}

	/** Solo las definiciones que se pueden usar (sin las abstractas). */
	public static obtenerEntidades(): Entidad[] {
		return EntidadRepository.obtenerDefiniciones().definiciones;
	}

}

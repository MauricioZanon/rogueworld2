import fs from "fs";
import Entidad from './Entidad';
import { normalizarEntidades } from './normalizarEntidades';

const pathArchivoEntidades = './src/assets/entidades.json';

export default class EntidadRepository {

	/** Lee `entidades.json`, lo valida y lo normaliza (ver `normalizarEntidades`). */
	public static obtenerEntidades(): Entidad[] {
		const data: string = fs.readFileSync(pathArchivoEntidades, "utf8");
		return normalizarEntidades(JSON.parse(data.toString()));
	}

	/** Agrega `nuevaEntidad` a `entidades` (o la reemplaza si ya tiene id) y guarda la lista en `entidades.json`. */
	public static persistirEntidades(nuevaEntidad: Entidad, entidades: Entidad[]): void {
		if (nuevaEntidad.id >= 0) {
			EntidadRepository.sobreescribirNuevaEntidadEnLista(entidades, nuevaEntidad);
		} else {
			EntidadRepository.agregarNuevaEntidadALaLista(entidades, nuevaEntidad);
		}
		// Los Sets no se pueden guardar en JSON: se guardan los flags como array.
		const entidadesSerializables = entidades.map((entidad) => ({ ...entidad, flags: Array.from(entidad.flags) }));
		fs.writeFileSync(pathArchivoEntidades, JSON.stringify(entidadesSerializables, null, '\t'));
	}

	private static sobreescribirNuevaEntidadEnLista(entidades: Entidad[], entidad: Entidad): void {
		for (let i = 0; i < entidades.length; i++) {
			if (entidades[i].id === entidad.id) {
				entidades[i] = entidad;
				return;
			}
		}
	}

	private static agregarNuevaEntidadALaLista(entidades: Entidad[], nuevaEntidad: Entidad): void {
		nuevaEntidad.id = EntidadRepository.buscarIdSinUsar(entidades);
		entidades.push(nuevaEntidad);
	}

	private static buscarIdSinUsar(entidades: Entidad[]): number {
		const ids: number[] = entidades.map((entidad) => entidad.id);
		let nuevoId = 1;
		while (ids.includes(nuevoId)) {
			nuevoId++;
		}
		return nuevoId;
	}
}

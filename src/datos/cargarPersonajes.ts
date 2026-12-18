import { cargarLista } from './cargarLista';
import { rutaDelId } from './cargarTraits';
import { DatosPersonaje, esquemaPersonaje } from './esquemas/personajes';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de personajes armados: `personajes.json` o los de la carpeta `personajes/`. */
export const TIPO_PERSONAJES = 'personajes';

export type PersonajesCargados = {
	/** En el orden de los archivos. */
	personajes: DatosPersonaje[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/** Los ids que pueden nombrar los personajes armados: los de las razas, los trasfondos y los traits válidos. */
export type ReferenciasDePersonajes = {
	razas: Set<string>,
	trasfondos: Set<string>,
	traits: Set<string>,
};

/**
 * Valida los personajes armados (`esquemaPersonaje`, spec `specs/archivo/28-creacion-de-personaje.md`, CRD-3): cada uno con su esquema, que
 * los ids no se repitan, que la raza, el trasfondo y los traits existan y que haya a lo sumo un recomendado. Que cada uno
 * sea una elección válida (los puntos, las exclusiones) lo verifica un test. No lanza errores: los devuelve.
 */
export function cargarPersonajes(archivos: ArchivoDeDatos[], referencias: ReferenciasDePersonajes): PersonajesCargados {
	const { elementos, errores } = cargarLista(archivos, esquemaPersonaje, 'personajes');
	elementos.forEach((personaje) => {
		const prefijo = `${ rutaDelId(archivos, personaje.id, TIPO_PERSONAJES) }: ${ personaje.id }`;
		if (!referencias.razas.has(personaje.raza)) {
			errores.push(`${ prefijo }: raza: no existe la raza: ${ personaje.raza }`);
		}
		if (!referencias.trasfondos.has(personaje.trasfondo)) {
			errores.push(`${ prefijo }: trasfondo: no existe el trasfondo: ${ personaje.trasfondo }`);
		}
		(personaje.traits ?? []).forEach((id, i) => {
			if (!referencias.traits.has(id)) {
				errores.push(`${ prefijo }: traits.${ i }: no existe el trait: ${ id }`);
			}
		});
	});
	const recomendados = elementos.filter(({ recomendado }) => recomendado);
	if (recomendados.length > 1) {
		errores.push(`${ TIPO_PERSONAJES }.json: recomendado: hay más de un personaje recomendado (${ recomendados.map(({ id }) => id).join(', ') })`);
	}
	return { personajes: elementos, errores };
}

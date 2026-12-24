import type Entidad from '../../../entidades/Entidad';
import { presentacionDe } from '../../../entidades/mapaDelMundo/variantes';
import { biomaDeLaZona } from '../../../mapa/biomas/biomas';
import { locacionEn } from '../../../mapa/locaciones/locaciones';
import { nivelDelMundo, peligroDelNivel } from '../../../mapa/nivelDelMundo';
import { ChunkPos, PosicionLocal } from '../../../mapa/Posicion';
import { RegistroDeFauna } from '../../../mapa/registroDeFauna';
import { NombreConDescripcion, TextoConTitulo, ZonaMostrada } from '../../../store/store';

/** Lo que muestra el sidebar en el primer subsuelo, que es igual en todo el mundo. Más abajo, el bioma y la profundidad. */
export const ZONA_BAJO_TIERRA: Readonly<NombreConDescripcion> = Object.freeze({ nombre: 'Underground', descripcion: 'Caves and tunnels below the surface.' });
/** Por qué unos lugares son más peligrosos que otros: el `title` de la línea del peligro. */
export const TITULO_DEL_PELIGRO = 'Lands farther from where you started, and deeper underground, are more dangerous. What you haven\'t explored yet grows more dangerous with time.';

/**
 * El peligro de un chunk, para el sidebar y el mapa del mundo (NVU de `specs/archivo/57-niveles-del-mundo.md`): `Danger: moderate`. Es el de
 * la fecha en que se pobló (en el primer subsuelo, la de la superficie que tiene encima) o, si todavía no se exploró, el de ahora (AMI-2 de
 * `specs/archivo/58-amenaza-creciente.md`).
 */
export function textoDelPeligro(chunk: ChunkPos): string {
	const pobladoEn = RegistroDeFauna.pobladoEn({ cx: chunk.cx, cy: chunk.cy, cz: chunk.cz > 1 ? chunk.cz : 0 });
	return `Danger: ${ peligroDelNivel(nivelDelMundo(chunk, pobladoEn)) }`;
}

/**
 * Dónde está el jugador, para el sidebar (spec `specs/archivo/29-biomas.md`, BIOI-1): en la superficie, el bioma de la zona (sin la mezcla
 * del borde: no parpadea al caminar por él), con mayúscula inicial y su descripción; en el primer subsuelo, `Underground`, y más abajo, su bioma y la profundidad
 * (`Fungal caverns, depth 3`: SUU-1 de `specs/archivo/63-subsuelo-profundo.md`). Si está en una locación
 * (`specs/archivo/30-locaciones-procedurales.md`, LOCI-2, en cualquier nivel), también su nombre y su descripción, en `lugar`:
 * los de su variante, si el actor la conoce (VARI-1d de `specs/archivo/47-variantes-de-locaciones.md`). Siempre, el peligro del lugar.
 */
export function zonaParaElSidebar(posicion: PosicionLocal | undefined, actor?: Entidad): ZonaMostrada | null {
	if (!posicion) return null;
	const zona = nombreDeLaZona(posicion);
	const peligro: TextoConTitulo = { texto: textoDelPeligro(posicion), titulo: TITULO_DEL_PELIGRO };
	const locacion = locacionEn(posicion);
	if (!locacion) return { ...zona, peligro };
	return { ...zona, peligro, lugar: conMayuscula(presentacionDe(locacion, actor)) };
}

function nombreDeLaZona(posicion: PosicionLocal): NombreConDescripcion {
	if (posicion.cz === 1) return ZONA_BAJO_TIERRA;
	const { nombre, descripcion } = conMayuscula(biomaDeLaZona(posicion));
	return { nombre: posicion.cz > 1 ? `${ nombre }, depth ${ posicion.cz }` : nombre, descripcion };
}

function conMayuscula({ nombre, descripcion }: NombreConDescripcion): NombreConDescripcion {
	return { nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), descripcion };
}

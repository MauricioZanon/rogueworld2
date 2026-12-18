import type Entidad from '../../../entidades/Entidad';
import { presentacionDe } from '../../../entidades/mapaDelMundo/variantes';
import { biomaDeLaZona } from '../../../mapa/biomas/biomas';
import { locacionEn } from '../../../mapa/locaciones/locaciones';
import { PosicionLocal } from '../../../mapa/Posicion';
import { NombreConDescripcion, ZonaMostrada } from '../../../store/store';

/** Lo que muestra el sidebar bajo tierra, que no tiene biomas todavía. */
export const ZONA_BAJO_TIERRA: Readonly<ZonaMostrada> = Object.freeze({ nombre: 'Underground', descripcion: 'Caves and tunnels below the surface.' });

/**
 * Dónde está el jugador, para el sidebar (spec `specs/archivo/29-biomas.md`, BIOI-1): en la superficie, el bioma de la zona (sin la mezcla
 * del borde: no parpadea al caminar por él), con mayúscula inicial y su descripción; bajo tierra, `Underground`. Si está en una locación
 * (`specs/archivo/30-locaciones-procedurales.md`, LOCI-2, en cualquier nivel), también su nombre y su descripción, en `lugar`:
 * los de su variante, si el actor la conoce (VARI-1d de `specs/archivo/47-variantes-de-locaciones.md`).
 */
export function zonaParaElSidebar(posicion: PosicionLocal | undefined, actor?: Entidad): ZonaMostrada | null {
	if (!posicion) return null;
	const zona: NombreConDescripcion = posicion.cz > 0 ? ZONA_BAJO_TIERRA : conMayuscula(biomaDeLaZona(posicion));
	const locacion = locacionEn(posicion);
	if (!locacion) return zona;
	return { ...zona, lugar: conMayuscula(presentacionDe(locacion, actor)) };
}

function conMayuscula({ nombre, descripcion }: NombreConDescripcion): NombreConDescripcion {
	return { nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), descripcion };
}

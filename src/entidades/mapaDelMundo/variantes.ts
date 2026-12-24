// Solo tipos: `locaciones.ts` importa este archivo (el poblador anota la variante de la locación en la que entra el jugador).
import type { Locacion } from '../../mapa/locaciones/locaciones';
import { claveDeRegion, RegionPos } from '../../mapa/locaciones/regiones';
import type Entidad from '../Entidad';

/**
 * Qué variantes conoce un actor (spec `specs/archivo/47-variantes-de-locaciones.md`, VARI-1): las de las locaciones en las que entró y las que le
 * contaron, en `actor.variantesConocidas`. Hasta entonces, una cueva inundada es una `cave` más.
 */

/** Si sabe de qué variante es la locación: si entró o si se lo contaron. */
export function conoceLaVariante(actor: Entidad | null | undefined, { region }: Pick<Locacion, 'region'>): boolean {
	const clave = claveDeRegion(region);
	return !!actor?.variantesConocidas?.some((otra) => claveDeRegion(otra) === clave);
}

/** Anota la región entre las que conoce el actor, si no estaba. Devuelve si la agregó. */
export function aprenderLaVariante(actor: Entidad, region: RegionPos): boolean {
	if (conoceLaVariante(actor, { region })) return false;
	actor.variantesConocidas = [...(actor.variantesConocidas ?? []), { rx: region.rx, ry: region.ry }];
	return true;
}

/** Cómo se le muestra la locación al actor (VARI-1d): con lo de su variante, si tiene y la conoce, o con lo de su tipo. */
export function presentacionDe({ region, tipo, variante }: Locacion, actor: Entidad | null | undefined): { id: string, nombre: string, descripcion: string } {
	const { id, nombre, descripcion } = variante && conoceLaVariante(actor, { region }) ? variante : tipo;
	return { id, nombre, descripcion };
}

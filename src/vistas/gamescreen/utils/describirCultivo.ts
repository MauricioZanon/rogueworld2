import type { DatosContenedor } from '../../../datos/esquemas/componentes';
import Definiciones from '../../../entidades/Definiciones';
import type Entidad from '../../../entidades/Entidad';
import { correRiesgoDeHelada, msHastaMadurar } from '../../../mapa/rebrotes';
import type Tile from '../../../mapa/Tile';
import { Estacion, MS_POR_DIA_DE_JUEGO, NOMBRES_DE_ESTACIONES } from '../../../utils/tiempo/calendario';

/** Los textos de los cultivos y de lo que conserva (spec `specs/archivo/55-agricultura-y-conservacion.md`, punto 6). */

/** `spring, summer and autumn`. */
export function listaDeEstaciones(estaciones: readonly Estacion[]): string {
	const nombres = estaciones.map((estacion) => NOMBRES_DE_ESTACIONES[estacion]);
	return nombres.length > 1 ? `${ nombres.slice(0, -1).join(', ') } and ${ nombres[nombres.length - 1] }` : nombres[0];
}

/**
 * El cultivo del tile (AGRU-2): `Wheat, growing. Ready in about 12 days.` y, si lo que le falta cae en días de helada, `A frost would kill
 * it.`. Si no es un cultivo que crece, nada.
 */
export function describirCultivo(tile: Tile): string[] {
	const falta = msHastaMadurar(tile);
	if (falta === null) return [];
	const dias = Math.max(1, Math.round(falta / MS_POR_DIA_DE_JUEGO));
	const etapa = esBrote(tile.feature) ? 'sprouting' : 'growing';
	const cultivo = nombreDelCultivo(tile.feature);
	return [
		`${ cultivo.charAt(0).toUpperCase() }${ cultivo.slice(1) }, ${ etapa }. Ready in about ${ dias } ${ dias === 1 ? 'day' : 'days' }.`,
		...(correRiesgoDeHelada(tile) ? ['A frost would kill it.'] : []),
	];
}

/** Lo que dice una semilla de lo que da: `Sow it on tilled soil: wheat, ripe after 30 days of spring and summer.` */
export function describirSemilla(semilla: Entidad): string {
	const brote = Definiciones.obtener(semilla.semillaComp.cultivo);
	const dias = etapasDe(brote).reduce((total, etapa) => total + (etapa.crece?.dias ?? 0), 0);
	const { estaciones } = brote.crece;
	return `Sow it on tilled soil: ${ nombreDelCultivo(brote) }, ripe after ${ dias } days${ estaciones ? ` of ${ listaDeEstaciones(estaciones) }` : '' }.`;
}

/** Cuánto más dura la comida en el contenedor, si la conserva: `Food keeps 2 times longer inside.` */
export function describirConservacion(contenedor: DatosContenedor | undefined): string[] {
	if (!contenedor?.conservacion || contenedor.conservacion >= 1) return [];
	return [`Food keeps ${ Math.round(10 / contenedor.conservacion) / 10 } times longer inside.`];
}

/** La etapa y las que le siguen, hasta la madura. */
function etapasDe(etapa: Entidad): Entidad[] {
	return etapa.crece ? [etapa, ...etapasDe(Definiciones.obtener(etapa.crece.a))] : [etapa];
}

/** Lo que da el cultivo al madurar: `wheat`, `turnips`. */
function nombreDelCultivo(etapa: Entidad): string {
	const madura = etapasDe(etapa).pop();
	const da = madura.recoleccion?.da[0];
	const { nombre, plural, incontable } = Definiciones.obtener(da?.id ?? madura.id).nombreComp;
	return incontable ? nombre : plural ?? nombre;
}

/** Si es la primera etapa: la que pone una semilla. */
function esBrote(etapa: Entidad): boolean {
	return Definiciones.todas().some(({ semillaComp }) => semillaComp?.cultivo === etapa.id);
}

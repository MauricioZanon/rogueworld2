import { DatosHechizo } from '../../datos/esquemas/hechizos';
import Mapa from '../../mapa/Mapa';
import { motivoParaNoLanzar } from '../acciones/Lanzar';
import { vidaQueFalta } from '../acciones/Usar';
import { Efectos } from '../efectos/Efectos';
import type Entidad from '../Entidad';
import { sonEnemigos } from '../Facciones';
import { hechizosConocidos } from '../magia/conocimiento';
import { alcanzados, esDañino } from '../magia/hechizos';

/**
 * Qué hechizos lanza la IA (spec `specs/archivo/38-contenido-magico.md`, punto 1): decide, no actúa. Solo de memoria (los que conoce:
 * `hechizosIniciales`), en el orden de sus datos.
 */

/** Los objetivos de los hechizos que la IA lanza contra un enemigo: los que apuntan a un actor, a una dirección o a un área. */
const OBJETIVOS_DE_ATAQUE: readonly DatosHechizo['objetivo'][] = ['actor', 'direccion', 'area'];

/**
 * El primer hechizo que conoce el actor que sirve contra el enemigo (MAGN-2), o `null`: dañino, de un objetivo de ataque, que se
 * puede lanzar sobre su tile, que lo alcanza, que no alcanza a nadie que no sea enemigo del actor y que, si no hace daño, le
 * aplica algún efecto que no tiene.
 */
export function hechizoContra(actor: Entidad, enemigo: Entidad): DatosHechizo | null {
	if (!actor.posicion || !enemigo.posicion) return null;
	const tile = Mapa.obtenerTile(enemigo.posicion);
	for (const hechizo of hechizosConocidos(actor)) {
		if (!esDañino(hechizo) || !OBJETIVOS_DE_ATAQUE.includes(hechizo.objetivo)) continue;
		if (motivoParaNoLanzar(actor, { hechizo: hechizo.id }, tile)) continue;
		const { actores } = alcanzados(actor, hechizo, tile);
		if (!actores.includes(enemigo) || actores.some((otro) => otro === actor || !sonEnemigos(actor, otro))) continue;
		if (!hechizo.hace.daño && (hechizo.hace.aplica ?? []).every((id) => Efectos.tiene(enemigo, id))) continue;
		return hechizo;
	}
	return null;
}

/**
 * El primero de sus hechizos propios que puede lanzar y le sirve para curarse (MAGN-3), o `null`: le cura vida que le falta o le
 * quita un efecto perjudicial que tiene.
 */
export function hechizoParaCurarse(actor: Entidad): DatosHechizo | null {
	for (const hechizo of hechizosConocidos(actor)) {
		if (hechizo.objetivo !== 'propio' || motivoParaNoLanzar(actor, { hechizo: hechizo.id })) continue;
		const cura = !!hechizo.hace.curacion && vidaQueFalta(actor) > 0;
		const quita = (hechizo.hace.quita ?? []).some((id) => Efectos.tiene(actor, id) && Efectos.obtener(id).perjudicial);
		if (cura || quita) return hechizo;
	}
	return null;
}

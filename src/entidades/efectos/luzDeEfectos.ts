import { FuentesDeLuz } from '../../mapa/fuentesDeLuz';
import type Entidad from '../Entidad';
import { efectosConcedidos } from './concedidos';
import { RegistroDeEfectos } from './RegistroDeEfectos';

/**
 * La luz de los efectos (HEZ-7 de `specs/archivo/34-mana-y-hechizos.md`): quien tiene un efecto con `luz` ilumina como si llevara una luz
 * encendida. Sin dependencias de `Efectos` ni de `luces.ts`, para que los dos lo importen sin ciclos.
 */

/** El radio de la luz más grande de sus efectos, o 0: los activos y los que le concede lo que tiene puesto (MAGI-2). */
export function radioDeLuzDeEfectos(actor: Entidad): number {
	const ids = [...(actor.efectos ?? []).map(({ id }) => id), ...efectosConcedidos(actor)];
	return ids.reduce((radio, id) => Math.max(radio, RegistroDeEfectos.obtener(id).luz?.radio ?? 0), 0);
}

/** Si da luz: lleva puesta una luz encendida o tiene un efecto con luz. */
export function daLuz(actor: Entidad): boolean {
	const equipo = Object.values(actor.inventarioComp?.equipo ?? {});
	return equipo.some((item) => item?.luzComp && item.encendida) || radioDeLuzDeEfectos(actor) > 0;
}

/** Lo registra como portador de luz si da luz, o lo quita (ver `FuentesDeLuz`). */
export function actualizarPortador(actor: Entidad): void {
	FuentesDeLuz.actualizarPortador(actor, daLuz(actor));
}

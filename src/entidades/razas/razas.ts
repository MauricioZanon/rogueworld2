import { DatosRaza } from '../../datos/esquemas/razas';
import type Entidad from '../Entidad';
import type { Modificador } from '../stats/tipos';
import { RegistroDeRazas } from './RegistroDeRazas';

/**
 * Lo que la raza le hace a un actor (spec `specs/archivo/26-razas.md`). El único estado es el id (`actor.raza`): lo demás se lee de
 * los datos en cada uso, como las skills, así que rebalancear `razas.json` llega a las partidas guardadas. Sin
 * dependencias de `Stats`, que lo importa.
 */

/** La fuente de los modificadores de una raza. */
export function fuenteDeLaRaza(id: string): string {
	return `raza:${ id }`;
}

/** Los datos de la raza del actor, o `undefined` si no tiene. */
export function razaDe(entidad: Entidad): DatosRaza | undefined {
	return entidad.raza === undefined ? undefined : RegistroDeRazas.obtener(entidad.raza);
}

/** Los modificadores de su raza (RAZ-2), con su fuente y el nombre de la raza, en el orden de los datos. */
export function modificadoresDeRaza(entidad: Entidad): readonly Modificador[] {
	const raza = razaDe(entidad);
	if (!raza) return SIN_MODIFICADORES;
	let suyos = porRaza.get(raza);
	if (!suyos) {
		suyos = (raza.modificadores ?? []).map(({ stat, tipo, valor }) => ({ fuente: fuenteDeLaRaza(raza.id), nombre: raza.nombre, stat, tipo, valor }));
		porRaza.set(raza, suyos);
	}
	return suyos;
}

const SIN_MODIFICADORES: readonly Modificador[] = Object.freeze([]);
/** Los de cada raza, por sus datos (que son otros al recargar): se leen con cada stat. */
const porRaza = new WeakMap<DatosRaza, readonly Modificador[]>();

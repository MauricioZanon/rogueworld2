import { DatosTrait } from '../../datos/esquemas/traits';
import { Flag } from '../../types/types';
import type Entidad from '../Entidad';
import { RegistroDeRazas } from '../razas/RegistroDeRazas';
import type { Modificador } from '../stats/tipos';
import { RegistroDeTraits } from './RegistroDeTraits';

/**
 * Lo que los traits le hacen a un actor (spec `specs/archivo/27-traits.md`). El único estado son los ids elegidos (`actor.traits`): los
 * innatos salen de su raza y lo demás se lee de los datos en cada uso, como la raza. Sin dependencias de `Stats`, que lo
 * importa.
 */

/** La fuente de los modificadores de un trait. */
export function fuenteDelTrait(id: string): string {
	return `trait:${ id }`;
}

/** Los ids de los traits innatos de la raza (o ninguno, sin raza). */
export function traitsInnatos(raza: string | undefined): string[] {
	return raza === undefined ? [] : [...(RegistroDeRazas.obtener(raza).traits ?? [])];
}

/**
 * Los ids en el orden de los datos y sin repetir (TRA-1). Lanza `Trait desconocido: <id>` si uno no existe.
 */
export function ordenarTraits(ids: readonly string[]): string[] {
	ids.forEach((id) => RegistroDeTraits.obtener(id));
	return RegistroDeTraits.todos().map(({ id }) => id).filter((id) => ids.includes(id));
}

/** Los datos de sus traits (TRA-1): primero los innatos de su raza y después los elegidos, sin repetir. */
export function traitsDe(entidad: Entidad): DatosTrait[] {
	const elegidos = entidad.traits ?? [];
	if (entidad.raza === undefined && elegidos.length === 0) return [];
	const innatos = traitsInnatos(entidad.raza);
	return [...innatos, ...elegidos.filter((id) => !innatos.includes(id))].map((id) => RegistroDeTraits.obtener(id));
}

/** Los modificadores de sus traits (TRA-2), con su fuente y el nombre del trait, en el orden de `traitsDe`. */
export function modificadoresDeTraits(entidad: Entidad): readonly Modificador[] {
	const traits = traitsDe(entidad);
	return traits.length === 0 ? SIN_MODIFICADORES : traits.flatMap((trait) => modificadoresDelTrait(trait));
}

const SIN_MODIFICADORES: readonly Modificador[] = Object.freeze([]);
/** Los de cada trait, por sus datos (que son otros al recargar): se leen con cada stat. */
const porTrait = new WeakMap<DatosTrait, readonly Modificador[]>();

function modificadoresDelTrait(trait: DatosTrait): readonly Modificador[] {
	let suyos = porTrait.get(trait);
	if (!suyos) {
		suyos = (trait.modificadores ?? []).map(({ stat, tipo, valor }) => ({ fuente: fuenteDelTrait(trait.id), nombre: trait.nombre, stat, tipo, valor }));
		porTrait.set(trait, suyos);
	}
	return suyos;
}

/** Lo que multiplican sus traits el ritmo al que crece la necesidad (TRA-3): 1 si ninguno dice nada. */
export function ritmoPorTraits(entidad: Entidad, necesidad: string): number {
	return traitsDe(entidad).reduce((producto, trait) => producto * (trait.necesidades?.[necesidad] ?? 1), 1);
}

/**
 * Los flags de la definición con los que agregan y quitan sus traits (TRA-4), o `null` si ningún trait cambia flags (el
 * actor usa el conjunto de su definición).
 */
export function flagsConTraits(flags: ReadonlySet<Flag>, traits: DatosTrait[]): Set<Flag> | null {
	const cambian = traits.filter((trait) => trait.agregaFlags?.length || trait.quitaFlags?.length);
	if (cambian.length === 0) return null;
	const resultado = new Set(flags);
	cambian.forEach((trait) => {
		(trait.agregaFlags ?? []).forEach((flag) => resultado.add(flag));
		(trait.quitaFlags ?? []).forEach((flag) => resultado.delete(flag));
	});
	return resultado;
}

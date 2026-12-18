import type { DatosTrait } from '../../datos/esquemas/traits';

/**
 * Las reglas de los datos de los traits (spec `specs/archivo/27-traits.md`), sin dependencias: las usan la carga de los datos
 * (`datos/cargarTraits.ts`, `datos/cargarRazas.ts`), la elección (`eleccion.ts`) y la interfaz.
 */

/** Si los dos traits no se pueden tener juntos: la exclusión vale en los dos sentidos. */
export function seExcluyen(a: DatosTrait, b: DatosTrait): boolean {
	return (a.excluye ?? []).includes(b.id) || (b.excluye ?? []).includes(a.id);
}

/** Si un actor de esa raza (o sin raza) puede tener el trait: por `razas` (las únicas) y `excluyeRazas`. */
export function razaLoPermite(trait: DatosTrait, raza: string | undefined): boolean {
	if (trait.razas && (raza === undefined || !trait.razas.includes(raza))) return false;
	return raza === undefined || !(trait.excluyeRazas ?? []).includes(raza);
}

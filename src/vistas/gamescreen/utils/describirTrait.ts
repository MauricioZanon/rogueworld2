import { DatosTrait } from '../../../datos/esquemas/traits';
import { RegistroDeRazas } from '../../../entidades/razas/RegistroDeRazas';
import { RegistroDeTraits } from '../../../entidades/traits/RegistroDeTraits';
import { seExcluyen } from '../../../entidades/traits/reglas';
import { Flag } from '../../../types/types';
import { lineaDeModificador, lineasDeNecesidades } from './describirRaza';

/** Qué quiere decir para el jugador tener o no tener un flag (los demás se nombran tal cual). */
const FLAGS: Partial<Record<Flag, { tiene: string, sinEl: string }>> = {
	LEE: { tiene: 'Can read.', sinEl: 'Can\'t read: only learns from drawings.' },
	ABRE_PUERTAS: { tiene: 'Can open doors.', sinEl: 'Can\'t open doors.' },
	NADA: { tiene: 'Can swim across deep water.', sinEl: 'Can\'t swim.' },
};

/**
 * Lo que cambia el trait (TRI-2 de `specs/archivo/27-traits.md`), una línea por cosa y en el orden de los datos, como `describirRaza`: los
 * stats (`+4 Vision`), el ritmo de las necesidades y los flags (`Can't read: only learns from drawings.`). Lo usan la ventana de
 * partida nueva y la pantalla del personaje.
 */
export function describirTrait(trait: DatosTrait): string[] {
	return [
		...(trait.modificadores ?? []).map(lineaDeModificador),
		...lineasDeNecesidades(trait.necesidades),
		...(trait.agregaFlags ?? []).map((flag) => FLAGS[flag]?.tiene ?? `Gains ${ flag }.`),
		...(trait.quitaFlags ?? []).map((flag) => FLAGS[flag]?.sinEl ?? `Loses ${ flag }.`),
	];
}

/**
 * Con qué no se puede tener el trait (TRI-2): los traits que lo excluyen o que excluye (en los dos sentidos, en el orden de los
 * datos) y las razas.
 */
export function restriccionesDelTrait(trait: DatosTrait): string[] {
	return [
		...RegistroDeTraits.todos().filter((otro) => otro.id !== trait.id && seExcluyen(otro, trait)).map((otro) => `Can't go with ${ otro.nombre }.`),
		...(trait.razas ? [`Only available to the ${ trait.razas.map(nombreDeRaza).join(' or ') } race.`] : []),
		...(trait.excluyeRazas ?? []).map((id) => `Not available to the ${ nombreDeRaza(id) } race.`),
	];
}

function nombreDeRaza(id: string): string {
	return RegistroDeRazas.existe(id) ? RegistroDeRazas.obtener(id).nombre : id;
}

import { AtributosElegidos, PUNTOS_DE_CREACION, costoDeAtributos } from '../creacion/puntos';
import { RegistroDeRazas } from '../razas/RegistroDeRazas';
import { RegistroDeTraits } from './RegistroDeTraits';
import { seExcluyen } from './reglas';
import { traitsInnatos } from './traits';

/**
 * Elegir los traits al crear el personaje (spec `specs/archivo/27-traits.md`, punto 3): los puntos, las exclusiones y las razas. Los
 * puntos son los de la creación (`creacion/puntos.ts`), que comparten con los atributos (CRC-3 de `specs/archivo/28-creacion-de-personaje.md`). Lo usan la
 * ventana de partida nueva (para habilitar cada opción con su motivo) y `comenzarNuevaPartida` (para no empezar con una
 * elección inválida). Un actor puede tener cualquier combinación: estas son reglas de la creación, no de los actores.
 */

/** Lo más que pueden dar los defectos, en total (TRE-2). */
export const MAXIMO_DE_PUNTOS_POR_DEFECTOS = 4;

/**
 * La raza (sus traits innatos ya están: no se eligen) y los traits elegidos, en el orden en que se eligieron, y los atributos
 * elegidos, que gastan o dan puntos del mismo fondo.
 */
export type EleccionDeTraits = {
	raza?: string,
	traits: readonly string[],
	atributos?: AtributosElegidos,
};

/** Lo que dan los defectos elegidos (TRE-1). */
export function puntosPorDefectos({ traits }: EleccionDeTraits): number {
	return traits.map((id) => RegistroDeTraits.obtener(id).costo).filter((costo) => costo < 0).reduce((total, costo) => total - costo, 0);
}

/**
 * Los puntos que quedan (TRE-1, CRC-1): los de la creación menos el costo de los traits elegidos (los defectos suman) y el de
 * los atributos (los bajados suman).
 */
export function puntosRestantes({ traits, atributos }: EleccionDeTraits): number {
	return traits.reduce((restantes, id) => restantes - RegistroDeTraits.obtener(id).costo, PUNTOS_DE_CREACION - costoDeAtributos(atributos));
}

/**
 * Por qué no se puede agregar el trait a la elección (TRE-2), o `undefined`: que ya lo tiene (innato o elegido), que no es
 * para su raza, que lo excluye uno que tiene, que no alcanzan los puntos o que los defectos ya dan el máximo.
 */
export function motivoParaElegir(eleccion: EleccionDeTraits, id: string): string | undefined {
	const trait = RegistroDeTraits.obtener(id);
	const innatos = traitsInnatos(eleccion.raza);
	if (innatos.includes(id)) return 'Your race already has it.';
	if (eleccion.traits.includes(id)) return 'You already have it.';
	if (trait.razas && (eleccion.raza === undefined || !trait.razas.includes(eleccion.raza))) {
		return `Only available to the ${ trait.razas.map(nombreDeRaza).join(' or ') } race.`;
	}
	if (eleccion.raza !== undefined && (trait.excluyeRazas ?? []).includes(eleccion.raza)) {
		return `Not available to the ${ nombreDeRaza(eleccion.raza) } race.`;
	}
	const excluido = [...innatos, ...eleccion.traits].map((otro) => RegistroDeTraits.obtener(otro)).find((otro) => seExcluyen(otro, trait));
	if (excluido) return `It can't go with ${ excluido.nombre }.`;
	const restantes = puntosRestantes(eleccion);
	if (trait.costo > 0 && trait.costo > restantes) return `Not enough points: it costs ${ trait.costo } and you have ${ restantes } left.`;
	if (trait.costo < 0 && puntosPorDefectos(eleccion) - trait.costo > MAXIMO_DE_PUNTOS_POR_DEFECTOS) {
		return `Drawbacks can't give more than ${ MAXIMO_DE_PUNTOS_POR_DEFECTOS } points.`;
	}
	return undefined;
}

/** Por qué no se puede sacar el trait de la elección (TRE-3): los puntos que da un defecto ya se gastaron. */
export function motivoParaQuitar(eleccion: EleccionDeTraits, id: string): string | undefined {
	if (!eleccion.traits.includes(id)) return 'You don\'t have it.';
	const { costo } = RegistroDeTraits.obtener(id);
	if (costo < 0 && puntosRestantes(eleccion) + costo < 0) return 'You\'ve spent the points it gives: remove an advantage first.';
	return undefined;
}

/**
 * El primer problema de una elección completa (TRE-4), o `undefined`: un trait que no existe (un error para el desarrollador,
 * en castellano), o lo de `motivoParaElegir` para cada uno contra los anteriores, primero los defectos (que dan los puntos) y
 * después las ventajas, en el orden de la elección.
 */
export function motivoContraLaEleccion({ raza, traits, atributos }: EleccionDeTraits): string | undefined {
	const desconocido = traits.find((id) => !RegistroDeTraits.existe(id));
	if (desconocido !== undefined) return `Trait desconocido: ${ desconocido }`;
	const esDefecto = (id: string): boolean => RegistroDeTraits.obtener(id).costo < 0;
	const elegidos: string[] = [];
	for (const id of [...traits.filter(esDefecto), ...traits.filter((otro) => !esDefecto(otro))]) {
		const motivo = motivoParaElegir({ raza, traits: elegidos, atributos }, id);
		if (motivo) return motivo;
		elegidos.push(id);
	}
	return undefined;
}

function nombreDeRaza(id: string): string {
	return RegistroDeRazas.existe(id) ? RegistroDeRazas.obtener(id).nombre : id;
}

import { MAXIMO_DE_LETRAS_DEL_NOMBRE } from '../../datos/esquemas/razas';
import { IdEntidad } from '../../types/types';
import Definiciones from '../Definiciones';
import { RegistroDeRazas } from '../razas/RegistroDeRazas';
import { ATRIBUTOS, Atributo, NOMBRES_DE_ATRIBUTOS, Stats, esAtributo } from '../stats/stats';
import { motivoContraLaEleccion, motivoParaElegir, puntosRestantes } from '../traits/eleccion';
import { RegistroDeTraits } from '../traits/RegistroDeTraits';
import { RegistroDeTrasfondos } from '../trasfondos/RegistroDeTrasfondos';
import {
	AtributosElegidos, MAXIMO_DE_ATRIBUTO, MAXIMO_DE_PUNTOS_POR_BAJAR_ATRIBUTOS, MINIMO_DE_ATRIBUTO, costoDeAtributo, puntosPorBajarAtributos
} from './puntos';
import { RegistroDePersonajes } from './RegistroDePersonajes';

/**
 * La creación de personaje (spec `specs/archivo/28-creacion-de-personaje.md`, punto 3): qué se puede elegir y por qué no. Son reglas de la
 * creación, no de los actores: un actor puede tener cualquier combinación. Lo usan la pantalla de creación (para habilitar
 * cada opción con su motivo) y `comenzarNuevaPartida` (para no empezar con una elección inválida).
 */

/** El actor que se crea: la definición del jugador. */
export const DEFINICION_DEL_PERSONAJE: IdEntidad = 'player';

/** Todo lo que se elige al crear un personaje (CRC-1). Cualquier campo puede faltar. */
export type EleccionDePersonaje = {
	raza?: string,
	trasfondo?: string,
	/** La diferencia con la base de cada atributo (sin el atributo, 0). */
	atributos?: AtributosElegidos,
	/** En el orden en que se eligieron. */
	traits?: readonly string[],
	nombre?: string,
};

/** Lo que vale el atributo en la definición del personaje, sin lo elegido ni la raza. */
export function baseDelAtributo(stat: Atributo): number {
	return Stats.baseDeLaDefinicion(Definiciones.obtener(DEFINICION_DEL_PERSONAJE), stat);
}

/** Lo que vale el atributo con lo elegido, sin la raza ni los traits: lo que muestra la pestaña de los atributos. */
export function valorElegido(eleccion: EleccionDePersonaje, stat: Atributo): number {
	return baseDelAtributo(stat) + (eleccion.atributos?.[stat] ?? 0);
}

/** Los puntos que quedan (CRC-1): los de la creación menos los traits y los atributos. */
export function puntosDeLaEleccion(eleccion: EleccionDePersonaje): number {
	return puntosRestantes({ raza: eleccion.raza, traits: eleccion.traits ?? [], atributos: eleccion.atributos });
}

/** La elección con el atributo en esa diferencia con su base (sin los ceros). */
export function conAtributo(eleccion: EleccionDePersonaje, stat: Atributo, diferencia: number): EleccionDePersonaje {
	const atributos: Partial<Record<Atributo, number>> = { ...eleccion.atributos, [stat]: diferencia };
	if (diferencia === 0) delete atributos[stat];
	return { ...eleccion, atributos };
}

/**
 * Por qué no se puede subir el atributo un punto (CRC-2), o `undefined`: que ya está en el máximo o que no alcanzan los puntos.
 * Subir uno bajado devuelve el punto que dio: cuesta 1.
 */
export function motivoParaSubir(eleccion: EleccionDePersonaje, stat: Atributo): string | undefined {
	const diferencia = eleccion.atributos?.[stat] ?? 0;
	if (diferencia >= MAXIMO_DE_ATRIBUTO) {
		return `${ NOMBRES_DE_ATRIBUTOS[stat] } can't go above ${ baseDelAtributo(stat) + MAXIMO_DE_ATRIBUTO }.`;
	}
	const costo = costoDeAtributo(diferencia + 1) - costoDeAtributo(diferencia);
	const restantes = puntosDeLaEleccion(eleccion);
	if (costo > restantes) return `Not enough points: it costs ${ costo } and you have ${ restantes } left.`;
	return undefined;
}

/**
 * Por qué no se puede bajar el atributo un punto (CRC-2), o `undefined`: que ya está en el mínimo o que los bajados ya dan el
 * máximo. Bajar uno subido devuelve sus puntos: nunca tiene motivo por los puntos.
 */
export function motivoParaBajar(eleccion: EleccionDePersonaje, stat: Atributo): string | undefined {
	const diferencia = eleccion.atributos?.[stat] ?? 0;
	if (diferencia <= MINIMO_DE_ATRIBUTO) {
		return `${ NOMBRES_DE_ATRIBUTOS[stat] } can't go below ${ baseDelAtributo(stat) + MINIMO_DE_ATRIBUTO }.`;
	}
	if (diferencia <= 0 && puntosPorBajarAtributos(eleccion.atributos) >= MAXIMO_DE_PUNTOS_POR_BAJAR_ATRIBUTOS) {
		return `Lowering attributes can't give more than ${ MAXIMO_DE_PUNTOS_POR_BAJAR_ATRIBUTOS } points.`;
	}
	return undefined;
}

/** Por qué el nombre no sirve (CRC-4), o `undefined`. Se compara sin los espacios de los extremos. */
export function motivoContraElNombre(nombre: string): string | undefined {
	const limpio = nombre.trim();
	if (limpio.length === 0) return 'Choose a name.';
	if (limpio.length > MAXIMO_DE_LETRAS_DEL_NOMBRE) return `The name can't be longer than ${ MAXIMO_DE_LETRAS_DEL_NOMBRE } characters.`;
	if (!/^[\p{L} '-]+$/u.test(limpio)) return 'Use only letters, spaces, \' and -.';
	return undefined;
}

/**
 * El primer problema de una elección completa (CRC-5), o `undefined`: una raza, un trasfondo, un trait o un atributo que no
 * existen (errores para el desarrollador, en castellano), un atributo fuera de rango o lo que dan de más los bajados, los
 * traits (`motivoContraLaEleccion`), los puntos y el nombre, si tiene.
 */
export function motivoContraLaCreacion(eleccion: EleccionDePersonaje): string | undefined {
	const { raza, trasfondo, atributos = {}, traits = [], nombre } = eleccion;
	if (raza !== undefined && !RegistroDeRazas.existe(raza)) return `Raza desconocida: ${ raza }`;
	if (trasfondo !== undefined && !RegistroDeTrasfondos.existe(trasfondo)) return `Trasfondo desconocido: ${ trasfondo }`;
	const desconocido = Object.keys(atributos).find((stat) => !esAtributo(stat as Atributo));
	if (desconocido !== undefined) return `Atributo desconocido: ${ desconocido }`;
	for (const stat of ATRIBUTOS) {
		const diferencia = atributos[stat] ?? 0;
		if (!Number.isInteger(diferencia)) return `Atributo no entero: ${ stat } ${ diferencia }`;
		if (diferencia > MAXIMO_DE_ATRIBUTO) return `${ NOMBRES_DE_ATRIBUTOS[stat] } can't go above ${ baseDelAtributo(stat) + MAXIMO_DE_ATRIBUTO }.`;
		if (diferencia < MINIMO_DE_ATRIBUTO) return `${ NOMBRES_DE_ATRIBUTOS[stat] } can't go below ${ baseDelAtributo(stat) + MINIMO_DE_ATRIBUTO }.`;
	}
	if (puntosPorBajarAtributos(atributos) > MAXIMO_DE_PUNTOS_POR_BAJAR_ATRIBUTOS) {
		return `Lowering attributes can't give more than ${ MAXIMO_DE_PUNTOS_POR_BAJAR_ATRIBUTOS } points.`;
	}
	const motivoDeLosTraits = motivoContraLaEleccion({ raza, traits, atributos });
	if (motivoDeLosTraits) return motivoDeLosTraits;
	const restantes = puntosDeLaEleccion(eleccion);
	if (restantes < 0) return `Not enough points: you've spent ${ -restantes } more than you have.`;
	return nombre === undefined ? undefined : motivoContraElNombre(nombre);
}

/** Los nombres de ejemplo de la raza (ninguno sin raza o si no tiene). */
export function nombresDeLaRaza(raza: string | undefined): readonly string[] {
	return raza === undefined || !RegistroDeRazas.existe(raza) ? [] : RegistroDeRazas.obtener(raza).nombres ?? [];
}

/** Un entero de 0 a `n` − 1. */
export type Azar = (n: number) => number;

/** Un nombre de la raza al azar, o `Stranger` si no tiene nombres. */
export function nombreAlAzar(raza: string | undefined, azar: Azar): string {
	const nombres = nombresDeLaRaza(raza);
	return nombres.length ? nombres[azar(nombres.length)] : 'Stranger';
}

/** La elección de `Create your own` (CRC-7): la primera raza y el primer trasfondo, sin atributos ni traits, con el primer nombre de la raza. */
export function eleccionPorDefecto(): EleccionDePersonaje {
	const raza = RegistroDeRazas.todas()[0]?.id;
	return { raza, trasfondo: RegistroDeTrasfondos.todos()[0]?.id, atributos: {}, traits: [], nombre: nombreAlAzar(raza, () => 0) };
}

/** La elección de un personaje armado (CRC-7), con un nombre de su raza al azar. */
export function eleccionDelPersonaje(id: string, azar: Azar): EleccionDePersonaje {
	const personaje = RegistroDePersonajes.obtener(id);
	return {
		raza: personaje.raza,
		trasfondo: personaje.trasfondo,
		atributos: { ...personaje.atributos },
		traits: [...(personaje.traits ?? [])],
		nombre: nombreAlAzar(personaje.raza, azar),
	};
}

/**
 * La elección con otra raza (CRI-2): quita los traits que la raza nueva no puede tener (o que ya son innatos) y, si el nombre
 * era uno de los de la raza anterior, propone uno de la nueva.
 */
export function conRaza(eleccion: EleccionDePersonaje, raza: string, azar: Azar): EleccionDePersonaje {
	const nombre = eleccion.nombre === undefined || nombresDeLaRaza(eleccion.raza).includes(eleccion.nombre)
		? nombreAlAzar(raza, azar)
		: eleccion.nombre;
	// Se vuelven a agregar, primero los defectos (que dan los puntos), como al validar la elección: los que dejan de poder
	// elegirse quedan afuera.
	const existentes = (eleccion.traits ?? []).filter((id) => RegistroDeTraits.existe(id));
	const esDefecto = (id: string): boolean => RegistroDeTraits.obtener(id).costo < 0;
	const traits: string[] = [];
	[...existentes.filter(esDefecto), ...existentes.filter((id) => !esDefecto(id))].forEach((id) => {
		if (!motivoParaElegir({ raza, traits, atributos: eleccion.atributos }, id)) traits.push(id);
	});
	return { ...eleccion, raza, traits, nombre };
}

import { Actitud, DatosFaccion, RELACION_MAXIMA } from '../datos/esquemas/facciones';
import Entidad from './Entidad';
import { representante, sonDelMismoGrupo } from './registroDeSeguidores';
import { RegistroDeRazas } from './razas/RegistroDeRazas';

/**
 * Las facciones de `facciones.json` y las relaciones entre ellas (spec `specs/archivo/reputacion-bidireccional.md`). Las carga
 * `Definiciones.recargar`.
 *
 * Cada par de facciones tiene un solo número, de −100 a 100 (`valorBase`), y la actitud sale de él (`actitudDeValor`). Entre
 * dos actores, la reputación de uno con la facción del otro reemplaza a ese número (`valorEntre`), salvo con una facción
 * implacable. La reputación vive en el actor (`reputacion.ts`); acá solo se lee.
 */

/** Con esta relación o menos, hostiles. */
export const UMBRAL_HOSTIL = -30;
/** Con esta relación o más, aliados. */
export const UMBRAL_ALIADO = 30;

/** La actitud que corresponde a un número de relación o de reputación. */
export function actitudDeValor(valor: number): Actitud {
	if (valor <= UMBRAL_HOSTIL) return 'hostil';
	if (valor >= UMBRAL_ALIADO) return 'aliado';
	return 'neutral';
}

export class Facciones {

	private static facciones = new Map<string, DatosFaccion>();

	public static cargar(facciones: DatosFaccion[]): void {
		Facciones.facciones = new Map(facciones.map((faccion) => [faccion.id, faccion]));
	}

	public static obtener(id: string): DatosFaccion | undefined {
		return Facciones.facciones.get(id);
	}

	/** Todas las facciones, en el orden de los datos (el menú de debug y la pantalla del personaje las listan). */
	public static todas(): DatosFaccion[] {
		return [...Facciones.facciones.values()];
	}

	/** Si la facción no mira la reputación (RB-1). Una que falta, no. */
	public static esImplacable(id?: string): boolean {
		return id !== undefined && Facciones.facciones.get(id)?.implacable === true;
	}

	/**
	 * El número de la relación entre dos facciones (RB-3; cualquiera puede faltar): el máximo si son la misma; el del par, si
	 * alguna de las dos lo tiene; si no, el menor de sus `relacionPorDefecto` (una que falta cuenta como 0).
	 */
	public static valorBase(a?: string, b?: string): number {
		if (a !== undefined && a === b) return RELACION_MAXIMA;
		const deA = a === undefined ? undefined : Facciones.facciones.get(a);
		const deB = b === undefined ? undefined : Facciones.facciones.get(b);
		const delPar = (b !== undefined ? deA?.relaciones?.[b] : undefined) ?? (a !== undefined ? deB?.relaciones?.[a] : undefined);
		if (delPar !== undefined) return delPar;
		return Math.min(deA?.relacionPorDefecto ?? 0, deB?.relacionPorDefecto ?? 0);
	}

	/** La actitud entre dos facciones (cualquiera puede faltar): `aliado`, `neutral` u `hostil`. */
	public static relacion(a?: string, b?: string): Actitud {
		return actitudDeValor(Facciones.valorBase(a, b));
	}

	/**
	 * El número de la relación entre dos actores (RB-7): el máximo si son de la misma facción; con una facción implacable, la
	 * base; si alguno tiene reputación propia con la facción del otro, la más baja de esas; si no, la base (`baseEntre`). No
	 * cuenta las provocaciones (ver `sonEnemigos`). Un seguidor cuenta como su jefe, y los de un mismo grupo son aliados (SEG-4 de
	 * `specs/archivo/66-seguidores.md`).
	 */
	public static valorEntre(unActor: Entidad, otro: Entidad): number {
		if (sonDelMismoGrupo(unActor, otro)) return RELACION_MAXIMA;
		const a = representante(unActor);
		const b = representante(otro);
		if (a.faccion !== undefined && a.faccion === b.faccion) return RELACION_MAXIMA;
		if (Facciones.esImplacable(a.faccion) || Facciones.esImplacable(b.faccion)) return baseEntre(a, b);
		const propias = [reputacionPropia(a, b.faccion), reputacionPropia(b, a.faccion)].filter((valor): valor is number => valor !== undefined);
		return propias.length > 0 ? Math.min(...propias) : baseEntre(a, b);
	}

	/** La actitud entre dos actores (RB-8): la de `valorEntre`. */
	public static entre(a: Entidad, b: Entidad): Actitud {
		return actitudDeValor(Facciones.valorEntre(a, b));
	}

}

/**
 * La relación de un actor con una facción antes de su reputación propia (RB-6): la de su raza con esa facción, si la
 * define; si no, la de su facción (`valorBase`).
 */
export function reputacionBase(actor: Entidad, faccion: string): number {
	return relacionDeLaRaza(actor, faccion) ?? Facciones.valorBase(actor.faccion, faccion);
}

/** La reputación guardada del actor con la facción, si tiene. */
function reputacionPropia(actor: Entidad, faccion?: string): number | undefined {
	return faccion === undefined ? undefined : actor.reputacion?.[faccion];
}

/**
 * La base del par de actores, sin reputación: si la raza de alguno define la relación con la facción del otro, la más baja
 * de esas (la raza reemplaza a las facciones); si no, la de sus facciones.
 */
function baseEntre(a: Entidad, b: Entidad): number {
	const porRaza = [relacionDeLaRaza(a, b.faccion), relacionDeLaRaza(b, a.faccion)].filter((valor): valor is number => valor !== undefined);
	return porRaza.length > 0 ? Math.min(...porRaza) : Facciones.valorBase(a.faccion, b.faccion);
}

/** La relación de la facción con los de la raza del actor, si la raza la define. */
function relacionDeLaRaza(actor: Entidad, faccion?: string): number | undefined {
	if (faccion === undefined || actor.raza === undefined) return undefined;
	return RegistroDeRazas.obtener(actor.raza).relaciones?.[faccion];
}

/**
 * Si los dos actores son hostiles entre sí: por su relación o porque uno provocó al otro (lo atacó sin ser su
 * enemigo y el atacado todavía lo recuerda, CAZ-3 de `specs/archivo/18-fauna-y-caza.md`). Un actor no es enemigo de sí mismo.
 */
export function sonEnemigos(a: Entidad, b: Entidad): boolean {
	if (a === b || sonDelMismoGrupo(a, b)) return false;
	// Un cautivo atado no es enemigo de nadie (SEC-5 de `specs/archivo/66-seguidores.md`).
	if (a.atado || b.atado) return false;
	if (Facciones.entre(a, b) === 'hostil' || loProvoco(a, b) || loProvoco(b, a)) return true;
	// Lo que provocó su jefe también es cosa de quien lo sigue.
	const deA = representante(a);
	const deB = representante(b);
	return (deA !== a || deB !== b) && (loProvoco(deA, b) || loProvoco(deB, a));
}

/** Si `agresor` atacó a `atacado` y este lo recuerda (`aiComp.agresores`). */
function loProvoco(agresor: Entidad, atacado: Entidad): boolean {
	const agresores = atacado.aiComp?.agresores;
	const id = (agresor as { idInstancia?: number }).idInstancia;
	return !!agresores && id !== undefined && agresores.includes(id);
}

/** Si `a` y `b` son hostiles por su relación, sin contar las provocaciones. */
export function sonEnemigosPorFaccion(a: Entidad, b: Entidad): boolean {
	return a !== b && Facciones.entre(a, b) === 'hostil';
}

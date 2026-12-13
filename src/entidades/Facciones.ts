import { ACTITUDES, Actitud, DatosFaccion } from '../datos/esquemas/facciones';
import Entidad from './Entidad';
import { RegistroDeRazas } from './razas/RegistroDeRazas';
import { hostilPorReputacion } from './reputacion';

/**
 * Las facciones de `facciones.json` y las relaciones entre ellas. Las carga `Definiciones.recargar`.
 *
 * La relación entre dos facciones es simétrica: la más hostil entre la actitud de cada una hacia la otra (así basta
 * con que los no muertos sean hostiles con todos). Dos actores de la misma facción son aliados. Un actor sin facción,
 * o con una que no existe, tiene actitud neutral hacia todos, pero los demás lo tratan con su actitud por defecto.
 */
export class Facciones {

	private static facciones = new Map<string, DatosFaccion>();

	public static cargar(facciones: DatosFaccion[]): void {
		Facciones.facciones = new Map(facciones.map((faccion) => [faccion.id, faccion]));
	}

	public static obtener(id: string): DatosFaccion | undefined {
		return Facciones.facciones.get(id);
	}

	/** La relación entre dos facciones (cualquiera puede faltar): `aliado`, `neutral` u `hostil`. */
	public static relacion(a?: string, b?: string): Actitud {
		if (a !== undefined && a === b) {
			return 'aliado';
		}
		const deA = Facciones.actitud(a, b);
		const deB = Facciones.actitud(b, a);
		// ACTITUDES va de la menos a la más hostil.
		return ACTITUDES.indexOf(deA) >= ACTITUDES.indexOf(deB) ? deA : deB;
	}

	/**
	 * La relación entre dos actores (RAF-1 de `specs/archivo/razas.md`): los de la misma facción son aliados; si la reputación de
	 * uno con la facción del otro es mala (`hostilPorReputacion`), hostiles; si no, la actitud de
	 * la facción de uno hacia la raza del otro (`relaciones` de la raza) reemplaza a la de sus facciones (si hay dos, la
	 * más hostil); si no, `relacion` de sus facciones. No cuenta las provocaciones (ver `sonEnemigos`).
	 */
	public static entre(a: Entidad, b: Entidad): Actitud {
		if (a.faccion !== undefined && a.faccion === b.faccion) {
			return 'aliado';
		}
		// Quien atacó a los de una facción la tiene en contra (REP-2 de `specs/archivo/aldeas-npc-y-comercio.md`).
		if (hostilPorReputacion(a, b) || hostilPorReputacion(b, a)) {
			return 'hostil';
		}
		const porRaza = [actitudHaciaLaRaza(a, b), actitudHaciaLaRaza(b, a)].filter((actitud): actitud is Actitud => actitud !== undefined);
		if (porRaza.length === 0) {
			return Facciones.relacion(a.faccion, b.faccion);
		}
		return porRaza.reduce((peor, actitud) => (ACTITUDES.indexOf(actitud) > ACTITUDES.indexOf(peor) ? actitud : peor));
	}

	/** La actitud de la facción `desde` hacia la facción `hacia`, sin mirar la de `hacia`. */
	private static actitud(desde?: string, hacia?: string): Actitud {
		const faccion = desde === undefined ? undefined : Facciones.facciones.get(desde);
		if (!faccion) return 'neutral';
		return (hacia !== undefined ? faccion.relaciones?.[hacia] : undefined) ?? faccion.actitudPorDefecto ?? 'neutral';
	}

}

/** La actitud de la facción de `desde` hacia la raza de `hacia`, si la raza dice una. */
function actitudHaciaLaRaza(desde: Entidad, hacia: Entidad): Actitud | undefined {
	if (desde.faccion === undefined || hacia.raza === undefined) return undefined;
	return RegistroDeRazas.obtener(hacia.raza).relaciones?.[desde.faccion];
}

/**
 * Si los dos actores son hostiles entre sí: por sus facciones o porque uno provocó al otro (lo atacó sin ser su
 * enemigo y el atacado todavía lo recuerda, CAZ-3 de `specs/archivo/fauna-y-caza.md`). Un actor no es enemigo de sí mismo.
 */
export function sonEnemigos(a: Entidad, b: Entidad): boolean {
	if (a === b) return false;
	return Facciones.entre(a, b) === 'hostil' || loProvoco(a, b) || loProvoco(b, a);
}

/** Si `agresor` atacó a `atacado` y este lo recuerda (`aiComp.agresores`). */
function loProvoco(agresor: Entidad, atacado: Entidad): boolean {
	const agresores = atacado.aiComp?.agresores;
	const id = (agresor as { idInstancia?: number }).idInstancia;
	return !!agresores && id !== undefined && agresores.includes(id);
}

/** Si `a` y `b` son hostiles por sus facciones, sin contar las provocaciones. */
export function sonEnemigosPorFaccion(a: Entidad, b: Entidad): boolean {
	return a !== b && Facciones.entre(a, b) === 'hostil';
}

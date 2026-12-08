import { ACTITUDES, Actitud, DatosFaccion } from '../datos/esquemas/facciones';
import Entidad from './Entidad';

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

	/** La actitud de la facción `desde` hacia la facción `hacia`, sin mirar la de `hacia`. */
	private static actitud(desde?: string, hacia?: string): Actitud {
		const faccion = desde === undefined ? undefined : Facciones.facciones.get(desde);
		if (!faccion) return 'neutral';
		return (hacia !== undefined ? faccion.relaciones?.[hacia] : undefined) ?? faccion.actitudPorDefecto ?? 'neutral';
	}

}

/** Si los dos actores son hostiles entre sí. Un actor no es enemigo de sí mismo. */
export function sonEnemigos(a: Entidad, b: Entidad): boolean {
	return a !== b && Facciones.relacion(a.faccion, b.faccion) === 'hostil';
}

import { DatosHechizo } from '../../datos/esquemas/hechizos';
import type Entidad from '../Entidad';
import type Item from '../Item';
import { hechizosConocidos } from './conocimiento';
import type { ComoLanzar } from './hechizos';
import { RegistroDeHechizos } from './RegistroDeHechizos';

/** Cuántos hechizos entran en la barra de hechizos: uno por tecla, del 1 al 9. */
export const MAXIMO_EN_LA_BARRA = 9;

/**
 * Un hechizo que el actor puede intentar lanzar ahora: uno que conoce (`conocido`, se lanza de memoria) o el de sus pergaminos, con la
 * primera pila (`pergamino`, solo si no lo conoce). `cantidad` es cuántos pergaminos de ese hechizo lleva (0 si ninguno).
 */
export type HechizoDisponible = { hechizo: DatosHechizo, conocido: boolean, pergamino?: Item, cantidad: number };

/**
 * Los hechizos que el actor puede intentar lanzar (PERG-2 de `specs/archivo/34-mana-y-hechizos.md` y CONH-6 de `specs/archivo/35-aprender-hechizos.md`):
 * primero los que conoce, en el orden de `hechizosConocidos`, y después uno por cada hechizo de los pergaminos de su inventario
 * que no conoce, en el orden del inventario, con la primera pila. La barra de hechizos son los primeros `MAXIMO_EN_LA_BARRA`.
 */
export function hechizosDisponibles(actor: Entidad): HechizoDisponible[] {
	const disponibles: HechizoDisponible[] = hechizosConocidos(actor).map((hechizo) => ({ hechizo, conocido: true, cantidad: 0 }));
	(actor.inventarioComp?.items ?? []).forEach((item) => {
		const id = item.pergaminoComp?.hechizo;
		if (!id) return;
		const existente = disponibles.find(({ hechizo }) => hechizo.id === id);
		if (existente) {
			existente.cantidad += item.cantidad;
		} else {
			disponibles.push({ hechizo: RegistroDeHechizos.obtener(id), conocido: false, pergamino: item, cantidad: item.cantidad });
		}
	});
	return disponibles;
}

/** Los de la barra de hechizos: los primeros `MAXIMO_EN_LA_BARRA` de `hechizosDisponibles`. */
export function hechizosDeLaBarra(actor: Entidad): HechizoDisponible[] {
	return hechizosDisponibles(actor).slice(0, MAXIMO_EN_LA_BARRA);
}

/**
 * Cómo lanza el actor el hechizo ahora (CONH-5): de memoria si lo conoce; si no, con la primera pila de sus pergaminos de ese
 * hechizo, si lleva (sin ninguna de las dos, no puede).
 */
export function comoLanzar(actor: Entidad, idHechizo: string): ComoLanzar {
	const disponible = hechizosDisponibles(actor).find(({ hechizo }) => hechizo.id === idHechizo);
	return { hechizo: idHechizo, ...(disponible?.pergamino ? { pergamino: disponible.pergamino } : {}) };
}

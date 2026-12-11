import { aprenderRecetas } from '../crafteo/conocimiento';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import { duracionDeLectura, motivoParaNoLeer } from '../lectura';
import { itemDelInventario } from './consumir';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, OpcionesDeActividad } from './Actividades';

/**
 * Leer un item del inventario (spec `specs/archivo/aprender-recetas.md`, LEE-3): `item` es su `idInstancia` y `recurso`, el id de su
 * definición (para nombrar la actividad). Dura lo que dice `duracionDeLectura` al empezar y, al terminar, enseña las
 * recetas del item (`aprenderRecetas`, que avisa con su evento). Si en el medio se hace de noche o lo suelta, se pausa
 * sola con el motivo. No importa `Actividades` (sería un ciclo): solo sus tipos.
 */

const NO_LO_LLEVA = 'You aren\'t carrying it.';

function motivo(actor: Entidad, { item }: OpcionesDeActividad): string | undefined {
	const libro = itemDelInventario(actor, item);
	return libro ? motivoParaNoLeer(actor, libro) : NO_LO_LLEVA;
}

export const LEER: DefinicionDeActividad = {
	id: 'leer',
	verbo: 'read',
	gerundio: 'Reading',
	nombresDe: ({ recurso }) => {
		if (recurso === undefined) return undefined;
		let nombre: string;
		try {
			nombre = Definiciones.obtener(recurso).nombreComp.nombre;
		} catch {
			return undefined;
		}
		return { verbo: `read the ${ nombre }`, gerundio: `Reading the ${ nombre }` };
	},
	motivoParaNoHacer: motivo,
	duracionDe: (actor, { item }) => {
		const libro = itemDelInventario(actor, item);
		return libro?.lecturaComp ? duracionDeLectura(actor, libro) : undefined;
	},
	paso: (actor, actividad) => motivo(actor, actividad),
	alTerminar: (actor: Entidad, actividad: Actividad) => {
		// En el último paso pudo cambiar: si ya no se puede, no aprende nada.
		if (motivo(actor, actividad) !== undefined) return;
		const libro = itemDelInventario(actor, actividad.item);
		aprenderRecetas(actor, libro.lecturaComp.recetas, libro);
	},
	silenciosaAlTerminar: true,
};

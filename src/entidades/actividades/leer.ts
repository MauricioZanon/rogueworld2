import { aprenderRecetas } from '../crafteo/conocimiento';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import { quitarDelInventario } from '../inventario';
import { duracionDeLectura, ensenaLaSkill, hechizosDelItem, motivoParaNoLeer, seLee } from '../lectura';
import { aprenderHechizos } from '../magia/conocimiento';
import { RegistroDeSkills } from '../skills/RegistroDeSkills';
import { Skills } from '../skills/Skills';
import { Eventos } from '../../utils/eventos/Eventos';
import { itemDelInventario } from './consumir';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, OpcionesDeActividad } from './Actividades';

/**
 * Leer un item del inventario (spec `specs/archivo/22-aprender-recetas.md`, LEE-3, y `specs/archivo/35-aprender-hechizos.md`, LEH-5): `item` es su
 * `idInstancia` y `recurso`, el id de su definición (para nombrar la actividad). Dura lo que dice `duracionDeLectura` al empezar
 * y, al terminar, enseña las recetas y los hechizos del item (`aprenderRecetas` y `aprenderHechizos`, que avisan con sus
 * eventos); un manual da los puntos de su skill (`estudiar`, LIBR-1 de `specs/archivo/60-materiales-y-equipo.md`) y un pergamino (estudiarlo) se gasta. Si en el medio se hace de noche o lo suelta, se pausa
 * sola con el motivo. No importa `Actividades` (sería un ciclo): solo sus tipos.
 */

const NO_LO_LLEVA = 'You aren\'t carrying it.';

function motivo(actor: Entidad, { item }: OpcionesDeActividad): string | undefined {
	const libro = itemDelInventario(actor, item);
	return libro ? motivoParaNoLeer(actor, libro) : NO_LO_LLEVA;
}

export const LEER: DefinicionDeActividad = {
	id: 'leer',
	larga: true,
	verbo: 'read',
	gerundio: 'Reading',
	nombresDe: ({ recurso }) => {
		if (recurso === undefined) return undefined;
		let nombre: string;
		let estudia: boolean;
		try {
			const definicion = Definiciones.obtener(recurso);
			nombre = definicion.nombreComp.nombre;
			estudia = !!definicion.pergaminoComp;
		} catch {
			return undefined;
		}
		return estudia
			? { verbo: `study the ${ nombre }`, gerundio: `Studying the ${ nombre }` }
			: { verbo: `read the ${ nombre }`, gerundio: `Reading the ${ nombre }` };
	},
	motivoParaNoHacer: motivo,
	duracionDe: (actor, { item }) => {
		const libro = itemDelInventario(actor, item);
		return libro && seLee(libro) ? duracionDeLectura(actor, libro) : undefined;
	},
	paso: (actor, actividad) => motivo(actor, actividad),
	alTerminar: (actor: Entidad, actividad: Actividad) => {
		// En el último paso pudo cambiar: si ya no se puede, no aprende nada.
		if (motivo(actor, actividad) !== undefined) return;
		const libro = itemDelInventario(actor, actividad.item);
		const estudio = !!libro.pergaminoComp;
		// Estudiar un pergamino lo deshace: el evento lleva la unidad gastada.
		const leido = estudio ? quitarDelInventario(actor, libro, 1) ?? libro : libro;
		if (ensenaLaSkill(actor, libro)) {
			const { id, puntos, hasta } = libro.lecturaComp.skill;
			Eventos.emitir('estudiar', { actor, libro, skill: RegistroDeSkills.obtener(id) });
			Skills.practicar(actor, id, puntos, hasta);
		}
		aprenderRecetas(actor, libro.lecturaComp?.recetas ?? [], leido);
		aprenderHechizos(actor, hechizosDelItem(leido), { libro: leido });
	},
	silenciosaAlTerminar: true,
};

import { duracionDeLeccion } from '../maestros';
import type Entidad from '../Entidad';
import { RegistroDeSkills } from '../skills/RegistroDeSkills';
import { Skills } from '../skills/Skills';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, OpcionesDeActividad } from './Actividades';

/**
 * Una lección (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, MAE-3): practicar lo que mostró un maestro, ya pagado. `recurso` es el id de la
 * skill y `nivel`, al que la lleva. Dura `duracionDeLeccion` y, al terminar, la skill sube a ese nivel (`Skills.subirHasta`,
 * que avisa con `skillSubio`). El maestro no tiene que quedarse al lado: se pausa y se retoma como cualquier actividad, sin
 * volver a pagar. No importa `Actividades` (sería un ciclo): solo sus tipos.
 */

function nombreDeLaSkill(id: string | undefined): string | undefined {
	return id !== undefined && RegistroDeSkills.existe(id) ? RegistroDeSkills.obtener(id).nombre : undefined;
}

function motivo(actor: Entidad, { recurso, nivel }: OpcionesDeActividad): string | undefined {
	if (nombreDeLaSkill(recurso) === undefined || nivel === undefined) return 'There\'s nothing to practice.';
	if (Skills.nivel(actor, recurso) >= nivel) return 'You already learned that.';
	return undefined;
}

export const LECCION: DefinicionDeActividad = {
	id: 'leccion',
	larga: true,
	verbo: 'practice',
	gerundio: 'Practicing',
	nombresDe: ({ recurso }) => {
		const nombre = nombreDeLaSkill(recurso);
		return nombre === undefined ? undefined : { verbo: `practice ${ nombre }`, gerundio: `Practicing ${ nombre }` };
	},
	motivoParaNoHacer: motivo,
	duracionDe: (actor, { nivel }) => (nivel === undefined ? undefined : duracionDeLeccion(actor, nivel)),
	alTerminar: (actor: Entidad, actividad: Actividad) => {
		if (motivo(actor, actividad) !== undefined) return;
		Skills.subirHasta(actor, actividad.recurso, actividad.nivel);
	},
	silenciosaAlTerminar: true,
};

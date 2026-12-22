import Mapa from '../../mapa/Mapa';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import { aprenderHechizos } from '../magia/conocimiento';
import { NO_HAY_SANTUARIO, duracionDeMeditar, motivoParaMeditar, santuarioDe } from '../magia/santuarios';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, OpcionesDeActividad } from './Actividades';

/**
 * Meditar en un santuario (spec `specs/archivo/35-aprender-hechizos.md`, SAN-3): `origen` es el tile del santuario y `recurso`, el id de la
 * feature. Dura lo que dice `duracionDeMeditar` y, al terminar, enseña sus hechizos (`aprenderHechizos` con el santuario, que avisa
 * con su evento). Si el santuario ya no está, o el actor se aleja, se pausa sola. No importa `Actividades` (sería un ciclo): solo
 * sus tipos.
 */

const YA_NO_ESTA = 'The shrine is gone.';

function motivo(actor: Entidad, { origen, recurso }: OpcionesDeActividad): string | undefined {
	if (!origen) return NO_HAY_SANTUARIO;
	const tile = Mapa.obtenerTile(origen);
	if (recurso !== undefined && tile.feature?.id !== recurso) return YA_NO_ESTA;
	return motivoParaMeditar(actor, tile);
}

export const MEDITAR: DefinicionDeActividad = {
	id: 'meditar',
	larga: true,
	verbo: 'meditate',
	gerundio: 'Meditating',
	nombresDe: ({ recurso }) => {
		if (recurso === undefined) return undefined;
		let nombre: string;
		try {
			nombre = Definiciones.obtener(recurso).nombreComp.nombre;
		} catch {
			return undefined;
		}
		return { verbo: `meditate at the ${ nombre }`, gerundio: `Meditating at the ${ nombre }` };
	},
	motivoParaNoHacer: motivo,
	duracionDe: (actor) => duracionDeMeditar(actor),
	paso: (actor, actividad) => motivo(actor, actividad),
	alTerminar: (actor: Entidad, actividad: Actividad) => {
		// En el último paso pudo cambiar: si ya no se puede, no aprende nada.
		if (motivo(actor, actividad) !== undefined) return;
		const santuario = santuarioDe(Mapa.obtenerTile(actividad.origen));
		aprenderHechizos(actor, santuario.santuario.hechizos, { santuario: santuario.id });
	},
	silenciosaAlTerminar: true,
};

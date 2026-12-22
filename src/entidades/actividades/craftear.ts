import type Entidad from '../Entidad';
import {
	NO_LA_CONOCE, accionDeLaReceta, completarCrafteo, duracionDeCrafteo, gerundioDeLaReceta, motivoParaNoCraftear, seConstruye
} from '../crafteo/crafteo';
import { RegistroDeRecetas } from '../crafteo/RegistroDeRecetas';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, OpcionesDeActividad } from './Actividades';

/**
 * Craftear una receta (spec `specs/archivo/21-recetas-y-crafteo.md`, CRA-6): dura lo que dice `duracionDeCrafteo` al empezar y, al terminar,
 * gasta los componentes y da el resultado (`completarCrafteo`, que avisa con el evento `craftear`). Si en el medio le
 * falta algo (soltó un componente, se alejó del fuego), se pausa sola con el motivo. No importa `Actividades` (sería un
 * ciclo): solo sus tipos.
 */

const SIN_LUGAR_ELEGIDO = 'Choose where to build it.';

function motivo(actor: Entidad, { receta, origen }: OpcionesDeActividad): string | undefined {
	if (receta === undefined || !RegistroDeRecetas.existe(receta)) return NO_LA_CONOCE;
	const datos = RegistroDeRecetas.obtener(receta);
	// Lo que se construye va en el lugar que se eligió al empezar (CONS-3 de `specs/archivo/23-construccion-y-muebles.md`): sin él, no
	// sabría dónde ponerlo.
	const sinLugar = seConstruye(datos) && !origen && motivoParaNoCraftear(actor, datos) === undefined;
	return sinLugar ? SIN_LUGAR_ELEGIDO : motivoParaNoCraftear(actor, datos, origen);
}

export const CRAFTEAR: DefinicionDeActividad = {
	id: 'craftear',
	larga: true,
	verbo: 'craft',
	gerundio: 'Crafting',
	nombresDe: (actividad) => {
		if (actividad.receta === undefined || !RegistroDeRecetas.existe(actividad.receta)) return undefined;
		const receta = RegistroDeRecetas.obtener(actividad.receta);
		return { verbo: accionDeLaReceta(receta), gerundio: gerundioDeLaReceta(receta) };
	},
	motivoParaNoHacer: motivo,
	duracionDe: (actor, { receta }) => (
		receta !== undefined && RegistroDeRecetas.existe(receta) ? duracionDeCrafteo(actor, RegistroDeRecetas.obtener(receta)) : undefined
	),
	paso: (actor, actividad) => motivo(actor, actividad),
	alTerminar: (actor: Entidad, actividad: Actividad) => {
		// En el último paso pudo cambiar: si ya no se puede, no gasta nada ni da nada.
		if (motivo(actor, actividad) !== undefined) return;
		completarCrafteo(actor, RegistroDeRecetas.obtener(actividad.receta), actividad.origen);
	},
	silenciosaAlTerminar: true,
};

import Mapa from '../../mapa/Mapa';
import {
	NADA_QUE_DESARMAR, ParteDesarmable, completarDesarmar, desarmableDe, duracionDeDesarmar, motivoParaNoDesarmar, motivoParaSeguirDesarmando,
	nombreDelDesarmable
} from '../construccion/desarmar';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, OpcionesDeActividad } from './Actividades';

/**
 * Desarmar (spec `specs/archivo/23-construccion-y-muebles.md`, DES-3): un muro, una puerta, un mueble. Dura lo que dice
 * `duracionDeDesarmar` al empezar y, al terminar, transforma el tile y devuelve los materiales (`completarDesarmar`, que
 * avisa con el evento `desarmar`). Lo que se desarma es una parte de un tile (`origen` y `parte`) con una definición
 * (`recurso`): si cambia, o si el actor deja de tener la herramienta, se pausa sola. No importa `Actividades` (sería un
 * ciclo): solo sus tipos.
 */

/** Por qué no puede empezarla, retomarla o seguirla. Sin `parte` y `recurso`, con lo que tenga el tile. */
function motivo(actor: Entidad, { origen, parte, recurso }: OpcionesDeActividad): string | undefined {
	if (!origen) return NADA_QUE_DESARMAR;
	const tile = Mapa.obtenerTile(origen);
	if (recurso === undefined || (parte !== 'feature' && parte !== 'terreno')) return motivoParaNoDesarmar(actor, tile);
	return motivoParaSeguirDesarmando(actor, tile, parte, recurso);
}

export const DESARMAR: DefinicionDeActividad = {
	id: 'desarmar',
	verbo: 'take apart',
	gerundio: 'Taking apart',
	nombresDe: (actividad) => {
		if (actividad.recurso === undefined) return undefined;
		const nombre = nombreDelDesarmable(actividad.recurso);
		return { verbo: `take apart the ${ nombre }`, gerundio: `Taking apart the ${ nombre }` };
	},
	motivoParaNoHacer: motivo,
	duracionDe: (actor, { origen, recurso }) => {
		const desarmar = recurso !== undefined ? Definiciones.obtener(recurso).desarmar : origen && desarmableDe(Mapa.obtenerTile(origen))?.desarmar;
		return desarmar ? duracionDeDesarmar(actor, desarmar) : undefined;
	},
	paso: (actor, actividad) => motivo(actor, actividad),
	alTerminar: (actor: Entidad, actividad: Actividad) => {
		// En el último paso pudo cambiar: si ya no está o falta la herramienta, no da nada.
		if (motivo(actor, actividad) !== undefined) return;
		completarDesarmar(actor, Mapa.obtenerTile(actividad.origen), actividad.parte as ParteDesarmable);
	},
	silenciosaAlTerminar: true,
};

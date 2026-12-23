import Mapa from '../../mapa/Mapa';
import Definiciones from '../Definiciones';
import { gastar } from '../desgaste';
import type Entidad from '../Entidad';
import { herramientaPara } from '../herramientas';
import { completarRomper, duracionDeRomper, motivoParaNoRomper } from '../romper';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, OpcionesDeActividad } from './Actividades';

/**
 * Romper a golpes el terreno de un tile de al lado (spec `specs/archivo/20-cerraduras-y-barreras.md`, ROM-2): dura `duracionDeRomper` y al
 * terminar lo rompe (`completarRomper`, que avisa con `romper` y hace ruido). `recurso` es el id del terreno al empezar:
 * si cambia (alguien la abrió, se quemó), se pausa sola. No importa `Actividades` (sería un ciclo): solo sus tipos.
 */

/** El texto de la acción: `Break down the closed door`, `Break down the wooden wall`. */
export function textoDeRomper(idTerreno: string): string {
	return `Break down the ${ Definiciones.obtener(idTerreno).nombreComp?.nombre ?? idTerreno }`;
}

function motivo(actor: Entidad, { origen, recurso }: OpcionesDeActividad): string | undefined {
	if (!origen) return 'That can\'t be broken.';
	const tile = Mapa.obtenerTile(origen);
	if (recurso !== undefined && tile.terreno?.id !== recurso) {
		return `The ${ Definiciones.obtener(recurso).nombreComp?.nombre ?? recurso } is gone.`;
	}
	return motivoParaNoRomper(actor, tile);
}

export const ROMPER: DefinicionDeActividad = {
	id: 'romper',
	verbo: 'break it down',
	gerundio: 'Breaking it down',
	nombresDe: (actividad) => {
		if (actividad.recurso === undefined) return undefined;
		const texto = textoDeRomper(actividad.recurso);
		return { verbo: `${ texto.charAt(0).toLowerCase() }${ texto.slice(1) }`, gerundio: texto.replace(/^Break/, 'Breaking') };
	},
	motivoParaNoHacer: motivo,
	duracionDe: (actor, { origen }) => {
		const romper = origen && Mapa.obtenerTile(origen).terreno?.romper;
		return romper ? duracionDeRomper(actor, romper) : undefined;
	},
	paso: (actor, actividad) => motivo(actor, actividad),
	alTerminar: (actor: Entidad, actividad: Actividad) => {
		// En el último paso pudo cambiar: si ya no se puede, no lo rompe.
		if (motivo(actor, actividad) !== undefined) return;
		completarRomper(actor, Mapa.obtenerTile(actividad.origen));
		const usada = herramientaPara(actor, 'TALAR', 1);
		if (usada) gastar(usada, actor);
	},
	silenciosaAlTerminar: true,
};

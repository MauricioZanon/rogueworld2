import Mapa from '../../mapa/Mapa';
import Acciones from '../acciones/Acciones';
import type Entidad from '../Entidad';
import { nombreDe } from '../monturas';
import { motivoParaNoLiberar } from '../reclutar';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { DefinicionDeActividad, OpcionesDeActividad } from './Actividades';

/** Cuánto tarda en cortar las ataduras de un cautivo (SEC-5 de `specs/archivo/66-seguidores.md`), en ms de juego. */
export const TIEMPO_DE_LIBERAR = 10_000;

function motivo(actor: Entidad, { origen }: OpcionesDeActividad): string | undefined {
	return motivoParaNoLiberar(actor, origen ? Mapa.obtenerTile(origen).actor : null);
}

/** Soltar al cautivo del tile `origen` (SEC-5): con un enemigo a la vista no se puede, como toda actividad. Al terminar, `Acciones.liberar`. */
export const LIBERAR: DefinicionDeActividad = {
	id: 'liberar',
	verbo: 'free the captive',
	gerundio: 'Freeing the captive',
	nombresDe: ({ origen }) => {
		const cautivo = origen ? Mapa.obtenerTile(origen).actor : null;
		const nombre = cautivo ? nombreDe(cautivo) : 'captive';
		return { verbo: `free the ${ nombre }`, gerundio: `Freeing the ${ nombre }` };
	},
	motivoParaNoHacer: motivo,
	duracionDe: () => TIEMPO_DE_LIBERAR,
	paso: (actor, actividad) => motivo(actor, actividad),
	alTerminar: (actor, { origen }) => {
		const cautivo = Mapa.obtenerTile(origen).actor;
		if (cautivo) Acciones.liberar(actor, cautivo);
	},
	silenciosaAlTerminar: true,
};

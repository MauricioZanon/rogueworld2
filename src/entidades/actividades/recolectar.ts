import { DatosRecoleccion } from '../../datos/esquemas/componentes';
import Mapa from '../../mapa/Mapa';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import { completarRecoleccion, duracionDeRecoleccion, motivoParaNoRecolectar, motivoParaSeguir, recoleccionesDe, recursoDe } from '../recoleccion';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, OpcionesDeActividad } from './Actividades';

/**
 * Recolectar (spec `specs/archivo/17-herramientas-y-recoleccion.md`, REC-4): talar, cavar, juntar. Dura lo que dice `duracionDeRecoleccion`
 * al empezar y, al terminar, transforma el recurso y da lo que sale (`completarRecoleccion`, que avisa con el evento
 * `recolectar`). El recurso es una parte de un tile (`origen` y `parte`) con una definición (`recurso`): si cambia, o si
 * el actor deja de tener la herramienta, se pausa sola. No importa `Actividades` (sería un ciclo): solo sus tipos.
 */

/** Lo que se recolecta, según los datos del recurso (aunque el tile ya no lo tenga), o `undefined`. `cual`, si tiene varios. */
function recoleccionDe(recurso: string | undefined, cual = 0): DatosRecoleccion | undefined {
	return recurso === undefined ? undefined : recoleccionesDe(Definiciones.obtener(recurso))[cual];
}

/** Por qué no puede empezarla, retomarla o seguirla. Sin `parte` y `recurso`, con el recurso que tenga el tile. */
function motivo(actor: Entidad, { origen, parte, recurso, cual }: OpcionesDeActividad): string | undefined {
	if (!origen) return 'There\'s nothing to gather there.';
	const tile = Mapa.obtenerTile(origen);
	if (parte === undefined || recurso === undefined) return motivoParaNoRecolectar(actor, tile);
	return motivoParaSeguir(actor, tile, parte, recurso, cual);
}

/** Desde cuántos minutos recolectar es una actividad larga (se avanza en pasos grandes). */
export const MINUTOS_PARA_SER_LARGA = 10;

export const RECOLECTAR: DefinicionDeActividad = {
	id: 'recolectar',
	// PLT-1 de `specs/archivo/52-partidas-largas.md`: talar un árbol sí, juntar una piedra no.
	larga: (actividad) => (actividad.duracion ?? 0) > MINUTOS_PARA_SER_LARGA * 60_000,
	verbo: 'gather',
	gerundio: 'Gathering',
	nombresDe: (actividad) => {
		const recoleccion = recoleccionDe(actividad.recurso, actividad.cual);
		return recoleccion && { verbo: recoleccion.accion, gerundio: recoleccion.gerundio };
	},
	motivoParaNoHacer: motivo,
	duracionDe: (actor, { origen, recurso, cual }) => {
		const recoleccion = recoleccionDe(recurso, cual) ?? (origen && recursoDe(Mapa.obtenerTile(origen))?.recoleccion);
		return recoleccion ? duracionDeRecoleccion(actor, recoleccion) : undefined;
	},
	paso: (actor, actividad) => motivo(actor, actividad),
	alTerminar: (actor: Entidad, actividad: Actividad) => {
		// En el último paso pudo cambiar: sin el recurso o sin la herramienta, no da nada.
		if (motivo(actor, actividad) !== undefined) return;
		completarRecoleccion(actor, Mapa.obtenerTile(actividad.origen), actividad.parte, actividad.recurso, actividad.cual);
	},
	silenciosaAlTerminar: true,
};

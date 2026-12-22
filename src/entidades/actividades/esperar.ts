import { HORA_DEL_AMANECER, HORA_DEL_ANOCHECER, msHastaLaHora } from '../../utils/tiempo/calendario';
import { Tiempo } from '../../utils/tiempo/Tiempo';
import type Entidad from '../Entidad';
// Solo tipos: `Actividades` importa este archivo para armar sus definiciones.
import type { Actividad, DefinicionDeActividad, OpcionesDeActividad, Progreso } from './Actividades';
import { motivoPorLosEfectos } from './descansar';

/**
 * Esperar (spec `specs/archivo/52-partidas-largas.md`, punto 5): dejar pasar el tiempo sin hacer nada, para que crezca la cosecha, deje
 * de llover o se haga de día. Se interrumpe como descansar (un enemigo a la vista, el daño, una necesidad que empeora),
 * pero no pide estar herido. Es larga: con los pasos grandes, esperar un día cuesta segundos.
 */

const MS_POR_MINUTO = 60_000;
const MS_POR_HORA = 60 * MS_POR_MINUTO;

/**
 * Hasta cuándo se espera: un rato (`horas`, la duración que se elige), hasta el amanecer, hasta el anochecer o hasta que pase
 * algo (que la interrumpa, o `MAXIMO_DE_ESPERA`).
 */
export type ObjetivoDeEspera = 'horas' | 'amanecer' | 'anochecer' | 'algo';

/** Lo más que se espera de una vez (PLW-1). */
export const MAXIMO_DE_ESPERA = 24 * MS_POR_HORA;
/** Lo menos que se espera un rato. */
export const MINIMO_DE_ESPERA = MS_POR_MINUTO;
/** Cuántas veces más pasos por llamada a `EventManager.avanzar` que las demás actividades: como dormir. */
export const ACELERACION_AL_ESPERAR = 10;

/** Las horas que ofrece la ventana para esperar un rato. */
export const HORAS_DE_ESPERA: readonly number[] = [1, 2, 3, 4, 6, 8, 12, 24];

/** Si el objetivo es una hora del día: se espera hasta un momento del reloj (`hasta`), no un rato. */
function esHoraDelDia(objetivo: ObjetivoDeEspera | undefined): objetivo is 'amanecer' | 'anochecer' {
	return objetivo === 'amanecer' || objetivo === 'anochecer';
}

/** El momento del reloj (`Tiempo.obtenerTranscurrido`) en que termina esperar hasta esa hora del día, empezando ahora. */
export function hastaCuandoEsperar(objetivo: 'amanecer' | 'anochecer', ahora = Tiempo.obtenerTranscurrido()): number {
	return ahora + msHastaLaHora(objetivo === 'amanecer' ? HORA_DEL_AMANECER : HORA_DEL_ANOCHECER, ahora);
}

function motivo(actor: Entidad, { objetivo, duracion }: OpcionesDeActividad): string | undefined {
	const porLosEfectos = motivoPorLosEfectos(actor, 'wait');
	if (porLosEfectos) return porLosEfectos;
	if (objetivo === undefined) return 'Choose how long to wait.';
	if (objetivo === 'horas' && (duracion === undefined || duracion < MINIMO_DE_ESPERA || duracion > MAXIMO_DE_ESPERA)) {
		return 'You can wait between a minute and a day.';
	}
	return undefined;
}

/** Lo que le falta a una espera hasta una hora del día: hasta `hasta`, según el reloj. */
function restanteHasta(actividad: Actividad): number {
	return Math.max(0, (actividad.hasta ?? 0) - Tiempo.obtenerTranscurrido());
}

export const ESPERAR: DefinicionDeActividad = {
	id: 'esperar',
	verbo: 'wait',
	gerundio: 'Waiting',
	larga: true,
	aceleracion: ACELERACION_AL_ESPERAR,
	motivoParaNoHacer: motivo,
	// Un rato dura lo que se eligió; hasta que pase algo, el máximo. Hasta el amanecer o el anochecer, sin duración: hasta `hasta`.
	duracionDe: (_actor, { objetivo, duracion }) => {
		if (objetivo === 'algo') return MAXIMO_DE_ESPERA;
		return objetivo === 'horas' ? duracion : undefined;
	},
	terminada: (_actor, actividad) => restanteHasta(actividad) <= 0,
	restante: (_actor, actividad) => (esHoraDelDia(actividad.objetivo) ? restanteHasta(actividad) : undefined),
	progreso: (_actor, actividad): Progreso => {
		const total = actividad.transcurrido + restanteHasta(actividad);
		return { tipo: 'tiempo', fraccion: total > 0 ? actividad.transcurrido / total : 1, transcurrido: actividad.transcurrido, total };
	},
	alEmpezar: (_actor, actividad) => {
		if (esHoraDelDia(actividad.objetivo)) actividad.hasta = hastaCuandoEsperar(actividad.objetivo);
	},
};

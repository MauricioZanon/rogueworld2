import Entidad from '../Entidad';
import { Stats } from '../stats/stats';
import type { DefinicionDeActividad } from './Actividades';

const MINUTO = 60_000;

/** Las duraciones que ofrece la interfaz para descansar un rato (DESC-5), en milisegundos de juego. */
export const DURACIONES_DE_DESCANSO: readonly number[] = [5 * MINUTO, 30 * MINUTO, 60 * MINUTO];

function saludMaxima(actor: Entidad): number {
	return Stats.valor(actor, 'saludMaxima');
}

/**
 * Descansar (DESC-1 a DESC-3): cada paso solo deja pasar el tiempo (regenera y avanzan los efectos). Con una duración,
 * dura eso; sin ella, hasta que la salud llega a la máxima efectiva, y entonces pide estar herido y curarse con el
 * tiempo.
 */
export const DESCANSAR: DefinicionDeActividad = {
	id: 'descansar',
	verbo: 'descansar',
	gerundio: 'Descansando',
	motivoParaNoHacer: (actor, { duracion }) => {
		if (duracion !== undefined) return undefined;
		const salud = actor.statsComp?.salud;
		if (!salud?.regeneracion) return 'No te curas descansando.';
		if (salud.actual >= saludMaxima(actor)) return 'No estás herido.';
		return undefined;
	},
	terminada: (actor) => {
		const salud = actor.statsComp?.salud;
		return !salud || salud.actual >= saludMaxima(actor);
	},
	progreso: (actor) => {
		const actual = actor.statsComp?.salud?.actual ?? 0;
		const maxima = saludMaxima(actor);
		return { tipo: 'vida', fraccion: maxima > 0 ? Math.min(1, actual / maxima) : 1, actual, maxima };
	},
};

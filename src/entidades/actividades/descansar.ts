import { impide } from '../cuerpo';
import { DEMASIADO_DOLOR_PARA_DESCANSAR, leDuele } from '../dolor';
import { RegistroDeEfectos } from '../efectos/RegistroDeEfectos';
import Entidad from '../Entidad';
import { Stats } from '../stats/stats';
import type { DefinicionDeActividad } from './Actividades';

const MINUTO = 60_000;

/** Las duraciones que ofrece la interfaz para descansar un rato (DESC-5), en milisegundos de juego. */
export const DURACIONES_DE_DESCANSO: readonly number[] = [5 * MINUTO, 30 * MINUTO, 60 * MINUTO];

/**
 * Cada cuántos segundos quita vida, como mucho, un efecto que no deja descansar. Los más lentos (la septicemia, que dura días) dejan: interrumpen
 * con cada pulso, pero sin esperar no se podría descongelar la milenrama que la cura.
 */
const PULSO_QUE_NO_DEJA_DESCANSAR = 300;

/**
 * Por qué no puede descansar ni dormir por sus efectos (HERC-5 de `specs/archivo/19-heridas-y-enfermedades.md`): con uno que le quita
 * vida seguido (`You can't rest while you're bleeding.`), porque el primer pulso lo interrumpiría. Lee los datos
 * del registro y no de `Efectos`, que importa `Morir` (un ciclo con el `EventManager`, que importa las actividades).
 */
export function motivoPorLosEfectos(actor: Entidad, verbo = 'rest'): string | undefined {
	const efecto = (actor.efectos ?? []).map(({ id }) => RegistroDeEfectos.obtener(id)).find(({ periodico }) => periodico?.daño && periodico.cada <= PULSO_QUE_NO_DEJA_DESCANSAR);
	return efecto ? `You can't ${ verbo } while you're ${ efecto.nombre }.` : undefined;
}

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
	larga: true,
	verbo: 'rest',
	gerundio: 'Resting',
	motivoParaNoHacer: (actor, { duracion }) => {
		const porLosEfectos = motivoPorLosEfectos(actor);
		if (porLosEfectos) return porLosEfectos;
		// DLR-3 y PCD-1 de `specs/archivo/50-partes-del-cuerpo.md`.
		if (leDuele(actor, 'fuerte')) return DEMASIADO_DOLOR_PARA_DESCANSAR;
		if (impide(actor, 'descansar')) return 'You\'re too hurt to rest.';
		if (duracion !== undefined) return undefined;
		const salud = actor.statsComp?.salud;
		if (!salud?.regeneracion) return 'Resting doesn\'t heal you.';
		if (salud.actual >= saludMaxima(actor)) return 'You aren\'t wounded.';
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

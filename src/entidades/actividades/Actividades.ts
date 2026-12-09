import { Eventos } from '../../utils/eventos/Eventos';
import Entidad from '../Entidad';
import { Observacion, buscarInterrupcion, enemigosVisibles, observar } from '../vigilancia';
import { DESCANSAR } from './descansar';

/**
 * Acciones de varios turnos (spec `specs/archivo/acciones-de-varios-turnos.md`): el actor queda ocupado y da un paso por turno
 * (cada uno cuesta lo de una acción) mientras el `EventManager` hace actuar al resto del mundo. Se interrumpen como el
 * camino del clic (`vigilancia.ts`) y, detenidas, quedan pausadas con su progreso hasta que se retoman.
 */

export type IdActividad = 'descansar';

/**
 * Una actividad en curso o pausada: estado del actor (`actor.actividad`). Los tiempos son milisegundos de juego.
 */
export type Actividad = {
	id: IdActividad;
	/** El tiempo de juego que lleva (la suma del costo de sus pasos). */
	transcurrido: number;
	/** Cuánto dura. Sin el campo, termina por la condición de su definición (descansar hasta curarse). */
	duracion?: number;
	/** Pausada: por qué, en una frase corta para el jugador (`ves un goblin`). Sin el campo, está en curso. */
	pausa?: string;
	/** Lo que veía el actor en su paso anterior. No se guarda: se vuelve a tomar en el primer paso. */
	vigilancia?: Observacion;
};

export type OpcionesDeActividad = { duracion?: number };

/** Cuánto lleva una actividad: la fracción (de 0 a 1) y de qué. */
export type Progreso =
	| { tipo: 'tiempo'; fraccion: number; transcurrido: number; total: number }
	| { tipo: 'vida'; fraccion: number; actual: number; maxima: number };

/** Una actividad: comportamiento, en código. Lo que hace en cada paso, cuándo termina y cómo se mide su progreso. */
export type DefinicionDeActividad = {
	id: IdActividad;
	/** Para los mensajes: `Dejas de descansar.` */
	verbo: string;
	/** Para el panel mientras está en curso: `Descansando`. */
	gerundio: string;
	/** Por qué el actor no puede empezarla o retomarla (además de los motivos generales), o nada. */
	motivoParaNoHacer?: (actor: Entidad, opciones: OpcionesDeActividad) => string | undefined;
	/** Una actividad sin duración: si ya terminó. */
	terminada?: (actor: Entidad, actividad: Actividad) => boolean;
	/** Una actividad sin duración: su progreso. Con duración, es el del tiempo. */
	progreso?: (actor: Entidad, actividad: Actividad) => Progreso;
	/** Lo que hace en cada paso; sin él, solo pasa el tiempo. */
	paso?: (actor: Entidad, actividad: Actividad) => void;
};

const DEFINICIONES: Readonly<Record<IdActividad, DefinicionDeActividad>> = {
	descansar: DESCANSAR,
};

const ENEMIGOS_A_LA_VISTA = 'There are enemies in sight.';
const NADA_QUE_RETOMAR = 'There\'s nothing to resume.';
const LA_DETUVISTE = 'you stopped';

export namespace Actividades {

	/** La definición de la actividad. Lanza `Actividad desconocida: <id>` si no existe. */
	export function obtener(id: string): DefinicionDeActividad {
		const definicion = DEFINICIONES[id as IdActividad];
		if (!definicion) throw new Error(`Actividad desconocida: ${ id }`);
		return definicion;
	}

	/** Si el actor tiene una actividad que no está pausada. */
	export function enCurso(actor: Entidad): boolean {
		return !!actor.actividad && actor.actividad.pausa === undefined;
	}

	/** Por qué el actor no puede empezar la actividad ahora (un enemigo a la vista, o un motivo propio), o nada. */
	export function motivoParaEmpezar(actor: Entidad, id: IdActividad, opciones: OpcionesDeActividad = {}): string | undefined {
		const definicion = obtener(id);
		if (enemigosVisibles(actor).size > 0) return ENEMIGOS_A_LA_VISTA;
		return definicion.motivoParaNoHacer?.(actor, opciones);
	}

	/**
	 * Empieza la actividad si se puede: reemplaza la que hubiera (en curso o pausada) y descarta el camino del clic.
	 * No consume el turno: los pasos los da el `EventManager`. Devuelve si la empezó.
	 */
	export function empezar(actor: Entidad, id: IdActividad, opciones: OpcionesDeActividad = {}): boolean {
		if (motivoParaEmpezar(actor, id, opciones) !== undefined) return false;
		actor.actividad = { id, transcurrido: 0 };
		if (opciones.duracion !== undefined) actor.actividad.duracion = opciones.duracion;
		if (actor.movimientoComp) {
			actor.movimientoComp.path = [];
			actor.movimientoComp.vigilancia = undefined;
		}
		return true;
	}

	/**
	 * Un paso de la actividad en curso. Devuelve si consumió el turno. Si ya terminó, la termina; si desde el paso
	 * anterior apareció un enemigo a la vista o el actor perdió vida, la pausa y avisa (`actividadInterrumpida`). En el
	 * primer paso después de empezar o de retomar solo toma lo que ve.
	 */
	export function continuar(actor: Entidad): boolean {
		if (!enCurso(actor)) return false;
		const actividad = actor.actividad;
		if (terminada(actor, actividad)) {
			terminar(actor);
			return false;
		}
		const actual = observar(actor);
		const interrupcion = buscarInterrupcion(actor, actividad.vigilancia, actual);
		actividad.vigilancia = actual;
		if (interrupcion) {
			const { enemigo } = interrupcion;
			const motivo = enemigo ? `you see a ${ enemigo.nombreComp?.nombre ?? enemigo.id }` : 'you are losing health';
			pausar(actor, motivo, enemigo ? { enemigo } : {});
			return false;
		}
		obtener(actividad.id).paso?.(actor, actividad);
		return true;
	}

	/**
	 * Hace pasar el tiempo de la actividad en curso (lo llama el `EventManager` al reprogramar al actor, con el costo
	 * del paso) y la termina si se cumplió.
	 */
	export function avanzar(actor: Entidad, milisegundos: number): void {
		if (!enCurso(actor)) return;
		actor.actividad.transcurrido += milisegundos;
		if (terminada(actor, actor.actividad)) terminar(actor);
	}

	/** Pausa la actividad en curso porque el jugador hizo otra cosa o la detuvo. Devuelve si había una en curso. */
	export function detener(actor: Entidad): boolean {
		if (!enCurso(actor)) return false;
		pausar(actor, LA_DETUVISTE, { porElJugador: true });
		return true;
	}

	/** Por qué no se puede retomar ahora: no hay una pausada, o los motivos para empezarla. */
	export function motivoParaRetomar(actor: Entidad): string | undefined {
		const { actividad } = actor;
		if (!actividad || actividad.pausa === undefined) return NADA_QUE_RETOMAR;
		return motivoParaEmpezar(actor, actividad.id, { duracion: actividad.duracion });
	}

	/** Vuelve a poner en curso la actividad pausada, con el progreso que tenía. Devuelve si la retomó. */
	export function retomar(actor: Entidad): boolean {
		if (motivoParaRetomar(actor) !== undefined) return false;
		delete actor.actividad.pausa;
		delete actor.actividad.vigilancia;
		return true;
	}

	/** Quita la actividad pausada, sin avisar. Una en curso no la toca. */
	export function descartar(actor: Entidad): void {
		if (actor.actividad?.pausa !== undefined) delete actor.actividad;
	}

	/** El progreso de la actividad del actor (en curso o pausada), o `null` si no tiene. */
	export function progreso(actor: Entidad): Progreso | null {
		const { actividad } = actor;
		if (!actividad) return null;
		if (actividad.duracion !== undefined) {
			const fraccion = Math.min(1, actividad.transcurrido / actividad.duracion);
			return { tipo: 'tiempo', fraccion, transcurrido: actividad.transcurrido, total: actividad.duracion };
		}
		return obtener(actividad.id).progreso(actor, actividad);
	}

	function terminada(actor: Entidad, actividad: Actividad): boolean {
		if (actividad.duracion !== undefined) return actividad.transcurrido >= actividad.duracion;
		return !!obtener(actividad.id).terminada?.(actor, actividad);
	}

	function terminar(actor: Entidad): void {
		const definicion = obtener(actor.actividad.id);
		delete actor.actividad;
		Eventos.emitir('actividadTerminada', { actor, actividad: definicion });
	}

	function pausar(actor: Entidad, motivo: string, extra: { enemigo?: Entidad; porElJugador?: true }): void {
		actor.actividad.pausa = motivo;
		delete actor.actividad.vigilancia;
		Eventos.emitir('actividadInterrumpida', { actor, actividad: obtener(actor.actividad.id), motivo, ...extra });
	}

}

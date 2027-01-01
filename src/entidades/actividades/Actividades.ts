import { PosicionLocal } from '../../mapa/Posicion';
import { Eventos } from '../../utils/eventos/Eventos';
import { Efectos } from '../efectos/Efectos';
import Entidad from '../Entidad';
import { Necesidades } from '../necesidades/Necesidades';
import type { MetodoDeForzar } from '../acciones/Cerraduras';
import type { ParteDelTile } from '../recoleccion';
import { quedoAtras } from '../rezagados';
import { Observacion, buscarInterrupcion, enemigosVisibles, observar, rezagadoNuevo } from '../vigilancia';
import { FAENAR, SACAR } from './atenderGanado';
import { BEBER, COMER } from './consumir';
import { CRAFTEAR } from './craftear';
import { DESARMAR } from './desarmar';
import { LIBERAR } from './liberar';
import { DESCANSAR } from './descansar';
import { DORMIR } from './dormir';
import { ESPERAR, ObjetivoDeEspera } from './esperar';
import { FORZAR } from './forzar';
import { LECCION } from './leccion';
import { LEER } from './leer';
import { MEDITAR } from './meditar';
import { RECOLECTAR } from './recolectar';
import { EstadoDeLaPesca, PESCAR } from './pescar';
import { REPARAR } from './reparar';
import { ROMPER } from './romper';
import { VIAJAR } from './viajar';

/**
 * Acciones de varios turnos (spec `specs/archivo/06-acciones-de-varios-turnos.md`): el actor queda ocupado y da un paso por turno
 * (cada uno cuesta lo de una acción) mientras el `EventManager` hace actuar al resto del mundo. Se interrumpen como el
 * camino del clic (`vigilancia.ts`) y, detenidas, quedan pausadas con su progreso hasta que se retoman.
 */

export type IdActividad = 'descansar' | 'comer' | 'beber' | 'dormir' | 'recolectar' | 'forzar' | 'romper' | 'craftear' | 'leer' | 'desarmar' | 'liberar' | 'leccion'
	| 'viajar' | 'meditar' | 'esperar' | 'reparar' | 'pescar' | 'sacar' | 'faenar';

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
	/** Comer, beber o leer un item: su `idInstancia` (tiene que seguir en el inventario). Repararlo: también si está puesto. */
	item?: number;
	/**
	 * Beber del agua: la posición del tile con agua (el del actor o uno de al lado). Recolectar: la del recurso. Forzar y
	 * romper: la de la puerta. Craftear una feature (la fogata): el tile donde va. Pescar: el del agua. Ordeñar, esquilar y faenar: el del
	 * animal.
	 */
	origen?: PosicionLocal;
	/** Recolectar y desarmar: de qué parte del tile es el recurso o lo que se desarma. */
	parte?: ParteDelTile;
	/**
	 * Recolectar: el id de la definición del recurso (`tree`); romper: el del terreno. Si el tile ya no lo tiene, no sigue.
	 * Leer y reparar: el del item, para nombrarla. Una lección: el de la skill (spec `specs/archivo/32-aldeas-npc-y-comercio.md`, MAE-3). Meditar: el
	 * del santuario (spec `specs/archivo/35-aprender-hechizos.md`, SAN-3).
	 */
	recurso?: string;
	/** Recolectar: cuál de los recursos de esa definición, si tiene varios (arar el pasto, 1). Sin el campo, el primero. */
	cual?: number;
	/** Una lección: el nivel al que lleva la skill (ya está pagada). */
	nivel?: number;
	/** Forzar: con qué (spec `specs/archivo/20-cerraduras-y-barreras.md`, CER-4). */
	metodo?: MetodoDeForzar;
	/** Craftear: el id de la receta (spec `specs/archivo/21-recetas-y-crafteo.md`, CRA-6). */
	receta?: string;
	/** Viajar: cuántos pasos tenía el camino al empezar (spec `specs/archivo/33-mapa-del-mundo.md`, MAPV-5). */
	total?: number;
	/** Esperar: hasta cuándo (spec `specs/archivo/52-partidas-largas.md`, PLW-1). */
	objetivo?: ObjetivoDeEspera;
	/** Esperar hasta el amanecer o el anochecer: el momento del reloj (`Tiempo.obtenerTranscurrido`) en que termina. */
	hasta?: number;
	/** Pescar: las piezas, el intento en curso y el anzuelo (spec `specs/archivo/67-pesca-y-botes.md`, PSC-4). */
	pesca?: EstadoDeLaPesca;
	/** Viajar: el camino que sigue. No se guarda: se recalcula al retomar o al cargar (MAPV-4). */
	camino?: PosicionLocal[];
	/** Lo que veía el actor en su paso anterior. No se guarda: se vuelve a tomar en el primer paso. */
	vigilancia?: Observacion;
	/** El umbral de cada necesidad en su paso anterior (`Necesidades.nivel`). No se guarda, como la vigilancia. */
	niveles?: Record<string, number>;
};

/** Cómo empezar una actividad: cuánto dura (descansar un rato) y con qué (el item que come, el agua que bebe). */
export type OpcionesDeActividad = {
	duracion?: number; item?: number; origen?: PosicionLocal; parte?: ParteDelTile; recurso?: string; cual?: number; metodo?: MetodoDeForzar;
	receta?: string; nivel?: number; objetivo?: ObjetivoDeEspera;
};

/** Cuánto lleva una actividad: la fracción (de 0 a 1) y de qué. */
export type Progreso =
	| { tipo: 'tiempo'; fraccion: number; transcurrido: number; total: number }
	| { tipo: 'vida'; fraccion: number; actual: number; maxima: number }
	/** Viajar (MAPV-5): los pasos que faltan de los que tenía el camino. */
	| { tipo: 'camino'; fraccion: number; restante: number; total: number };

/** Cómo se nombra una actividad: `rest` y `Resting`. */
export type NombresDeActividad = { verbo: string; gerundio: string };

/** Una actividad: comportamiento, en código. Lo que hace en cada paso, cuándo termina y cómo se mide su progreso. */
export type DefinicionDeActividad = {
	id: IdActividad;
	/** Para los mensajes: `Dejas de descansar.` */
	verbo: string;
	/** Para el panel mientras está en curso: `Descansando`. */
	gerundio: string;
	/** El verbo y el gerundio de esta actividad en particular (recolectar: `Chop down the tree`), si dependen de ella. */
	nombresDe?: (actividad: Actividad) => NombresDeActividad | undefined;
	/** Por qué el actor no puede empezarla o retomarla (además de los motivos generales), o nada. */
	motivoParaNoHacer?: (actor: Entidad, opciones: OpcionesDeActividad) => string | undefined;
	/** Una actividad sin duración: si ya terminó. */
	terminada?: (actor: Entidad, actividad: Actividad) => boolean;
	/** Una actividad sin duración: su progreso. Con duración, es el del tiempo. */
	progreso?: (actor: Entidad, actividad: Actividad) => Progreso;
	/**
	 * Lo que hace en cada paso; sin él, solo pasa el tiempo. Si devuelve un motivo (`something woke you up`), la
	 * actividad se pausa con él en vez de dar el paso.
	 */
	paso?: (actor: Entidad, actividad: Actividad) => string | void;
	/** Lo que hace con el tiempo de cada paso (el costo, después de las necesidades), antes de ver si terminó. */
	pasaElTiempo?: (actor: Entidad, actividad: Actividad, milisegundos: number) => void;
	/** Lo que hace al empezar, con la actividad ya armada (esperar hasta el amanecer: cuándo es). */
	alEmpezar?: (actor: Entidad, actividad: Actividad) => void;
	/**
	 * Una actividad sin duración: cuánto le falta, si se sabe (esperar hasta el amanecer). El paso grande no se pasa de eso
	 * (PLT-2 de `specs/archivo/52-partidas-largas.md`).
	 */
	restante?: (actor: Entidad, actividad: Actividad) => number | undefined;
	/** Lo que hace al terminar (comer: gastar el item), antes de avisar. */
	alTerminar?: (actor: Entidad, actividad: Actividad) => void;
	/** Cuánto dura, si la duración no la elige quien la empieza (comer: el `tiempo` del item). */
	duracionDe?: (actor: Entidad, opciones: OpcionesDeActividad) => number | undefined;
	/** Un enemigo a la vista no la interrumpe (dormir: no se ve). El daño sí. */
	sinVista?: true;
	/**
	 * Una actividad larga (PLT-1 de `specs/archivo/52-partidas-largas.md`): sin hostiles cerca, el `EventManager` la avanza en pasos
	 * grandes (`PASO_GRANDE`) en lugar de uno por turno. Con una función, depende de la actividad (recolectar: si dura más de
	 * 10 minutos).
	 */
	larga?: true | ((actividad: Actividad) => boolean);
	/** La consola no avisa que terminó (comer: ya avisa el mensaje de `usar`). */
	silenciosaAlTerminar?: true;
	/** Cuántas veces más pasos por llamada a `EventManager.avanzar` que las demás (dormir es largo). Sin el campo, 1. */
	aceleracion?: number;
	/**
	 * Da un paso por llamada a `EventManager.avanzar`, como el camino del clic, sin importar la velocidad de las actividades
	 * de las opciones: viajar se ve caminar igual que ir a un tile con el mouse.
	 */
	alRitmoDelCamino?: true;
	/** Se detiene si uno de los que siguen al actor quedó lejos (viajar: SEM-4 de `specs/archivo/66-seguidores.md`). */
	esperaAlGrupo?: true;
};

const DEFINICIONES: Readonly<Record<IdActividad, DefinicionDeActividad>> = {
	descansar: DESCANSAR,
	comer: COMER,
	beber: BEBER,
	dormir: DORMIR,
	recolectar: RECOLECTAR,
	forzar: FORZAR,
	romper: ROMPER,
	craftear: CRAFTEAR,
	leer: LEER,
	desarmar: DESARMAR,
	liberar: LIBERAR,
	leccion: LECCION,
	viajar: VIAJAR,
	meditar: MEDITAR,
	esperar: ESPERAR,
	reparar: REPARAR,
	pescar: PESCAR,
	sacar: SACAR,
	faenar: FAENAR,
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

	/** El verbo y el gerundio de la actividad: los de esa actividad en particular, si los tiene, o los de su definición. */
	export function nombres(actividad: Actividad): NombresDeActividad {
		const definicion = obtener(actividad.id);
		return definicion.nombresDe?.(actividad) ?? { verbo: definicion.verbo, gerundio: definicion.gerundio };
	}

	/** Si la actividad en curso del actor es larga (`DefinicionDeActividad.larga`): la que se puede avanzar en pasos grandes. */
	export function esLarga(actor: Entidad): boolean {
		if (!enCurso(actor)) return false;
		const { larga } = obtener(actor.actividad.id);
		return typeof larga === 'function' ? larga(actor.actividad) : !!larga;
	}

	/**
	 * Cuánto le falta a la actividad en curso: lo que le queda de su duración o lo que dice su definición (esperar hasta el
	 * amanecer); si no se sabe (dormir, descansar hasta curarse), `undefined`.
	 */
	export function restante(actor: Entidad): number | undefined {
		const actividad = actor.actividad;
		if (!actividad) return undefined;
		if (actividad.duracion === undefined) return obtener(actividad.id).restante?.(actor, actividad);
		return Math.max(0, actividad.duracion - actividad.transcurrido);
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
		const duracion = opciones.duracion ?? obtener(id).duracionDe?.(actor, opciones);
		if (duracion !== undefined) actor.actividad.duracion = duracion;
		if (opciones.item !== undefined) actor.actividad.item = opciones.item;
		if (opciones.origen !== undefined) actor.actividad.origen = { ...opciones.origen };
		if (opciones.parte !== undefined) actor.actividad.parte = opciones.parte;
		if (opciones.recurso !== undefined) actor.actividad.recurso = opciones.recurso;
		if (opciones.cual) actor.actividad.cual = opciones.cual;
		if (opciones.metodo !== undefined) actor.actividad.metodo = opciones.metodo;
		if (opciones.receta !== undefined) actor.actividad.receta = opciones.receta;
		if (opciones.nivel !== undefined) actor.actividad.nivel = opciones.nivel;
		if (opciones.objetivo !== undefined) actor.actividad.objetivo = opciones.objetivo;
		obtener(id).alEmpezar?.(actor, actor.actividad);
		if (actor.movimientoComp) {
			actor.movimientoComp.path = [];
			actor.movimientoComp.vigilancia = undefined;
		}
		return true;
	}

	/**
	 * Un paso de la actividad en curso. Devuelve si consumió el turno. Si ya terminó, la termina; si desde el paso
	 * anterior apareció un enemigo a la vista (salvo en las `sinVista`), el actor perdió vida o una de sus necesidades
	 * empeoró de umbral (COM-5), la pausa y avisa (`actividadInterrumpida`). En el primer paso después de empezar o de
	 * retomar solo toma lo que ve. El paso de la definición también la puede pausar (despertarse).
	 */
	export function continuar(actor: Entidad): boolean {
		if (!enCurso(actor)) return false;
		const actividad = actor.actividad;
		const definicion = obtener(actividad.id);
		if (terminada(actor, actividad)) {
			terminar(actor);
			return false;
		}
		const actual = observar(actor);
		if (definicion.sinVista) actual.enemigosVisibles = new Set();
		const interrupcion = buscarInterrupcion(actor, actividad.vigilancia, actual);
		const vigiladoAntes = actividad.vigilancia;
		actividad.vigilancia = actual;
		const niveles = nivelesDe(actor);
		const peor = necesidadQueEmpeoro(actor, actividad.niveles, niveles);
		actividad.niveles = niveles;
		if (interrupcion) {
			const { enemigo } = interrupcion;
			const motivo = enemigo ? `you see a ${ enemigo.nombreComp?.nombre ?? enemigo.id }` : 'you are losing health';
			pausar(actor, motivo, enemigo ? { enemigo } : {});
			return false;
		}
		if (peor) {
			pausar(actor, peor, {});
			return false;
		}
		// Viajando, espera a los que lo siguen (SEM-4 de `specs/archivo/66-seguidores.md`).
		const rezagado = definicion.esperaAlGrupo ? rezagadoNuevo(vigiladoAntes, actual) : undefined;
		if (rezagado) {
			pausar(actor, quedoAtras(rezagado), {});
			return false;
		}
		const motivo = definicion.paso?.(actor, actividad);
		if (motivo) {
			pausar(actor, motivo, {});
			return false;
		}
		return true;
	}

	/**
	 * Hace pasar el tiempo de la actividad en curso (lo llama el `EventManager` al reprogramar al actor, con el costo
	 * del paso) y la termina si se cumplió.
	 */
	export function avanzar(actor: Entidad, milisegundos: number): void {
		if (!enCurso(actor)) return;
		actor.actividad.transcurrido += milisegundos;
		obtener(actor.actividad.id).pasaElTiempo?.(actor, actor.actividad, milisegundos);
		if (terminada(actor, actor.actividad)) terminar(actor);
	}

	/**
	 * Pausa la actividad en curso por algo de afuera (un grito despierta al que duerme), con ese motivo, y avisa.
	 * Devuelve si había una en curso.
	 */
	export function interrumpir(actor: Entidad, motivo: string): boolean {
		if (!enCurso(actor)) return false;
		pausar(actor, motivo, {});
		return true;
	}

	/** Pausa la actividad en curso porque el jugador hizo otra cosa o la detuvo. Devuelve si había una en curso. */
	export function detener(actor: Entidad): boolean {
		if (!enCurso(actor)) return false;
		pausar(actor, LA_DETUVISTE, { porElJugador: true });
		return true;
	}

	/** Por qué no se puede retomar ahora: no hay una pausada, o los motivos para empezarla (con lo que estaba usando). */
	export function motivoParaRetomar(actor: Entidad): string | undefined {
		const { actividad } = actor;
		if (!actividad || actividad.pausa === undefined) return NADA_QUE_RETOMAR;
		const { duracion, item, origen, parte, recurso, cual, metodo, receta, nivel, objetivo } = actividad;
		return motivoParaEmpezar(actor, actividad.id, { duracion, item, origen, parte, recurso, cual, metodo, receta, nivel, objetivo });
	}

	/** Vuelve a poner en curso la actividad pausada, con el progreso que tenía. Devuelve si la retomó. */
	export function retomar(actor: Entidad): boolean {
		if (motivoParaRetomar(actor) !== undefined) return false;
		delete actor.actividad.pausa;
		delete actor.actividad.vigilancia;
		delete actor.actividad.niveles;
		delete actor.actividad.camino;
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
		const actividad = actor.actividad;
		delete actor.actividad;
		definicion.alTerminar?.(actor, actividad);
		Eventos.emitir('actividadTerminada', { actor, actividad: definicion });
	}

	/** El umbral de cada necesidad del actor. */
	function nivelesDe(actor: Entidad): Record<string, number> {
		return Object.fromEntries(Necesidades.de(actor).map(({ id }) => [id, Necesidades.nivel(actor, id)]));
	}

	/** Si una necesidad subió de umbral desde el paso anterior, el motivo para pausar (`you are thirsty`); si no, nada. */
	function necesidadQueEmpeoro(actor: Entidad, antes: Record<string, number> | undefined, ahora: Record<string, number>): string | undefined {
		if (!antes) return undefined;
		const id = Object.keys(ahora).find((necesidad) => ahora[necesidad] > (antes[necesidad] ?? 0));
		if (!id) return undefined;
		return `you are ${ Efectos.obtener(Necesidades.umbral(actor, id).efecto).nombre }`;
	}

	function pausar(actor: Entidad, motivo: string, extra: { enemigo?: Entidad; porElJugador?: true }): void {
		actor.actividad.pausa = motivo;
		delete actor.actividad.vigilancia;
		delete actor.actividad.niveles;
		Eventos.emitir('actividadInterrumpida', { actor, actividad: obtener(actor.actividad.id), motivo, ...extra });
	}

}

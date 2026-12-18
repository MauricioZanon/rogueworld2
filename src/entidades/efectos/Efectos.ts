import { DatosEfecto } from '../../datos/esquemas/efectos';
import Mapa from '../../mapa/Mapa';
import { Eventos } from '../../utils/eventos/Eventos';
// `Morir` y no `Acciones`: el `EventManager` importa este archivo, y un ciclo con `Acciones` dejaría algo en `undefined`.
import Morir from '../acciones/Morir';
import { salvarAlInvulnerable } from '../debug/interruptores';
import type Entidad from '../Entidad';
import { Stats } from '../stats/stats';
import { anotar } from '../enciclopedia/conocimiento';
import { efectosConcedidos } from './concedidos';
import { actualizarPortador } from './luzDeEfectos';
import { RegistroDeEfectos } from './RegistroDeEfectos';

const MS_POR_SEGUNDO = 1000;

/**
 * Un efecto que tiene un actor: estado de la instancia (`actor.efectos`), que se guarda con `serializar`.
 */
export type EfectoActivo = {
	id: string,
	/** Milisegundos de juego que le quedan. Sin el campo, es permanente. */
	restante?: number,
	/** Milisegundos desde el último pulso periódico (o desde que empezó). */
	desdeElPulso: number,
};

/** La fuente de los modificadores de un efecto (ver `Stats.quitarModificadores`). */
export function fuenteDelEfecto(id: string): string {
	return `efecto:${ id }`;
}

/**
 * Los efectos temporales (spec `specs/archivo/04-efectos-temporales.md`): los datos de `efectos.json` y lo que les pasa a los
 * actores que los tienen. Un efecto aplica sus modificadores mientras dura, puede dañar o curar cada cierto tiempo y
 * vence según el reloj: el `EventManager` llama a `avanzar` con el costo de cada acción del actor.
 */
export const Efectos = {

	cargar: (efectos: DatosEfecto[]): void => RegistroDeEfectos.cargar(efectos),

	/** Los datos del efecto. Lanza `Efecto desconocido: <id>` si no existe. */
	obtener: (id: string): DatosEfecto => RegistroDeEfectos.obtener(id),

	/** Los efectos que tiene el actor, en el orden en que se aplicaron. */
	activos(entidad: Entidad): readonly EfectoActivo[] {
		return entidad.efectos ?? [];
	},

	/** Si tiene el efecto: activo o concedido por algo que tiene puesto (MAGI-2 de `specs/archivo/38-contenido-magico.md`). */
	tiene(entidad: Entidad, id: string): boolean {
		return Efectos.activos(entidad).some((activo) => activo.id === id) || efectosConcedidos(entidad).includes(id);
	},

	/**
	 * Le aplica el efecto con su duración y sus modificadores. Si ya lo tiene, no se acumula: se queda con la mayor
	 * duración restante (un permanente sigue permanente) y no duplica los modificadores. Emite `efectoAplicado` (con
	 * `renovado` si ya lo tenía).
	 */
	aplicar(entidad: Entidad, id: string): void {
		const { renovado } = aplicarSinAvisar(entidad, id);
		Eventos.emitir('efectoAplicado', { actor: entidad, efecto: Efectos.obtener(id), ...(renovado ? { renovado: true as const } : {}) });
	},

	/** Le quita el efecto con sus modificadores y emite `efectoTerminado`. Devuelve si lo tenía. */
	quitar(entidad: Entidad, id: string): boolean {
		if (!quitarSinAvisar(entidad, id)) return false;
		Eventos.emitir('efectoTerminado', { actor: entidad, efecto: Efectos.obtener(id) });
		return true;
	},

	/**
	 * Hace pasar `milisegundos` de juego para los efectos del actor, en el orden en que se aplicaron: cada periódico
	 * actúa una vez por cada intervalo que se completa mientras está activo, y el que vence termina o, con `alVencer`, se
	 * convierte en el siguiente (HERC-4 de `specs/archivo/19-heridas-y-enfermedades.md`), al que le cuenta el tiempo que sobró. Si el
	 * daño de un efecto mata al actor, lo saca del mapa y de la cola (`Morir`), emite `muerte` con la causa y los demás
	 * no siguen.
	 */
	avanzar(entidad: Entidad, milisegundos: number): void {
		for (const activo of [...Efectos.activos(entidad)]) {
			if (avanzarUno(entidad, activo, milisegundos)) return;
		}
	},

};

/**
 * Le aplica el efecto con su duración y sus modificadores, sin avisar. Si ya lo tiene, no se acumula: se queda con la
 * mayor duración restante (un permanente sigue permanente) y no duplica los modificadores. Devuelve el efecto activo y
 * si ya lo tenía.
 */
function aplicarSinAvisar(entidad: Entidad, id: string): { activo: EfectoActivo, renovado: boolean } {
	const efecto = Efectos.obtener(id);
	// El jugador lo anota en la enciclopedia aunque dure menos que un turno (ENCC-3 de `specs/archivo/25-ayuda-en-el-juego.md`).
	anotar(entidad, 'efectos', id);
	const duracion = efecto.duracion === undefined ? undefined : efecto.duracion * MS_POR_SEGUNDO;
	const existente = Efectos.activos(entidad).find((activo) => activo.id === id);
	if (existente) {
		if (existente.restante !== undefined) {
			if (duracion === undefined) {
				delete existente.restante;
			} else {
				existente.restante = Math.max(existente.restante, duracion);
			}
		}
		return { activo: existente, renovado: true };
	}
	const activo: EfectoActivo = { id, desdeElPulso: 0 };
	if (duracion !== undefined) {
		activo.restante = duracion;
	}
	entidad.efectos = [...Efectos.activos(entidad), activo];
	(efecto.modificadores ?? []).forEach((modificador) => {
		Stats.agregarModificador(entidad, { fuente: fuenteDelEfecto(id), nombre: efecto.nombre, ...modificador });
	});
	// Un efecto con luz lo hace una fuente de luz (HEZ-7 de `specs/archivo/34-mana-y-hechizos.md`).
	if (efecto.luz) actualizarPortador(entidad);
	return { activo, renovado: false };
}

/** Le quita el efecto con sus modificadores, sin avisar. Devuelve si lo tenía. */
function quitarSinAvisar(entidad: Entidad, id: string): boolean {
	const activos = Efectos.activos(entidad);
	if (!activos.some((activo) => activo.id === id)) return false;
	entidad.efectos = activos.filter((activo) => activo.id !== id);
	Stats.quitarModificadores(entidad, fuenteDelEfecto(id));
	if (Efectos.obtener(id).luz) actualizarPortador(entidad);
	return true;
}

/** Hace pasar el tiempo para un efecto del actor (ver `Efectos.avanzar`). Devuelve si el actor murió. */
function avanzarUno(entidad: Entidad, activo: EfectoActivo, milisegundos: number): boolean {
	const efecto = Efectos.obtener(activo.id);
	// El tiempo después de que vence no cuenta para los pulsos.
	const tiempoActivo = activo.restante === undefined ? milisegundos : Math.min(milisegundos, activo.restante);
	if (efecto.periodico) {
		const intervalo = efecto.periodico.cada * MS_POR_SEGUNDO;
		activo.desdeElPulso += tiempoActivo;
		const pulsos = Math.floor(activo.desdeElPulso / intervalo);
		activo.desdeElPulso -= pulsos * intervalo;
		if (pulsos > 0 && pulsar(entidad, efecto, pulsos)) return true;
	}
	if (activo.restante === undefined) return false;
	activo.restante -= tiempoActivo;
	if (activo.restante > 0) return false;
	if (!efecto.alVencer) {
		Efectos.quitar(entidad, activo.id);
		return false;
	}
	quitarSinAvisar(entidad, activo.id);
	const { activo: siguiente, renovado } = aplicarSinAvisar(entidad, efecto.alVencer);
	Eventos.emitir('efectoEvoluciono', { actor: entidad, efecto, siguiente: Efectos.obtener(efecto.alVencer) });
	// El que ya tenía el siguiente lo avanza el ciclo de `Efectos.avanzar` (o ya lo avanzó): no se cuenta dos veces.
	const sobrante = milisegundos - tiempoActivo;
	return !renovado && sobrante > 0 && avanzarUno(entidad, siguiente, sobrante);
}

/** Aplica `pulsos` veces el daño o la curación del efecto. Devuelve si el actor murió. */
function pulsar(entidad: Entidad, efecto: DatosEfecto, pulsos: number): boolean {
	const salud = entidad.statsComp?.salud;
	if (!salud || salud.actual <= 0) return false;
	const { daño, curacion } = efecto.periodico;
	if (curacion) {
		salud.actual = Math.max(salud.actual, Math.min(Stats.valor(entidad, 'saludMaxima'), salud.actual + (curacion * pulsos)));
		return false;
	}
	salud.actual -= daño * pulsos;
	salvarAlInvulnerable(entidad);
	if (salud.actual > 0) return false;
	const tile = Mapa.obtenerTile(entidad.posicion);
	Morir(entidad);
	Eventos.emitir('muerte', { objetivo: entidad, tile, causa: efecto.nombre });
	return true;
}

import { DatosEfecto } from '../../datos/esquemas/efectos';
import Mapa from '../../mapa/Mapa';
import { Eventos } from '../../utils/eventos/Eventos';
// `Morir` y no `Acciones`: el `EventManager` importa este archivo, y un ciclo con `Acciones` dejaría algo en `undefined`.
import Morir from '../acciones/Morir';
import type Entidad from '../Entidad';
import { Stats } from '../stats/stats';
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
 * Los efectos temporales (spec `specs/archivo/efectos-temporales.md`): los datos de `efectos.json` y lo que les pasa a los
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

	tiene(entidad: Entidad, id: string): boolean {
		return Efectos.activos(entidad).some((activo) => activo.id === id);
	},

	/**
	 * Le aplica el efecto con su duración y sus modificadores. Si ya lo tiene, no se acumula: se queda con la mayor
	 * duración restante (un permanente sigue permanente) y no duplica los modificadores. Emite `efectoAplicado`.
	 */
	aplicar(entidad: Entidad, id: string): void {
		const efecto = Efectos.obtener(id);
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
		} else {
			const activo: EfectoActivo = { id, desdeElPulso: 0 };
			if (duracion !== undefined) {
				activo.restante = duracion;
			}
			entidad.efectos = [...Efectos.activos(entidad), activo];
			(efecto.modificadores ?? []).forEach((modificador) => {
				Stats.agregarModificador(entidad, { fuente: fuenteDelEfecto(id), nombre: efecto.nombre, ...modificador });
			});
		}
		Eventos.emitir('efectoAplicado', { actor: entidad, efecto });
	},

	/** Le quita el efecto con sus modificadores y emite `efectoTerminado`. Devuelve si lo tenía. */
	quitar(entidad: Entidad, id: string): boolean {
		const activos = Efectos.activos(entidad);
		if (!activos.some((activo) => activo.id === id)) return false;
		entidad.efectos = activos.filter((activo) => activo.id !== id);
		Stats.quitarModificadores(entidad, fuenteDelEfecto(id));
		Eventos.emitir('efectoTerminado', { actor: entidad, efecto: Efectos.obtener(id) });
		return true;
	},

	/**
	 * Hace pasar `milisegundos` de juego para los efectos del actor, en el orden en que se aplicaron: cada periódico
	 * actúa una vez por cada intervalo que se completa mientras está activo, y el que vence termina. Si el daño de un
	 * efecto mata al actor, lo saca del mapa y de la cola (`Morir`), emite `muerte` con la causa y los demás no siguen.
	 */
	avanzar(entidad: Entidad, milisegundos: number): void {
		for (const activo of [...Efectos.activos(entidad)]) {
			const efecto = Efectos.obtener(activo.id);
			// El tiempo después de que vence no cuenta para los pulsos.
			const tiempoActivo = activo.restante === undefined ? milisegundos : Math.min(milisegundos, activo.restante);
			if (efecto.periodico) {
				const intervalo = efecto.periodico.cada * MS_POR_SEGUNDO;
				activo.desdeElPulso += tiempoActivo;
				const pulsos = Math.floor(activo.desdeElPulso / intervalo);
				activo.desdeElPulso -= pulsos * intervalo;
				if (pulsos > 0 && pulsar(entidad, efecto, pulsos)) return;
			}
			if (activo.restante !== undefined) {
				activo.restante -= tiempoActivo;
				if (activo.restante <= 0) {
					Efectos.quitar(entidad, activo.id);
				}
			}
		}
	},

};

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
	if (salud.actual > 0) return false;
	const tile = Mapa.obtenerTile(entidad.posicion);
	Morir(entidad);
	Eventos.emitir('muerte', { objetivo: entidad, tile, causa: efecto.nombre });
	return true;
}

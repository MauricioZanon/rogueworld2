import { DatosEfecto } from '../../datos/esquemas/efectos';
import Mapa from '../../mapa/Mapa';
import { Eventos } from '../../utils/eventos/Eventos';
// `Morir` y no `Acciones`: el `EventManager` importa este archivo, y un ciclo con `Acciones` dejaría algo en `undefined`.
import Morir, { comoJefe } from '../acciones/Morir';
import { revelar } from '../AI-states/emboscada';
import { salvarAlInvulnerable } from '../debug/interruptores';
import type Entidad from '../Entidad';
import { anotarDaño, resistenciaA } from '../rasgos';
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
	/** La parte del cuerpo en que está, si es de una (PCE-1 de `specs/archivo/50-partes-del-cuerpo.md`). */
	parte?: string,
};

/** En qué parte del cuerpo. */
export type EnQueParte = { parte?: string };

/** La fuente de los modificadores de un efecto (ver `Stats.quitarModificadores`): una por parte, si es de una. */
export function fuenteDelEfecto(id: string, parte?: string): string {
	return parte === undefined ? `efecto:${ id }` : `efecto:${ id }:${ parte }`;
}

/** El campo `parte` de los eventos, solo si el efecto es de una. */
function conParte(parte: string | undefined): EnQueParte {
	return parte === undefined ? {} : { parte };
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

	/**
	 * Si tiene el efecto: activo o concedido por algo que tiene puesto (MAGI-2 de `specs/archivo/38-contenido-magico.md`). Con `parte`, si lo
	 * tiene en esa; sin ella, en cualquiera.
	 */
	tiene(entidad: Entidad, id: string, { parte }: EnQueParte = {}): boolean {
		if (parte !== undefined) return Efectos.activos(entidad).some((activo) => activo.id === id && activo.parte === parte);
		return Efectos.activos(entidad).some((activo) => activo.id === id) || efectosConcedidos(entidad).includes(id);
	},

	/**
	 * Le aplica el efecto con su duración y sus modificadores. Si ya lo tiene, no se acumula: se queda con la mayor
	 * duración restante (un permanente sigue permanente) y no duplica los modificadores. Emite `efectoAplicado` (con
	 * `renovado` si ya lo tenía). Con `parte`, si el efecto es de una (`porParte`), es uno distinto en cada parte; si no lo es, la
	 * parte no cuenta.
	 */
	aplicar(entidad: Entidad, id: string, { parte }: EnQueParte = {}): void {
		const { activo, renovado } = aplicarSinAvisar(entidad, id, parte);
		Eventos.emitir('efectoAplicado', { actor: entidad, efecto: Efectos.obtener(id), ...conParte(activo.parte), ...(renovado ? { renovado: true as const } : {}) });
	},

	/**
	 * Le quita el efecto con sus modificadores y emite `efectoTerminado`. Con `parte`, solo el de esa; sin ella, el de todas (un
	 * aviso por cada una). Devuelve si lo tenía.
	 */
	quitar(entidad: Entidad, id: string, { parte }: EnQueParte = {}): boolean {
		const quitados = Efectos.activos(entidad).filter((activo) => activo.id === id && (parte === undefined || activo.parte === parte));
		quitados.forEach((activo) => quitarActivo(entidad, activo));
		return quitados.length > 0;
	},

	/** Le quita el que no dice en qué parte está, y avisa. Los de las partes quedan. Devuelve si lo tenía. */
	quitarSinParte(entidad: Entidad, id: string): boolean {
		const activo = Efectos.activos(entidad).find((uno) => uno.id === id && uno.parte === undefined);
		if (activo) quitarActivo(entidad, activo);
		return !!activo;
	},

	/**
	 * Convierte el efecto `de` en `a` (PCE-4 de `specs/archivo/50-partes-del-cuerpo.md`: la férula), en esa parte si es de una. Emite
	 * `efectoEvoluciono`. Devuelve si lo tenía.
	 */
	convertir(entidad: Entidad, de: string, a: string, { parte }: EnQueParte = {}): boolean {
		const activo = Efectos.activos(entidad).find((uno) => uno.id === de && uno.parte === parte);
		if (!activo) return false;
		convertirActivo(entidad, activo, a);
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
function aplicarSinAvisar(entidad: Entidad, id: string, enParte?: string): { activo: EfectoActivo, renovado: boolean } {
	const efecto = Efectos.obtener(id);
	// El jugador lo anota en la enciclopedia aunque dure menos que un turno (ENCC-3 de `specs/archivo/25-ayuda-en-el-juego.md`).
	anotar(entidad, 'efectos', id);
	const duracion = efecto.duracion === undefined ? undefined : efecto.duracion * MS_POR_SEGUNDO;
	const parte = efecto.porParte ? enParte : undefined;
	const existente = Efectos.activos(entidad).find((activo) => activo.id === id && activo.parte === parte);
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
	const activo: EfectoActivo = { id, desdeElPulso: 0, ...conParte(parte) };
	if (duracion !== undefined) {
		activo.restante = duracion;
	}
	entidad.efectos = [...Efectos.activos(entidad), activo];
	(efecto.modificadores ?? []).forEach((modificador) => {
		Stats.agregarModificador(entidad, { fuente: fuenteDelEfecto(id, parte), nombre: efecto.nombre, ...modificador });
	});
	// Un efecto con luz lo hace una fuente de luz (HEZ-7 de `specs/archivo/34-mana-y-hechizos.md`).
	if (efecto.luz) actualizarPortador(entidad);
	return { activo, renovado: false };
}

/** Le quita ese efecto activo con sus modificadores, sin avisar. */
function quitarSinAvisar(entidad: Entidad, { id, parte }: EfectoActivo): void {
	entidad.efectos = Efectos.activos(entidad).filter((activo) => activo.id !== id || activo.parte !== parte);
	Stats.quitarModificadores(entidad, fuenteDelEfecto(id, parte));
	if (Efectos.obtener(id).luz) actualizarPortador(entidad);
}

/** Le quita ese efecto activo y emite `efectoTerminado`. */
function quitarActivo(entidad: Entidad, activo: EfectoActivo): void {
	quitarSinAvisar(entidad, activo);
	Eventos.emitir('efectoTerminado', { actor: entidad, efecto: Efectos.obtener(activo.id), ...conParte(activo.parte) });
}

/** Cambia ese efecto activo por otro en la misma parte y emite `efectoEvoluciono`. Devuelve el nuevo y si ya lo tenía. */
function convertirActivo(entidad: Entidad, activo: EfectoActivo, siguiente: string): { activo: EfectoActivo, renovado: boolean } {
	quitarSinAvisar(entidad, activo);
	const nuevo = aplicarSinAvisar(entidad, siguiente, activo.parte);
	Eventos.emitir('efectoEvoluciono', { actor: entidad, efecto: Efectos.obtener(activo.id), siguiente: Efectos.obtener(siguiente), ...conParte(activo.parte) });
	return nuevo;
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
		quitarActivo(entidad, activo);
		return false;
	}
	const { activo: siguiente, renovado } = convertirActivo(entidad, activo, efecto.alVencer);
	// El que ya tenía el siguiente lo avanza el ciclo de `Efectos.avanzar` (o ya lo avanzó): no se cuenta dos veces.
	const sobrante = milisegundos - tiempoActivo;
	return !renovado && sobrante > 0 && avanzarUno(entidad, siguiente, sobrante);
}

/** Aplica `pulsos` veces el daño o la curación del efecto. Devuelve si el actor murió. */
function pulsar(entidad: Entidad, efecto: DatosEfecto, pulsos: number): boolean {
	const salud = entidad.statsComp?.salud;
	if (!salud || salud.actual <= 0) return false;
	const { daño, curacion, tipo } = efecto.periodico;
	if (curacion) {
		salud.actual = Math.max(salud.actual, Math.min(Stats.valor(entidad, 'saludMaxima'), salud.actual + (curacion * pulsos)));
		return false;
	}
	// Lo que resiste de ese tipo (CRR-2 de `specs/archivo/61-criaturas.md`).
	const perdido = daño * pulsos * resistenciaA(entidad, tipo);
	if (perdido <= 0) return false;
	salud.actual -= perdido;
	salvarAlInvulnerable(entidad);
	anotarDaño(entidad, tipo);
	revelar(entidad, 'daño');
	if (salud.actual > 0) return false;
	const tile = Mapa.obtenerTile(entidad.posicion);
	Morir(entidad, tipo);
	Eventos.emitir('muerte', { objetivo: entidad, tile, causa: efecto.nombre, ...comoJefe(entidad) });
	return true;
}

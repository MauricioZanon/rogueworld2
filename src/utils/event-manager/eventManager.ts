import Entidad from '../../entidades/Entidad';
import { regenerar } from '../../entidades/regeneracion';
import { VELOCIDAD_BASE } from '../../entidades/stats/derivados';
import { Stats } from '../../entidades/stats/stats';
import RNG from '../RNG/RNG';
import { Tiempo } from '../tiempo/Tiempo';

/**
 * Cola de turnos. Las entidades actúan en orden creciente de `aiComp.proximoTurno` (a igual turno, la que
 * entró primero). Es el único lugar que reprograma entidades y que avanza el reloj del juego.
 */
export namespace EventManager {

	/** Veces que una IA puede intentar una acción que no consume el turno antes de esperar. */
	export const MAX_INTENTOS = 10;
	/** Tope de acciones por llamada a `avanzar`, para no colgar el juego si no hay jugador en la cola. */
	export const MAX_ACCIONES_POR_AVANZAR = 500;

	const cola: Entidad[] = [];
	/** El `proximoTurno` de la última entidad que tuvo el turno, en milisegundos. */
	let turnoActual = 0;
	/** Murió el jugador: nadie más actúa hasta `reiniciar`. */
	let terminada = false;

	/** Agrega una entidad a la cola. Si ya está, no hace nada. */
	export function agregar(entidad: Entidad): void {
		if (cola.includes(entidad)) return;
		// Una entidad nueva no puede tener turnos en el pasado: actuaría muchas veces seguidas.
		entidad.aiComp.proximoTurno = Math.max(entidad.aiComp.proximoTurno, turnoActual);
		insertarOrdenado(entidad);
	}

	export function quitar(entidad: Entidad): void {
		const indice = cola.indexOf(entidad);
		if (indice >= 0) {
			cola.splice(indice, 1);
		}
	}

	/**
	 * Hace actuar a las entidades en orden hasta que le toca al jugador. Se llama una vez por frame.
	 * Si el jugador tiene un camino, da un paso por llamada (para que se vea el movimiento) y siguen los demás.
	 */
	export function avanzar(): void {
		// Sin este corte, sin jugador en la cola los demás harían MAX_ACCIONES_POR_AVANZAR acciones por frame.
		if (terminada) return;
		let jugadorActuo = false;
		for (let i = 0; i < MAX_ACCIONES_POR_AVANZAR; i++) {
			const entidad = cola[0];
			if (!entidad) return;
			avanzarRelojHasta(entidad);
			if (esJugador(entidad)) {
				if (jugadorActuo || !tieneCamino(entidad)) return;
				jugadorActuo = true;
				entidad.aiComp.multiplicadorDeCosto = 1;
				const { estadoActual, estados } = entidad.aiComp;
				if (estados[estadoActual].actuar(entidad)) {
					reprogramar(entidad);
				}
			} else {
				actuarIA(entidad);
			}
		}
	}

	/**
	 * Ejecuta una acción del jugador (por ejemplo, desde el teclado). Si no es su turno, la ignora.
	 * La acción cancela el camino que estuviera siguiendo.
	 * @returns si la acción se ejecutó y consumió el turno.
	 */
	export function accionDelJugador(accion: (jugador: Entidad) => boolean): boolean {
		if (!esTurnoDelJugador()) return false;
		const jugador = cola[0];
		if (jugador.movimientoComp) {
			jugador.movimientoComp.path = [];
		}
		jugador.aiComp.multiplicadorDeCosto = 1;
		const consumioTurno = accion(jugador);
		if (consumioTurno) {
			reprogramar(jugador);
		}
		return consumioTurno;
	}

	export function esTurnoDelJugador(): boolean {
		return !terminada && !!cola[0] && esJugador(cola[0]);
	}

	/** Detiene el juego: lo llama `Morir` cuando muere el jugador. */
	export function terminarPartida(): void {
		terminada = true;
	}

	export function partidaTerminada(): boolean {
		return terminada;
	}

	/** El jugador (la entidad con el flag `JUGADOR`) si está en la cola, o `null`. */
	export function obtenerJugador(): Entidad | null {
		return cola.find(esJugador) ?? null;
	}

	/** Copia de la cola, en orden de actuación. */
	export function obtenerCola(): Entidad[] {
		return [...cola];
	}

	/** Vacía la cola, vuelve el turno a 0 y reactiva la partida. Para empezar una partida nueva y en los tests. */
	export function reiniciar(): void {
		cola.length = 0;
		turnoActual = 0;
		terminada = false;
	}

	function actuarIA(entidad: Entidad): void {
		const { estadoActual, estados } = entidad.aiComp;
		entidad.aiComp.multiplicadorDeCosto = 1;
		for (let intento = 0; intento < MAX_INTENTOS; intento++) {
			if (estados[estadoActual].actuar(entidad)) break;
		}
		// Si ningún intento consumió el turno, la entidad espera: no puede bloquear el juego.
		reprogramar(entidad);
	}

	/** El reloj del juego avanza según el turno de quien actúa, no sumando el costo de cada acción. */
	function avanzarRelojHasta(entidad: Entidad): void {
		const { proximoTurno } = entidad.aiComp;
		if (proximoTurno > turnoActual) {
			Tiempo.avanzar(proximoTurno - turnoActual);
			turnoActual = proximoTurno;
		}
	}

	/**
	 * Le cobra el costo de la acción (≈ 1 segundo, por el multiplicador que haya fijado la acción, por ejemplo al
	 * entrar al agua, y por `VELOCIDAD_BASE / velocidad`) y la reubica en la cola, salvo que haya muerto. Durante la
	 * acción regenera salud.
	 */
	function reprogramar(entidad: Entidad): void {
		quitar(entidad);
		const ia = entidad.aiComp;
		const multiplicador = ia.multiplicadorDeCosto ?? 1;
		ia.multiplicadorDeCosto = 1;
		if (!ia.estaActivo) return;
		const porVelocidad = VELOCIDAD_BASE / Stats.valor(entidad, 'velocidad');
		const costo = Math.round(RNG.getRandomEntre(900, 1100) * multiplicador * porVelocidad);
		ia.proximoTurno += costo;
		regenerar(entidad, costo);
		insertarOrdenado(entidad);
	}

	/** Inserta después de todas las entidades con un turno menor o igual, para que el orden sea estable. */
	function insertarOrdenado(entidad: Entidad): void {
		const { proximoTurno } = entidad.aiComp;
		let indice = cola.length;
		while (indice > 0 && cola[indice - 1].aiComp.proximoTurno > proximoTurno) {
			indice--;
		}
		cola.splice(indice, 0, entidad);
	}

	function esJugador(entidad: Entidad): boolean {
		return entidad.flags.has('JUGADOR');
	}

	function tieneCamino(entidad: Entidad): boolean {
		return entidad.movimientoComp?.path?.length > 0;
	}

}

import { Actividades } from '../../entidades/actividades/Actividades';
import { buscarEmboscadas } from '../../entidades/AI-states/emboscada';
import { loParalizaElDolor } from '../../entidades/dolor';
import { Efectos } from '../../entidades/efectos/Efectos';
import { Fuego } from '../../entidades/fuego/Fuego';
import { vencerEncargos } from '../../entidades/encargos/fallar';
import { avisarEncargosHechos } from '../../entidades/encargos/progreso';
import { sufrirPeligro } from '../../entidades/peligros';
import { avanzarLuces } from '../../entidades/luces';
import Entidad from '../../entidades/Entidad';
import { estaEnSuPuesto } from '../../entidades/AI-states/rutina';
import { sonEnemigos } from '../../entidades/Facciones';
import { Necesidades } from '../../entidades/necesidades/Necesidades';
import { avanzarTemperatura } from '../../entidades/temperatura/temperatura';
import { asustarse } from '../../entidades/terror';
import { revisarGanado } from '../../mapa/corrales';
import { levantarCaidos } from '../../mapa/caidos';
import Mapa from '../../mapa/Mapa';
import { ChunkPos, toString } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { revisarLoQueLleva } from '../../entidades/perecedero';
import { ponerAlDia } from '../../entidades/puestaAlDia';
import { revisarElBote } from '../../entidades/acciones/Navegar';
import { rearmarRegistroDeSeguidores, vaciarRegistroDeSeguidores } from '../../entidades/registroDeSeguidores';
import { regenerar } from '../../entidades/regeneracion';
import { actualizarSospecha, olvidarAlJugador, practicarSigilo } from '../../entidades/sigilo';
import { quedarseEsperando, revisarSuVida } from '../../entidades/seguidores';
import { cobrarYComer, pasarElDia } from '../../entidades/sustento';
import { anotarLlegada, olvidarLlegada } from '../../entidades/volverALaAldea';
import { hayHostilCerca } from '../../entidades/vigilancia';
import { RADIO_DE_SIMULACION as RADIO } from '../../mapa/radioDeSimulacion';
import { RegistroDeFuegos } from '../../mapa/registroDeFuegos';
import { rebrotarCargados } from '../../mapa/rebrotes';
import { revisarElHielo } from '../../mapa/pesca/hielo';
import { avisarDeLasNasas, revisarNasasCargadas } from '../../mapa/pesca/nasas';
import { avisarDeLosLazos, revisarLazosCargados } from '../../mapa/trampas';
import { VELOCIDAD_BASE } from '../../entidades/stats/derivados';
import { Stats } from '../../entidades/stats/stats';
import { puedeVer, refrescarVisionSiCambioLaLuz } from '../FOV/FOV';
import { Eventos } from '../eventos/Eventos';
import RNG from '../RNG/RNG';
import { Tiempo } from '../tiempo/Tiempo';

/** Lo que se hace al actualizar la zona activa: recibe sus chunks y el del jugador (ver `usarPoblador`). */
export type Poblador = (chunks: ChunkPos[], centro: ChunkPos) => void;
/** Lo que se hace con el jugador al actualizar la zona activa (ver `usarAlCambiarDeZona`). */
export type AlCambiarDeZona = (jugador: Entidad) => void;
/** Lo que se hace una vez por hora de juego (ver `usarAlPasarLaHora`). */
export type AlPasarLaHora = (jugador: Entidad | null) => void;

/**
 * Cola de turnos. Las entidades actúan en orden creciente de `aiComp.proximoTurno` (a igual turno, la que
 * entró primero). Es el único lugar que reprograma entidades y que avanza el reloj del juego.
 *
 * Solo están en la cola los actores cercanos al jugador (simulación por cercanía, spec
 * `specs/archivo/07-simulacion-por-cercania.md`): los que están en otro nivel o a más de `RADIO_DE_SIMULACION` chunks quedan
 * dormidos, guardados por chunk, y al despertar se ponen al día con el tiempo que pasó.
 */
export namespace EventManager {

	/** Veces que una IA puede intentar una acción que no consume el turno antes de esperar. */
	export const MAX_INTENTOS = 10;
	/**
	 * Tope de acciones de los demás entre dos pasos del jugador en una llamada a `avanzar`, para no colgar el juego si no
	 * hay jugador en la cola (RIT-3). No limita los pasos de una actividad.
	 */
	export const MAX_ACCIONES_POR_AVANZAR = 500;
	/** Los pasos de una actividad por llamada a `avanzar` si no se dice otra cosa (la velocidad normal). */
	export const PASOS_DE_ACTIVIDAD_POR_DEFECTO = 20;
	/**
	 * A cuántos chunks del chunk del jugador (distancia de Chebyshev, en su mismo nivel) actúan los actores (SIM-1). Con
	 * 2, un actor dormido está a más de 50 tiles: fuera de la pantalla y de la visión del jugador.
	 */
	export const RADIO_DE_SIMULACION = RADIO;
	/**
	 * Cuánto avanza el reloj un paso grande del jugador (PLT-2 de `specs/archivo/52-partidas-largas.md`), en milisegundos de juego: una
	 * actividad larga sin hostiles cerca da pasos de un minuto en lugar de uno por turno.
	 */
	export const PASO_GRANDE = 60_000;
	/** Cuántos turnos da, como mucho, cada uno de los demás actores activos durante un paso grande (PLT-2). */
	export const TURNOS_POR_PASO_GRANDE = 10;
	/**
	 * Lo mismo para quien está tranquilo, no es enemigo del jugador y no va a ningún lado: un animal que deambula o un aldeano en su puesto. Son
	 * los que más hay cerca en una espera larga (BSV-3 de `specs/archivo/65-balance-de-supervivencia.md`).
	 */
	export const TURNOS_DE_UN_TRANQUILO = 1;
	const MS_POR_HORA = 3_600_000;

	/**
	 * Cuánto avanza una llamada con el jugador en una actividad (RIT-1): hasta `pasosDeActividad` pasos, y ninguno más
	 * después de `presupuestoMs` milisegundos de tiempo real (siempre da al menos uno).
	 */
	export type OpcionesDeAvanzar = { pasosDeActividad?: number; presupuestoMs?: number };

	const cola: Entidad[] = [];
	/** El `proximoTurno` de la última entidad que tuvo el turno, en milisegundos. */
	let turnoActual = 0;
	/** Murió el jugador: nadie más actúa hasta `reiniciar`. */
	let terminada = false;
	/** Los actores dormidos, por la clave de su chunk (`toString`). No se mueven mientras duermen. */
	const dormidos = new Map<string, Entidad[]>();
	/** El chunk del jugador en la última revisión, o `null` si no había jugador con posición (todos activos). */
	let centro: ChunkPos | null = null;
	/** Entró alguien a la cola desde la última revisión: puede estar lejos. */
	let revisionPendiente = false;
	/**
	 * Lo que se hace con los chunks de la zona activa cada vez que se actualiza (construir las locaciones cercanas, LOCG-3
	 * de `specs/archivo/30-locaciones-procedurales.md`, y poblar los nuevos de fauna, FAUM-3 de `specs/archivo/18-fauna-y-caza.md`); también
	 * recibe el chunk del jugador. Lo pone quien arma la partida (`crearMundoInicial`, `restaurarPartida`): así el
	 * `EventManager` no depende de las fábricas del mundo, y los tests que arman la cola a mano no tienen fauna ni locaciones.
	 */
	let poblador: Poblador | null = null;
	/**
	 * Lo que se hace con el jugador cada vez que se actualiza la zona activa, después de descargar los chunks lejanos:
	 * resumir su memoria (`resumirMemoria`, PLE-2 de `specs/archivo/52-partidas-largas.md`). Lo pone quien arma la partida, como el
	 * poblador: el `EventManager` no importa lo que sabe de las locaciones (sería un ciclo).
	 */
	let alCambiarDeZona: AlCambiarDeZona | null = null;
	/**
	 * Lo que se hace una vez por hora de juego y puede construir el mundo: los que vuelven a una aldea y llegan (`llegarALasAldeas`, SEG-11 de
	 * `specs/archivo/66-seguidores.md`). Lo pone quien arma la partida, como el poblador.
	 */
	let alPasarLaHoraDelMundo: AlPasarLaHora | null = null;
	/**
	 * Los turnos del jugador que empezaron (NTUR-1 de `specs/archivo/mejoras-de-interfaz.md`) y si el último ya terminó: el
	 * jugador consumió el turno y ahora actúan los demás. Solo para la vista: no se guarda.
	 */
	let turnosDelJugador = 0;
	let turnoDelJugadorTerminado = true;
	/** Si se dan pasos grandes (PLT-1): se apagan solo para comparar con los pasos de a uno (los tests). */
	let conPasosGrandes = true;
	/**
	 * El paso grande en curso: hasta qué turno (el del jugador al darlo) y cuántos turnos dio cada uno de los demás. Termina
	 * cuando le vuelve a tocar al jugador.
	 */
	let pasoGrande: { hasta: number, turnos: Map<Entidad, number> } | null = null;

	/** Prende o apaga los pasos grandes (PLT-1). `reiniciar` los vuelve a prender. */
	export function usarPasosGrandes(usar: boolean): void {
		conPasosGrandes = usar;
	}

	/**
	 * Si el jugador puede dar un paso grande ahora (PLT-1, PLT-4): está en una actividad larga (`Actividades.esLarga`), no
	 * hay ningún actor activo hostil que lo vea, que él vea o que esté a `RADIO_DE_TRANQUILIDAD` tiles, y no arde ningún fuego
	 * en la zona activa (sus pulsos son de a un segundo).
	 */
	export function puedeDarPasoGrande(jugador: Entidad): boolean {
		if (!conPasosGrandes || !jugador.posicion || !Actividades.esLarga(jugador)) return false;
		for (const tile of RegistroDeFuegos.obtener().keys()) {
			if (tileActivo(tile)) return false;
		}
		return !hayHostilCerca(jugador, cola, puedeVer);
	}

	/** Empieza a usar eso una vez por hora de juego (o nada, con `null`). `reiniciar` lo quita. */
	export function usarAlPasarLaHora(nuevo: AlPasarLaHora | null): void {
		alPasarLaHoraDelMundo = nuevo;
	}

	/** Empieza a usar ese poblador (o ninguno, con `null`). `reiniciar` lo quita. */
	export function usarPoblador(nuevo: Poblador | null): void {
		poblador = nuevo;
	}

	/** Empieza a usar eso al cambiar de zona (o nada, con `null`). `reiniciar` lo quita. */
	export function usarAlCambiarDeZona(nuevo: AlCambiarDeZona | null): void {
		alCambiarDeZona = nuevo;
	}

	/** Agrega una entidad a la cola. Si ya está (o está dormida), no hace nada. */
	export function agregar(entidad: Entidad): void {
		if (cola.includes(entidad) || estaDormido(entidad)) return;
		// Una entidad nueva no puede tener turnos en el pasado: actuaría muchas veces seguidas.
		entidad.aiComp.proximoTurno = Math.max(entidad.aiComp.proximoTurno, turnoActual);
		insertarOrdenado(entidad);
		revisionPendiente = true;
	}

	/** Saca a la entidad de la cola o de los dormidos. */
	export function quitar(entidad: Entidad): void {
		const indice = cola.indexOf(entidad);
		if (indice >= 0) {
			cola.splice(indice, 1);
			return;
		}
		if (!entidad.posicion) return;
		const clave = toString(entidad.posicion);
		const lista = dormidos.get(clave);
		const enLista = lista ? lista.indexOf(entidad) : -1;
		if (enLista < 0) return;
		lista.splice(enLista, 1);
		if (lista.length === 0) dormidos.delete(clave);
	}

	/** Si el actor está dormido: lejos del jugador, fuera de la cola (SIM-1). */
	export function estaDormido(entidad: Entidad): boolean {
		if (!entidad.posicion) return false;
		return dormidos.get(toString(entidad.posicion))?.includes(entidad) ?? false;
	}

	/**
	 * Duerme a los activos que están lejos del jugador y despierta a los dormidos que están cerca (SIM-2). Se hace sola
	 * cuando el jugador termina un turno en otro chunk o al empezar `avanzar` si entró alguien a la cola; también la
	 * llama `crearMundoInicial`. Recorre los activos y los chunks del radio, no a todos los actores del mundo (SIM-4).
	 */
	export function actualizarCercania(): void {
		revisionPendiente = false;
		const jugador = obtenerJugador();
		centro = jugador?.posicion ? chunkDe(jugador.posicion) : null;
		for (const entidad of [...cola]) {
			if (!estaCerca(entidad)) dormir(entidad);
		}
		if (!centro) {
			despertarChunks([...dormidos.keys()]);
			return;
		}
		const chunks: ChunkPos[] = [];
		for (let dx = -RADIO_DE_SIMULACION; dx <= RADIO_DE_SIMULACION; dx++) {
			for (let dy = -RADIO_DE_SIMULACION; dy <= RADIO_DE_SIMULACION; dy++) {
				chunks.push({ cx: centro.cx + dx, cy: centro.cy + dy, cz: centro.cz });
			}
		}
		despertarChunks(chunks.map(toString));
		// Todo el corral junto, cuando ya despertaron los de todos sus chunks (GAN-2 de `specs/archivo/68-domar-y-criar.md`).
		revisarGanado(ganadoActivo(), { ausente: true });
		// Los que crea entran a la cola: los que quedaron en un chunk de afuera (los de una locación que se construyó lejos,
		// en la superficie con el jugador bajo tierra) se duermen ya, como al empezar el próximo `avanzar`.
		if (poblador) {
			poblador(chunks, centro);
			for (const entidad of [...cola]) {
				if (!estaCerca(entidad)) dormir(entidad);
			}
		}
		// Después de dormir a los de afuera: un chunk descargado solo tiene dormidos (PLD-2 de `specs/archivo/52-partidas-largas.md`).
		Mapa.descargarLejanos(centro);
		// Lo que el jugador no ve hace mucho se resume (PLE-2).
		alCambiarDeZona?.(jugador);
	}

	/**
	 * Hace actuar a las entidades en orden hasta que le toca al jugador. Se llama una vez por frame.
	 * Si el jugador sigue un camino, da un paso por llamada (para que se vea el movimiento) y siguen los demás. Si está en
	 * una actividad, da varios (`opciones`), con los demás actuando entre paso y paso: el mundo se ve pasar acelerado. Si
	 * la actividad o el camino se interrumpen, la llamada termina ahí.
	 */
	export function avanzar(opciones: OpcionesDeAvanzar = {}): void {
		if (terminada) return;
		revisarSiHaceFalta();
		const pasosDeActividad = opciones.pasosDeActividad ?? PASOS_DE_ACTIVIDAD_POR_DEFECTO;
		const presupuestoMs = opciones.presupuestoMs ?? Infinity;
		const inicio = presupuestoMs === Infinity ? 0 : performance.now();
		let pasosDelJugador = 0;
		// Sin este corte, sin jugador en la cola los demás actuarían sin fin.
		let accionesDeLosDemas = 0;
		while (accionesDeLosDemas < MAX_ACCIONES_POR_AVANZAR) {
			const entidad = cola[0];
			if (!entidad) return;
			avanzarRelojHasta(entidad);
			if (!esJugador(entidad)) {
				if (saltarSiYaActuo(entidad)) continue;
				actuarIA(entidad);
				accionesDeLosDemas++;
				continue;
			}
			pasoGrande = null;
			const enActividad = Actividades.enCurso(entidad);
			if (pasosDelJugador >= pasosPermitidos(entidad, enActividad, pasosDeActividad)) return;
			if (pasosDelJugador > 0 && performance.now() - inicio >= presupuestoMs) return;
			pasosDelJugador++;
			accionesDeLosDemas = 0;
			entidad.aiComp.multiplicadorDeCosto = 1;
			empezarTurnoDelJugador();
			const { estadoActual, estados } = entidad.aiComp;
			// Con un camino o una actividad en curso: esperando al jugador no pierde nada (lo mira `accionDelJugador`).
			if ((enActividad || entidad.movimientoComp?.path?.length) && pierdeElTurnoPorElDolor(entidad)) continue;
			const consumioTurno = enActividad ? Actividades.continuar(entidad) : estados[estadoActual].actuar(entidad);
			// Interrumpido (o terminado sin dar el paso): el jugador decide qué hacer.
			if (!consumioTurno) return;
			if (enActividad && puedeDarPasoGrande(entidad)) {
				darPasoGrande(entidad);
			} else {
				reprogramar(entidad);
			}
		}
	}

	/**
	 * El paso grande del jugador (PLT-2): el reloj avanza `PASO_GRANDE` (o lo que le falta a la actividad, si es menos) de una
	 * vez, sin el azar del costo de una acción, y el jugador se pone al día con lo que pasa al reprogramarlo (la regeneración,
	 * los efectos, las necesidades, la temperatura, las luces y la actividad). Si algo cruza un umbral o vence, el próximo
	 * paso la interrumpe con su motivo de siempre: el paso grande se corta por minuto (PLT-3). Los demás dan hasta
	 * `TURNOS_POR_PASO_GRANDE` turnos (`saltarSiYaActuo`).
	 */
	function darPasoGrande(jugador: Entidad): void {
		const costo = Math.max(1, Math.min(PASO_GRANDE, Actividades.restante(jugador) ?? PASO_GRANDE));
		reprogramar(jugador, costo);
		pasoGrande = { hasta: jugador.aiComp.proximoTurno, turnos: new Map() };
	}

	/**
	 * En un paso grande, un actor que ya dio sus `TURNOS_POR_PASO_GRANDE` turnos no da más (PLT-2): se pone al día hasta el
	 * final del paso (`ponerAlDia`) y vuelve a la cola detrás del jugador. Devuelve si lo saltó.
	 */
	function saltarSiYaActuo(entidad: Entidad): boolean {
		if (!pasoGrande || entidad.aiComp.proximoTurno >= pasoGrande.hasta) return false;
		const turnos = pasoGrande.turnos.get(entidad) ?? 0;
		if (turnos < turnosEnElPasoGrande(entidad)) {
			pasoGrande.turnos.set(entidad, turnos + 1);
			return false;
		}
		ponerAlDia(entidad, pasoGrande.hasta - entidad.aiComp.proximoTurno);
		quitar(entidad);
		// Un efecto (el veneno) lo pudo matar: `Morir` ya lo sacó de la cola.
		if (!entidad.aiComp.estaActivo) return true;
		entidad.aiComp.proximoTurno = pasoGrande.hasta;
		insertarOrdenado(entidad);
		return true;
	}

	function turnosEnElPasoGrande(entidad: Entidad): number {
		const tranquilo = entidad.aiComp.estadoActual === 'idle' && (entidad.flags.has('ANIMAL') || estaEnSuPuesto(entidad)) && !sonEnemigos(entidad, cola.find(esJugador) ?? entidad);
		return tranquilo ? TURNOS_DE_UN_TRANQUILO : TURNOS_POR_PASO_GRANDE;
	}

	/**
	 * Ejecuta una acción del jugador (por ejemplo, desde el teclado). Si no es su turno, la ignora.
	 * La acción cancela el camino que estuviera siguiendo y detiene la actividad en curso (que queda pausada).
	 * @returns si la acción se ejecutó y consumió el turno.
	 */
	export function accionDelJugador(accion: (jugador: Entidad) => boolean): boolean {
		if (!esTurnoDelJugador()) return false;
		const jugador = cola[0];
		empezarTurnoDelJugador();
		if (jugador.movimientoComp) {
			jugador.movimientoComp.path = [];
		}
		Actividades.detener(jugador);
		jugador.aiComp.multiplicadorDeCosto = 1;
		if (pierdeElTurnoPorElDolor(jugador)) return true;
		const consumioTurno = accion(jugador);
		if (consumioTurno) {
			reprogramar(jugador);
		}
		return consumioTurno;
	}

	export function esTurnoDelJugador(): boolean {
		return !terminada && !!cola[0] && esJugador(cola[0]);
	}

	/**
	 * El número del turno del jugador en curso (NTUR-1 de `specs/archivo/mejoras-de-interfaz.md`), desde 1: el turno empieza
	 * cuando le toca y dura, con lo que hacen los demás, hasta que le vuelve a tocar. Una acción que no consume el turno
	 * no empieza otro. La vista lo usa para dividir la consola y para el tooltip.
	 */
	export function turnoDelJugador(): number {
		const leToca = !!cola[0] && esJugador(cola[0]);
		return turnosDelJugador + (turnoDelJugadorTerminado && leToca ? 1 : 0);
	}

	/** El jugador empieza a actuar: si su turno anterior terminó, empieza uno nuevo. */
	function empezarTurnoDelJugador(): void {
		if (!turnoDelJugadorTerminado) return;
		turnosDelJugador++;
		turnoDelJugadorTerminado = false;
	}

	/** Detiene el juego: lo llama `Morir` cuando muere el jugador. */
	export function terminarPartida(): void {
		terminada = true;
	}

	/** Vuelve a poner en marcha la partida terminada: lo llama el menú de debug al revivir al jugador (DBGJ-2 de `specs/archivo/menu-de-debug.md`). */
	export function reanudarPartida(): void {
		terminada = false;
	}

	export function partidaTerminada(): boolean {
		return terminada;
	}

	/** El jugador (la entidad con el flag `JUGADOR`) si está en la cola, o `null`. */
	export function obtenerJugador(): Entidad | null {
		return cola.find(esJugador) ?? null;
	}

	/** Copia de la cola, en orden de actuación: solo los actores activos (SIM-7). */
	export function obtenerCola(): Entidad[] {
		return [...cola];
	}

	/** Todos los actores con IA: los activos (en orden de actuación) y los dormidos. */
	export function obtenerActores(): Entidad[] {
		return [...cola, ...[...dormidos.values()].flat()];
	}

	/** El `proximoTurno` de la última entidad que tuvo el turno, en milisegundos de juego. */
	export function obtenerTurnoActual(): number {
		return turnoActual;
	}

	/**
	 * Vacía la cola y los dormidos, vuelve el turno a 0 y reactiva la partida. Para empezar una partida nueva y en los
	 * tests.
	 */
	export function reiniciar(): void {
		cola.length = 0;
		dormidos.clear();
		// Quién sigue a quién es de los actores de la cola (SEG-3 de `specs/archivo/66-seguidores.md`).
		vaciarRegistroDeSeguidores();
		turnoActual = 0;
		terminada = false;
		centro = null;
		revisionPendiente = false;
		poblador = null;
		alCambiarDeZona = null;
		alPasarLaHoraDelMundo = null;
		conPasosGrandes = true;
		pasoGrande = null;
		turnosDelJugador = 0;
		turnoDelJugadorTerminado = true;
	}

	/**
	 * Arma la cola de una partida guardada (EST-5 de `specs/archivo/08-guardar-y-cargar.md`) con los actores ya ubicados en el mapa,
	 * en el orden de `obtenerActores` al guardar: los cercanos al jugador, a la cola, y los demás, a los dormidos de su
	 * chunk, los dos en ese orden. No cambia ningún `proximoTurno` ni pone al día a nadie: un dormido se pone al día al
	 * despertar, como si no se hubiera guardado.
	 */
	export function restaurar(actores: Entidad[], turno: number): void {
		reiniciar();
		rearmarRegistroDeSeguidores(actores);
		turnoActual = turno;
		const jugador = actores.find(esJugador);
		centro = jugador?.posicion ? chunkDe(jugador.posicion) : null;
		for (const actor of actores) {
			if (estaCerca(actor)) {
				insertarOrdenado(actor);
			} else {
				dormir(actor);
			}
		}
	}

	/**
	 * Con un dolor insoportable, a veces pierde el turno sin hacer nada (DLR-3 de `specs/archivo/50-partes-del-cuerpo.md`): le cuesta lo que una acción
	 * y avisa con `paralizado`. Devuelve si lo perdió.
	 */
	function pierdeElTurnoPorElDolor(entidad: Entidad): boolean {
		if (!loParalizaElDolor(entidad)) return false;
		Eventos.emitir('paralizado', { actor: entidad });
		reprogramar(entidad);
		return true;
	}

	function actuarIA(entidad: Entidad): void {
		// Antes de decidir, nota (o va olvidando) al jugador (SIGN-3 de `specs/archivo/39-sigilo.md`): puede descubrirlo en este turno.
		actualizarSospecha(entidad);
		const { estadoActual, estados } = entidad.aiComp;
		entidad.aiComp.multiplicadorDeCosto = 1;
		// Atado, no hace nada (SEC-5 de `specs/archivo/66-seguidores.md`).
		if (entidad.atado) {
			reprogramar(entidad);
			return;
		}
		revisarSuVida(entidad);
		if (pierdeElTurnoPorElDolor(entidad)) return;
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
			const transcurrido = proximoTurno - turnoActual;
			const horaAntes = horaDeJuego();
			Tiempo.avanzar(transcurrido);
			if (horaDeJuego() !== horaAntes) alPasarLaHora();
			turnoActual = proximoTurno;
			// Los que se levantan de su cadáver (CRR-4 de `specs/archivo/61-criaturas.md`).
			levantarCaidos();
			// Los fuegos de los chunks activos arden con el reloj del mundo (FUE-1 de `specs/archivo/16-luz-y-fuego.md`).
			Fuego.avanzar(transcurrido, tileActivo);
			// La luz natural pudo cambiar, o un fuego se prendió o se apagó (LUZ-5).
			refrescarVisionSiCambioLaLuz();
		}
	}

	/** El ganado manso de la cola. */
	function ganadoActivo(): Entidad[] {
		return cola.filter(({ corral }) => corral);
	}

	/** Cuántas horas de juego enteras pasaron desde el principio. */
	function horaDeJuego(): number {
		return Math.floor(Tiempo.obtenerTranscurrido() / MS_POR_HORA);
	}

	/**
	 * Lo que se revisa una vez por hora de juego: las plantas de los chunks cargados que vuelven a dar (RNR-4 de
	 * `specs/archivo/53-renovacion-del-mundo.md`), los lazos, el invierno en el terreno y el plazo de los encargos.
	 */
	function alPasarLaHora(): void {
		rebrotarCargados();
		// Los lazos atrapan solos (TRP-2 de `specs/archivo/56-refugio-y-base.md`).
		revisarLazosCargados();
		// Y las nasas (NAS-1 de `specs/archivo/67-pesca-y-botes.md`).
		revisarNasasCargadas();
		// Y el terreno nevado o helado se redibuja si cambió el día (RNI-3).
		Mapa.refrescarInvierno();
		// Los hoyos en el hielo se cierran, y los peces se van del agua que se heló (HIE-3 y HIE-6 de la misma).
		revisarElHielo();
		// Los encargos que vencieron fallan (ENX-3 de `specs/archivo/59-encargos.md`).
		vencerEncargos(obtenerJugador());
		// Los que lo siguen cobran y comen (SEL-1 y SEL-2 de `specs/archivo/66-seguidores.md`); los que quedaron lejos, al volver.
		pasarElDia(obtenerJugador(), (seguidor) => cola.includes(seguidor));
		// El ganado come, da y cría (GAN-2 de `specs/archivo/68-domar-y-criar.md`); el que quedó lejos, al volver.
		revisarGanado(ganadoActivo());
		alPasarLaHoraDelMundo?.(obtenerJugador());
	}

	/**
	 * Le cobra el costo de la acción (≈ 1 segundo, por el multiplicador que haya fijado la acción, por ejemplo al
	 * entrar al agua, y por `VELOCIDAD_BASE / velocidad`) y la reubica en la cola, salvo que haya muerto. Durante la
	 * acción regenera salud y pasa el tiempo de sus efectos y sus necesidades, que lo pueden matar (el veneno, la sed):
	 * entonces no vuelve a la cola.
	 */
	function reprogramar(entidad: Entidad, costoFijo?: number): void {
		// La acción pudo cambiar la luz: una antorcha que se enciende, quien la lleva que se mueve (LUZ-5).
		refrescarVisionSiCambioLaLuz();
		quitar(entidad);
		const ia = entidad.aiComp;
		const multiplicador = ia.multiplicadorDeCosto ?? 1;
		ia.multiplicadorDeCosto = 1;
		if (!ia.estaActivo) return;
		// Un paso grande cuesta lo que dice, sin azar: no consume números (PLT-2).
		const costo = costoFijo ?? Math.round(RNG.getRandomEntre(900, 1100) * multiplicador * VELOCIDAD_BASE / Stats.valor(entidad, 'velocidad'));
		ia.proximoTurno += costo;
		regenerar(entidad, costo);
		// Termina el turno en el fuego o en una fogata: se quema (o se le renueva la quemadura) antes de sus efectos.
		Fuego.quemarSiHaceFalta(entidad);
		revisarElBote(entidad);
		// Y en el agua, se moja (PELT-3 de `specs/archivo/36-transitabilidad-por-actor.md`).
		sufrirPeligro(entidad);
		Efectos.avanzar(entidad, costo);
		Necesidades.avanzar(entidad, costo);
		// Un efecto (el veneno) o una necesidad (la sed) lo pueden haber matado: `Morir` lo desactivó.
		if (!ia.estaActivo) return;
		// La lluvia moja y el fuego seca; el jugador se entera si cambió el tiempo (TIEE-4 y TIEE-5 de `specs/archivo/31-clima-y-temperatura.md`).
		avanzarTemperatura(entidad, costo);
		// La antorcha se gasta con el reloj de quien la lleva (ANT-5 de `specs/archivo/16-luz-y-fuego.md`); al agotarse, cambia la luz.
		avanzarLuces(entidad, costo);
		// La comida que lleva se pudre según dónde está (PUD-1 de `specs/archivo/55-agricultura-y-conservacion.md`).
		revisarLoQueLleva(entidad);
		refrescarVisionSiCambioLaLuz();
		// Después de la regeneración: descansar hasta curarse termina con la vida que se recuperó en este paso.
		Actividades.avanzar(entidad, costo);
		if (esJugador(entidad)) {
			// Andar sigiloso cerca de quien lo está notando practica el sigilo (SIGN-6 de `specs/archivo/39-sigilo.md`).
			practicarSigilo(entidad);
			turnoDelJugadorTerminado = true;
			insertarOrdenado(entidad);
			// Puede descubrir a un emboscador antes de que lo ataque (IAE-2 de `specs/archivo/51-ia-tactica.md`).
			buscarEmboscadas(entidad);
			// Y asustarse de lo que ve por primera vez (CRR-6 de `specs/archivo/61-criaturas.md`).
			asustarse(entidad);
			revisarSiHaceFalta();
			// Se entera de lo que cayó en sus lazos (REFI-3 de `specs/archivo/56-refugio-y-base.md`).
			avisarDeLosLazos(entidad);
			avisarDeLasNasas(entidad);
			// Y de los encargos que cumplió con lo que murió (ENI-4 de `specs/archivo/59-encargos.md`).
			avisarEncargosHechos(entidad);
		} else if (estaCerca(entidad)) {
			insertarOrdenado(entidad);
		} else {
			// Terminó su turno lejos del jugador (SIM-3).
			dormir(entidad);
		}
	}

	/** Revisa la cercanía si el jugador cambió de chunk o de nivel desde la última revisión, o si entró alguien a la cola. */
	function revisarSiHaceFalta(): void {
		const jugador = obtenerJugador();
		const actual = jugador?.posicion ? chunkDe(jugador.posicion) : null;
		const mismoCentro = actual && centro ? toString(actual) === toString(centro) : actual === centro;
		if (revisionPendiente || !mismoCentro) actualizarCercania();
	}

	/** El jugador, un actor sin posición o cualquiera sin jugador, cerca; en otro nivel, lejos; si no, según la distancia en chunks. */
	function estaCerca(entidad: Entidad): boolean {
		if (esJugador(entidad) || !entidad.posicion) return true;
		return enZonaActiva(entidad.posicion);
	}

	/** Si el chunk está donde actúan los actores: en el nivel del jugador y cerca del suyo (o no hay jugador). */
	function enZonaActiva({ cx, cy, cz }: ChunkPos): boolean {
		if (!centro) return true;
		if (cz !== centro.cz) return false;
		return Math.max(Math.abs(cx - centro.cx), Math.abs(cy - centro.cy)) <= RADIO_DE_SIMULACION;
	}

	/** La saca de la cola y la guarda con los dormidos de su chunk. Su `proximoTurno` queda como estaba. */
	function dormir(entidad: Entidad): void {
		quitar(entidad);
		// Si volvía a una aldea, llega por fecha (SEG-11 de `specs/archivo/66-seguidores.md`).
		anotarLlegada(entidad);
		quedarseEsperando(entidad);
		const clave = toString(entidad.posicion);
		const lista = dormidos.get(clave);
		if (lista) {
			lista.push(entidad);
		} else {
			dormidos.set(clave, [entidad]);
		}
	}

	/** Despierta a los dormidos de esos chunks, en orden: se ponen al día y vuelven a la cola (SIM-5, DIA-1). */
	function despertarChunks(claves: string[]): void {
		for (const clave of claves) {
			const lista = dormidos.get(clave);
			if (!lista) continue;
			dormidos.delete(clave);
			for (const entidad of lista) {
				// Del jugador no se acuerda: empieza sin sospecha ni pista (SIGN-7 de `specs/archivo/39-sigilo.md`).
				olvidarAlJugador(entidad);
				olvidarLlegada(entidad);
				ponerAlDia(entidad, turnoActual - entidad.aiComp.proximoTurno, { descansado: true });
				// Un efecto (el veneno) lo puede haber matado al ponerse al día: `Morir` lo desactivó (DIA-2).
				if (!entidad.aiComp.estaActivo) continue;
				// Como uno nuevo: sus turnos no pueden quedar en el pasado.
				entidad.aiComp.proximoTurno = Math.max(entidad.aiComp.proximoTurno, turnoActual);
				refrescarCamino(entidad);
				insertarOrdenado(entidad);
				// Cobra y come lo de los días que esperó (SEM-5 de `specs/archivo/66-seguidores.md`).
				cobrarYComer(entidad, { ausente: true });
			}
		}
	}

	/**
	 * Mientras dormía, el chunk de un tile de su camino se pudo descargar y volver a generar (PLD-3 de
	 * `specs/archivo/52-partidas-largas.md`): sigue el mismo camino por los tiles que hay ahora.
	 */
	function refrescarCamino(entidad: Entidad): void {
		const movimiento = entidad.movimientoComp;
		if (movimiento?.path?.length) movimiento.path = movimiento.path.map((tile) => Mapa.obtenerTile(tile.posicion));
	}

	/** Los fuegos que avanzan: los de la zona activa (FUE-1). */
	function tileActivo(tile: Tile): boolean {
		return enZonaActiva(tile.posicion);
	}

	function chunkDe({ cx, cy, cz }: ChunkPos): ChunkPos {
		return { cx, cy, cz };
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

	/**
	 * Cuántos pasos da el jugador solo en una llamada a `avanzar`: los de su actividad (uno si va al ritmo del camino, como
	 * viajar), uno de su camino o ninguno.
	 */
	function pasosPermitidos(jugador: Entidad, enActividad: boolean, pasosDeActividad: number): number {
		if (enActividad) {
			const definicion = Actividades.obtener(jugador.actividad.id);
			if (definicion.alRitmoDelCamino) return 1;
			return pasosDeActividad * (definicion.aceleracion ?? 1);
		}
		return tieneCamino(jugador) ? 1 : 0;
	}

	function tieneCamino(entidad: Entidad): boolean {
		return entidad.movimientoComp?.path?.length > 0;
	}

}

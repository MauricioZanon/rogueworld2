import { Actividades } from '../../entidades/actividades/Actividades';
import { EleccionDePersonaje } from '../../entidades/creacion/creacion';
import { useStore } from '../../store/store';
import { EventManager } from '../event-manager/eventManager';
import { obtenerAlmacen } from './almacen';
import { capturarPartida, validarPartida } from './guardado';
import { ModoDePartida, obtenerModo } from './modo';
import { cargarPartida, comenzarNuevaPartida } from './nuevaPartida';

/**
 * Cuándo se guarda y se carga la partida (parte 3 de `specs/archivo/08-guardar-y-cargar.md`): al empezarla, al volver al menú, al
 * cerrar la ventana y con el autoguardado; y qué pasa al morir según el modo. El texto lo guarda el almacén
 * (`almacen.ts`); qué se guarda, `guardado.ts`.
 */

/** Cada cuánto tiempo real se autoguarda como máximo (PART-5), además de al cambiar de nivel. */
export const AUTOGUARDADO_CADA_MS = 2 * 60_000;

/** La partida guardada, para el menú (PART-1): si hay una y si se puede cargar. */
export type EstadoDelGuardado = { tipo: 'ninguna' } | { tipo: 'valida' } | { tipo: 'invalida', motivo: string };

/** Cuándo (tiempo real, `performance.now()`) y en qué nivel estaba el jugador en el último guardado o carga. */
let ultimo: { ahora: number, nivel: number | null } = { ahora: -Infinity, nivel: null };
/** Las escrituras y el borrado van en fila: un autoguardado en curso no puede revivir una partida que se borró al morir. */
let fila: Promise<void> = Promise.resolve();
let pendientes = 0;
/** Ya se hizo lo que corresponde a la muerte del jugador en esta partida (`alTerminar`). */
let muerteAtendida = false;

function encolar(operacion: () => Promise<void>): Promise<void> {
	pendientes++;
	const resultado = fila.then(operacion).finally(() => {
		pendientes--;
	});
	// Si una falla, las siguientes se hacen igual.
	fila = resultado.catch(() => undefined);
	return resultado;
}

function registrarGuardado(ahora: number): void {
	ultimo = { ahora, nivel: EventManager.obtenerJugador()?.posicion?.cz ?? null };
}

/** Lee y parsea el texto guardado, o `null` si no hay. Lanza un error si no es JSON. */
async function leerDatos(): Promise<unknown | null> {
	// Lo que se está escribiendo primero: "continuar" justo después de guardar lee lo último.
	await fila;
	const texto = await obtenerAlmacen().leer();
	if (texto === null) return null;
	try {
		return JSON.parse(texto);
	} catch (error) {
		throw new Error(`The saved game can't be read: ${ (error as Error).message }`);
	}
}

export const Partida = {

	/**
	 * Arma una partida nueva en ese modo, con un jugador con lo elegido al crearlo (ver `comenzarNuevaPartida`), y la
	 * guarda en el acto: reemplaza a la anterior (PART-3).
	 */
	async empezarNueva(modo: ModoDePartida, personaje: EleccionDePersonaje = {}): Promise<void> {
		comenzarNuevaPartida(modo, personaje);
		muerteAtendida = false;
		await Partida.guardar();
	},

	/**
	 * Guarda la partida en curso. Con la partida terminada (murió el jugador) o sin partida, no hace nada (PART-6). El
	 * estado se captura en el acto; la escritura, después de las que estén en curso.
	 */
	guardar(ahora = performance.now()): Promise<void> {
		if (EventManager.partidaTerminada() || !EventManager.obtenerJugador()) return Promise.resolve();
		const texto = JSON.stringify(capturarPartida());
		registrarGuardado(ahora);
		return encolar(() => obtenerAlmacen().escribir(texto));
	},

	/**
	 * Carga la partida guardada (PART-3). Lanza un error que dice qué falla si no hay o no sirve; la guardada no se toca.
	 */
	async continuar(): Promise<void> {
		const datos = await leerDatos();
		if (datos === null) {
			throw new Error('There is no saved game');
		}
		cargarPartida(datos);
		muerteAtendida = false;
		registrarGuardado(performance.now());
	},

	/** Si hay una partida guardada y si se puede cargar, para el menú (PART-1). No cambia la partida en curso. */
	async leerGuardada(): Promise<EstadoDelGuardado> {
		try {
			const datos = await leerDatos();
			if (datos === null) return { tipo: 'ninguna' };
			validarPartida(datos);
			return { tipo: 'valida' };
		} catch (error) {
			return { tipo: 'invalida', motivo: (error as Error).message };
		}
	},

	/**
	 * El autoguardado (PART-5), que el game loop llama en cada frame: guarda si es el turno del jugador, sin camino ni
	 * actividad en curso ni ninguna ventana abierta, y si cambió de nivel desde el último guardado o pasaron
	 * `AUTOGUARDADO_CADA_MS`. No guarda mientras se está escribiendo. Devuelve si empezó a guardar.
	 */
	autoguardarSiHaceFalta(ahora: number): boolean {
		if (pendientes > 0 || !EventManager.esTurnoDelJugador() || useStore.getState().ventana) return false;
		const jugador = EventManager.obtenerJugador();
		if (jugador.movimientoComp?.path?.length > 0 || Actividades.enCurso(jugador)) return false;
		const cambioDeNivel = (jugador.posicion?.cz ?? null) !== ultimo.nivel;
		if (!cambioDeNivel && ahora - ultimo.ahora < AUTOGUARDADO_CADA_MS) return false;
		Partida.guardar(ahora).catch((error) => console.error('No se pudo autoguardar la partida:', error));
		return true;
	},

	/**
	 * Lo que pasa al morir el jugador (PART-6): en el modo normal se borra la partida guardada; en el explorador queda
	 * para volver a cargarla. El game loop la llama en cada frame: hace algo una sola vez por partida terminada.
	 */
	alTerminar(): Promise<void> {
		if (!EventManager.partidaTerminada() || muerteAtendida) return Promise.resolve();
		muerteAtendida = true;
		if (obtenerModo() !== 'normal') return Promise.resolve();
		return encolar(() => obtenerAlmacen().borrar());
	},

	/**
	 * El menú de debug revivió al jugador (DBGJ-2 de `specs/archivo/menu-de-debug.md`): la partida vuelve a guardarse y, si muere de
	 * nuevo, `alTerminar` vuelve a atender su muerte.
	 */
	alRevivir(): void {
		muerteAtendida = false;
	},

	/**
	 * Guarda la partida en curso al cerrar la ventana (PART-4), mientras la pantalla de juego está montada. Devuelve la
	 * función para dejar de hacerlo.
	 */
	guardarAlCerrar(): () => void {
		const alCerrar = (): void => {
			if (EventManager.partidaTerminada() || !EventManager.obtenerJugador()) return;
			obtenerAlmacen().escribirAlCerrar(JSON.stringify(capturarPartida()));
		};
		window.addEventListener('beforeunload', alCerrar);
		return () => window.removeEventListener('beforeunload', alCerrar);
	},

	/** Espera a que terminen las escrituras y el borrado en curso (los tests). */
	escrituraEnCurso(): Promise<void> {
		return fila;
	},

};

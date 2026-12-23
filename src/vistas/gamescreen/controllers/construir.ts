import { Actividades } from '../../../entidades/actividades/Actividades';
import { lugaresParaConstruir, nombreDeLaReceta, seConstruye } from '../../../entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../../entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../../entidades/Definiciones';
import { Direccion } from '../../../mapa/Direcciones';
import { PosicionLocal, aplicarDireccion, sonIguales } from '../../../mapa/Posicion';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { describirParaElJugador } from '../utils/describirTile';
import { MensajeConsola } from '../utils/MensajeConsola';

/**
 * El modo construir (spec `specs/archivo/23-construccion-y-muebles.md`, CONI-2 a CONI-4): elegida en la pantalla de crafteo una receta que
 * se construye (un muro, un mueble, la fogata), el jugador elige el tile de al lado donde va, viendo sobre el mapa cómo
 * queda. Como el modo apuntar: todo lo que muestran el mapa y el sidebar está en `construccion` del store, y confirmar
 * empieza la actividad `craftear` con ese `origen`.
 */

/** Un aviso en la consola (como `avisar` de `accionesDelJugador`, que importa este archivo). */
function avisar(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}

/**
 * Entra en el modo construir con la receta (CONI-2), con el cursor en el primer lugar posible. Si no se puede por algo
 * que no depende del lugar (falta algo, un enemigo a la vista, no hay lugar), la consola lo dice y no entra.
 */
export function empezarAConstruir(idReceta: string): void {
	if (EventManager.partidaTerminada() || !RegistroDeRecetas.existe(idReceta)) return;
	const receta = RegistroDeRecetas.obtener(idReceta);
	if (!seConstruye(receta)) return;
	const { player } = useStore.getState();
	const lugares = lugaresParaConstruir(player, receta);
	const motivo = Actividades.motivoParaEmpezar(player, 'craftear', { receta: idReceta, ...(lugares.length ? { origen: lugares[0].posicion } : {}) });
	if (motivo) {
		avisar(motivo);
		return;
	}
	construirEn(idReceta, lugares[0].posicion);
}

/** Pone el cursor del modo construir en esa posición (el puntero pasó por ahí). Fuera del modo no hace nada. */
export function ponerCursorDeConstruccion(posicion: PosicionLocal): void {
	const { construccion } = useStore.getState();
	if (construccion) construirEn(construccion.receta, posicion);
}

/**
 * Una tecla de movimiento (CONI-3): lleva el cursor al tile de ese lado del jugador y, si ya estaba ahí, confirma. Así
 * dos veces la misma tecla construye, y una sola muestra antes cómo queda.
 */
export function moverCursorDeConstruccion(direccion: Direccion): void {
	const { construccion, player } = useStore.getState();
	if (!construccion) return;
	const destino = aplicarDireccion(player.posicion, direccion);
	if (sonIguales(construccion.posicion, destino)) {
		confirmarConstruccion();
	} else {
		construirEn(construccion.receta, destino);
	}
}

/** Pasa el cursor al lugar posible siguiente, y vuelve al primero (Tab). */
export function siguienteLugar(): void {
	const { construccion } = useStore.getState();
	if (!construccion || construccion.lugares.length === 0) return;
	const actual = construccion.lugares.findIndex((lugar) => sonIguales(lugar, construccion.posicion));
	construirEn(construccion.receta, construccion.lugares[(actual + 1) % construccion.lugares.length]);
}

/**
 * Construye en el tile del cursor (CONI-3): si no se puede, lo dice en la consola y sigue en el modo; si se puede, sale
 * del modo y empieza la actividad, que no consume el turno. Fuera del turno del jugador no hace nada.
 */
export function confirmarConstruccion(): void {
	const { construccion, player, setConstruccion } = useStore.getState();
	if (!construccion || !EventManager.esTurnoDelJugador()) return;
	const opciones = { receta: construccion.receta, origen: construccion.posicion };
	const motivo = Actividades.motivoParaEmpezar(player, 'craftear', opciones);
	if (motivo) {
		avisar(motivo);
		return;
	}
	setConstruccion(null);
	EventManager.accionDelJugador((jugador) => {
		Actividades.empezar(jugador, 'craftear', opciones);
		return false;
	});
}

/** Sale del modo construir sin hacer nada. */
export function cancelarConstruccion(): void {
	useStore.getState().setConstruccion(null);
}

/**
 * Arma el modo con el cursor en esa posición (CONI-4): los lugares posibles, el título, la vista previa (el símbolo y el
 * color de lo que se construye), lo que el jugador sabe del tile y, si ahí no se puede, por qué.
 */
function construirEn(idReceta: string, posicion: PosicionLocal): void {
	const { player, setConstruccion } = useStore.getState();
	const receta = RegistroDeRecetas.obtener(idReceta);
	const { renderComp } = Definiciones.obtener(receta.resultado.id);
	const motivo = Actividades.motivoParaEmpezar(player, 'craftear', { receta: idReceta, origen: posicion });
	setConstruccion({
		receta: idReceta,
		posicion: { ...posicion },
		lugares: lugaresParaConstruir(player, receta).map((lugar) => ({ ...lugar.posicion })),
		titulo: `Building: ${ nombreDeLaReceta(receta) }`,
		simbolo: renderComp.simbolo,
		color: renderComp.colorSimbolo,
		descripcion: describirParaElJugador(posicion, player),
		...(motivo ? { motivo } : {}),
	});
}

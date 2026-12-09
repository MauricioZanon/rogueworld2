import Acciones from '../../../entidades/acciones/Acciones';
import { IdAccion, accionesPosibles } from '../../../entidades/acciones/accionesPosibles';
import { cantidadQuePuedeCargar } from '../../../entidades/inventario';
import type Item from '../../../entidades/Item';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { PuntoEnElMapa, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Opcion } from '../../componentes/ListaDeOpciones';
import { describirParaElJugador } from '../utils/describirTile';
import { PARTIDA_TERMINADA, intentar, mirar } from './accionesDelJugador';
import { abrirInventario } from './controlInventario';
import { IdComando, teclasDe } from './teclas';

/**
 * El menú del clic derecho (MOUSE-2): todas las acciones posibles sobre un tile, con la tecla de su comando y las
 * bloqueadas con su motivo. Es una ventana: mientras está abierto, el juego está en pausa.
 */

/**
 * Lo que se puede elegir en el menú: una acción de la lógica o `recogerParte`, que no es una acción: abre el selector
 * de cantidad para recoger parte de una pila (PILI-4 de `specs/archivo/pilas-de-items.md`).
 */
export type IdOpcionDelMenu = IdAccion | 'recogerParte';

/**
 * El comando que hace lo mismo que cada acción, para mostrar su tecla en el menú. Atacar, abrir y caminar no tienen:
 * con el teclado se hacen moviéndose hacia el tile.
 */
const COMANDO_DE_ACCION: Partial<Record<IdAccion, IdComando>> = {
	disparar: 'disparar',
	arrojar: 'arrojar',
	recoger: 'recoger',
	cerrar: 'cerrar',
	subir: 'subir',
	bajar: 'bajar',
	esperar: 'esperar',
	mirar: 'mirar',
};

/** Abre el menú contextual del tile junto al cursor. Se puede abrir siempre, también con la partida terminada. */
export function abrirMenuContextual(tile: Tile, punto: PuntoEnElMapa): void {
	useStore.getState().setVentana({ tipo: 'menuContextual', posicion: { ...tile.posicion }, punto: { ...punto } });
}

export function cerrarMenuContextual(): void {
	useStore.getState().setVentana(null);
}

/** El título del menú: la primera línea de lo que el jugador sabe del tile ("Goblin (herido)"). */
export function tituloDelMenu(posicion: PosicionLocal): string {
	return describirParaElJugador(posicion, useStore.getState().player)[0] ?? '';
}

/**
 * Las opciones del menú, en el orden de `accionesPosibles`. Con la partida terminada, todas deshabilitadas (MOUSE-4).
 * El id de cada opción es el de su acción. Si se puede recoger una pila de la que le entra más de una unidad, después
 * de recoger va `recogerParte`.
 */
export function opcionesDelMenu(posicion: PosicionLocal): Opcion[] {
	const { player } = useStore.getState();
	const terminada = EventManager.partidaTerminada();
	const tile = Mapa.obtenerTile(posicion);
	return accionesPosibles(player, tile).flatMap((accion) => {
		const comando = COMANDO_DE_ACCION[accion.id];
		const opcion: Opcion = {
			id: accion.id,
			texto: accion.texto,
			teclas: comando ? teclasDe(comando) : undefined,
			motivo: terminada ? PARTIDA_TERMINADA : accion.motivo,
		};
		if (accion.id !== 'recoger' || accion.motivo || !pilaParaRecogerParte(posicion)) return [opcion];
		return [opcion, { id: 'recogerParte', texto: 'Pick up some…', motivo: terminada ? PARTIDA_TERMINADA : undefined }];
	});
}

/**
 * Cierra el menú y hace la acción elegida: mirar entra en el modo mirar con el cursor en ese tile; recoger una parte
 * abre el selector de cantidad; arrojar abre el inventario para elegir qué; el resto pasa por `intentar`, como las teclas (fuera del turno del jugador no hace
 * nada).
 */
export function elegirDelMenu(posicion: PosicionLocal, id: IdOpcionDelMenu): void {
	cerrarMenuContextual();
	if (id === 'mirar') {
		if (!EventManager.partidaTerminada()) mirar(posicion);
		return;
	}
	if (id === 'arrojar') {
		// Qué arrojar se elige en el inventario, que lo arroja a este tile (APU-6).
		abrirInventario('arrojar', posicion);
		return;
	}
	if (id === 'recogerParte') {
		useStore.getState().setVentana({ tipo: 'recogerParte', posicion: { ...posicion } });
		return;
	}
	intentar(Mapa.obtenerTile(posicion), id);
}

/**
 * La pila de arriba del tile del jugador en esa posición y cuántas unidades le entran, si puede recoger más de una de
 * ella (para elegir cuántas); si no, `null`.
 */
export function pilaParaRecogerParte(posicion: PosicionLocal): { item: Item; maximo: number } | null {
	const { player } = useStore.getState();
	const tile = Mapa.obtenerTile(posicion);
	const item = tile.itemDeArriba;
	if (!item || item.cantidad < 2 || tile.actor !== player) return null;
	const maximo = cantidadQuePuedeCargar(player, item);
	return maximo > 1 ? { item, maximo } : null;
}

export function cerrarRecogerParte(): void {
	useStore.getState().setVentana(null);
}

/** Cierra la ventana y recoge esa cantidad de la pila de arriba del tile, si es el turno del jugador. */
export function recogerParte(posicion: PosicionLocal, cantidad: number): void {
	cerrarRecogerParte();
	const item = Mapa.obtenerTile(posicion).itemDeArriba;
	if (!item || !EventManager.esTurnoDelJugador()) return;
	EventManager.accionDelJugador((jugador) => Acciones.recoger(jugador, item, cantidad));
}

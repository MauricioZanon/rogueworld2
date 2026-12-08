import { IdAccion, accionesPosibles } from '../../../entidades/acciones/accionesPosibles';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { PuntoEnElMapa, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Opcion } from '../../componentes/ListaDeOpciones';
import { describirParaElJugador } from '../utils/describirTile';
import { PARTIDA_TERMINADA, intentar, mirar } from './accionesDelJugador';
import { IdComando, teclasDe } from './teclas';

/**
 * El menú del clic derecho (MOUSE-2): todas las acciones posibles sobre un tile, con la tecla de su comando y las
 * bloqueadas con su motivo. Es una ventana: mientras está abierto, el juego está en pausa.
 */

/**
 * El comando que hace lo mismo que cada acción, para mostrar su tecla en el menú. Atacar, abrir y caminar no tienen:
 * con el teclado se hacen moviéndose hacia el tile.
 */
const COMANDO_DE_ACCION: Partial<Record<IdAccion, IdComando>> = {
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
 * El id de cada opción es el de su acción.
 */
export function opcionesDelMenu(posicion: PosicionLocal): Opcion[] {
	const { player } = useStore.getState();
	const terminada = EventManager.partidaTerminada();
	return accionesPosibles(player, Mapa.obtenerTile(posicion)).map((accion) => {
		const comando = COMANDO_DE_ACCION[accion.id];
		return {
			id: accion.id,
			texto: accion.texto,
			teclas: comando ? teclasDe(comando) : undefined,
			motivo: terminada ? PARTIDA_TERMINADA : accion.motivo,
		};
	});
}

/**
 * Cierra el menú y hace la acción elegida: mirar entra en el modo mirar con el cursor en ese tile; el resto pasa por
 * `intentar`, como las teclas (fuera del turno del jugador no hace nada).
 */
export function elegirDelMenu(posicion: PosicionLocal, id: IdAccion): void {
	cerrarMenuContextual();
	if (id === 'mirar') {
		if (!EventManager.partidaTerminada()) mirar(posicion);
		return;
	}
	intentar(Mapa.obtenerTile(posicion), id);
}

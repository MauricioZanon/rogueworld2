import { IdAccion, buscarAccion } from '../../../entidades/acciones/accionesPosibles';
import { Actividades } from '../../../entidades/actividades/Actividades';
import { DURACIONES_DE_DESCANSO } from '../../../entidades/actividades/descansar';
import { contenedorDe } from '../../../entidades/contenedores';
import Mapa from '../../../mapa/Mapa';
import { MotivosDelMenuDeAcciones, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { motivoParaNoDisparar } from '../../../entidades/distancia';
import { luzParaAlternar } from '../../../entidades/luces';
import { hechizosDisponibles } from '../../../entidades/magia/pergaminos';
import { SIN_HECHIZOS } from './lanzar';
import { PARTIDA_TERMINADA, puertasParaCerrar, tilesParaRecolectar } from './accionesDelJugador';
import { motivoParaNoAbrir } from './controlInventario';
import { IdComando } from './teclas';

/** Los comandos del menú de acciones (PANT-3): los comunes, que hacen lo mismo que su tecla. */
export const COMANDOS_DEL_MENU: readonly IdComando[] = [
	'esperar', 'descansar', 'dormir', 'recoger', 'transferir', 'recolectar', 'craftear', 'construir', 'disparar', 'arrojar', 'lanzar', 'usar', 'luz', 'inventario', 'equipo', 'personaje', 'mapa', 'mirar', 'cerrar', 'subir', 'bajar', 'ayuda', 'opciones',
];

/** Los que se pueden usar con la partida terminada (PANT-4): solo muestran. */
const SIEMPRE_DISPONIBLES: readonly IdComando[] = ['personaje', 'mapa', 'ayuda', 'opciones'];

/** Los comandos que son una acción sobre el tile del jugador: su motivo sale de `accionesPosibles`. */
const ACCIONES_AQUI: Partial<Record<IdComando, IdAccion>> = {
	esperar: 'esperar',
	recoger: 'recoger',
	subir: 'subir',
	bajar: 'bajar',
};

/**
 * Por qué no se puede usar ahora cada comando del menú (PANT-4): los que no están, se pueden. Los motivos son los
 * mismos que da la consola al usar la tecla ("No hay nada para recoger aquí."). Con la partida terminada, todos menos
 * los que solo muestran están deshabilitados.
 */
export function motivosDelMenuDeAcciones(): MotivosDelMenuDeAcciones {
	const motivos: MotivosDelMenuDeAcciones = {};
	if (EventManager.partidaTerminada()) {
		COMANDOS_DEL_MENU
			.filter((id) => !SIEMPRE_DISPONIBLES.includes(id))
			.forEach((id) => motivos[id] = PARTIDA_TERMINADA);
		return motivos;
	}
	const { player } = useStore.getState();
	if (!player?.posicion) return motivos;
	const tile = Mapa.obtenerTile(player.posicion);
	for (const id of COMANDOS_DEL_MENU) {
		// En un cofre, recoger lo abre (CTI-1 de `specs/archivo/contenedores.md`).
		const accion = id === 'recoger' && contenedorDe(tile) ? 'abrirContenedor' : ACCIONES_AQUI[id];
		const motivo = accion ? buscarAccion(player, tile, accion).motivo : undefined;
		if (motivo) motivos[id] = motivo;
	}
	const { motivo } = puertasParaCerrar(player);
	if (motivo) motivos.cerrar = motivo;
	const motivoParaRecolectar = tilesParaRecolectar(player).motivo;
	if (motivoParaRecolectar) motivos.recolectar = motivoParaRecolectar;
	const motivoParaLaLuz = luzParaAlternar(player).motivo;
	if (motivoParaLaLuz) motivos.luz = motivoParaLaLuz;
	const motivoParaUsar = motivoParaNoAbrir(player, 'usar');
	if (motivoParaUsar) motivos.usar = motivoParaUsar;
	const motivoParaDisparar = motivoParaNoDisparar(player);
	if (motivoParaDisparar) motivos.disparar = motivoParaDisparar;
	const motivoParaArrojar = motivoParaNoAbrir(player, 'arrojar');
	if (motivoParaArrojar) motivos.arrojar = motivoParaArrojar;
	if (hechizosDisponibles(player).length === 0) motivos.lanzar = SIN_HECHIZOS;
	// Descansar un rato no pide estar herido: si no se puede, es por un motivo general (un enemigo a la vista).
	const motivoParaDescansar = Actividades.motivoParaEmpezar(player, 'descansar', { duracion: DURACIONES_DE_DESCANSO[0] });
	if (motivoParaDescansar) motivos.descansar = motivoParaDescansar;
	const motivoParaDormir = Actividades.motivoParaEmpezar(player, 'dormir');
	if (motivoParaDormir) motivos.dormir = motivoParaDormir;
	return motivos;
}

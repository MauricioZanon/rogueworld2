import { IdAccion, buscarAccion } from '../../../entidades/acciones/accionesPosibles';
import { Actividades } from '../../../entidades/actividades/Actividades';
import { DURACIONES_DE_DESCANSO } from '../../../entidades/actividades/descansar';
import Mapa from '../../../mapa/Mapa';
import { MotivosDeLaBarra, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { motivoParaNoDisparar } from '../../../entidades/distancia';
import { PARTIDA_TERMINADA, puertasParaCerrar } from './accionesDelJugador';
import { motivoParaNoAbrir } from './controlInventario';
import { IdComando } from './teclas';

/** La barra de acciones debajo del mapa (PANT-3): un botón por comando común, que hace lo mismo que su tecla. */
export const COMANDOS_DE_LA_BARRA: readonly IdComando[] = [
	'esperar', 'descansar', 'recoger', 'disparar', 'arrojar', 'usar', 'inventario', 'equipo', 'personaje', 'mirar', 'cerrar', 'subir', 'bajar', 'ayuda', 'opciones',
];

/** Los que se pueden usar con la partida terminada (PANT-4): solo muestran. */
const SIEMPRE_DISPONIBLES: readonly IdComando[] = ['personaje', 'ayuda', 'opciones'];

/** Los comandos que son una acción sobre el tile del jugador: su motivo sale de `accionesPosibles`. */
const ACCIONES_AQUI: Partial<Record<IdComando, IdAccion>> = {
	esperar: 'esperar',
	recoger: 'recoger',
	subir: 'subir',
	bajar: 'bajar',
};

/**
 * Por qué no se puede usar ahora cada botón de la barra (PANT-4): los que no están, se pueden. Los motivos son los
 * mismos que da la consola al usar la tecla ("No hay nada para recoger aquí."). Con la partida terminada, todos menos
 * la ayuda y las opciones están deshabilitados. No mira si hay una ventana abierta: eso lo resuelve la barra, que se entera enseguida.
 */
export function motivosDeLaBarra(): MotivosDeLaBarra {
	const motivos: MotivosDeLaBarra = {};
	if (EventManager.partidaTerminada()) {
		COMANDOS_DE_LA_BARRA
			.filter((id) => !SIEMPRE_DISPONIBLES.includes(id))
			.forEach((id) => motivos[id] = PARTIDA_TERMINADA);
		return motivos;
	}
	const { player } = useStore.getState();
	if (!player?.posicion) return motivos;
	const tile = Mapa.obtenerTile(player.posicion);
	for (const id of COMANDOS_DE_LA_BARRA) {
		const accion = ACCIONES_AQUI[id];
		const motivo = accion ? buscarAccion(player, tile, accion).motivo : undefined;
		if (motivo) motivos[id] = motivo;
	}
	const { motivo } = puertasParaCerrar(player);
	if (motivo) motivos.cerrar = motivo;
	const motivoParaUsar = motivoParaNoAbrir(player, 'usar');
	if (motivoParaUsar) motivos.usar = motivoParaUsar;
	const motivoParaDisparar = motivoParaNoDisparar(player);
	if (motivoParaDisparar) motivos.disparar = motivoParaDisparar;
	const motivoParaArrojar = motivoParaNoAbrir(player, 'arrojar');
	if (motivoParaArrojar) motivos.arrojar = motivoParaArrojar;
	// Descansar un rato no pide estar herido: si no se puede, es por un motivo general (un enemigo a la vista).
	const motivoParaDescansar = Actividades.motivoParaEmpezar(player, 'descansar', { duracion: DURACIONES_DE_DESCANSO[0] });
	if (motivoParaDescansar) motivos.descansar = motivoParaDescansar;
	return motivos;
}

export function sonLosMismosMotivos(a: MotivosDeLaBarra, b: MotivosDeLaBarra): boolean {
	return COMANDOS_DE_LA_BARRA.every((id) => a[id] === b[id]);
}

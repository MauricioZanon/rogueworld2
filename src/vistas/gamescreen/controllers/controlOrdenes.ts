import type Actor from '../../../entidades/Actor';
import type Entidad from '../../../entidades/Entidad';
import { losQueOyen, motivoParaNoOrdenar, Orden, ordenar, seguidoresDe } from '../../../entidades/seguidores';
import { useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Opcion } from '../../componentes/ListaDeOpciones';
import { MensajeConsola } from '../utils/MensajeConsola';
import { empezarAMandarAtacar } from './apuntar';

/**
 * Las órdenes a los seguidores (SEI-1 de `specs/archivo/66-seguidores.md`): la ventana del comando `ordenes`. Dar una no gasta el turno: cierra la ventana y el
 * seguidor la cumple en los suyos.
 */

export const SIN_SEGUIDORES = 'You have no companions.';
/** `Everyone, follow me`: la única opción que no es una orden a uno. */
export const TODOS_CONMIGO = 'todos';

const OPCIONES: readonly { orden: Orden, letra: string, texto: string }[] = [
	{ orden: 'seguir', letra: '1', texto: 'Follow me' },
	{ orden: 'esperar', letra: '2', texto: 'Wait here' },
	{ orden: 'proteger', letra: '3', texto: 'Guard me' },
	{ orden: 'atacar', letra: '4', texto: 'Attack…' },
];

/** Abre la ventana de órdenes; sin seguidores, la consola lo dice. Con la partida terminada, nada. */
export function abrirOrdenes(): void {
	if (EventManager.partidaTerminada()) return;
	const { player, setVentana } = useStore.getState();
	if (seguidoresDe(player).length === 0) {
		useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(SIN_SEGUIDORES));
		return;
	}
	setVentana({ tipo: 'ordenes' });
}

export function cerrarOrdenes(): void {
	useStore.getState().setVentana(null);
}

function elSeguidor(id: number): Entidad | undefined {
	return seguidoresDe(useStore.getState().player).find((actor) => (actor as Actor).idInstancia === id);
}

/** Las cuatro órdenes para ese seguidor, con el motivo si no lo oye, y la de llamarlos a todos. */
export function opcionesDeOrdenes(id: number): Opcion[] {
	const { player } = useStore.getState();
	const actor = elSeguidor(id);
	const motivo = actor && motivoParaNoOrdenar(player, actor);
	return [
		...OPCIONES.map(({ orden, letra, texto }): Opcion => ({ id: orden, letra, texto, ...(motivo ? { motivo } : {}) })),
		{ id: TODOS_CONMIGO, letra: '5', texto: 'Everyone, follow me', ...(losQueOyen(player).length ? {} : { motivo: 'Nobody can hear you from here.' }) },
	];
}

/** Da la orden al seguidor (o llama a todos) y cierra la ventana. Atacar pasa al modo apuntar. */
export function darOrden(id: number, orden: string): void {
	cerrarOrdenes();
	const { player } = useStore.getState();
	if (orden === TODOS_CONMIGO) {
		losQueOyen(player).forEach((actor) => ordenar(actor, 'seguir'));
		return;
	}
	const actor = elSeguidor(id);
	if (!actor || motivoParaNoOrdenar(player, actor)) return;
	if (orden === 'atacar') empezarAMandarAtacar(id);
	else ordenar(actor, orden as Orden);
}

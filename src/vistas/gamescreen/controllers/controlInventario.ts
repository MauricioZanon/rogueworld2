import Acciones from '../../../entidades/acciones/Acciones';
import Entidad from '../../../entidades/Entidad';
import { pesoCargado } from '../../../entidades/inventario';
import { Stats } from '../../../entidades/stats/stats';
import { VistaInventario, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { describirStat } from '../utils/describirStat';
import { MensajeConsola } from '../utils/MensajeConsola';
import { Tecla, comandoDeTecla, teclasDe } from './teclas';

/**
 * Las letras con que se eligen los items del inventario: todas menos las teclas que usa la ventana (la del inventario,
 * que la cierra, y la de soltar), para que una letra no sea a la vez un item y un comando. Se calculan cada vez: salen
 * del mapa de teclas.
 */
function letrasDeItems(): string[] {
	const reservadas = [...teclasDe('inventario'), ...teclasDe('soltar')];
	return [...'abcdefghijklmnopqrstuvwxyz'].filter((letra) => !reservadas.includes(letra));
}

/**
 * Comandos `inventario` (`ver`) y `soltar`: abre la ventana del inventario. Para soltar, si no lleva nada, lo avisa en
 * la consola y no la abre.
 */
export function abrirInventario(modo: VistaInventario['modo']): void {
	if (EventManager.partidaTerminada()) return;
	const { player, agregarMensajeALaConsola, setVentana } = useStore.getState();
	if (modo === 'soltar' && !player.inventarioComp?.items.length) {
		agregarMensajeALaConsola(MensajeConsola.aviso('No llevas nada.'));
		return;
	}
	setVentana({ tipo: 'inventario', ...vistaDelInventario(player, modo) });
}

export function cerrarInventario(): void {
	useStore.getState().setVentana(null);
}

/**
 * Las teclas que no usó ninguna lista de la ventana del inventario: la del inventario la cierra y, viendo, la de
 * soltar pasa a soltar. Devuelve si la usó.
 */
export function resolverTeclaDelInventario(tecla: Tecla, modo: VistaInventario['modo']): boolean {
	const comando = comandoDeTecla(tecla);
	if (comando === 'inventario') {
		cerrarInventario();
		return true;
	}
	if (comando === 'soltar' && modo === 'ver') {
		abrirInventario('soltar');
		return true;
	}
	return false;
}

/**
 * Suelta esa cantidad (por defecto, todo) del item en esa posición del inventario. Si consumió el turno, cierra la
 * ventana para que el juego siga.
 */
export function soltarItem(indice: number, cantidad?: number): void {
	const item = useStore.getState().player.inventarioComp?.items[indice];
	if (!item) return;
	if (EventManager.accionDelJugador((jugador) => Acciones.soltar(jugador, item, cantidad ?? item.cantidad))) {
		cerrarInventario();
	}
}

function vistaDelInventario(jugador: Entidad, modo: VistaInventario['modo']): VistaInventario {
	const items = jugador.inventarioComp?.items ?? [];
	const letras = letrasDeItems();
	return {
		modo,
		items: items.map((item, i) => ({
			letra: letras[i],
			nombre: item.nombreConCantidad(),
			simbolo: item.renderComp.simbolo,
			color: item.renderComp.colorSimbolo,
			cantidad: item.cantidad,
			pesoUnitario: item.pesoUnitario,
		})),
		peso: pesoCargado(jugador),
		pesoMaximo: Stats.valor(jugador, 'pesoMaximo'),
		explicacionPeso: describirStat(jugador, 'pesoMaximo'),
	};
}

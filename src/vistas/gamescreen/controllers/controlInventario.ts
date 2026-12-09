import Acciones from '../../../entidades/acciones/Acciones';
import { motivoParaNoUsar } from '../../../entidades/acciones/Usar';
import { algoParaArrojar, motivoParaNoArrojar } from '../../../entidades/distancia';
import Entidad from '../../../entidades/Entidad';
import { ranuraDe } from '../../../entidades/equipo';
import { pesoCargado } from '../../../entidades/inventario';
import type Item from '../../../entidades/Item';
import { Stats } from '../../../entidades/stats/stats';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import { VistaInventario, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { describirItem } from '../utils/describirItem';
import { describirStat } from '../utils/describirStat';
import { MensajeConsola } from '../utils/MensajeConsola';
import { empezarAArrojar, recordarObjetivo } from './apuntar';
import { abrirEquipo, comparacionParaMostrar } from './controlEquipo';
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

type Modo = VistaInventario['modo'];

/** Por qué no se abre el inventario en cada modo si no hay ningún item que mostrar. */
const SIN_ITEMS: Record<Modo, string | undefined> = {
	ver: undefined,
	soltar: 'You aren\'t carrying anything.',
	usar: 'You aren\'t carrying anything you can use.',
	comer: 'You aren\'t carrying anything to eat or drink.',
	arrojar: 'You have nothing to throw.',
};

/**
 * Los items que muestra cada modo: todos (arrojando, los que no se pueden arrojar, deshabilitados), o solo los que se
 * pueden usar (`usar`) o comer y beber (`comer`).
 */
function seMuestraEn(modo: Modo, item: Item): boolean {
	if (modo === 'usar') return !!item.usoComp;
	if (modo === 'comer') return item.usoComp?.verbo === 'comer' || item.usoComp?.verbo === 'beber';
	return true;
}

/**
 * Por qué no se abre el inventario del actor en ese modo (no lleva nada que mostrar en él), o `undefined` si se
 * abre. La barra lo usa para el motivo del botón Usar.
 */
export function motivoParaNoAbrir(actor: Entidad, modo: Modo): string | undefined {
	if (modo === 'arrojar') return algoParaArrojar(actor) ? undefined : SIN_ITEMS.arrojar;
	const items = actor.inventarioComp?.items ?? [];
	return items.some((item) => seMuestraEn(modo, item)) ? undefined : SIN_ITEMS[modo];
}

/**
 * Comandos `inventario` (`ver`), `soltar`, `usar`, `comer` y `arrojar`: abre la ventana del inventario en ese modo.
 * Si no lleva nada que mostrar en él (para soltar, nada; para usar, nada usable...), lo avisa en la consola y no la
 * abre. Arrojando desde el menú contextual, `objetivo` es el tile al que se arroja (APU-6).
 */
export function abrirInventario(modo: Modo, objetivo?: PosicionLocal): void {
	if (EventManager.partidaTerminada()) return;
	const { player, agregarMensajeALaConsola, setVentana } = useStore.getState();
	const motivo = motivoParaNoAbrir(player, modo);
	if (motivo) {
		agregarMensajeALaConsola(MensajeConsola.aviso(motivo));
		return;
	}
	setVentana({ tipo: 'inventario', ...vistaDelInventario(player, modo, objetivo) });
}

export function cerrarInventario(): void {
	useStore.getState().setVentana(null);
}

/**
 * Las teclas que no usó ninguna lista de la ventana del inventario: la del inventario la cierra; viendo, la de soltar
 * pasa a soltar, y la del equipo abre el equipo. Devuelve si la usó.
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
	if (comando === 'equipo' && modo === 'ver') {
		abrirEquipo();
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

/**
 * El jugador come, bebe o usa el item en esa posición del inventario (USOI-2, USOI-3). Si consumió el turno, cierra la
 * ventana para que el juego siga.
 */
export function usarItem(indice: number): void {
	const item = useStore.getState().player.inventarioComp?.items[indice];
	if (!item) return;
	if (EventManager.accionDelJugador((jugador) => Acciones.usar(jugador, item))) {
		cerrarInventario();
	}
}

/**
 * Arroja el item en esa posición del inventario (DII-4): al `objetivo`, si lo hay (desde el menú contextual), en el
 * turno del jugador, y cierra la ventana; si no, entra en el modo apuntar con ese item. Si no se puede, dice por qué.
 */
export function arrojarItem(indice: number, objetivo?: PosicionLocal): void {
	if (!objetivo) {
		empezarAArrojar(indice);
		return;
	}
	const { player, agregarMensajeALaConsola } = useStore.getState();
	const item = player.inventarioComp?.items[indice];
	if (!item || !EventManager.esTurnoDelJugador()) return;
	const tile = Mapa.obtenerTile(objetivo);
	const motivo = motivoParaNoArrojar(player, item, tile);
	if (motivo) {
		agregarMensajeALaConsola(MensajeConsola.aviso(motivo));
		return;
	}
	if (tile.actor) recordarObjetivo(tile.actor);
	if (EventManager.accionDelJugador((jugador) => Acciones.arrojar(jugador, item, tile))) {
		cerrarInventario();
	}
}

/**
 * Lo que muestra la ventana: los items del modo, cada uno con la letra de su posición en el inventario (así no cambia
 * entre modos), su descripción y, según lo que sea, la comparación con lo equipado y su uso.
 */
function vistaDelInventario(jugador: Entidad, modo: Modo, objetivo?: PosicionLocal): VistaInventario {
	const items = jugador.inventarioComp?.items ?? [];
	const letras = letrasDeItems();
	const tileObjetivo = objetivo ? Mapa.obtenerTile(objetivo) : undefined;
	return {
		modo,
		...(objetivo ? { objetivo: { posicion: { ...objetivo }, nombre: tileObjetivo.actor?.nombreComp?.nombre } } : {}),
		items: items.flatMap((item, i) => (seMuestraEn(modo, item) ? [{
			indice: i,
			letra: letras[i],
			nombre: item.nombreConCantidad(),
			simbolo: item.renderComp.simbolo,
			color: item.renderComp.colorSimbolo,
			cantidad: item.cantidad,
			pesoUnitario: item.pesoUnitario,
			descripcion: describirItem(item),
			...(ranuraDe(item) ? { comparacion: comparacionParaMostrar(jugador, item) } : {}),
			...(item.usoComp ? { uso: { verbo: item.usoComp.verbo, motivo: motivoParaNoUsar(jugador, item) } } : {}),
			arrojar: { motivo: motivoParaNoArrojar(jugador, item, tileObjetivo) },
		}] : [])),
		peso: pesoCargado(jugador),
		pesoMaximo: Stats.valor(jugador, 'pesoMaximo'),
		explicacionPeso: describirStat(jugador, 'pesoMaximo'),
	};
}

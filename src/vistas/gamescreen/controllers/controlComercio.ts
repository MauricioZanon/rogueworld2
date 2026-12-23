import Acciones from '../../../entidades/acciones/Acciones';
import {
	esMoneda, mercanciasDe, monedasDe, motivoParaNoComerciar, motivoParaNoComprar, motivoParaNoVender, nombreDe, precioDeCompra, precioDeVenta
} from '../../../entidades/comercio';
import { nombreConOficio } from '../../../entidades/conversacion';
import { anotarItems } from '../../../entidades/enciclopedia/conocimiento';
import type Entidad from '../../../entidades/Entidad';
import type Item from '../../../entidades/Item';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import { ItemEnVenta, VistaComercio, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { describirItem } from '../utils/describirItem';
import { MensajeConsola } from '../utils/MensajeConsola';
import { turnoEnVentana } from './turnoEnVentana';

/**
 * La pantalla de comercio (ALDI-3 de `specs/archivo/32-aldeas-npc-y-comercio.md`): dos columnas, lo que lleva el jugador (sin las monedas) y lo
 * que vende el mercader, cada item con su precio por unidad y cuántas se pueden comprar o vender ahora. Cada operación es
 * un turno (`Acciones.comprar` / `Acciones.vender`) con la pantalla abierta (`turnoEnVentana`): un enemigo a la vista o el
 * daño la cierran.
 */

/** Abre el comercio con el NPC en esa posición o, si no se puede, la consola dice por qué. */
export function abrirComercio(posicion: PosicionLocal): void {
	if (EventManager.partidaTerminada()) return;
	const { player } = useStore.getState();
	const mercader = Mapa.obtenerTile(posicion).actor;
	const motivo = mercader ? motivoParaNoComerciar(player, mercader) : 'There\'s nobody there.';
	if (motivo) {
		useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(motivo));
		return;
	}
	mostrar(player, mercader);
}

/**
 * Arma la pantalla y anota en la enciclopedia lo que vende el mercader (ENCC-4 de `specs/archivo/25-ayuda-en-el-juego.md`): el jugador
 * lo está viendo.
 */
function mostrar(jugador: Entidad, mercader: Entidad): void {
	anotarItems(jugador, mercanciasDe(mercader));
	useStore.getState().setVentana({ tipo: 'comercio', ...vistaDeComercio(jugador, mercader) });
}

export function cerrarComercio(): void {
	useStore.getState().setVentana(null);
}

function vistaAbierta(): VistaComercio | null {
	const { ventana } = useStore.getState();
	return ventana?.tipo === 'comercio' ? ventana : null;
}

/** El mercader de la pantalla abierta, si sigue ahí. */
function mercaderAbierto(): Entidad | null {
	const vista = vistaAbierta();
	return vista ? Mapa.obtenerTile(vista.posicion).actor ?? null : null;
}

function refrescar(): void {
	const { player } = useStore.getState();
	const mercader = mercaderAbierto();
	if (!mercader) {
		cerrarComercio();
		return;
	}
	mostrar(player, mercader);
}

/** Lo que muestra la pantalla: las dos columnas con sus monedas. */
export function vistaDeComercio(jugador: Entidad, mercader: Entidad): VistaComercio {
	const propios = (jugador.inventarioComp?.items ?? []).map((item, indice) => ({ item, indice })).filter(({ item }) => !esMoneda(item));
	return {
		posicion: { ...mercader.posicion },
		titulo: nombreConOficio(mercader),
		jugador: {
			monedas: monedasDe(jugador),
			items: propios.map(({ item, indice }) => itemEnVenta(item, indice, precioDeCompra(mercader, item, 1, jugador),
				(cantidad) => motivoParaNoVender(jugador, mercader, item, cantidad))),
		},
		mercader: {
			nombre: nombreDe(mercader),
			monedas: monedasDe(mercader),
			items: mercanciasDe(mercader).map((item, indice) => itemEnVenta(item, indice, precioDeVenta(mercader, item, 1, jugador),
				(cantidad) => motivoParaNoComprar(jugador, mercader, item, cantidad))),
		},
	};
}

/**
 * Un item con su precio por unidad y cuántas unidades se pueden comprar o vender ahora: la mayor cantidad sin motivo (los
 * precios y el peso crecen con la cantidad); con ninguna, el motivo de una.
 */
function itemEnVenta(item: Item, indice: number, precioUnitario: number, motivoPara: (cantidad: number) => string | undefined): ItemEnVenta {
	let maximo = item.cantidad;
	while (maximo > 0 && motivoPara(maximo)) maximo--;
	const motivo = maximo === 0 ? motivoPara(1) : undefined;
	return {
		indice,
		nombre: item.nombreConCantidad(),
		simbolo: item.renderComp.simbolo,
		color: item.renderComp.colorSimbolo,
		cantidad: item.cantidad,
		precioUnitario,
		maximo,
		...(motivo ? { motivo } : {}),
		descripcion: describirItem(item),
	};
}

/**
 * Lo que se paga por esa cantidad del item en esa posición de la columna: con el descuento por reputación, que es sobre el total (ENP-2 de
 * `specs/archivo/59-encargos.md`), no es el precio de una unidad por la cantidad.
 */
export function precioDeLaOperacion(columna: 'jugador' | 'mercader', indice: number, cantidad: number): number {
	const mercader = mercaderAbierto();
	const { player } = useStore.getState();
	const item = mercader && (columna === 'mercader' ? mercanciasDe(mercader)[indice] : player.inventarioComp?.items[indice]);
	if (!item) return 0;
	return columna === 'mercader' ? precioDeVenta(mercader, item, cantidad, player) : precioDeCompra(mercader, item, cantidad, player);
}

/**
 * Compra esa cantidad (por defecto, toda la pila) de lo que vende el mercader en esa posición de su columna. Devuelve si se
 * hizo; si no se puede, la consola dice por qué.
 */
export function comprarItem(indice: number, cantidad?: number): boolean {
	const mercader = mercaderAbierto();
	const item = mercader ? mercanciasDe(mercader)[indice] : undefined;
	if (!mercader || !item) return false;
	const cuantas = cantidad ?? item.cantidad;
	const motivo = motivoParaNoComprar(useStore.getState().player, mercader, item, cuantas);
	if (motivo) {
		avisar(motivo);
		return false;
	}
	return turnoEnVentana((jugador) => Acciones.comprar(jugador, mercader, item, cuantas), { cerrar: cerrarComercio, refrescar });
}

/** Vende esa cantidad (por defecto, toda la pila) del item en esa posición del inventario del jugador, como `comprarItem`. */
export function venderItem(indice: number, cantidad?: number): boolean {
	const mercader = mercaderAbierto();
	const { player } = useStore.getState();
	const item = player.inventarioComp?.items[indice];
	if (!mercader || !item) return false;
	const cuantas = cantidad ?? item.cantidad;
	const motivo = motivoParaNoVender(player, mercader, item, cuantas);
	if (motivo) {
		avisar(motivo);
		return false;
	}
	return turnoEnVentana((jugador) => Acciones.vender(jugador, mercader, item, cuantas), { cerrar: cerrarComercio, refrescar });
}

function avisar(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}

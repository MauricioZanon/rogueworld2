import Acciones from '../../../entidades/acciones/Acciones';
import {
	cantidadQueEntra, contenedorDe, itemsAccesibles, lugaresCercanos, motivoParaNoAlcanzar, motivoParaNoGuardar, pesoGuardado
} from '../../../entidades/contenedores';
import { anotarItems } from '../../../entidades/enciclopedia/conocimiento';
import Entidad from '../../../entidades/Entidad';
import { cantidadQuePuedeCargar, pesoCargado } from '../../../entidades/inventario';
import type Item from '../../../entidades/Item';
import { Stats } from '../../../entidades/stats/stats';
import { Direcciones } from '../../../mapa/Direcciones';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { ItemParaPasar, LugarMostrado, VistaContenedores, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { describirItem } from '../utils/describirItem';
import { describirStat } from '../utils/describirStat';
import { MensajeConsola } from '../utils/MensajeConsola';
import { NOMBRES_DE_DIRECCIONES } from '../utils/nombresDeDirecciones';
import { turnoEnVentana } from './turnoEnVentana';

/**
 * La pantalla de dos columnas de los contenedores (spec `specs/archivo/24-contenedores.md`, punto 6): el inventario del jugador y
 * un lugar cercano (el suelo o un contenedor, el del jugador o uno de al lado), para pasar items de un lado al otro.
 * Cada pasada es un turno (`Acciones.recoger` / `Acciones.soltar` con el tile): la pantalla queda abierta y, después de
 * cada una, los demás actúan hasta el turno siguiente del jugador (CTI-4). Si mientras tanto aparece un enemigo o el
 * jugador pierde vida, la pantalla se cierra y la consola lo dice, como el camino del clic.
 */

/** El peso con un decimal como máximo: las sumas de decimales dejan restos (0.30000000000000004). */
function redondear(peso: number): number {
	return Math.round(peso * 10) / 10;
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * Comando `transferir` (CTI-1), abrir un cofre y elegir qué recoger: abre la pantalla en el lugar de esa posición o, sin
 * ella (o si no es uno de los cercanos), en el primero (el tile del jugador). Con la partida terminada, no.
 */
export function abrirContenedores(posicion?: PosicionLocal): void {
	if (EventManager.partidaTerminada()) return;
	const { player } = useStore.getState();
	if (!player?.posicion) return;
	const lugares = lugaresCercanos(player);
	const elegido = posicion ? Math.max(0, lugares.indexOf(Mapa.obtenerTile(posicion))) : 0;
	mostrar(player, elegido);
}

/**
 * Arma la pantalla en el lugar `elegido` y anota en la enciclopedia los items que muestra (ENCC-4 de
 * `specs/archivo/25-ayuda-en-el-juego.md`): el jugador los está viendo.
 */
function mostrar(jugador: Entidad, elegido: number): void {
	const vista = vistaDeContenedores(jugador, elegido);
	const lugar = vista.lugares[vista.elegido];
	if (lugar && !lugar.motivo) anotarItems(jugador, itemsAccesibles(Mapa.obtenerTile(lugar.posicion)));
	useStore.getState().setVentana({ tipo: 'contenedores', ...vista });
}

export function cerrarContenedores(): void {
	useStore.getState().setVentana(null);
}

/** La pantalla abierta, si es la de los contenedores. */
function vistaAbierta(): VistaContenedores | null {
	const { ventana } = useStore.getState();
	return ventana?.tipo === 'contenedores' ? ventana : null;
}

/** Vuelve a armar la pantalla abierta (después de una pasada o al cambiar de lugar), en el lugar `elegido`. */
function refrescar(elegido = vistaAbierta()?.elegido ?? 0): void {
	mostrar(useStore.getState().player, elegido);
}

/** Elige el lugar en esa posición de la lista de pestañas. */
export function elegirLugar(indice: number): void {
	const vista = vistaAbierta();
	if (!vista || indice < 0 || indice >= vista.lugares.length) return;
	refrescar(indice);
}

/** Pasa al lugar siguiente (Tab), y del último al primero. */
export function lugarSiguiente(): void {
	const vista = vistaAbierta();
	if (vista) elegirLugar((vista.elegido + 1) % vista.lugares.length);
}

/**
 * Lo que muestra la pantalla: los lugares cercanos (`lugaresCercanos`), el elegido y el inventario, cada item con
 * cuántas unidades se pueden pasar al otro lado y, si ninguna, por qué.
 */
export function vistaDeContenedores(jugador: Entidad, elegido = 0): VistaContenedores {
	const tiles = lugaresCercanos(jugador);
	const indice = Math.max(0, Math.min(elegido, tiles.length - 1));
	const lugares = tiles.map((tile) => lugarParaMostrar(jugador, tile));
	const tile = tiles[indice];
	const items = jugador.inventarioComp?.items ?? [];
	return {
		lugares,
		elegido: indice,
		inventario: {
			items: items.map((item, i) => itemParaMostrar(item, i, ...paraGuardar(jugador, tile, item))),
			peso: redondear(pesoCargado(jugador)),
			pesoMaximo: Stats.valor(jugador, 'pesoMaximo'),
			explicacionPeso: describirStat(jugador, 'pesoMaximo'),
		},
	};
}

function lugarParaMostrar(jugador: Entidad, tile: Tile): LugarMostrado {
	const contenedor = contenedorDe(tile);
	const direccion = Direcciones.obtenerDireccionDesde(jugador.posicion, tile.posicion);
	const [nombreDireccion, abreviatura] = direccion ? NOMBRES_DE_DIRECCIONES.get(direccion) : [null, null];
	const nombre = contenedor?.nombreComp?.nombre ?? 'ground';
	const titulo = direccion ? `${ mayuscula(nombre) } (${ nombreDireccion })` : `${ mayuscula(nombre) } here`;
	const pestaña = direccion ? `${ mayuscula(nombre) } (${ abreviatura })` : 'Here';
	const motivo = motivoParaNoAlcanzar(jugador, tile);
	return {
		posicion: { ...tile.posicion },
		pestaña,
		titulo,
		items: motivo ? [] : itemsAccesibles(tile).map((item, i) => itemParaMostrar(item, i, ...paraRecoger(jugador, item))),
		...(contenedor ? { capacidad: { peso: redondear(pesoGuardado(tile)), maximo: contenedor.contenedor.capacidad } } : {}),
		...(motivo ? { motivo } : {}),
	};
}

/** Cuántas unidades del item del lugar le entran al jugador y, si ninguna, por qué. */
function paraRecoger(jugador: Entidad, item: Item): [number, string?] {
	const maximo = cantidadQuePuedeCargar(jugador, item);
	if (maximo > 0) return [maximo];
	return [0, `You can't carry more: ${ redondear(pesoCargado(jugador)) }/${ Stats.valor(jugador, 'pesoMaximo') } kg.`];
}

/** Cuántas unidades del item del inventario entran en el lugar y, si ninguna, por qué. */
function paraGuardar(jugador: Entidad, tile: Tile | undefined, item: Item): [number, string?] {
	if (!tile) return [0, 'There\'s nowhere to put it.'];
	const motivo = motivoParaNoGuardar(jugador, tile, item, 1);
	return motivo ? [0, motivo] : [cantidadQueEntra(tile, item)];
}

function itemParaMostrar(item: Item, indice: number, maximo: number, motivo?: string): ItemParaPasar {
	return {
		indice,
		nombre: item.nombreConCantidad(),
		simbolo: item.renderComp.simbolo,
		color: item.renderComp.colorSimbolo,
		cantidad: item.cantidad,
		pesoUnitario: item.pesoUnitario,
		maximo,
		...(motivo ? { motivo } : {}),
		descripcion: describirItem(item),
	};
}

/** El tile del lugar elegido en la pantalla abierta. */
function tileElegido(): Tile | null {
	const vista = vistaAbierta();
	const lugar = vista?.lugares[vista.elegido];
	return lugar ? Mapa.obtenerTile(lugar.posicion) : null;
}

/**
 * Pasa esa cantidad (por defecto, todo lo que entra) del item en esa posición del lugar elegido al inventario (CTI-3).
 * Devuelve si lo pasó.
 */
export function pasarAlInventario(indice: number, cantidad?: number): boolean {
	const tile = tileElegido();
	const { player } = useStore.getState();
	const item = tile ? itemsAccesibles(tile)[indice] : undefined;
	if (!item) return false;
	const cuantas = cantidad ?? cantidadQuePuedeCargar(player, item);
	return hacerPasada((jugador) => cuantas > 0 && Acciones.recoger(jugador, item, cuantas, tile));
}

/** Pasa esa cantidad (por defecto, todo lo que entra) del item en esa posición del inventario al lugar elegido (CTI-3). */
export function pasarAlLugar(indice: number, cantidad?: number): boolean {
	const tile = tileElegido();
	const { player } = useStore.getState();
	const item = player.inventarioComp?.items[indice];
	if (!tile || !item) return false;
	const cuantas = cantidad ?? cantidadQueEntra(tile, item);
	return hacerPasada((jugador) => cuantas > 0 && Acciones.soltar(jugador, item, cuantas, tile));
}

/**
 * Pasa al inventario todo lo que entra del lugar elegido (CTI-3: la tecla de recoger o `Take all`), de a una pila por
 * turno, de arriba hacia abajo. Para si se cierra la pantalla (un enemigo, el daño). Si no entró nada, la consola dice
 * por qué una sola vez.
 */
export function tomarTodo(): void {
	const tile = tileElegido();
	const { player } = useStore.getState();
	if (!tile || !EventManager.esTurnoDelJugador()) return;
	let paso = false;
	let noEntro = false;
	for (const item of [...itemsAccesibles(tile)].reverse()) {
		if (!vistaAbierta()) return;
		const cuantas = cantidadQuePuedeCargar(player, item);
		if (cuantas === 0) {
			noEntro = true;
			continue;
		}
		// Antes de la pasada: recoger parte de la pila achica la que queda en el tile.
		if (cuantas < item.cantidad) noEntro = true;
		if (hacerPasada((jugador) => Acciones.recoger(jugador, item, cuantas, tile))) paso = true;
	}
	if (noEntro && vistaAbierta()) {
		const quedo = paso ? 'The rest doesn\'t fit' : 'Nothing fits';
		avisar(`${ quedo }: ${ redondear(pesoCargado(player)) }/${ Stats.valor(player, 'pesoMaximo') } kg.`);
	}
}

/** Una pasada (CTI-4): un turno con la pantalla abierta (`turnoEnVentana`). Devuelve si la acción se hizo. */
function hacerPasada(accion: (jugador: Entidad) => boolean): boolean {
	return turnoEnVentana(accion, { cerrar: cerrarContenedores, refrescar: () => refrescar() });
}

function avisar(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}

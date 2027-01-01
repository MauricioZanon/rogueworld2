import Acciones from '../../../entidades/acciones/Acciones';
import {
	cantidadQueEntra, contenedorDe, itemsAccesibles, lugaresCercanos, motivoParaNoAlcanzar, motivoParaNoGuardar, pesoGuardado
} from '../../../entidades/contenedores';
import { anotarItems } from '../../../entidades/enciclopedia/conocimiento';
import { loQueLleva, motivoParaNoPasarse, motivoParaNoPedirle } from '../../../entidades/acciones/Seguidores';
import type Actor from '../../../entidades/Actor';
import Entidad from '../../../entidades/Entidad';
import { itemsEquipados } from '../../../entidades/equipo';
import { cantidadQuePuedeCargar, pesoCargado } from '../../../entidades/inventario';
import type Item from '../../../entidades/Item';
import { comoSeLlama, seguidoresDe } from '../../../entidades/seguidores';
import { Stats } from '../../../entidades/stats/stats';
import { Direcciones } from '../../../mapa/Direcciones';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { ItemParaPasar, LugarMostrado, VistaContenedores, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { PasoDePestaña, indiceAlPaso } from '../../componentes/tabs';
import { describirItem } from '../utils/describirItem';
import { nombreDelSeguidor } from '../utils/describirSeguidor';
import { explicacionDeLaCarga, nombreDelEncumbrance } from '../utils/describirCarga';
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

/** Uno de los lados de la pantalla: un lugar (el suelo, un contenedor) o un seguidor de al lado (SEL-5 de `specs/archivo/66-seguidores.md`). */
type Lado = { tile: Tile, seguidor?: undefined } | { tile?: undefined, seguidor: Actor };

/** Los lugares cercanos y, después, los seguidores de al lado con los que se puede pasar cosas. */
function ladosCercanos(jugador: Entidad): Lado[] {
	const seguidores = seguidoresDe(jugador).filter((actor) => !motivoParaNoPasarse(jugador, actor)) as Actor[];
	return [...lugaresCercanos(jugador).map((tile): Lado => ({ tile })), ...seguidores.map((seguidor): Lado => ({ seguidor }))];
}

/** Lo que se puede ver de ese lado. */
function itemsDelLado({ tile, seguidor }: Lado): readonly Item[] {
	return seguidor ? loQueLleva(seguidor) : itemsAccesibles(tile);
}

/** El peso con un decimal como máximo: las sumas de decimales dejan restos (0.30000000000000004). */
function redondear(peso: number): number {
	return Math.round(peso * 10) / 10;
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/**
 * Comando `transferir` (CTI-1), abrir un cofre y elegir qué recoger: abre la pantalla en el lugar de esa posición o, sin
 * ella (o si no es uno de los cercanos), en el primero (el tile del jugador). En la posición de un seguidor, en lo que lleva él. Con la partida
 * terminada, no.
 */
export function abrirContenedores(posicion?: PosicionLocal): void {
	if (EventManager.partidaTerminada()) return;
	const { player } = useStore.getState();
	if (!player?.posicion) return;
	const lados = ladosCercanos(player);
	const tile = posicion ? Mapa.obtenerTile(posicion) : null;
	const delSeguidor = tile?.actor ? lados.findIndex(({ seguidor }) => seguidor === tile.actor) : -1;
	mostrar(player, delSeguidor >= 0 ? delSeguidor : Math.max(0, lados.findIndex((lado) => tile && lado.tile === tile)));
}

/**
 * Arma la pantalla en el lugar `elegido` y anota en la enciclopedia los items que muestra (ENCC-4 de
 * `specs/archivo/25-ayuda-en-el-juego.md`): el jugador los está viendo.
 */
function mostrar(jugador: Entidad, elegido: number): void {
	const vista = vistaDeContenedores(jugador, elegido);
	const lugar = vista.lugares[vista.elegido];
	if (lugar && !lugar.motivo) anotarItems(jugador, itemsDelLado(ladosCercanos(jugador)[vista.elegido]));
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

/** Pasa al lugar siguiente (Tab) o al anterior (Shift+Tab), dando la vuelta. */
export function lugarAlPaso(paso: PasoDePestaña): void {
	const vista = vistaAbierta();
	if (vista) elegirLugar(indiceAlPaso(vista.elegido, vista.lugares.length, paso));
}

/**
 * Lo que muestra la pantalla: los lugares cercanos (`lugaresCercanos`), el elegido y el inventario, cada item con
 * cuántas unidades se pueden pasar al otro lado y, si ninguna, por qué.
 */
export function vistaDeContenedores(jugador: Entidad, elegido = 0): VistaContenedores {
	const lados = ladosCercanos(jugador);
	const indice = Math.max(0, Math.min(elegido, lados.length - 1));
	const lugares = lados.map(({ tile, seguidor }) => (seguidor ? seguidorParaMostrar(jugador, seguidor) : lugarParaMostrar(jugador, tile)));
	const lado = lados[indice];
	const items = jugador.inventarioComp?.items ?? [];
	return {
		lugares,
		elegido: indice,
		inventario: {
			items: items.map((item, i) => itemParaMostrar(item, i, ...paraGuardar(jugador, lado, item))),
			peso: redondear(pesoCargado(jugador)),
			pesoMaximo: Stats.valor(jugador, 'pesoMaximo'),
			explicacionPeso: explicacionDeLaCarga(jugador),
			encumbrance: nombreDelEncumbrance(jugador),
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

/** Un seguidor de al lado, con lo que lleva y lo que tiene puesto (SEL-5): lo suyo no lo da. */
function seguidorParaMostrar(jugador: Entidad, seguidor: Actor): LugarMostrado {
	const puestos = itemsEquipados(seguidor);
	const items = loQueLleva(seguidor).map((item, i) => {
		const suyo = motivoParaNoPedirle(jugador, seguidor, item);
		const mostrado = itemParaMostrar(item, i, ...(suyo ? [0, suyo] as [number, string] : paraRecoger(jugador, item)));
		return puestos.includes(item) ? { ...mostrado, nombre: `${ mostrado.nombre } (worn)` } : mostrado;
	});
	return {
		posicion: { ...seguidor.posicion }, seguidor: seguidor.idInstancia, pestaña: comoSeLlama(seguidor), titulo: nombreDelSeguidor(seguidor), items,
		capacidad: { peso: redondear(pesoCargado(seguidor)), maximo: Stats.valor(seguidor, 'pesoMaximo') },
	};
}

/** Cuántas unidades del item del lugar le entran al jugador y, si ninguna, por qué. */
function paraRecoger(jugador: Entidad, item: Item): [number, string?] {
	const maximo = cantidadQuePuedeCargar(jugador, item);
	if (maximo > 0) return [maximo];
	return [0, 'You can\'t carry more.'];
}

/** Cuántas unidades del item del inventario entran en el lugar y, si ninguna, por qué. */
function paraGuardar(jugador: Entidad, lado: Lado | undefined, item: Item): [number, string?] {
	if (!lado) return [0, 'There\'s nowhere to put it.'];
	const { tile, seguidor } = lado;
	if (seguidor) {
		const entran = cantidadQuePuedeCargar(seguidor, item);
		return entran > 0 ? [entran] : [0, 'They can\'t carry more.'];
	}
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

/** El lado elegido en la pantalla abierta; un seguidor que ya no está al lado, `null`. */
function ladoElegido(): Lado | null {
	const vista = vistaAbierta();
	const lugar = vista?.lugares[vista.elegido];
	if (!lugar) return null;
	if (lugar.seguidor === undefined) return { tile: Mapa.obtenerTile(lugar.posicion) };
	return ladosCercanos(useStore.getState().player).find(({ seguidor }) => seguidor?.idInstancia === lugar.seguidor) ?? null;
}

/** Saca esa cantidad del item de ese lado y se la queda el jugador. */
function traer({ tile, seguidor }: Lado, jugador: Entidad, item: Item, cantidad: number): boolean {
	return seguidor ? Acciones.pedirle(jugador, seguidor, item, cantidad) : Acciones.recoger(jugador, item, cantidad, tile);
}

/**
 * Pasa esa cantidad (por defecto, todo lo que entra) del item en esa posición del lugar elegido al inventario (CTI-3).
 * Devuelve si lo pasó.
 */
export function pasarAlInventario(indice: number, cantidad?: number): boolean {
	const lado = ladoElegido();
	const { player } = useStore.getState();
	const item = lado ? itemsDelLado(lado)[indice] : undefined;
	if (!item) return false;
	const cuantas = cantidad ?? cantidadQuePuedeCargar(player, item);
	return hacerPasada((jugador) => cuantas > 0 && traer(lado, jugador, item, cuantas));
}

/** Pasa esa cantidad (por defecto, todo lo que entra) del item en esa posición del inventario al lugar elegido (CTI-3). */
export function pasarAlLugar(indice: number, cantidad?: number): boolean {
	const lado = ladoElegido();
	const { player } = useStore.getState();
	const item = player.inventarioComp?.items[indice];
	if (!lado || !item) return false;
	const { tile, seguidor } = lado;
	const cuantas = cantidad ?? (seguidor ? cantidadQuePuedeCargar(seguidor, item) : cantidadQueEntra(tile, item));
	return hacerPasada((jugador) => cuantas > 0 && (
		seguidor ? Acciones.darle(jugador, seguidor, item, cuantas) : Acciones.soltar(jugador, item, cuantas, tile)
	));
}

/**
 * Pasa al inventario todo lo que entra del lugar elegido (CTI-3: la tecla de recoger o `Take all`), de a una pila por
 * turno, de arriba hacia abajo. Para si se cierra la pantalla (un enemigo, el daño). Si no entró nada, la consola dice
 * por qué una sola vez.
 */
export function tomarTodo(): void {
	const lado = ladoElegido();
	const { player } = useStore.getState();
	if (!lado || !EventManager.esTurnoDelJugador()) return;
	let paso = false;
	let noEntro = false;
	for (const item of [...itemsDelLado(lado)].reverse()) {
		if (!vistaAbierta()) return;
		// Lo suyo no lo da: no es que no entre.
		if (lado.seguidor && motivoParaNoPedirle(player, lado.seguidor, item)) continue;
		const cuantas = cantidadQuePuedeCargar(player, item);
		if (cuantas === 0) {
			noEntro = true;
			continue;
		}
		// Antes de la pasada: recoger parte de la pila achica la que queda en el tile.
		if (cuantas < item.cantidad) noEntro = true;
		if (hacerPasada((jugador) => traer(lado, jugador, item, cuantas))) paso = true;
	}
	if (noEntro && vistaAbierta()) {
		avisar(paso ? 'You can\'t carry the rest.' : 'You can\'t carry more.');
	}
}

/** Una pasada (CTI-4): un turno con la pantalla abierta (`turnoEnVentana`). Devuelve si la acción se hizo. */
function hacerPasada(accion: (jugador: Entidad) => boolean): boolean {
	return turnoEnVentana(accion, { cerrar: cerrarContenedores, refrescar: () => refrescar() });
}

function avisar(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}

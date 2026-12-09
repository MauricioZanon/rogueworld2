import Acciones from '../../../entidades/acciones/Acciones';
import {
	alcanceDeArrojar, armaADistancia, ataqueParaApuntar, chanceADistancia, motivoParaNoArrojar, motivoParaNoDisparar, municionPara
} from '../../../entidades/distancia';
import Entidad from '../../../entidades/Entidad';
import type Item from '../../../entidades/Item';
import { enemigosVisibles } from '../../../entidades/vigilancia';
import { Direccion } from '../../../mapa/Direcciones';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal, aplicarDireccion, distanciaEntre, sonIguales } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { Apuntado, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { trayectoria } from '../../../utils/FOV/FOV';
import { describirParaElJugador } from '../utils/describirTile';
import { MensajeConsola } from '../utils/MensajeConsola';

/**
 * El modo apuntar (spec `specs/archivo/ataques-a-distancia.md`, APU-3 a APU-5): disparar con el arma de la mano (tecla f) o
 * arrojar un item (tecla t, después de elegirlo en el inventario). El cursor se mueve con las teclas de movimiento o
 * el mouse, Tab pasa al siguiente enemigo visible, y confirmar dispara o arroja al tile del cursor. Todo lo que muestran
 * el mapa y el sidebar está en `apuntado` del store.
 */

/** Qué se está apuntando: disparar o arrojar el item en esa posición del inventario. */
type Modo = Pick<Apuntado, 'tipo' | 'indiceItem'>;

/** El último actor al que el jugador le disparó o le arrojó algo: el cursor empieza en él si lo sigue viendo. */
let ultimoObjetivo: Entidad | null = null;

/** Recuerda al actor como el último objetivo del jugador. */
export function recordarObjetivo(actor: Entidad): void {
	ultimoObjetivo = actor;
}

/** Olvida el último objetivo (una partida nueva, los tests). */
export function olvidarObjetivo(): void {
	ultimoObjetivo = null;
}

/** Un aviso en la consola (como `avisar` de `accionesDelJugador`, que importa este archivo). */
function avisar(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}

/** Comando `disparar`: entra en el modo apuntar o, si no puede disparar (sin arma o sin munición), dice por qué. */
export function empezarADisparar(): void {
	if (EventManager.partidaTerminada()) return;
	const { player } = useStore.getState();
	const motivo = motivoParaNoDisparar(player);
	if (motivo) {
		avisar(motivo);
		return;
	}
	apuntar({ tipo: 'disparar' }, posicionInicial(player));
}

/** Arrojar el item en esa posición del inventario: cierra la ventana y entra en el modo apuntar (o dice por qué no). */
export function empezarAArrojar(indice: number): void {
	if (EventManager.partidaTerminada()) return;
	const { player, setVentana } = useStore.getState();
	const item = player.inventarioComp?.items[indice];
	if (!item) return;
	const motivo = motivoParaNoArrojar(player, item);
	if (motivo) {
		avisar(motivo);
		return;
	}
	setVentana(null);
	apuntar({ tipo: 'arrojar', indiceItem: indice }, posicionInicial(player));
}

/** Pone el cursor del modo apuntar en esa posición, con todo lo que se muestra. Fuera del modo no hace nada. */
export function apuntarA(posicion: PosicionLocal): void {
	const { apuntado } = useStore.getState();
	if (!apuntado) return;
	apuntar({ tipo: apuntado.tipo, indiceItem: apuntado.indiceItem }, posicion);
}

/** Mueve el cursor un tile en esa dirección. */
export function moverCursor(direccion: Direccion): void {
	const { apuntado } = useStore.getState();
	if (apuntado) apuntarA(aplicarDireccion(apuntado.posicion, direccion));
}

/** Pasa el cursor al siguiente enemigo visible, de más cerca a más lejos, y vuelve al primero (Tab). */
export function siguienteObjetivo(): void {
	const { apuntado, player } = useStore.getState();
	if (!apuntado) return;
	const objetivos = objetivosVisibles(player);
	if (objetivos.length === 0) return;
	const actual = objetivos.findIndex((objetivo) => sonIguales(objetivo.posicion, apuntado.posicion));
	apuntarA(objetivos[(actual + 1) % objetivos.length].posicion);
}

/**
 * Dispara o arroja al tile del cursor (APU-4). Si no se puede, lo dice en la consola y sigue apuntando; si se puede,
 * sale del modo, recuerda el objetivo y hace la acción en el turno del jugador. Fuera de su turno no hace nada.
 */
export function confirmarApuntado(): void {
	const { apuntado, player, setApuntado } = useStore.getState();
	if (!apuntado || !EventManager.esTurnoDelJugador()) return;
	const tile = Mapa.obtenerTile(apuntado.posicion);
	const item = itemDelModo(player, apuntado);
	const motivo = motivoDelModo(player, apuntado, tile, item);
	if (motivo) {
		avisar(motivo);
		return;
	}
	setApuntado(null);
	if (tile.actor) recordarObjetivo(tile.actor);
	EventManager.accionDelJugador((jugador) => (apuntado.tipo === 'disparar'
		? Acciones.disparar(jugador, tile)
		: Acciones.arrojar(jugador, item, tile)));
}

/** Sale del modo apuntar sin hacer nada. */
export function cancelarApuntado(): void {
	useStore.getState().setApuntado(null);
}

/** Los enemigos que el jugador ve, del más cercano al más lejano. */
export function objetivosVisibles(jugador: Entidad): Entidad[] {
	return [...enemigosVisibles(jugador)]
		.sort((a, b) => distanciaEntre(jugador.posicion, a.posicion) - distanciaEntre(jugador.posicion, b.posicion));
}

/** Dónde empieza el cursor: en el último objetivo si lo sigue viendo, si no en el enemigo visible más cercano o en el jugador. */
function posicionInicial(jugador: Entidad): PosicionLocal {
	if (ultimoObjetivo?.posicion) {
		const tile = Mapa.obtenerTile(ultimoObjetivo.posicion);
		if (tile.actor === ultimoObjetivo && jugador.visionComp?.tilesVisibles?.has(tile)) return ultimoObjetivo.posicion;
	}
	return objetivosVisibles(jugador)[0]?.posicion ?? jugador.posicion;
}

function itemDelModo(jugador: Entidad, modo: Modo): Item | undefined {
	return modo.tipo === 'arrojar' ? jugador.inventarioComp?.items[modo.indiceItem] : undefined;
}

function motivoDelModo(jugador: Entidad, modo: Modo, tile: Tile, item: Item | undefined): string | undefined {
	if (modo.tipo === 'disparar') return motivoParaNoDisparar(jugador, tile);
	return item ? motivoParaNoArrojar(jugador, item, tile) : 'You aren\'t carrying it.';
}

/** Arma el modo con el cursor en esa posición: la trayectoria, el título, el objetivo, la chance o el motivo y el alcance. */
function apuntar(modo: Modo, posicion: PosicionLocal): void {
	const { player, setApuntado } = useStore.getState();
	const tile = Mapa.obtenerTile(posicion);
	const item = itemDelModo(player, modo);
	const motivo = motivoDelModo(player, modo, tile, item);
	const ataque = ataqueParaApuntar(player, item);
	const chance = !motivo && tile.actor && ataque ? `${ Math.round(chanceADistancia(player, tile, ataque) * 100) }% to hit` : undefined;
	setApuntado({
		...modo,
		posicion: { ...posicion },
		trayectoria: (trayectoria(player.posicion, posicion) ?? []).map((paso) => ({ ...paso.posicion })),
		titulo: tituloDelModo(player, modo, item),
		descripcion: describirParaElJugador(posicion, player),
		...(chance ? { chance } : {}),
		...(motivo ? { motivo } : {}),
		alcance: alcanceDelModo(player, modo, item),
	});
}

/** Hasta dónde llega el disparo con el arma, o lo que se arroja. */
function alcanceDelModo(jugador: Entidad, modo: Modo, item: Item | undefined): number {
	if (modo.tipo === 'disparar') return armaADistancia(jugador)?.armaComp.disparo.alcance ?? 0;
	return item ? alcanceDeArrojar(jugador, item) : 0;
}

/** `Shooting: short bow (9 arrows)`, `Throwing: stone`. */
function tituloDelModo(jugador: Entidad, modo: Modo, item: Item | undefined): string {
	if (modo.tipo === 'arrojar') return `Throwing: ${ item?.nombreComp.nombre ?? '' }`;
	const arma = armaADistancia(jugador);
	const municion = municionPara(jugador);
	const cuantas = municion ? contar(municion) : 'no ammo';
	return `Shooting: ${ arma?.nombreComp.nombre ?? '' } (${ cuantas })`;
}

/** `1 arrow`, `9 arrows`. */
function contar(item: Item): string {
	return item.cantidad === 1 ? `1 ${ item.nombreComp.nombre }` : item.nombreConCantidad();
}

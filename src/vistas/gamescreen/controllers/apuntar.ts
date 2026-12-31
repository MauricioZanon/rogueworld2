import Acciones from '../../../entidades/acciones/Acciones';
import { avisoDeAtacar } from '../../../entidades/acciones/accionesPosibles';
import { motivoParaNoLanzar } from '../../../entidades/acciones/Lanzar';
import {
	alcanceDeArrojar, armaADistancia, ataqueParaApuntar, chanceADistancia, motivoParaNoArrojar, motivoParaNoDisparar, municionPara
} from '../../../entidades/distancia';
import type Actor from '../../../entidades/Actor';
import { motivoParaNoAtacar } from '../../../entidades/acciones/motivoParaNoAtacar';
import { comoSeLlama, losQueOyen, ordenar } from '../../../entidades/seguidores';
import Entidad from '../../../entidades/Entidad';
import type Item from '../../../entidades/Item';
import { alcanzados, chanceDeLanzar, esDañino } from '../../../entidades/magia/hechizos';
import { comoLanzar, hechizosDeLaBarra } from '../../../entidades/magia/pergaminos';
import { RegistroDeHechizos } from '../../../entidades/magia/RegistroDeHechizos';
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
import { avisoAlAtacarEn, pedirConfirmacionDeAtaque, pedirConfirmacionDeHechizo } from './confirmarAtaque';
import { IdComando } from './teclas';

/**
 * El modo apuntar (spec `specs/archivo/13-ataques-a-distancia.md`, APU-3 a APU-5): disparar con el arma de la mano (tecla f) o
 * arrojar un item (tecla t, después de elegirlo en el inventario). El cursor se mueve con las teclas de movimiento o
 * el mouse, Tab pasa al siguiente enemigo visible, y confirmar dispara o arroja al tile del cursor. También apunta los
 * hechizos (HEZI-4 de `specs/archivo/34-mana-y-hechizos.md`). Todo lo que muestran el mapa y el sidebar está en `apuntado` del store.
 */

/** Qué se está apuntando: disparar, arrojar el item en esa posición del inventario o lanzar el hechizo. */
type Modo = Pick<Apuntado, 'tipo' | 'indiceItem' | 'hechizo' | 'seguidor'>;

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

/**
 * Lanzar un hechizo que no es propio (HEZI-4): entra en el modo apuntar, con el cursor en el último objetivo o en el enemigo más
 * cercano si el hechizo es dañino, y si no en el jugador. No mira si se puede lanzar: eso lo hace `empezarALanzar` (`lanzar.ts`).
 */
export function empezarAApuntarHechizo(idHechizo: string): void {
	const { player } = useStore.getState();
	const hechizo = RegistroDeHechizos.obtener(idHechizo);
	apuntar({ tipo: 'hechizo', hechizo: idHechizo }, esDañino(hechizo) ? posicionInicial(player) : player.posicion);
}

/** Mandar a un seguidor contra alguien (SEI-1 de `specs/archivo/66-seguidores.md`): el cursor empieza en el enemigo más cercano. */
export function empezarAMandarAtacar(seguidor: number): void {
	const { player } = useStore.getState();
	apuntar({ tipo: 'orden', seguidor }, posicionInicial(player));
}

/**
 * Los comandos cuya tecla confirma el modo (o, con su botón, lo cancela): el de disparar o arrojar o, lanzando, `lanzar` y el del
 * lugar del hechizo en la barra.
 */
export function comandosDelApuntado(apuntado: Apuntado): IdComando[] {
	if (apuntado.tipo === 'orden') return ['ordenes'];
	if (apuntado.tipo !== 'hechizo') return [apuntado.tipo];
	const lugar = hechizosDeLaBarra(useStore.getState().player).findIndex(({ hechizo }) => hechizo.id === apuntado.hechizo);
	return lugar < 0 ? ['lanzar'] : ['lanzar', `hechizo_${ lugar + 1 }` as IdComando];
}

/** Pone el cursor del modo apuntar en esa posición, con todo lo que se muestra. Fuera del modo no hace nada. */
export function apuntarA(posicion: PosicionLocal): void {
	const { apuntado } = useStore.getState();
	if (!apuntado) return;
	apuntar({ tipo: apuntado.tipo, indiceItem: apuntado.indiceItem, hechizo: apuntado.hechizo, seguidor: apuntado.seguidor }, posicion);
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
	if (apuntado.tipo === 'hechizo') {
		confirmarHechizo(player, apuntado.hechizo, tile);
		return;
	}
	if (apuntado.tipo === 'orden') {
		mandarAtacar(tile.posicion, apuntado.seguidor);
		return;
	}
	// A un neutral, antes se confirma (ALDI-5 de `specs/archivo/32-aldeas-npc-y-comercio.md`).
	const aviso = avisoAlAtacarEn(player, tile.posicion);
	if (aviso) {
		pedirConfirmacionDeAtaque(apuntado.tipo, tile.posicion, aviso, apuntado.tipo === 'arrojar' ? apuntado.indiceItem : undefined);
		return;
	}
	if (tile.actorVisible) recordarObjetivo(tile.actorVisible);
	EventManager.accionDelJugador((jugador) => (apuntado.tipo === 'disparar'
		? Acciones.disparar(jugador, tile)
		: Acciones.arrojar(jugador, item, tile)));
}

/**
 * Lanza el hechizo al tile, en el turno del jugador. Uno dañino que alcanzaría a un neutral pide confirmación antes (como
 * atacarlo: ALDI-5 de `specs/archivo/32-aldeas-npc-y-comercio.md`).
 */
function confirmarHechizo(jugador: Entidad, idHechizo: string, tile: Tile): void {
	const hechizo = RegistroDeHechizos.obtener(idHechizo);
	const actores = esDañino(hechizo) ? alcanzados(jugador, hechizo, tile).actores : [];
	const neutral = actores.find((actor) => actor !== jugador && avisoDeAtacar(jugador, actor));
	if (neutral) {
		pedirConfirmacionDeHechizo(hechizo, tile.posicion, neutral, avisoDeAtacar(jugador, neutral));
		return;
	}
	lanzarConfirmado(idHechizo, tile.posicion);
}

/** Lanza el hechizo al tile en esa posición, en el turno del jugador (también al aceptar la confirmación). */
export function lanzarConfirmado(idHechizo: string, posicion: PosicionLocal): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const tile = Mapa.obtenerTile(posicion);
	if (tile.actorVisible && esDañino(RegistroDeHechizos.obtener(idHechizo))) recordarObjetivo(tile.actorVisible);
	EventManager.accionDelJugador((jugador) => Acciones.lanzar(jugador, comoLanzar(jugador, idHechizo), tile));
}

/**
 * Manda al seguidor (o, sin él, a todos los que lo oyen) contra el que está en esa posición, sin gastar el turno (SEO-5). A un neutral, antes se
 * confirma, como atacarlo.
 */
export function mandarAtacar(posicion: PosicionLocal, seguidor?: number, { confirmado = false } = {}): void {
	if (EventManager.partidaTerminada()) return;
	const { player } = useStore.getState();
	const aviso = confirmado ? undefined : avisoAlAtacarEn(player, posicion);
	if (aviso) {
		pedirConfirmacionDeAtaque('ordenAtacar', posicion, aviso, seguidor);
		return;
	}
	const objetivo = Mapa.obtenerTile(posicion).actorVisible;
	if (!objetivo) return;
	losQueOyen(player).filter((actor) => seguidor === undefined || (actor as Actor).idInstancia === seguidor)
		.forEach((actor) => ordenar(actor, 'atacar', { objetivo }));
}

/** Por qué no se puede mandar a nadie contra lo que hay en el tile, o `undefined`. */
function motivoDeLaOrden(jugador: Entidad, tile: Tile): string | undefined {
	const objetivo = jugador.visionComp?.tilesVisibles?.has(tile) ? tile.actorVisible : null;
	if (!objetivo || objetivo === jugador) return 'There\'s nobody to attack there.';
	return motivoParaNoAtacar(jugador, objetivo);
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
		if (tile.actorVisible === ultimoObjetivo && jugador.visionComp?.tilesVisibles?.has(tile)) return ultimoObjetivo.posicion;
	}
	return objetivosVisibles(jugador)[0]?.posicion ?? jugador.posicion;
}

function itemDelModo(jugador: Entidad, modo: Modo): Item | undefined {
	return modo.tipo === 'arrojar' ? jugador.inventarioComp?.items[modo.indiceItem] : undefined;
}

function motivoDelModo(jugador: Entidad, modo: Modo, tile: Tile, item: Item | undefined): string | undefined {
	if (modo.tipo === 'disparar') return motivoParaNoDisparar(jugador, tile);
	if (modo.tipo === 'orden') return motivoDeLaOrden(jugador, tile);
	if (modo.tipo === 'hechizo') return motivoParaNoLanzar(jugador, comoLanzar(jugador, modo.hechizo), tile);
	return item ? motivoParaNoArrojar(jugador, item, tile) : 'You aren\'t carrying it.';
}

/** Arma el modo con el cursor en esa posición: la trayectoria, el título, el objetivo, la chance o el motivo y el alcance. */
function apuntar(modo: Modo, posicion: PosicionLocal): void {
	const { player, setApuntado } = useStore.getState();
	if (modo.tipo === 'hechizo') {
		apuntarHechizo(player, modo, posicion);
		return;
	}
	const tile = Mapa.obtenerTile(posicion);
	if (modo.tipo === 'orden') {
		const motivoDeOrden = motivoDeLaOrden(player, tile);
		const seguidor = losQueOyen(player).find((actor) => (actor as Actor).idInstancia === modo.seguidor);
		setApuntado({
			...modo, posicion: { ...posicion }, trayectoria: [], titulo: seguidor ? `Sending ${ comoSeLlama(seguidor, { enMedio: true }) }` : 'Order: attack',
			descripcion: describirParaElJugador(posicion, player), ...(motivoDeOrden ? { motivo: motivoDeOrden } : {}),
		});
		return;
	}
	const item = itemDelModo(player, modo);
	const motivo = motivoDelModo(player, modo, tile, item);
	const ataque = ataqueParaApuntar(player, item, tile.actorVisible);
	const chance = !motivo && tile.actorVisible && ataque ? `${ Math.round(chanceADistancia(player, tile, ataque) * 100) }% to hit` : undefined;
	setApuntado({
		...modo,
		posicion: { ...posicion },
		trayectoria: (trayectoria(player.posicion, posicion) ?? []).map((paso) => ({ ...paso.posicion })),
		titulo: tituloDelModo(player, modo, item, tile),
		descripcion: describirParaElJugador(posicion, player),
		...(chance ? { chance } : {}),
		...(motivo ? { motivo } : {}),
		alcance: alcanceDelModo(player, modo, item),
	});
}

/**
 * El modo apuntar de un hechizo (HEZI-4): `Casting: fire dart (scroll)`, lo que hay en el tile, la chance de lanzarlo (`55% to cast`) o
 * por qué no, el alcance y lo que alcanzaría (`area`). Sin trayectoria: la magia no se ataja.
 */
function apuntarHechizo(jugador: Entidad, modo: Modo, posicion: PosicionLocal): void {
	const hechizo = RegistroDeHechizos.obtener(modo.hechizo);
	const tile = Mapa.obtenerTile(posicion);
	const como = comoLanzar(jugador, hechizo.id);
	const motivo = motivoParaNoLanzar(jugador, como, tile);
	useStore.getState().setApuntado({
		...modo,
		posicion: { ...posicion },
		trayectoria: [],
		area: alcanzados(jugador, hechizo, tile).tiles.map((alcanzado) => ({ ...alcanzado.posicion })),
		titulo: `Casting: ${ hechizo.nombre }${ como.pergamino ? ' (scroll)' : '' }`,
		descripcion: describirParaElJugador(posicion, jugador),
		...(motivo ? { motivo } : { chance: `${ chanceDeLanzar(jugador, hechizo) }% to cast` }),
		alcance: hechizo.alcance ?? 0,
	});
}

/** Hasta dónde llega el disparo con el arma, o lo que se arroja. */
function alcanceDelModo(jugador: Entidad, modo: Modo, item: Item | undefined): number {
	if (modo.tipo === 'disparar') return armaADistancia(jugador)?.armaComp.disparo.alcance ?? 0;
	return item ? alcanceDeArrojar(jugador, item) : 0;
}

/** `Shooting: short bow (9 arrows)`, con la munición que saldría contra lo que hay en el tile (la de plata, si es un no muerto); `Throwing: stone`. */
function tituloDelModo(jugador: Entidad, modo: Modo, item: Item | undefined, tile: Tile): string {
	if (modo.tipo === 'arrojar') return `Throwing: ${ item?.nombreComp.nombre ?? '' }`;
	const arma = armaADistancia(jugador);
	const municion = municionPara(jugador, tile.actorVisible);
	const cuantas = municion ? contar(municion) : 'no ammo';
	return `Shooting: ${ arma?.nombreComp.nombre ?? '' } (${ cuantas })`;
}

/** `1 arrow`, `9 arrows`. */
function contar(item: Item): string {
	return item.cantidad === 1 ? `1 ${ item.nombreComp.nombre }` : item.nombreConCantidad();
}

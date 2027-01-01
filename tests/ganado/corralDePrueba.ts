import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { vincular } from '../../src/entidades/seguidores';
import { revisarGanado } from '../../src/mapa/corrales';
import { usarMediaDePrueba } from '../../src/mapa/invierno';
import Mapa from '../../src/mapa/Mapa';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { obtenerLocal } from '../../src/mapa/Posicion';
import type Tile from '../../src/mapa/Tile';
import type { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { actualizarVision, calcularFOV } from '../../src/utils/FOV/FOV';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';

/** Un campo de tierra en la superficie del chunk del inicio, para los tests del ganado (spec `specs/archivo/68-domar-y-criar.md`). */

export const HORA = 3_600_000;
export const DIA = 24 * HORA;
/** Cuándo cae el primer día de cada estación, en ms desde el principio de la partida (mediodía del 15 de la primavera), con unos días de margen. */
export const VERANO = 20 * DIA;
export const INVIERNO = 78 * DIA;

export function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 0 }));
}

export function poner(x: number, y: number, terreno: string, feature: IdEntidad | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno as IdEntidad);
	elTile.feature = feature ? EntidadFactory.obtenerDefinicion(feature) : null;
	return elTile;
}

/** El campo de 25 × 25, vacío, con el jugador en (12, 12) sin nada encima. */
export function campo(semilla = 'ganado'): Actor {
	RNG.setSemilla(semilla);
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	usarTiempo('despejado');
	// Sin nieve: el pasto se acaba porque es invierno.
	usarMediaDePrueba(15);
	for (let x = 0; x <= 24; x++) {
		for (let y = 0; y <= 24; y++) {
			tile(x, y).actor = null;
			poner(x, y, 'dirt_floor');
			[...tile(x, y).items].forEach((item) => tile(x, y).quitarItem(item));
		}
	}
	EventManager.reiniciar();
	const jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	conociendoTodasLasRecetas(jugador);
	tile(12, 12).actor = jugador;
	EventManager.agregar(jugador);
	calcularFOV(jugador);
	return jugador;
}

/** Para el `afterEach`: el tiempo y la temperatura vuelven a ser los del lugar. */
export function soltarElTiempo(): void {
	usarTiempo(null);
	usarMediaDePrueba(null);
}

/** Un corral de `ancho` × `alto` tiles de pasto desde (x, y), con la tranquera en el medio del lado este. Devuelve el tile de la tranquera. */
export function corral(x: number, y: number, ancho: number, alto: number, piso = 'grass_floor'): Tile {
	for (let i = x - 1; i <= x + ancho; i++) {
		for (let j = y - 1; j <= y + alto; j++) {
			poner(i, j, i >= x && i < x + ancho && j >= y && j < y + alto ? piso : 'fence');
		}
	}
	return poner(x + ancho, y + Math.floor(alto / 2), 'closed_fence_gate');
}

export function animalEn(id: string, x: number, y: number): Actor {
	const actor = EntidadFactory.crearEntidad(id as IdEntidad);
	tile(x, y).actor = actor;
	EventManager.agregar(actor);
	actualizarVision(actor);
	return actor;
}

export function mansoEn(jefe: Actor, id: string, x: number, y: number): Actor {
	const actor = animalEn(id, x, y);
	vincular(actor, jefe);
	return actor;
}

export function dejar(x: number, y: number, id: string, cantidad = 1): void {
	tile(x, y).agregarItem(EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

export function darle(actor: Actor, id: string, cantidad = 1): void {
	agregarAlInventario(actor, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

export function cuantos(dueño: { items: readonly { id: string, cantidad: number }[] }, id: string): number {
	return dueño.items.filter((item) => item.id === id).reduce((total, { cantidad }) => total + cantidad, 0);
}

/** Pasan esos días con el jugador ahí: el ganado se revisa cada hora. */
export function quedarse(animales: readonly Actor[], dias: number, cadaDia: (dia: number) => void = () => undefined): void {
	for (let dia = 1; dia <= dias; dia++) {
		for (let hora = 0; hora < 24; hora++) {
			Tiempo.avanzar(HORA);
			revisarGanado(animales);
		}
		cadaDia(dia);
	}
}

/** Pasan esos días con el jugador lejos: se revisa todo junto, al volver. */
export function ausentarse(animales: readonly Actor[], dias: number): void {
	Tiempo.avanzar(dias * DIA);
	revisarGanado(animales, { ausente: true });
}

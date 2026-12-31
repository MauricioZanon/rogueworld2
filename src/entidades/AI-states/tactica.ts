import { Direcciones, ESTE, NORESTE, NOROESTE, NORTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionGlobal, distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import { puedeVer } from '../../utils/FOV/FOV';
import { aStar } from '../../utils/path-finding/AStar';
import { atravesarPara } from '../acciones/atravesar';
import type Entidad from '../Entidad';
import { Facciones } from '../Facciones';
import { estaAgitado } from '../stamina';
import { esPeligroso } from '../transitabilidad';
import { jefeDe } from '../registroDeSeguidores';
import { peleaConAlguien, tilesEnLaMira } from './grupo';

/**
 * Pelear en grupo (spec `specs/archivo/51-ia-tactica.md`, puntos 1 y 6): de qué lado del enemigo se pone cada uno y cuándo retrocede a
 * recuperar el aliento. No hay un jefe: cada actor decide con lo que ve. Sin azar ni dependencias de `Acciones`: las acciones las hace
 * `perseguir` (`MeleeCombatAI`).
 */

/**
 * Alcanza para rodear obstáculos dentro del rango de visión. Si el camino es más largo, el NPC no lo encuentra:
 * espera mientras vea al enemigo, o lo da por perdido.
 */
export const MAX_NODOS_PERSECUCION = 500;
/** A cuántos tiles del enemigo se queda quien retrocede a recuperar el aliento: más cerca, se sigue alejando. */
export const DISTANCIA_DE_RESPIRO = 3;

const DIRECCIONES = [NOROESTE, NORTE, NORESTE, OESTE, ESTE, SUDOESTE, SUR, SUDESTE];

/**
 * Los aliados en combate que el actor ve (IAR-3): sin ninguno, pelea como si estuviera solo. El jugador no tiene estado de combate: para los que
 * lo siguen, cuenta si tiene a un enemigo al lado, así lo rodean en lugar de esperar detrás de él.
 */
export function aliadosEnCombate(actor: Entidad): Entidad[] {
	return EventManager.obtenerCola().filter((otro) => (
		otro !== actor && otro.posicion && enCombate(actor, otro) && Facciones.entre(actor, otro) === 'aliado' && puedeVer(actor, otro)
	));
}

function enCombate(actor: Entidad, otro: Entidad): boolean {
	return otro.aiComp?.estadoActual === 'combat' || (otro === jefeDe(actor) && peleaConAlguien(otro));
}

export type OpcionesDeRodear = {
	/** Los aliados que cuenta (por defecto, los que están en combate y el actor ve). */
	aliados?: readonly Entidad[],
	/** Un tile que da por ocupado: para saber si alguien ahí le cortaría el camino. */
	tapado?: Tile,
};

/**
 * El tile desde donde le conviene atacar al enemigo (IAR-1): de los libres a su lado que puede pisar, el que tiene menos aliados del
 * actor al lado y, a igualdad, el más cercano por el A* (a igual largo, el primero en el orden de `Direcciones.TODAS`). `null` si no llega
 * a ninguno en `MAX_NODOS_PERSECUCION`. El camino rodea a los demás actores.
 */
export function tileParaRodear(actor: Entidad, enemigo: Entidad, opciones: OpcionesDeRodear = {}): Tile | null {
	return rodear(actor, enemigo, opciones)?.tile ?? null;
}

/** El primer paso hacia `tileParaRodear`, o `null` si no hay. */
export function pasoParaRodear(actor: Entidad, enemigo: Entidad, opciones: OpcionesDeRodear = {}): Tile | null {
	return rodear(actor, enemigo, opciones)?.paso ?? null;
}

function rodear(actor: Entidad, enemigo: Entidad, { aliados = aliadosEnCombate(actor), tapado }: OpcionesDeRodear): { tile: Tile, paso: Tile } | null {
	const candidatos = Direcciones.TODAS
		.map((direccion) => Mapa.obtenerTile(enemigo.posicion, direccion))
		.filter((tile) => tile !== tapado && tile.estaLibre(actor) && !esPeligroso(actor, tile))
		.map((tile) => ({ tile, ocupacion: aliados.filter((aliado) => distanciaEntre(aliado.posicion, tile.posicion) <= 1).length }));
	const ocupaciones = [...new Set(candidatos.map(({ ocupacion }) => ocupacion))].sort((a, b) => a - b);
	for (const menor of ocupaciones) {
		let mejor: { tile: Tile, camino: PosicionGlobal[] } | null = null;
		for (const { tile } of candidatos.filter(({ ocupacion }) => ocupacion === menor)) {
			const camino = caminoLibre(actor, tile, tapado);
			if (camino && (!mejor || camino.length < mejor.camino.length)) mejor = { tile, camino };
		}
		if (mejor) return { tile: mejor.tile, paso: Mapa.obtenerTile(obtenerLocal(mejor.camino[0])) };
	}
	return null;
}

/** El camino del actor al tile sin pasar por encima de nadie (ni por el tile tapado) ni por lo que quema, o `null`. */
function caminoLibre(actor: Entidad, destino: Tile, tapado?: Tile): PosicionGlobal[] | null {
	const buscar = (evitar?: ReadonlySet<Tile>): PosicionGlobal[] | null => aStar(obtenerGlobal(actor.posicion), obtenerGlobal(destino.posicion), {
		maxNodos: MAX_NODOS_PERSECUCION,
		atravesar: atravesarPara(actor),
		puedePasar: (tile) => !tile.actor && tile !== tapado && !esPeligroso(actor, tile) && !evitar?.has(tile),
		actor,
	});
	// El paso de un arquero de su grupo, solo si no hay otro camino (SEO-8 de `specs/archivo/66-seguidores.md`).
	const mira = tilesEnLaMira(actor);
	return (mira.size > 0 && buscar(mira)) || buscar();
}

/** El primer paso del camino al tile que rodea a los demás actores, o `null` si no hay. */
export function pasoLibreHacia(actor: Entidad, destino: Tile): Tile | null {
	const camino = caminoLibre(actor, destino);
	return camino ? Mapa.obtenerTile(obtenerLocal(camino[0])) : null;
}

/**
 * Si el actor parado en el tile dejaría sin camino hasta el enemigo a alguno de sus aliados que hoy llega (IAR-2): el que no puede llegar
 * espera donde no estorba.
 */
export function tapaAUnAliado(actor: Entidad, tile: Tile, enemigo: Entidad, aliados: readonly Entidad[]): boolean {
	return aliados.some((aliado) => (
		distanciaEntre(aliado.posicion, enemigo.posicion) > 1
		&& !!tileParaRodear(aliado, enemigo) && !tileParaRodear(aliado, enemigo, { tapado: tile })
	));
}

/**
 * Si al actor le conviene dejar el lugar y recuperar el aliento (IAT-1): está agitado, no está al lado del enemigo y un aliado en combate
 * sí lo está. Así se turnan.
 */
export function leConvieneRetroceder(actor: Entidad, enemigo: Entidad, aliados: readonly Entidad[] = aliadosEnCombate(actor)): boolean {
	return estaAgitado(actor)
		&& distanciaEntre(actor.posicion, enemigo.posicion) > 1
		&& aliados.some((aliado) => distanciaEntre(aliado.posicion, enemigo.posicion) === 1);
}

/**
 * El tile libre de al lado que más aleja al actor de esos enemigos (del más cercano), si alguno lo aleja más de lo que está; si no, `null`. A
 * igual distancia, el primero en el orden de las direcciones. No entra en lo que quema.
 */
export function pasoParaAlejarse(actor: Entidad, enemigos: readonly Entidad[]): Tile | null {
	const alMasCercano = (tile: Tile): number => Math.min(...enemigos.map((enemigo) => distanciaEntre(tile.posicion, enemigo.posicion)));
	let mejor: Tile | null = null;
	let mejorDistancia = alMasCercano(Mapa.obtenerTile(actor.posicion));
	for (const direccion of DIRECCIONES) {
		const tile = Mapa.obtenerTile(actor.posicion, direccion);
		if (!tile.estaLibre(actor) || esPeligroso(actor, tile)) continue;
		const distancia = alMasCercano(tile);
		if (distancia > mejorDistancia) {
			mejor = tile;
			mejorDistancia = distancia;
		}
	}
	return mejor;
}

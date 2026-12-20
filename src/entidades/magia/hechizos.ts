import { DatosHechizo } from '../../datos/esquemas/hechizos';
import Mapa from '../../mapa/Mapa';
import { distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { veElTile } from '../../utils/FOV/FOV';
import { esOpaco, hayLineaDeVision, linea } from '../../utils/FOV/lineaDeVision';
import { estaIluminado } from '../../utils/FOV/luz';
import { actorQueVe } from '../AI-states/emboscada';
import { motivoParaNoAtacar } from '../acciones/motivoParaNoAtacar';
import { RegistroDeEfectos } from '../efectos/RegistroDeEfectos';
import type Entidad from '../Entidad';
import { Fuego, seMojaElFuego } from '../fuego/Fuego';
import type Item from '../Item';
import { DEMASIADO_OSCURO, NO_SABE_LEER, sabeLeer } from '../lectura';
import { nivelDeExperiencia } from '../skills/niveles';
import { Stats } from '../stats/stats';
import { conoceHechizo } from './conocimiento';
import { Mana } from './mana';
import { RegistroDeHechizos } from './RegistroDeHechizos';

/**
 * Los hechizos (spec `specs/archivo/34-mana-y-hechizos.md`, punto 3): la chance de lanzarlos, por qué no se puede y qué alcanza cada uno. La
 * acción (`acciones/Lanzar.ts`) y la interfaz lo usan; sin dependencias de `Acciones`.
 */

export const CHANCE_MINIMA_DE_LANZAR = 5;
export const CHANCE_MAXIMA_DE_LANZAR = 95;
export const NO_CONOCE_EL_HECHIZO = 'You don\'t know that spell.';
export const ELEGIR_UN_OBJETIVO = 'Choose a target.';
/** Cuánto sube el daño y la curación de un hechizo cada nivel de su escuela (spec `specs/archivo/35-aprender-hechizos.md`, CONH-7). */
export const POTENCIA_POR_NIVEL = 0.1;

/**
 * De dónde sale el hechizo que se lanza: su id y el pergamino que se lee. Sin pergamino, se lanza de memoria: el actor tiene
 * que conocerlo (spec `specs/archivo/35-aprender-hechizos.md`, CONH-5).
 */
export type ComoLanzar = { hechizo: string, pergamino?: Item };

/**
 * El actor como lo ven las cuentas de un lanzamiento del hechizo (HEZD-1): una vista de lectura en la que la escuela del
 * hechizo es la única que da su bonificación (ver `aplicaAhora`). No cambia al actor (como `vistaDelAtaque`).
 */
export function vistaDelLanzamiento(actor: Entidad, hechizo: DatosHechizo): Entidad {
	const vista: Entidad = Object.create(actor);
	vista.lanzando = hechizo.escuela;
	return vista;
}

/** La chance de que el hechizo salga bien, en % (HEZ-1): `lanzarHechizos` con su escuela, menos su dificultad, entre 5 y 95. */
export function chanceDeLanzar(actor: Entidad, hechizo: DatosHechizo): number {
	const chance = Stats.valor(vistaDelLanzamiento(actor, hechizo), 'lanzarHechizos') - hechizo.dificultad;
	return Math.min(CHANCE_MAXIMA_DE_LANZAR, Math.max(CHANCE_MINIMA_DE_LANZAR, chance));
}

/**
 * Lo que multiplica el daño y la curación del hechizo cuando lo lanza el actor (CONH-7 de `specs/archivo/35-aprender-hechizos.md`):
 * `1 + POTENCIA_POR_NIVEL × nivel` de su escuela.
 */
export function potenciaDe(actor: Entidad, hechizo: DatosHechizo): number {
	return 1 + (POTENCIA_POR_NIVEL * nivelDeExperiencia(actor.skills?.[hechizo.escuela] ?? 0));
}

/** Si lastima a quien alcanza: hace daño o aplica un efecto perjudicial (HEZ-1). */
export function esDañino(hechizo: DatosHechizo): boolean {
	return !!hechizo.hace.daño || (hechizo.hace.aplica ?? []).some((id) => RegistroDeEfectos.obtener(id).perjudicial);
}

/** Lo que alcanza un hechizo: los tiles y los actores que hay en ellos, en orden. */
export type Alcanzados = { tiles: Tile[], actores: Entidad[] };

/**
 * Por qué el actor no puede lanzar el hechizo (HEZ-2), en una frase para el jugador, o `undefined` si puede: de memoria, tiene
 * que conocerlo (CONH-5 de `specs/archivo/35-aprender-hechizos.md`); de un pergamino, llevarlo, saber leer y tener luz. En los dos casos,
 * el maná que cuesta. Con un tile, además, que sirva de objetivo (HEZ-3).
 */
export function motivoParaLanzar(actor: Entidad, como: ComoLanzar, tile?: Tile): string | undefined {
	const hechizo = RegistroDeHechizos.obtener(como.hechizo);
	const { pergamino } = como;
	if (pergamino) {
		if (pergamino.pergaminoComp?.hechizo !== hechizo.id) return NO_CONOCE_EL_HECHIZO;
		if (!actor.inventarioComp?.items.includes(pergamino)) return 'You aren\'t carrying it.';
		if (!sabeLeer(actor)) return NO_SABE_LEER;
		if (!actor.posicion || !estaIluminado(Mapa.obtenerTile(actor.posicion))) return DEMASIADO_OSCURO;
	} else if (!conoceHechizo(actor, hechizo.id)) {
		return NO_CONOCE_EL_HECHIZO;
	}
	const mana = Mana.actual(actor);
	if (mana < hechizo.costo) return `Not enough mana: ${ Math.floor(mana) }/${ hechizo.costo }.`;
	return tile ? motivoDelObjetivo(actor, hechizo, tile) : undefined;
}

/** Por qué el tile no sirve de objetivo del hechizo (HEZ-3), o `undefined`. Un hechizo propio no mira el tile. */
export function motivoDelObjetivo(actor: Entidad, hechizo: DatosHechizo, tile: Tile): string | undefined {
	if (hechizo.objetivo === 'propio') return undefined;
	if (!veElTile(actor, tile)) return 'You can\'t see there.';
	if (hechizo.objetivo === 'direccion' && tile === Mapa.obtenerTile(actor.posicion)) return 'Choose a direction.';
	const alcance = hechizo.alcance ?? 0;
	if (distanciaEntre(actor.posicion, tile.posicion) > alcance) return `It's out of range (${ alcance } ${ alcance === 1 ? 'tile' : 'tiles' }).`;
	if (hechizo.objetivo === 'actor') {
		const otro = actorQueVe(actor, tile);
		if (!otro) return 'There\'s nobody there.';
		return esDañino(hechizo) ? motivoParaNoAtacar(actor, otro) : undefined;
	}
	if (hechizo.objetivo === 'tile') return motivoDelTile(hechizo, tile);
	return undefined;
}

/** Un hechizo de un tile que solo transforma o solo prende fuego: el tile tiene que ser de los que cambia o poder arder. */
function motivoDelTile(hechizo: DatosHechizo, tile: Tile): string | undefined {
	const { transforma, incendia, ...resto } = hechizo.hace;
	const haceAlgoMas = Object.keys(resto).length > 0;
	if (transforma && !incendia && !haceAlgoMas && !transforma.some(({ de }) => de === tile.terreno.id)) {
		return `The spell can't shape the ${ tile.terreno.nombreComp?.nombre ?? tile.terreno.id }.`;
	}
	if (incendia && !transforma && !haceAlgoMas) {
		if (!Fuego.puedeArder(tile)) return 'That won\'t burn.';
		if (seMojaElFuego(tile)) return 'It\'s too wet to start a fire.';
	}
	return undefined;
}

/**
 * Lo que alcanzaría el hechizo apuntado a ese tile (HEZ-4): `propio`, el actor y su tile; `actor` y `tile`, el tile y quien esté
 * en él; `area`, los tiles a distancia euclídea `radio + 0.5` o menos del centro con línea de visión desde él, y quienes estén
 * en ellos menos el que lanza; `direccion`, los tiles de la línea desde el actor que pasa por el tile, hasta el alcance y sin
 * pasar el primero opaco (que cuenta), y quienes estén en ellos. No mira si el tile sirve de objetivo.
 */
export function alcanzados(actor: Entidad, hechizo: DatosHechizo, tile?: Tile): Alcanzados {
	const propio = Mapa.obtenerTile(actor.posicion);
	if (hechizo.objetivo === 'propio' || !tile) return { tiles: [propio], actores: hechizo.objetivo === 'propio' ? [actor] : [] };
	let tiles: Tile[];
	if (hechizo.objetivo === 'area') {
		tiles = tilesDelArea(tile, hechizo.radio ?? 0);
	} else if (hechizo.objetivo === 'direccion') {
		tiles = tilesDeLaLinea(propio, tile, hechizo.alcance ?? 0);
	} else {
		tiles = [tile];
	}
	const sinElQueLanza = hechizo.objetivo === 'area' || hechizo.objetivo === 'direccion';
	const actores = tiles.map((alcanzado) => alcanzado.actor).filter((otro): otro is Entidad => !!otro && !(sinElQueLanza && otro === actor));
	return { tiles, actores };
}

function tilesDelArea(centro: Tile, radio: number): Tile[] {
	const { x, y, z } = obtenerGlobal(centro.posicion);
	const tiles: Tile[] = [];
	for (let dy = -radio; dy <= radio; dy++) {
		for (let dx = -radio; dx <= radio; dx++) {
			if (Math.sqrt((dx * dx) + (dy * dy)) > radio + 0.5) continue;
			const tile = Mapa.obtenerTile(obtenerLocal({ x: x + dx, y: y + dy, z }));
			if (tile === centro || hayLineaDeVision(centro.posicion, tile.posicion)) tiles.push(tile);
		}
	}
	return tiles;
}

/** La línea desde el tile del que lanza, hacia el apuntado, alargada hasta el alcance; se corta en el primer tile opaco (incluido). */
function tilesDeLaLinea(desde: Tile, hacia: Tile, alcance: number): Tile[] {
	const origen = obtenerGlobal(desde.posicion);
	const apuntado = obtenerGlobal(hacia.posicion);
	const dx = apuntado.x - origen.x;
	const dy = apuntado.y - origen.y;
	const pasos = Math.max(Math.abs(dx), Math.abs(dy));
	if (pasos === 0) return [];
	const destino = { x: origen.x + Math.round(dx * alcance / pasos), y: origen.y + Math.round(dy * alcance / pasos), z: origen.z };
	const tiles: Tile[] = [];
	for (const tile of linea(origen, destino)) {
		tiles.push(tile);
		if (esOpaco(tile)) break;
	}
	return tiles;
}

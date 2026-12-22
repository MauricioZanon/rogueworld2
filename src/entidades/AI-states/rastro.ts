import { Direcciones } from '../../mapa/Direcciones';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, obtenerGlobal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { EventManager } from '../../utils/event-manager/eventManager';
import { atravesarPara } from '../acciones/atravesar';
import type Entidad from '../Entidad';
import { esPeligroso, puedePisar } from '../transitabilidad';

/**
 * El rastro del jugador (spec `specs/archivo/51-ia-tactica.md`, punto 3): por dónde pasó y cuándo. Los que rastrean (`aiComp.rastrea`) lo siguen
 * al perderlo de vista (`BuscandoAI`). Es corto y local: no se guarda, y se vacía al cambiar de nivel y con cada partida
 * (`reiniciarEstadoDePartida`). Sin azar ni dependencias de `Acciones`.
 */

/** Cuántos turnos dura el rastro de un paso. */
export const TURNOS_DE_RASTRO = 100;
/** Lo que dura un turno, en milisegundos de juego. */
const MS_POR_TURNO = 1000;

/** El turno (`EventManager.obtenerTurnoActual`, en milisegundos) en que el jugador pisó cada tile por última vez, del más viejo al más nuevo. */
const pisadas = new Map<string, number>();
/** El nivel de esas pisadas. */
let nivel: number | null = null;

export namespace Rastro {

	/** El jugador pisó esa posición en ese turno (lo llama `Avanzar`). El agua no guarda rastro. En otro nivel, empieza de nuevo. */
	export function dejarRastro(posicion: PosicionLocal, turno: number): void {
		if (posicion.cz !== nivel) {
			pisadas.clear();
			nivel = posicion.cz;
		}
		for (const [clave, cuando] of pisadas) {
			if (!esViejo(cuando, turno)) break;
			pisadas.delete(clave);
		}
		const clave = claveDe(posicion);
		// Primero afuera, para que quede al final: el `Map` está en orden.
		pisadas.delete(clave);
		if (!Mapa.obtenerTile(posicion).terreno?.flags.has('AGUA')) pisadas.set(clave, turno);
	}

	/** El turno en que el jugador pisó esa posición, si el rastro no tiene más de `TURNOS_DE_RASTRO`; si no, `undefined`. */
	export function rastroEn(posicion: PosicionLocal): number | undefined {
		const cuando = pisadas.get(claveDe(posicion));
		return cuando === undefined || esViejo(cuando, EventManager.obtenerTurnoActual()) ? undefined : cuando;
	}

	/** Cuántos tiles tienen rastro. */
	export function cuantos(): number {
		return pisadas.size;
	}

	export function reiniciar(): void {
		pisadas.clear();
		nivel = null;
	}

	/**
	 * El tile de al lado por donde sigue el rastro (IAS-2): el de la pisada más reciente, más nueva que la de donde está el actor, entre los que
	 * puede pisar o atravesar sin quemarse. `null` si ahí se pierde. Puede haber alguien en él.
	 */
	export function siguientePisada(actor: Entidad): Tile | null {
		const atravesar = atravesarPara(actor);
		let masNueva = rastroEn(actor.posicion) ?? -Infinity;
		let siguiente: Tile | null = null;
		for (const direccion of Direcciones.TODAS) {
			const tile = Mapa.obtenerTile(actor.posicion, direccion);
			const cuando = rastroEn(tile.posicion);
			if (cuando === undefined || cuando <= masNueva || esPeligroso(actor, tile)) continue;
			if (!puedePisar(actor, tile.terrenoEfectivo) && atravesar(tile, obtenerGlobal(actor.posicion)) === null) continue;
			masNueva = cuando;
			siguiente = tile;
		}
		return siguiente;
	}

}

function esViejo(cuando: number, turno: number): boolean {
	return turno - cuando > TURNOS_DE_RASTRO * MS_POR_TURNO;
}

function claveDe(posicion: PosicionLocal): string {
	const { x, y, z } = obtenerGlobal(posicion);
	return `${ x },${ y },${ z }`;
}

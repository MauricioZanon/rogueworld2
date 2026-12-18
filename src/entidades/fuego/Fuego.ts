import Mapa from '../../mapa/Mapa';
import { tipoDeTiempoEn } from '../../mapa/meteorologia/meteorologia';
import { obtenerGlobal, PosicionGlobal, obtenerLocal } from '../../mapa/Posicion';
import { RegistroDeFuegos } from '../../mapa/registroDeFuegos';
import Tile from '../../mapa/Tile';
import { Eventos } from '../../utils/eventos/Eventos';
import { refrescarVisionDelJugador } from '../../utils/FOV/FOV';
import RNG from '../../utils/RNG/RNG';
import Definiciones from '../Definiciones';
import { Efectos } from '../efectos/Efectos';
import Entidad from '../Entidad';

/**
 * Bajo la lluvia (un tiempo que `apagaElFuego`), un fuego se gasta este tanto de pulsos por pulso y no se propaga (TIEE-2 de
 * `specs/archivo/31-clima-y-temperatura.md`).
 */
export const RAPIDEZ_DEL_FUEGO_BAJO_LA_LLUVIA = 4;

/** Si el tiempo que hace en el tile apaga el fuego (la lluvia, la nieve): ahí no se propaga ni se puede prender. */
export function seMojaElFuego(tile: Tile): boolean {
	return tipoDeTiempoEn(tile.posicion)?.apagaElFuego ?? false;
}

/** Cada cuánto actúan los fuegos (en milisegundos de juego): queman, se propagan y se gastan (FUE-1). */
export const PULSO_DEL_FUEGO = 1000;
/** El efecto que sufre quien está en un tile que quema. */
export const EFECTO_DE_QUEMADURA = 'burning';
/** La feature del fuego que se propaga. */
const FEATURE_DEL_FUEGO = 'fire';

/** Lo que se guarda de los fuegos (FUE-5). */
export type FuegosGuardados = {
	acumulado: number;
	fuegos: { posicion: PosicionGlobal; restante: number }[];
};

/**
 * El fuego que se propaga (spec `specs/archivo/16-luz-y-fuego.md`, parte 4): la feature `fire` en un tile cuyo terreno es
 * `inflamable`. Arde la `duracion` del terreno, en cada pulso puede prender los tiles adyacentes (con la `propagacion`
 * de cada uno) y quema a quien está encima; al terminarse, el terreno pasa a ser el de `alQuemarse`. Solo avanzan los
 * fuegos de los chunks activos. El estado está en `RegistroDeFuegos`.
 */
export namespace Fuego {

	/** Si el tile se puede prender: no tiene feature y su terreno es inflamable. */
	export function puedeArder(tile: Tile): boolean {
		return !tile.feature && !!tile.terreno?.inflamable;
	}

	/** Si en el tile arde un fuego de los que se propagan. */
	export function estaArdiendo(tile: Tile): boolean {
		return RegistroDeFuegos.obtener().has(tile);
	}

	/**
	 * Prende el tile (si puede arder), quema al actor que está encima y emite `fuegoPrendido`. Devuelve si lo prendió.
	 */
	export function prender(tile: Tile): boolean {
		if (!puedeArder(tile)) return false;
		RegistroDeFuegos.obtener().set(tile, { restante: tile.terreno.inflamable.duracion * 1000 });
		tile.feature = Definiciones.obtener(FEATURE_DEL_FUEGO);
		if (tile.actor) quemar(tile.actor);
		Eventos.emitir('fuegoPrendido', { tile });
		return true;
	}

	/**
	 * Apaga el fuego del tile: quita la feature, cambia el terreno por el de `alQuemarse` (si tiene) y emite
	 * `fuegoApagado`. Devuelve si había uno.
	 */
	export function apagar(tile: Tile): boolean {
		if (!RegistroDeFuegos.obtener().delete(tile)) return false;
		if (tile.feature?.id === FEATURE_DEL_FUEGO) tile.feature = null;
		const quemado = tile.terreno?.inflamable?.alQuemarse;
		if (quemado) {
			// La referencia se validó al cargar los datos: es un terreno existente.
			tile.terreno = Definiciones.obtener(quemado);
			// Una pared de madera que se quema deja de tapar la vista.
			refrescarVisionDelJugador(tile);
		}
		Eventos.emitir('fuegoApagado', { tile });
		return true;
	}

	/** Le aplica (o le renueva) la quemadura al actor, si está vivo. */
	export function quemar(actor: Entidad): void {
		if (actor.aiComp && !actor.aiComp.estaActivo) return;
		Efectos.aplicar(actor, EFECTO_DE_QUEMADURA);
	}

	/** Lo quema si está en un tile que quema (el fuego, una fogata). */
	export function quemarSiHaceFalta(actor: Entidad): void {
		if (actor.posicion && Mapa.obtenerTile(actor.posicion).quema()) quemar(actor);
	}

	/**
	 * Hace pasar `milisegundos` de juego para los fuegos: un pulso por cada `PULSO_DEL_FUEGO` completo. En cada pulso,
	 * cada fuego de un tile activo (en el orden en que se prendieron; no los que se prenden en ese pulso) quema a quien
	 * está encima, intenta prender a sus vecinos y se gasta. Sin fuegos, no consume números aleatorios.
	 */
	export function avanzar(milisegundos: number, estaActivo: (tile: Tile) => boolean): void {
		const fuegos = RegistroDeFuegos.obtener();
		if (!fuegos.size) {
			RegistroDeFuegos.fijarAcumulado(0);
			return;
		}
		let acumulado = RegistroDeFuegos.obtenerAcumulado() + milisegundos;
		while (acumulado >= PULSO_DEL_FUEGO && fuegos.size) {
			acumulado -= PULSO_DEL_FUEGO;
			pulsar(estaActivo);
		}
		RegistroDeFuegos.fijarAcumulado(fuegos.size ? acumulado : 0);
	}

	/** Los fuegos y el tiempo desde el último pulso, para guardarlos. */
	export function capturar(): FuegosGuardados {
		return {
			acumulado: RegistroDeFuegos.obtenerAcumulado(),
			fuegos: [...RegistroDeFuegos.obtener()].map(([tile, { restante }]) => ({ posicion: obtenerGlobal(tile.posicion), restante })),
		};
	}

	/** Registra los fuegos guardados, en su orden. Las features ya las puso el mapa (son diferencias del chunk). */
	export function restaurar(datos: FuegosGuardados): void {
		RegistroDeFuegos.reiniciar();
		for (const { posicion, restante } of datos.fuegos) {
			RegistroDeFuegos.obtener().set(Mapa.obtenerTile(obtenerLocal(posicion)), { restante });
		}
		RegistroDeFuegos.fijarAcumulado(datos.acumulado);
	}

	export function reiniciar(): void {
		RegistroDeFuegos.reiniciar();
	}

}

function pulsar(estaActivo: (tile: Tile) => boolean): void {
	const fuegos = RegistroDeFuegos.obtener();
	for (const [tile, fuego] of [...fuegos]) {
		if (!fuegos.has(tile) || !estaActivo(tile)) continue;
		if (tile.actor) Fuego.quemar(tile.actor);
		const mojado = seMojaElFuego(tile);
		if (!mojado) {
			for (const vecino of Mapa.obtenerTilesAdyacentes(tile.posicion)) {
				if (Fuego.puedeArder(vecino) && RNG.getRandom() < vecino.terreno.inflamable.propagacion) {
					Fuego.prender(vecino);
				}
			}
		}
		fuego.restante -= PULSO_DEL_FUEGO * (mojado ? RAPIDEZ_DEL_FUEGO_BAJO_LA_LLUVIA : 1);
		if (fuego.restante <= 0) Fuego.apagar(tile);
	}
}

import Definiciones from '../entidades/Definiciones';
import type Entidad from '../entidades/Entidad';
import { diaDeJuego, estacionEn } from '../utils/tiempo/calendario';
import { Tiempo } from '../utils/tiempo/Tiempo';
import { biomaDelTile } from './biomas/biomas';
import { RegistroDeBiomas } from './biomas/RegistroDeBiomas';
import { temperaturaMediaDelDia } from './meteorologia/meteorologia';
import { PosicionLocal } from './Posicion';

/**
 * El invierno en el terreno (spec `specs/archivo/53-renovacion-del-mundo.md`, punto 4), sin estado: con la temperatura media del día de
 * un lugar de la superficie bajo `UMBRAL_DE_NIEVE`, un terreno con `enInvierno` (el pasto) se ve y se comporta como ese otro (la
 * nieve); bajo `UMBRAL_DE_HIELO`, uno con `alHelarse` (el agua), como ese (el hielo). El agua de un bioma con `tiempo.seHiela` (el lago)
 * es hielo todas esas estaciones, sin mirar la temperatura (HIE-1 de `specs/archivo/67-pesca-y-botes.md`). El terreno de verdad, el que se guarda y el que
 * usan construir y cavar, no cambia: lo que cambia es el **terreno efectivo**, que leen el movimiento, la transitabilidad, el A*, el
 * dibujo, la descripción, la recolección y beber (`Tile.terrenoEfectivo`, que lo guarda por día).
 */

/** Con la media del día por debajo de esto (°C), lo que tiene `enInvierno` queda nevado (RNI-2). */
export const UMBRAL_DE_NIEVE = 0;
/** Con la media del día por debajo de esto (°C), lo que tiene `alHelarse` se hiela (RNI-2). */
export const UMBRAL_DE_HIELO = -5;

/** La media del día de los tests (`usarMediaDePrueba`): la del lugar y el momento, en lugar de la del bioma. */
export type MediaDePrueba = (posicion: PosicionLocal, transcurrido: number) => number;

let mediaDePrueba: MediaDePrueba | null = null;
/** Cambia cuando cambia la media de los tests: los tiles vuelven a calcular su terreno efectivo. */
let version = 0;

/** Para los tests: la media del día que se usa (una función o un número fijo), o la del bioma con `null`. */
export function usarMediaDePrueba(media: MediaDePrueba | number | null): void {
	mediaDePrueba = typeof media === 'number' ? () => media : media;
	version++;
}

/** La temperatura media del día con que se decide el invierno en el lugar: la del bioma (`temperaturaMediaDelDia`) o la de los tests. */
export function mediaDelDia(posicion: PosicionLocal, transcurrido = Tiempo.obtenerTranscurrido()): number {
	return mediaDePrueba ? mediaDePrueba(posicion, transcurrido) : temperaturaMediaDelDia(posicion, transcurrido);
}

/**
 * Si el agua que se hiela (`alHelarse`) es hielo en ese lugar de la superficie (RNI-2, HIE-1): por la estación, en el bioma de ese tile, o por
 * la media del día. La media de los tests manda sobre la estación.
 */
export function elAguaSeHielaEn(posicion: PosicionLocal, transcurrido = Tiempo.obtenerTranscurrido()): boolean {
	if (posicion.cz !== 0) return false;
	return (!mediaDePrueba && seHielaPorLaEstacion(posicion, transcurrido)) || mediaDelDia(posicion, transcurrido) < UMBRAL_DE_HIELO;
}

function seHielaPorLaEstacion(posicion: PosicionLocal, transcurrido: number): boolean {
	const estacion = estacionEn(transcurrido);
	// El bioma del tile se calcula solo en las estaciones en que alguno se hiela.
	if (!RegistroDeBiomas.todos().some(({ tiempo }) => tiempo?.seHiela?.includes(estacion))) return false;
	return !!biomaDelTile(posicion).tiempo?.seHiela?.includes(estacion);
}

/** Si el invierno puede cambiar el terreno: tiene `enInvierno` o `alHelarse`. */
export function cambiaEnInvierno(terreno: Entidad | null | undefined): boolean {
	return !!(terreno?.enInvierno || terreno?.alHelarse);
}

/**
 * El terreno efectivo (RNI-2): en la superficie, con `alHelarse` y el agua helada (`elAguaSeHielaEn`), ese; con la media del día bajo
 * `UMBRAL_DE_NIEVE` y `enInvierno`, ese; si no, el terreno. Bajo tierra, siempre el terreno.
 */
export function terrenoEfectivoEn(terreno: Entidad, posicion: PosicionLocal, transcurrido = Tiempo.obtenerTranscurrido()): Entidad {
	if (!cambiaEnInvierno(terreno) || posicion.cz !== 0) return terreno;
	if (terreno.alHelarse && elAguaSeHielaEn(posicion, transcurrido)) return Definiciones.obtener(terreno.alHelarse);
	if (terreno.enInvierno && mediaDelDia(posicion, transcurrido) < UMBRAL_DE_NIEVE) return Definiciones.obtener(terreno.enInvierno);
	return terreno;
}

/**
 * Lo que identifica el momento para el terreno efectivo: el día de juego y la media de los tests. Un tile que lo calculó con la
 * misma clave no lo vuelve a calcular.
 */
export function claveDelInvierno(transcurrido = Tiempo.obtenerTranscurrido()): string {
	const dia = diaDeJuego(transcurrido);
	// Se pide por cada tile que se mira: la misma clave no se arma de nuevo.
	if (ultimaClave.dia !== dia || ultimaClave.version !== version) ultimaClave = { dia, version, clave: `${ dia }|${ version }` };
	return ultimaClave.clave;
}

let ultimaClave = { dia: NaN, version: NaN, clave: '' };

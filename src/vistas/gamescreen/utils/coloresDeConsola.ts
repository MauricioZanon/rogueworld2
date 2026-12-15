import type Entidad from '../../../entidades/Entidad';
import { Facciones, sonEnemigos } from '../../../entidades/Facciones';
import { COLORES_CONSOLA, Resalte } from './MensajeConsola';

/**
 * Los resaltes de la consola (COLC-2 y COLC-3 de `specs/archivo/mejoras-de-interfaz.md`): qué parte de una frase va en qué
 * color de `COLORES_CONSOLA`.
 */

/** El color del nombre de un actor según lo que es para el jugador: enemigo, aliado o neutral. */
export function colorDeActor(actor: Entidad, jugador: Entidad | null): string {
	if (!jugador) return COLORES_CONSOLA.neutral;
	if (sonEnemigos(actor, jugador)) return COLORES_CONSOLA.enemigo;
	return Facciones.entre(actor, jugador) === 'aliado' ? COLORES_CONSOLA.aliado : COLORES_CONSOLA.neutral;
}

/** El nombre del actor en su color, o nada si es el jugador (a él se lo nombra con `you`). */
export function resalteDeActor(actor: Entidad | undefined, jugador: Entidad | null): Resalte | null {
	if (!actor || actor === jugador) return null;
	const texto = actor.nombreComp?.nombre ?? actor.id;
	return { texto, estilos: { color: colorDeActor(actor, jugador) } };
}

/**
 * `3 damage`: en el color del daño hecho si lo hace el jugador, en el del recibido si lo recibe; entre otros, sin
 * resaltar.
 */
export function resalteDeDaño(daño: number, delJugador: boolean, alJugador: boolean): Resalte | null {
	if (daño <= 0) return null;
	if (alJugador) return { texto: `${ daño } damage`, estilos: { color: COLORES_CONSOLA.dañoRecibido, fontWeight: 'bold' } };
	if (delJugador) return { texto: `${ daño } damage`, estilos: { color: COLORES_CONSOLA.dañoHecho, fontWeight: 'bold' } };
	return null;
}

/** El nombre de un item, en el color de los items. */
export function resalteDeItem(nombre: string | undefined): Resalte | null {
	return nombre ? { texto: nombre, estilos: { color: COLORES_CONSOLA.item } } : null;
}

/** Un texto en un color (`8 health` en el de la curación). */
export function resalte(texto: string, color: string): Resalte {
	return { texto, estilos: { color } };
}

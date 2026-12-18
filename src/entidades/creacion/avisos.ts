import { Stats } from '../stats/stats';
import { EleccionDePersonaje } from './creacion';
import { vistaPreviaDelPersonaje } from './vistaPrevia';

/** Con menos vida que esto, avisa (CRC-6 de `specs/archivo/28-creacion-de-personaje.md`). */
export const VIDA_PARA_AVISAR = 40;
/** Con esto o menos de peso máximo, en kg. */
export const PESO_PARA_AVISAR = 25;
/** Con esto o menos de visión, en tiles. */
export const VISION_PARA_AVISAR = 12;
/** Con esta cantidad de avisos o más, la combinación es muy difícil. */
export const AVISOS_PARA_MUY_DIFICIL = 2;

export const AVISO_MUY_DIFICIL = 'This combination is very hard: not recommended for a first game.';

/**
 * Los avisos de dificultad de la elección (CRC-6): una frase por regla que se cumple, sobre la vista previa del personaje,
 * y, con dos o más, la de la combinación al final. Lanza un error con una elección que no se puede armar (un id que no existe).
 */
export function avisosDeLaCreacion(eleccion: EleccionDePersonaje): string[] {
	const actor = vistaPreviaDelPersonaje(eleccion);
	const avisos: string[] = [];
	if (Stats.valor(actor, 'saludMaxima') < VIDA_PARA_AVISAR) avisos.push('Very little health: a few blows can kill you.');
	if (Stats.valor(actor, 'pesoMaximo') <= PESO_PARA_AVISAR) avisos.push('Very weak: you can carry little.');
	if (Stats.valor(actor, 'rangoVision') <= VISION_PARA_AVISAR) avisos.push('Short-sighted: you\'ll see danger late.');
	if (avisos.length >= AVISOS_PARA_MUY_DIFICIL) avisos.push(AVISO_MUY_DIFICIL);
	return avisos;
}

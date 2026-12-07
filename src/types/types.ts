import Entidad from '../entidades/Entidad';

/**
 * Flags que puede tener una entidad. La lógica de juego identifica entidades por sus flags, nunca por su nombre.
 * - `PISO`: terreno transitable sobre el que se puede construir (lo usa la generación de dungeons).
 * - `SUBIDA` / `BAJADA`: features que permiten cambiar de nivel.
 * - `JUGADOR`: la entidad controlada por el jugador.
 */
export const FLAGS = [
	'INTRANSITABLE',
	'OPACO',
	'PISO',
	'SUBIDA',
	'BAJADA',
	'JUGADOR',
] as const;

export type Flag = typeof FLAGS[number];

/** Nombres de todas las entidades de `entidades.json`. Al agregar una entidad al JSON hay que agregarla acá. */
export const NOMBRES_ENTIDADES = [
	'grass floor', 'goblin', 'player', 'stone wall', 'dirt floor', 'downstairs', 'upstairs',
	'dirt wall', 'wooden floor', 'wooden wall', 'stone floor', 'brick wall', 'brick floor',
] as const;

export type NombreEntidad = typeof NOMBRES_ENTIDADES[number];

export type ListaEntidades = {
	[key in NombreEntidad]: Entidad
};

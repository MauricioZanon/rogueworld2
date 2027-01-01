/**
 * Nombres de los estados de IA (los valores de `aiComp` en `actores.json`) que existen en `AIStateFactory`.
 * Está separado de la fábrica, sin imports, para que la validación de entidades pueda usarlo sin crear ciclos de imports.
 */
export const ESTADOS: readonly string[] = [
	'playerIdle',
	'playerCombat',
	'playerSearching',
	'randomWalk',
	'meleeCombat',
	'quieto',
	'searching',
	'huir',
	'aDistancia',
	'curandero',
	'mago',
	'deambular',
	'rutina',
	'puesto',
	'guardian',
	'seguidor',
	'ganado',
];

/** El estado tranquilo de quien sigue a alguien (SEO-1 de `specs/archivo/66-seguidores.md`). */
export const SEGUIDOR = 'seguidor';
/** El del ganado manso (`specs/archivo/68-domar-y-criar.md`). */
export const GANADO = 'ganado';

export function existeEstado(nombre: string): boolean {
	return ESTADOS.includes(nombre);
}

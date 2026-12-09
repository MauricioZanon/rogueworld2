import Entidad from '../entidades/Entidad';

/**
 * Flags que puede tener una entidad. La lógica de juego identifica entidades por sus flags, nunca por su nombre.
 * - `PISO`: terreno transitable sobre el que se puede construir (lo usa la generación de dungeons).
 * - `SUBIDA` / `BAJADA`: features que permiten cambiar de nivel.
 * - `JUGADOR`: la entidad controlada por el jugador.
 * - `ABRE_PUERTAS`: actores que pueden abrir y cerrar puertas (terrenos con `abrir` / `cerrar`).
 */
export const FLAGS = [
	'INTRANSITABLE',
	'OPACO',
	'PISO',
	'SUBIDA',
	'BAJADA',
	'JUGADOR',
	'ABRE_PUERTAS',
] as const;

export type Flag = typeof FLAGS[number];

/**
 * Ids de las entidades que el código usa directamente (`EntidadFactory.crearEntidad('...')` u `obtenerDefinicion('...')`).
 * No son todos los de `entidades.json`: una definición que solo se referencia desde los datos (por ejemplo,
 * desde `pisoEquivalente`) no hace falta agregarla acá. Un test verifica que cada id exista en los datos.
 */
export const IDS_ENTIDADES = [
	'piso_pasto', 'piso_tierra', 'piso_piedra', 'piso_madera', 'piso_ladrillo',
	'pared_tierra', 'pared_piedra', 'pared_madera', 'pared_ladrillo',
	'reja_hierro', 'puerta_cerrada', 'puerta_abierta', 'agua_poco_profunda', 'agua_profunda',
	'escalera_bajada', 'escalera_subida', 'tumba', 'sarcofago', 'huesos', 'altar',
	'daga_oxidada', 'espada_corta', 'espada_larga', 'escudo_madera', 'garrote', 'hacha', 'lanza', 'armadura_cuero', 'cota_malla', 'arco_corto', 'honda', 'hueso', 'pan', 'flecha', 'moneda', 'piedra',
	'pocion_curacion', 'hierba_curativa', 'antidoto',
	'goblin', 'esqueleto', 'zombi', 'jugador',
] as const;

export type IdEntidad = typeof IDS_ENTIDADES[number];

/** Prototipos por id. Es un `Map` de `string`: los datos pueden tener ids que no están en `IdEntidad`. */
export type ListaEntidades = Map<string, Entidad>;

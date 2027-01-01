/**
 * Los nombres de las fábricas de locaciones (spec `specs/archivo/30-locaciones-procedurales.md`, LOCD-1): el campo `fabrica` de
 * `locaciones.json` tiene que ser uno de ellos. Sin dependencias, para que el esquema de los datos lo importe sin ciclos;
 * qué construye cada una está en `fabricas.ts` (un test verifica que coincidan).
 */
export const FABRICAS_DE_LOCACIONES = [
	'cueva', 'dungeon', 'cementerio', 'granja', 'ermita', 'campamento', 'mina', 'torre', 'ruinas', 'aldea', 'circulo', 'sumergidas', 'pantano', 'boveda',
	// Las de `specs/archivo/62-locaciones-por-nivel.md`.
	'cabana', 'molino', 'puesto', 'fortin', 'saqueada', 'guarida_del_trol', 'pueblo', 'fortaleza', 'tumulo', 'torre_del_hechicero', 'salon_enano', 'nido', 'ciudadela',
	// La de `specs/archivo/67-pesca-y-botes.md`.
	'pesquera',
	// Las del subsuelo profundo (SUH-3 de `specs/archivo/63-subsuelo-profundo.md`).
	'ruinas_enanas', 'nido_de_aranas',
] as const;

export type NombreDeFabrica = typeof FABRICAS_DE_LOCACIONES[number];

/**
 * Las que admiten `variantes`, `cambios` y `habitantes` (spec `specs/archivo/47-variantes-de-locaciones.md`, VARD-2): las subterráneas, que devuelven
 * su `Estructura`.
 */
export const FABRICAS_CON_VARIANTES: readonly NombreDeFabrica[] = ['cueva', 'dungeon', 'cementerio', 'mina'];

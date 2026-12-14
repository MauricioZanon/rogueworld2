/**
 * Los nombres de las fábricas de locaciones (spec `specs/archivo/locaciones-procedurales.md`, LOCD-1): el campo `fabrica` de
 * `locaciones.json` tiene que ser uno de ellos. Sin dependencias, para que el esquema de los datos lo importe sin ciclos;
 * qué construye cada una está en `fabricas.ts` (un test verifica que coincidan).
 */
export const FABRICAS_DE_LOCACIONES = ['cueva', 'dungeon', 'cementerio', 'granja', 'ermita', 'campamento', 'mina', 'torre', 'ruinas', 'aldea', 'circulo', 'sumergidas', 'pantano', 'boveda'] as const;

export type NombreDeFabrica = typeof FABRICAS_DE_LOCACIONES[number];

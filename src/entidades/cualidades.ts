/**
 * Las cualidades de herramienta de los items (spec `specs/archivo/herramientas-y-recoleccion.md`, RECD-1): un recurso pide una
 * cualidad con un nivel mínimo, no un item concreto (ver `entidades/herramientas.ts`). Sin dependencias: lo importan
 * los esquemas de los datos.
 */
export const CUALIDADES = {
	CORTAR: { verbo: 'cut' },
	TALAR: { verbo: 'chop' },
	CAVAR: { verbo: 'dig' },
	// Forzar cerraduras (spec `specs/archivo/cerraduras-y-barreras.md`, BARD-5).
	GANZUA: { verbo: 'pick the lock' },
	HACER_PALANCA: { verbo: 'pry' },
	// Construir y forjar (spec `specs/archivo/construccion-y-muebles.md`, COND-4).
	MARTILLAR: { verbo: 'hammer' },
} as const;

export type Cualidad = keyof typeof CUALIDADES;

/** Los ids de las cualidades, en orden: para los esquemas (`z.enum`) y para listarlas. */
export const IDS_CUALIDADES = Object.keys(CUALIDADES) as [Cualidad, ...Cualidad[]];

/**
 * Las cualidades de herramienta de los items (spec `specs/archivo/17-herramientas-y-recoleccion.md`, RECD-1): un recurso pide una
 * cualidad con un nivel mínimo, no un item concreto (ver `entidades/herramientas.ts`). El `verbo` va en los motivos y la
 * herramienta, en la enciclopedia (`Gather with a cutting tool: …`). Sin dependencias: lo importan los esquemas de los datos.
 */
export const CUALIDADES = {
	CORTAR: { verbo: 'cut', herramienta: 'a cutting tool' },
	TALAR: { verbo: 'chop', herramienta: 'a chopping tool' },
	CAVAR: { verbo: 'dig', herramienta: 'a digging tool' },
	// Forzar cerraduras (spec `specs/archivo/20-cerraduras-y-barreras.md`, BARD-5).
	GANZUA: { verbo: 'pick the lock', herramienta: 'a lockpick' },
	HACER_PALANCA: { verbo: 'pry', herramienta: 'a prying tool' },
	// Construir y forjar (spec `specs/archivo/23-construccion-y-muebles.md`, COND-4).
	MARTILLAR: { verbo: 'hammer', herramienta: 'a hammer' },
	// Cocinar y hervir agua (spec `specs/archivo/55-agricultura-y-conservacion.md`, HRV-4).
	HERVIR: { verbo: 'boil', herramienta: 'a cooking pot' },
	// Carnear, coser y aserrar (spec `specs/archivo/60-materiales-y-equipo.md`, CUAL-1).
	CARNEAR: { verbo: 'butcher', herramienta: 'a butchering knife' },
	COSER: { verbo: 'sew', herramienta: 'a needle' },
	ASERRAR: { verbo: 'saw', herramienta: 'a saw' },
	// Pescar (spec `specs/archivo/67-pesca-y-botes.md`, PSC-1).
	PESCAR: { verbo: 'fish', herramienta: 'a fishing rod' },
} as const;

export type Cualidad = keyof typeof CUALIDADES;

/** Los ids de las cualidades, en orden: para los esquemas (`z.enum`) y para listarlas. */
export const IDS_CUALIDADES = Object.keys(CUALIDADES) as [Cualidad, ...Cualidad[]];

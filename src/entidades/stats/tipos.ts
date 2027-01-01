/** Los atributos: su base es `statsComp.base` de la definición. */
export const ATRIBUTOS = ['STR', 'DEX', 'INT', 'CUN', 'WIS', 'CON'] as const;

/** Los stats que se calculan con una fórmula (ver `derivados.ts`). */
export const STATS_DERIVADOS = [
	'saludMaxima', 'pesoMaximo', 'velocidad', 'rangoVision', 'visionEnLaOscuridad', 'punteria', 'esquiva', 'armadura', 'critico', 'aprendizaje', 'ritmoDeRecoleccion', 'pesca', 'forzarCerraduras', 'ritmoDeCrafteo', 'alerta', 'abrigo', 'manaMaximo', 'regeneracionDeMana', 'lanzarHechizos', 'sigilo', 'percepcion',
	'staminaMaxima', 'recuperacionDeStamina', 'estorbo', 'cupoDePersonas', 'cupoDeAnimales',
] as const;

export type Atributo = typeof ATRIBUTOS[number];

/** El nombre de cada atributo para el jugador (lo usan la interfaz y los motivos de la creación de personaje). */
export const NOMBRES_DE_ATRIBUTOS: Record<Atributo, string> = {
	STR: 'Strength',
	DEX: 'Dexterity',
	INT: 'Intelligence',
	CUN: 'Cunning',
	WIS: 'Wisdom',
	CON: 'Constitution',
};
export type StatDerivado = typeof STATS_DERIVADOS[number];
export type Stat = Atributo | StatDerivado;

/**
 * Un cambio en un stat que viene de una fuente (un efecto, el equipo, la raza...). No tiene duración: la duración es
 * de la fuente, que al terminar quita sus modificadores (`Stats.quitarModificadores`). Es estado de la instancia.
 */
export type Modificador = {
	/** Id estable de la fuente (`efecto:veneno`, `equipo:12`): con él se quitan todos los suyos. */
	fuente: string,
	/** Lo que se muestra al explicar el stat ("fuerza de gigante"). */
	nombre: string,
	stat: Stat,
	/** Las sumas se aplican antes que los multiplicadores: `(base + sumas) × multiplicadores`. */
	tipo: 'suma' | 'multiplicador',
	valor: number,
};

/** Una parte del valor de un stat, en el orden en que se muestra (ver `Stats.explicar`). */
export type ParteDeStat =
	| { tipo: 'base', valor: number, descripcion: string }
	| { tipo: 'suma' | 'multiplicador', valor: number, nombre: string, fuente: string }
	/** El resultado quedaba por debajo del mínimo del stat y se subió hasta él. */
	| { tipo: 'minimo', valor: number };

export type ExplicacionDeStat = {
	stat: Stat,
	/** El valor efectivo: el mismo que `Stats.valor`. */
	valor: number,
	/** El valor natural: sin modificadores, salvo los de la raza y los traits (ver `razas/razas.ts` y `traits/traits.ts`). */
	base: number,
	partes: ParteDeStat[],
};

export function esAtributo(stat: Stat): stat is Atributo {
	return (ATRIBUTOS as readonly string[]).includes(stat);
}

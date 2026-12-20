/**
 * Las ranuras del equipo (spec `specs/archivo/10-equipo.md`), sin dependencias para que los esquemas de los datos las importen.
 * Un arma va siempre en la mano principal; una armadura, en cualquiera de las otras.
 */

/** Las ranuras de las armaduras: todas menos la mano principal, que es de las armas. */
export const RANURAS_DE_ARMADURA = ['manoSecundaria', 'cabeza', 'torso', 'brazos', 'piernas', 'pies', 'espalda', 'cuello', 'anillo'] as const;

/** Todas, en el orden en que se muestran. */
export const RANURAS = ['manoPrincipal', ...RANURAS_DE_ARMADURA] as const;

export type Ranura = typeof RANURAS[number];

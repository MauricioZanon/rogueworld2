/**
 * Lo que hace por día de juego un jugador prudente que se dedica a algo (BPR-1 de `specs/archivo/64-balance-del-combate.md`): contra esto se miden la
 * duración de las skills y la de las armas. Es una estimación hasta que esté el simulador de días (`specs/archivo/65-balance-de-supervivencia.md`), que
 * la reemplaza por lo que hace su bot.
 */

/** Los ataques cuerpo a cuerpo (o disparos) por día: entre tres y cuatro duelos de su nivel, de unos doce ataques cada uno. */
export const ATAQUES_POR_DIA = 40;
/** Qué fracción acierta: contra un enemigo de su nivel, con la skill de ese nivel. */
export const FRACCION_DE_ACIERTOS = 0.7;
/** Las horas por día que recolecta, si se dedica a eso, o que craftea. */
export const HORAS_DE_OFICIO_POR_DIA = 2;
/** Las horas por día que lee, si se dedica a eso: con luz, y sin comer, dormir ni viajar. */
export const HORAS_DE_LECTURA_POR_DIA = 3;
/** Los hechizos que lanza por día quien pelea con magia: tantos como los ataques de quien pelea con un arma. */
export const LANZAMIENTOS_POR_DIA = 40;

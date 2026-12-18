import Definiciones from '../Definiciones';
import { conArticulo } from '../herramientas';
import { Tipo } from '../Tipos';

/**
 * Con qué se trata cada efecto (spec `specs/archivo/19-heridas-y-enfermedades.md`, HERI-1): los items de los datos que lo quitan
 * (`usoComp.quitaEfectos`). Sale de los datos, así que lo que dice la interfaz nunca se contradice con ellos.
 */

/** Los nombres de los items que quitan el efecto, en el orden de los datos (`bandage`). */
export function tratamientosDe(idEfecto: string): string[] {
	return Definiciones.todas()
		.filter((definicion) => definicion.tipo === Tipo.ITEM && definicion.usoComp?.quitaEfectos?.includes(idEfecto))
		.map((definicion) => definicion.nombreComp.nombre);
}

/** `Treat it with a bandage.`, `Treat it with a sprig of yarrow or an antidote.`; sin tratamiento, `undefined`. */
export function comoSeTrata(idEfecto: string): string | undefined {
	const nombres = tratamientosDe(idEfecto).map(conArticulo);
	if (nombres.length === 0) return undefined;
	const lista = nombres.length === 1 ? nombres[0] : `${ nombres.slice(0, -1).join(', ') } or ${ nombres[nombres.length - 1] }`;
	return `Treat it with ${ lista }.`;
}

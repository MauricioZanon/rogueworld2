import Definiciones from '../Definiciones';
import { conArticulo } from '../herramientas';
import { Tipo } from '../Tipos';
import { RegistroDeEfectos } from './RegistroDeEfectos';

/**
 * Con qué se trata cada efecto (spec `specs/archivo/19-heridas-y-enfermedades.md`, HERI-1): los items de los datos que lo quitan
 * (`usoComp.quitaEfectos`) o lo convierten en otro (`usoComp.convierte`: la férula, una fractura). Sale de los datos, así que lo que dice la interfaz nunca se contradice con ellos.
 */

/** Los nombres de los items que quitan o convierten el efecto, en el orden de los datos (`bandage`). */
export function tratamientosDe(idEfecto: string): string[] {
	return Definiciones.todas()
		.filter((definicion) => definicion.tipo === Tipo.ITEM
			&& (definicion.usoComp?.quitaEfectos?.includes(idEfecto) || definicion.usoComp?.convierte?.de === idEfecto))
		.map((definicion) => definicion.nombreComp.nombre);
}

/** Los nombres de los items que, al usarlos, calman el dolor (DLR-4 de `specs/archivo/50-partes-del-cuerpo.md`), en el orden de los datos. */
export function loQueCalmaElDolor(): string[] {
	return Definiciones.todas()
		.filter(({ tipo, usoComp }) => tipo === Tipo.ITEM && usoComp?.efectos?.some((id) => RegistroDeEfectos.obtener(id).calmante))
		.map(({ nombreComp }) => nombreComp.nombre);
}

/** `Treat it with a bandage.`, `Treat it with a sprig of yarrow or an antidote.`; sin tratamiento, `undefined`. */
export function comoSeTrata(idEfecto: string): string | undefined {
	const nombres = tratamientosDe(idEfecto).map(conArticulo);
	if (nombres.length === 0) return undefined;
	const lista = nombres.length === 1 ? nombres[0] : `${ nombres.slice(0, -1).join(', ') } or ${ nombres[nombres.length - 1] }`;
	return `Treat it with ${ lista }.`;
}

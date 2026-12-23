import type { DatosPeligroDeFeature } from '../../../datos/esquemas/componentes';
import Definiciones from '../../../entidades/Definiciones';
import type Entidad from '../../../entidades/Entidad';

/**
 * Lo que hace una trampa, en líneas para la enciclopedia y la pantalla de crafteo (spec `specs/archivo/56-refugio-y-base.md`): un lazo, uno
 * disparado o un pozo. De lo demás, nada.
 */
export function describirTrampa({ lazo, rearma, peligro, atrapa }: Entidad): string[] {
	const lineas: string[] = [];
	if (lazo) {
		lineas.push(`Every ${ lazo.horas } hours it has a ${ Math.round(lazo.chance * 100) }% chance to catch a ${ Definiciones.obtener(lazo.presa).nombreComp.nombre }, if any live around it.`);
	}
	if (rearma) lineas.push('It takes a turn to reset it.');
	if (atrapa && peligro) {
		const { min, max } = (peligro as DatosPeligroDeFeature).daño;
		lineas.push(`Whoever falls in takes ${ min }–${ max } damage in a leg and loses ${ atrapa } turns. Beasts and the undead don't see it.`);
	}
	return lineas;
}

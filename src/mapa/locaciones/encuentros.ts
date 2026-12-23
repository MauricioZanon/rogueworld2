import { DatosEncuentro, RolDeGrupo } from '../../datos/esquemas/encuentros';
import { aceptaNivel } from '../../datos/esquemas/niveles';
import { IdEntidad } from '../../types/types';
import { Azar, cantidadAlAzar, elegirPorPeso } from '../../utils/porPeso';
import RNG from '../../utils/RNG/RNG';
import { limitar } from '../nivelDelMundo';
import { RegistroDeEncuentros } from './RegistroDeEncuentros';

/**
 * Los actores de un grupo de esa facción para ese nivel del mundo (spec `specs/archivo/57-niveles-del-mundo.md`, ENU-2): elige uno por peso
 * entre los que lo aceptan y devuelve los ids de sus miembros, con el jefe primero. Con `rol`, entre los de ese rol y los que no tienen
 * (si no hay ninguno, cualquiera); sin él, entre todos los que no son de rol `jefe`. Solo pide números cuando hay algo que elegir. Que
 * haya un grupo para cada nivel se validó al cargar los datos: si no hay, lanza un error que nombra la facción y el nivel.
 */
export function encuentro(faccion: string, nivel: number, azar: Azar = () => RNG.getRandom(), rol?: RolDeGrupo): IdEntidad[] {
	const suNivel = limitar(nivel);
	const posibles = candidatos(faccion, suNivel, rol);
	if (!posibles.length) {
		throw new Error(`La facción ${ faccion } no tiene ningún grupo de nivel ${ suNivel } (encuentros.json)`);
	}
	const { niveles: { min = 1 }, jefe, miembros } = elegirPorPeso(posibles, azar);
	const ids = miembros.flatMap(({ id, cantidad, porNivel = 0 }) => (
		Array.from({ length: cantidadAlAzar(cantidad, azar) + Math.round(porNivel * (suNivel - min)) }, () => id)
	));
	// Las referencias ya se validaron al cargar los datos.
	return (jefe === undefined ? ids : [jefe, ...ids]) as IdEntidad[];
}

function candidatos(faccion: string, nivel: number, rol?: RolDeGrupo): DatosEncuentro[] {
	const deLaFaccion = RegistroDeEncuentros.todos().filter((grupo) => grupo.faccion === faccion && aceptaNivel(grupo.niveles, nivel));
	const comunes = deLaFaccion.filter((grupo) => grupo.rol !== 'jefe');
	if (rol === undefined) return comunes;
	// Un jefe es solo un jefe: los que no tienen rol no lo reemplazan mientras haya uno.
	const delRol = deLaFaccion.filter((grupo) => grupo.rol === rol || (rol !== 'jefe' && grupo.rol === undefined));
	return delRol.length ? delRol : comunes;
}

import { DatosEncuentro, esAparte, RolDeGrupo } from '../../datos/esquemas/encuentros';
import { aceptaNivel } from '../../datos/esquemas/niveles';
import { IdEntidad } from '../../types/types';
import { Azar, cantidadAlAzar, elegirPorPeso } from '../../utils/porPeso';
import RNG from '../../utils/RNG/RNG';
import { limitar } from '../nivelDelMundo';
import { RegistroDeEncuentros } from './RegistroDeEncuentros';

/**
 * Los actores de un grupo de esa facción para ese nivel del mundo (spec `specs/archivo/57-niveles-del-mundo.md`, ENU-2): elige uno por peso
 * entre los que lo aceptan y devuelve los ids de sus miembros, con el jefe primero. Con `rol`, entre los de ese rol y los que no tienen
 * (si no hay ninguno, cualquiera); sin él, entre todos los que no son de rol `jefe` ni `unico`. Solo pide números cuando hay algo que elegir. Que
 * haya un grupo para cada nivel se validó al cargar los datos: si no hay, lanza un error que nombra la facción y el nivel.
 */
export function encuentro(faccion: string, nivel: number, azar: Azar = () => RNG.getRandom(), rol?: RolDeGrupo): IdEntidad[] {
	const suNivel = limitar(nivel);
	const posibles = candidatos(faccion, suNivel, rol);
	if (!posibles.length) {
		throw new Error(`La facción ${ faccion } no tiene ningún grupo de nivel ${ suNivel } (encuentros.json)`);
	}
	return miembrosDe(elegirPorPeso(posibles, azar), suNivel, azar);
}

/**
 * Los actores del grupo con ese id para ese nivel, con el jefe primero (CRE-1 de `specs/archivo/61-criaturas.md`): el de un lugar que tiene el
 * suyo, como el túmulo. Lanza un error si no existe. No mira si acepta el nivel: cuenta desde el primero que acepta.
 */
export function grupo(id: string, nivel: number, azar: Azar = () => RNG.getRandom()): IdEntidad[] {
	const suyo = RegistroDeEncuentros.todos().find((otro) => otro.id === id);
	if (!suyo) throw new Error(`Grupo de enemigos desconocido: ${ id } (encuentros.json)`);
	return miembrosDe(suyo, limitar(nivel), azar);
}

function miembrosDe({ niveles: { min = 1 }, jefe, miembros }: DatosEncuentro, nivel: number, azar: Azar): IdEntidad[] {
	const ids = miembros.flatMap(({ id, cantidad, porNivel = 0 }) => (
		Array.from({ length: cantidadAlAzar(cantidad, azar) + Math.round(porNivel * Math.max(0, nivel - min)) }, () => id)
	));
	// Las referencias ya se validaron al cargar los datos.
	return (jefe === undefined ? ids : [jefe, ...ids]) as IdEntidad[];
}

function candidatos(faccion: string, nivel: number, rol?: RolDeGrupo): DatosEncuentro[] {
	const deLaFaccion = RegistroDeEncuentros.todos().filter((otro) => otro.faccion === faccion && aceptaNivel(otro.niveles, nivel));
	const comunes = deLaFaccion.filter(({ rol: suyo }) => !esAparte(suyo));
	if (rol === undefined) return comunes;
	// Un jefe es solo un jefe: los que no tienen rol no lo reemplazan mientras haya uno.
	const delRol = deLaFaccion.filter(({ rol: suyo }) => suyo === rol || (!esAparte(rol) && suyo === undefined));
	return delRol.length ? delRol : comunes;
}

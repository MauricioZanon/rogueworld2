import { locacionDeLaRegion } from '../../mapa/locaciones/locaciones';
import type { RegionPos } from '../../mapa/locaciones/regiones';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import { presentacionDe } from '../mapaDelMundo/variantes';
import { RegistroDeEncargos } from './RegistroDeEncargos';
import type { Encargo } from './tipos';

/** Cómo se nombran los encargos y sus objetivos para el jugador (spec `specs/archivo/59-encargos.md`, punto 5). */

/** El nombre de una definición para esa cantidad: `hide`, `hides`. */
export function nombreSegunCuantos(id: string, cantidad: number): string {
	const { nombre, plural } = Definiciones.obtener(id).nombreComp;
	return cantidad === 1 ? nombre : plural ?? `${ nombre }s`;
}

/** Cómo conoce el actor a la locación de la región (la variante, si sabe cuál es). */
export function nombreDelLugar(actor: Entidad, region: RegionPos): string {
	const locacion = locacionDeLaRegion(region);
	return locacion ? presentacionDe(locacion, actor).nombre : 'place';
}

/** El nombre del encargo con sus huecos llenos: `Bring 10 hides`, `Kill the wolves`, `Clear the bandit camp`. */
export function nombreDelEncargo(actor: Entidad, encargo: Encargo): string {
	const { nombre } = RegistroDeEncargos.obtener(encargo.modelo);
	const huecos: Record<string, string> = {};
	if (encargo.tipo === 'traer') {
		const { item, cantidad } = encargo.objetivo;
		Object.assign(huecos, { cantidad: String(cantidad), item: nombreSegunCuantos(item, cantidad) });
	} else if (encargo.tipo === 'cazar') {
		huecos.presa = nombreSegunCuantos(encargo.objetivo.especie, encargo.objetivo.cantidad);
	} else if (encargo.tipo === 'despejar') {
		huecos.lugar = nombreDelLugar(actor, encargo.objetivo.region);
	}
	// Los huecos se validaron al cargar los datos.
	return nombre.replace(/\{([^}]*)\}/g, (_, hueco: string) => huecos[hueco]);
}

/** Lo que se cuenta cuando está hecho uno de matar: `the wolves are dead`, `the bandit camp is clear`; de los demás, su nombre. */
export function loQueSeCuenta(actor: Entidad, encargo: Encargo): string {
	switch (encargo.tipo) {
		case 'cazar': {
			const { especie, cantidad } = encargo.objetivo;
			return `the ${ nombreSegunCuantos(especie, cantidad) } ${ cantidad === 1 ? 'is' : 'are' } dead`;
		}
		case 'despejar':
			return `the ${ nombreDelLugar(actor, encargo.objetivo.region) } is clear`;
		default:
			return enFrase(nombreDelEncargo(actor, encargo));
	}
}

/** Con la primera letra en minúscula, para seguir una frase: `bring 10 hides`. */
export function enFrase(texto: string): string {
	return texto.charAt(0).toLowerCase() + texto.slice(1);
}

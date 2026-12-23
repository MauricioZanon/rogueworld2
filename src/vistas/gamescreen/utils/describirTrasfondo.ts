import { DatosTrasfondo } from '../../../datos/esquemas/trasfondos';
import { loQueHaceLaReceta } from '../../../entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../../entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../../entidades/Definiciones';
import { conArticulo } from '../../../entidades/herramientas';
import { RegistroDeHechizos } from '../../../entidades/magia/RegistroDeHechizos';
import { RegistroDeSkills } from '../../../entidades/skills/RegistroDeSkills';

/**
 * Lo que da el trasfondo (CRI-3 de `specs/archivo/28-creacion-de-personaje.md`), una línea por cosa: con qué empieza (lo puesto primero), sus
 * skills, las recetas y los hechizos que conoce. Lo usan la pantalla de creación y la pantalla del personaje.
 */
export function describirTrasfondo(trasfondo: DatosTrasfondo): string[] {
	const lineas: string[] = [];
	const items = [
		...(trasfondo.equipo ?? []).map((id) => `${ nombreDeItem(id, 1) } (equipped)`),
		...(trasfondo.items ?? []).map((inicial) => (typeof inicial === 'string' ? nombreDeItem(inicial, 1) : nombreDeItem(inicial.id, inicial.cantidad))),
	];
	if (items.length) lineas.push(`Starts with: ${ enumerar(items) }.`);
	const skills = Object.entries(trasfondo.skills ?? {});
	if (skills.length) {
		lineas.push(`Skills: ${ skills.map(([id, nivel]) => `${ RegistroDeSkills.existe(id) ? RegistroDeSkills.obtener(id).nombre : id } ${ nivel }`).join(', ') }.`);
	}
	const recetas = (trasfondo.recetas ?? []).filter((id) => RegistroDeRecetas.existe(id));
	if (recetas.length) {
		lineas.push(`Knows how to make: ${ enumerar(recetas.map((id) => loQueHaceLaReceta(RegistroDeRecetas.obtener(id)))) }.`);
	}
	// Los hechizos que conoce (APHI-6 de `specs/archivo/35-aprender-hechizos.md`): `Spells: light, kindle.`
	const hechizos = (trasfondo.hechizos ?? []).filter((id) => RegistroDeHechizos.existe(id));
	if (hechizos.length) lineas.push(`Spells: ${ hechizos.map((id) => RegistroDeHechizos.obtener(id).nombre).join(', ') }.`);
	return lineas;
}

/** `a short bow`, `20 arrows`. */
function nombreDeItem(id: string, cantidad: number): string {
	const { nombre, plural } = Definiciones.obtener(id).nombreComp;
	return cantidad === 1 ? conArticulo(nombre) : `${ cantidad } ${ plural ?? nombre }`;
}

/** `a, b and c`. */
export function enumerar(partes: readonly string[]): string {
	return partes.length <= 1 ? partes.join('') : `${ partes.slice(0, -1).join(', ') } and ${ partes[partes.length - 1] }`;
}

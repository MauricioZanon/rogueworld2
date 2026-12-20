import { partesDe, resistenciaDeParte } from '../src/entidades/cuerpo';
import type Entidad from '../src/entidades/Entidad';

/**
 * Lo deja a punto de morir: con 1 de vida y la cabeza y el torso a 1 de destruirse. Un golpe en un cuerpo con partes mata solo si destruye una
 * vital (PCG-3 de `specs/archivo/50-partes-del-cuerpo.md`), así que con la vida en 1 no alcanza: con esto, el próximo golpe de `dadosFijos`
 * (que pega en el torso) que haga daño lo mata.
 */
export function casiMuerto(actor: Entidad): void {
	actor.statsComp.salud.actual = 1;
	const vitales = partesDe(actor).filter(({ vital }) => vital).map(({ id }) => [id, resistenciaDeParte(actor, id) - 1]);
	if (vitales.length > 0) actor.partes = { ...actor.partes, ...Object.fromEntries(vitales) };
}

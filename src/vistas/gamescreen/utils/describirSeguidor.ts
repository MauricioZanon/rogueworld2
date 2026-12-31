import type Actor from '../../../entidades/Actor';
import type Entidad from '../../../entidades/Entidad';
import { nombreDe } from '../../../entidades/monturas';
import { comoSeLlama, contratoDe, LEALTAD_BAJA, Orden, seguidoresDe } from '../../../entidades/seguidores';
import { Stats } from '../../../entidades/stats/stats';
import type { SeguidorMostrado } from '../../../store/store';
import { diaDeCobro } from '../../../utils/tiempo/calendario';

/** Cómo se muestra un seguidor en el sidebar, la ventana de órdenes y el mapa (SEI-1, SEI-3 de `specs/archivo/66-seguidores.md`). */

const ESTADOS: Record<Orden, string> = { seguir: 'following', esperar: 'waiting', proteger: 'guarding you', atacar: 'attacking' };

/** La lealtad en palabras, de más a menos: desde cuánto. */
const LEALTADES: readonly [number, string][] = [[75, 'loyal'], [50, 'content'], [LEALTAD_BAJA, 'unhappy'], [0, 'about to leave']];

/** Con qué fracción de la vida cambia el color (los niveles de las necesidades). */
const NIVELES_DE_VIDA: readonly [number, number][] = [[0.25, 3], [0.5, 2], [0.75, 1]];

export function lealtadEnPalabras(lealtad: number): string {
	return LEALTADES.find(([desde]) => lealtad >= desde)[1];
}

/** `Oda, mercenary`; sin nombre propio, `Hound`. */
export function nombreDelSeguidor(actor: Entidad): string {
	const nombre = nombreDe(actor);
	return actor.nombrePropio ? `${ actor.nombrePropio }, ${ nombre }` : nombre.charAt(0).toUpperCase() + nombre.slice(1);
}

/** Lo que está haciendo: su orden o, si huye, `fleeing`. */
export function estadoDelSeguidor(actor: Entidad): string {
	return actor.aiComp?.estadoActual === 'flee' ? 'fleeing' : ESTADOS[actor.seguidor.orden];
}

/** `Loyalty: content.`, `Costs 10 coins a day.` y si comió la última vez. */
function detalleDelSeguidor(actor: Entidad): string {
	const { lealtad, pagadoHasta, comidoHasta } = actor.seguidor;
	const { salario } = contratoDe(actor);
	const hoy = diaDeCobro();
	const partes = [`Loyalty: ${ lealtadEnPalabras(lealtad) }.`];
	if (salario > 0) partes.push(`Costs ${ salario } coins a day${ (pagadoHasta ?? hoy) < hoy ? ' (not paid today)' : '' }.`);
	partes.push(comidoHasta < hoy ? 'Went hungry today.' : 'Has eaten.');
	return partes.join(' ');
}

function vidaDe(actor: Entidad): { actual: number, maxima: number } {
	return { actual: Math.ceil(actor.statsComp?.salud?.actual ?? 0), maxima: Stats.valor(actor, 'saludMaxima') };
}

export function describirSeguidor(actor: Entidad): SeguidorMostrado {
	const { actual, maxima } = vidaDe(actor);
	return {
		id: (actor as Actor).idInstancia,
		texto: `${ nombreDelSeguidor(actor) }: ${ actual }/${ maxima }, ${ estadoDelSeguidor(actor) }`,
		titulo: detalleDelSeguidor(actor),
		nivel: NIVELES_DE_VIDA.find(([hasta]) => actual <= maxima * hasta)?.[1] ?? 0,
	};
}

export function seguidoresParaElSidebar(jugador: Entidad): SeguidorMostrado[] {
	return seguidoresDe(jugador).map(describirSeguidor);
}

/** Uno que espera, para el mapa del mundo (SEM-5, SEI-5): `Oda is waiting here.` o, en otro nivel, `… here, at depth 2.` */
export function dondeEspera(actor: Entidad, cz: number): string {
	const nivel = actor.posicion.cz;
	if (nivel === cz) return `${ comoSeLlama(actor) } is waiting here.`;
	return `${ comoSeLlama(actor) } is waiting here, ${ nivel === 0 ? 'on the surface' : `at depth ${ nivel }` }.`;
}

import { DatosSkill } from '../../../datos/esquemas/skills';
import { conoceReceta, recetasQueEnsenaLaPractica } from '../../../entidades/crafteo/conocimiento';
import { loQueHaceLaReceta } from '../../../entidades/crafteo/crafteo';
import type Entidad from '../../../entidades/Entidad';
import { razaDe } from '../../../entidades/razas/razas';
import { RegistroDeSkills } from '../../../entidades/skills/RegistroDeSkills';
import { Skills, aplicaAhora, modificadoresDeLaSkill } from '../../../entidades/skills/Skills';
import { ATRIBUTOS, Stat, Stats } from '../../../entidades/stats/stats';
import { describirRaza } from './describirRaza';
import { NOMBRES_DE_STATS, describirStat, marcaDeCambio } from './describirStat';

/** Los grupos de la pantalla del personaje, en orden (SKI-2; la raza, RAI-3 de `specs/archivo/razas.md`). */
export const GRUPOS_DEL_PERSONAJE = ['Race', 'Attributes', 'Combat', 'Other', 'Skills'] as const;
export type GrupoDelPersonaje = typeof GRUPOS_DEL_PERSONAJE[number];

const STATS_DE_COMBATE: readonly Stat[] = ['punteria', 'esquiva', 'armadura', 'critico'];
const OTROS_STATS: readonly Stat[] = ['saludMaxima', 'pesoMaximo', 'velocidad', 'rangoVision', 'visionEnLaOscuridad', 'aprendizaje', 'ritmoDeRecoleccion', 'forzarCerraduras', 'ritmoDeCrafteo'];

/** Qué hace cada stat, en una frase para el jugador. */
export const DESCRIPCIONES_DE_STATS: Record<Stat, string> = {
	STR: 'Adds to the damage of your blows and to how much you can carry.',
	DEX: 'Gives accuracy and dodge.',
	INT: 'Makes you learn faster: gives learning.',
	CUN: 'Gives a higher chance of critical hits.',
	WIS: 'Not used yet.',
	CON: 'Gives max health.',
	saludMaxima: 'How much health you have when fully healed.',
	pesoMaximo: 'How many kg you can carry, counting what you are wearing.',
	velocidad: 'How fast you act: the higher it is, the less time each action takes.',
	rangoVision: 'How many tiles away you can see.',
	visionEnLaOscuridad: 'How many tiles away you can see without light.',
	punteria: 'Each point above the enemy\'s dodge adds 5 % to your chance to hit it.',
	esquiva: 'Each point above the enemy\'s accuracy takes 5 % from its chance to hit you.',
	armadura: 'How much it takes from each blow you receive.',
	critico: 'The chance, in %, that a blow deals double damage.',
	aprendizaje: 'How much you learn when practicing a skill, in %.',
	ritmoDeRecoleccion: 'How fast you chop, dig and gather, in %: the higher it is, the less time it takes.',
	forzarCerraduras: 'Your skill at picking locks, in %: the lock\'s difficulty is taken from it.',
	ritmoDeCrafteo: 'How fast you craft, in %: each crafting skill adds to it only for its own recipes.',
};

/** Cuándo da su bonificación cada tipo de skill, al final de `Por nivel: ...`. */
const CUANDO_APLICA: Record<DatosSkill['aplica'], string> = {
	ataque: ', when fighting with it',
	equipo: ', with an item of this skill equipped',
	siempre: '',
	crafteo: ', when crafting its recipes',
};

/** Una línea de la pantalla del personaje: el texto de la lista y lo que se ve al resaltarla. */
export type LineaDelPersonaje = {
	id: string,
	grupo: GrupoDelPersonaje,
	texto: string,
	detalle: string[],
};

/**
 * Lo que muestra la pantalla del personaje (SKI-2): la raza, si tiene, con lo que cambia (RAI-3 de `specs/archivo/razas.md`), los stats
 * por grupo, con su valor y su explicación, y las skills de los datos con su nivel y su práctica. Solo lee al actor.
 */
export function vistaDelPersonaje(actor: Entidad): LineaDelPersonaje[] {
	const raza = razaDe(actor);
	return [
		...(raza ? [{ id: 'raza', grupo: 'Race' as const, texto: mayuscula(raza.nombre), detalle: [raza.descripcion, ...describirRaza(raza)] }] : []),
		...ATRIBUTOS.map((stat) => lineaDeStat(actor, stat, 'Attributes')),
		...STATS_DE_COMBATE.map((stat) => lineaDeStat(actor, stat, 'Combat')),
		...OTROS_STATS.map((stat) => lineaDeStat(actor, stat, 'Other')),
		...RegistroDeSkills.todas().map((skill) => lineaDeSkill(actor, skill)),
	];
}

function lineaDeStat(actor: Entidad, stat: Stat, grupo: GrupoDelPersonaje): LineaDelPersonaje {
	const explicacion = Stats.explicar(actor, stat);
	const marca = marcaDeCambio(explicacion);
	return {
		id: stat,
		grupo,
		texto: `${ NOMBRES_DE_STATS[stat] } ${ explicacion.valor }${ marca ? ` ${ marca }` : '' }`,
		detalle: [DESCRIPCIONES_DE_STATS[stat], describirStat(actor, stat)],
	};
}

function lineaDeSkill(actor: Entidad, skill: DatosSkill): LineaDelPersonaje {
	const { nivel, experiencia, hasta, fraccion } = Skills.progreso(actor, skill.id);
	const avance = hasta === null ? 'max' : `${ Math.floor(fraccion * 100) } %`;
	const detalle = [
		skill.descripcion,
		`Per level: ${ textoDeBonificaciones(skill, 1) }${ CUANDO_APLICA[skill.aplica] }.`,
	];
	if (nivel > 0) {
		detalle.push(`At level ${ nivel }: ${ textoDeBonificaciones(skill, nivel) }.`);
		if (!aplicaAhora(actor, skill)) {
			detalle.push('You aren\'t using it now.');
		}
	}
	detalle.push(hasta === null
		? 'Max level.'
		: `Practice: ${ Math.floor(experiencia) } of ${ hasta } for level ${ nivel + 1 }.`);
	const ensena = textoDeLoQueEnsena(actor, skill);
	if (ensena) detalle.push(ensena);
	return { id: `skill:${ skill.id }`, grupo: 'Skills', texto: `${ mayuscula(skill.nombre) } ${ nivel } · ${ avance }`, detalle };
}

/**
 * Las recetas que enseña la práctica de la skill (API-5 de `specs/archivo/aprender-recetas.md`), con su nivel y marcando las que el
 * actor ya conoce: `Practice teaches: arrows (level 1, known), short bow (level 2).`. Sin ninguna, `undefined`.
 */
function textoDeLoQueEnsena(actor: Entidad, skill: DatosSkill): string | undefined {
	const recetas = recetasQueEnsenaLaPractica(skill.id);
	if (recetas.length === 0) return undefined;
	const lista = recetas.map((receta) => (
		`${ loQueHaceLaReceta(receta) } (level ${ receta.conPractica }${ conoceReceta(actor, receta) ? ', known' : '' })`
	));
	return `Practice teaches: ${ lista.join(', ') }.`;
}

/** `+3 a Puntería, +3 a Crítico`. */
function textoDeBonificaciones(skill: DatosSkill, nivel: number): string {
	return modificadoresDeLaSkill(skill, nivel)
		.map(({ stat, valor }) => `${ valor < 0 ? '-' : '+' }${ Math.abs(valor) } to ${ NOMBRES_DE_STATS[stat] }`)
		.join(', ');
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}

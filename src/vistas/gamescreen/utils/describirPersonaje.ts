import { DatosSkill } from '../../../datos/esquemas/skills';
import type Entidad from '../../../entidades/Entidad';
import { RegistroDeSkills } from '../../../entidades/skills/RegistroDeSkills';
import { Skills, aplicaAhora, modificadoresDeLaSkill } from '../../../entidades/skills/Skills';
import { ATRIBUTOS, Stat, Stats } from '../../../entidades/stats/stats';
import { NOMBRES_DE_STATS, describirStat, marcaDeCambio } from './describirStat';

/** Los grupos de la pantalla del personaje, en orden (SKI-2). */
export const GRUPOS_DEL_PERSONAJE = ['Atributos', 'Combate', 'Otros', 'Habilidades'] as const;
export type GrupoDelPersonaje = typeof GRUPOS_DEL_PERSONAJE[number];

const STATS_DE_COMBATE: readonly Stat[] = ['punteria', 'esquiva', 'armadura', 'critico'];
const OTROS_STATS: readonly Stat[] = ['saludMaxima', 'pesoMaximo', 'velocidad', 'rangoVision', 'aprendizaje'];

/** Qué hace cada stat, en una frase para el jugador. */
export const DESCRIPCIONES_DE_STATS: Record<Stat, string> = {
	STR: 'Suma al daño de tus golpes y a cuánto puedes cargar.',
	DEX: 'Da puntería y esquiva.',
	INT: 'Te hace aprender más rápido: da aprendizaje.',
	CUN: 'Da más chance de golpes críticos.',
	WIS: 'Todavía no se usa.',
	CON: 'Da vida máxima.',
	saludMaxima: 'Cuánta vida tienes con la salud llena.',
	pesoMaximo: 'Cuántos kg puedes cargar, contando lo que llevas puesto.',
	velocidad: 'Qué tan rápido actúas: con más, cada acción tarda menos.',
	rangoVision: 'Hasta cuántos tiles ves.',
	punteria: 'Cada punto por encima de la esquiva del enemigo suma 5 % a la chance de acertarle.',
	esquiva: 'Cada punto por encima de la puntería del enemigo le resta 5 % a la chance de que te acierte.',
	armadura: 'Lo que le resta a cada golpe que recibes.',
	critico: 'La chance, en %, de que un golpe haga el doble de daño.',
	aprendizaje: 'Cuánto aprendes al practicar una habilidad, en %.',
};

/** Cuándo da su bonificación cada tipo de skill, al final de `Por nivel: ...`. */
const CUANDO_APLICA: Record<DatosSkill['aplica'], string> = {
	ataque: ', al pelear con ella',
	equipo: ', con un item de esta habilidad puesto',
	siempre: '',
};

/** Una línea de la pantalla del personaje: el texto de la lista y lo que se ve al resaltarla. */
export type LineaDelPersonaje = {
	id: string,
	grupo: GrupoDelPersonaje,
	texto: string,
	detalle: string[],
};

/**
 * Lo que muestra la pantalla del personaje (SKI-2): los stats por grupo, con su valor y su explicación, y las skills
 * de los datos con su nivel y su práctica. Solo lee al actor.
 */
export function vistaDelPersonaje(actor: Entidad): LineaDelPersonaje[] {
	return [
		...ATRIBUTOS.map((stat) => lineaDeStat(actor, stat, 'Atributos')),
		...STATS_DE_COMBATE.map((stat) => lineaDeStat(actor, stat, 'Combate')),
		...OTROS_STATS.map((stat) => lineaDeStat(actor, stat, 'Otros')),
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
	const avance = hasta === null ? 'máximo' : `${ Math.floor(fraccion * 100) } %`;
	const detalle = [
		skill.descripcion,
		`Por nivel: ${ textoDeBonificaciones(skill, 1) }${ CUANDO_APLICA[skill.aplica] }.`,
	];
	if (nivel > 0) {
		detalle.push(`Con el nivel ${ nivel }: ${ textoDeBonificaciones(skill, nivel) }.`);
		if (!aplicaAhora(actor, skill)) {
			detalle.push('Ahora no la usas.');
		}
	}
	detalle.push(hasta === null
		? 'Nivel máximo.'
		: `Práctica: ${ Math.floor(experiencia) } de ${ hasta } para el nivel ${ nivel + 1 }.`);
	return { id: `skill:${ skill.id }`, grupo: 'Habilidades', texto: `${ mayuscula(skill.nombre) } ${ nivel } · ${ avance }`, detalle };
}

/** `+3 a Puntería, +3 a Crítico`. */
function textoDeBonificaciones(skill: DatosSkill, nivel: number): string {
	return modificadoresDeLaSkill(skill, nivel)
		.map(({ stat, valor }) => `${ valor < 0 ? '-' : '+' }${ Math.abs(valor) } a ${ NOMBRES_DE_STATS[stat] }`)
		.join(', ');
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}

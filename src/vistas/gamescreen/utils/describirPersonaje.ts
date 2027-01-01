import { DatosSkill } from '../../../datos/esquemas/skills';
import { conoceReceta, recetasQueEnsenaLaPractica } from '../../../entidades/crafteo/conocimiento';
import { loQueHaceLaReceta } from '../../../entidades/crafteo/crafteo';
import { DESCUENTO_POR_REPUTACION, REPUTACION_PARA_EL_DESCUENTO } from '../../../entidades/comercio';
import { FACCION_DE_LAS_ALDEAS } from '../../../entidades/encargos/fallar';
import type Entidad from '../../../entidades/Entidad';
import { Actitud } from '../../../datos/esquemas/facciones';
import { Facciones, actitudDeValor } from '../../../entidades/Facciones';
import { razaDe } from '../../../entidades/razas/razas';
import { UMBRAL_ALIADO, UMBRAL_HOSTIL, reputacionCon } from '../../../entidades/reputacion';
import { RegistroDeSkills } from '../../../entidades/skills/RegistroDeSkills';
import { Skills, aplicaAhora, modificadoresDeLaSkill } from '../../../entidades/skills/Skills';
import { ATRIBUTOS, Stat, Stats } from '../../../entidades/stats/stats';
import { traitsDe, traitsInnatos } from '../../../entidades/traits/traits';
import { hechizosConocidos } from '../../../entidades/magia/conocimiento';
import { describirHechizo, nombreDelHechizo } from './describirHechizo';
import { CARGA_MAXIMA } from '../../../entidades/encumbrance';
import { cargaParaElSidebar, nombreDelEncumbrance, penalidadPorLaCarga } from './describirCarga';
import { lineasDelCuerpo } from './describirCuerpo';
import { describirRaza } from './describirRaza';
import { NOMBRES_DE_STATS, describirStat, marcaDeCambio } from './describirStat';
import { describirTrait } from './describirTrait';
import { describirTrasfondo } from './describirTrasfondo';
import { trasfondoDe } from '../../../entidades/trasfondos/trasfondos';
import { nivelPorTiempo } from '../../../mapa/nivelDelMundo';
import { diasSobrevividos, Tiempo } from '../../../utils/tiempo/Tiempo';

/**
 * Los grupos de la pantalla del personaje, en orden (SKI-2; la raza, RAI-3 de `specs/archivo/26-razas.md`; los traits, TRI-3 de
 * `specs/archivo/27-traits.md`; el trasfondo, CRI-4 de `specs/archivo/28-creacion-de-personaje.md`; la reputación, ALDI-6 de
 * `specs/archivo/32-aldeas-npc-y-comercio.md`).
 */
export const GRUPOS_DEL_PERSONAJE = ['Race', 'Background', 'Traits', 'Reputation', 'Body', 'Attributes', 'Combat', 'Stealth', 'Other', 'Skills', 'Spells'] as const;
export type GrupoDelPersonaje = typeof GRUPOS_DEL_PERSONAJE[number];

/** Una pestaña de la pantalla del personaje (MEN-3 de `specs/mejoras-menores.md`): sus grupos y lo que dice sin ninguna línea. */
export type PestañaDelPersonaje = { id: string; nombre: string; grupos: readonly GrupoDelPersonaje[]; vacia: string };

/** Las pestañas, en orden. Cada grupo está en una sola (un test lo verifica). */
export const PESTAÑAS_DEL_PERSONAJE: readonly PestañaDelPersonaje[] = [
	{ id: 'stats', nombre: 'Stats', grupos: ['Attributes', 'Combat', 'Stealth', 'Other'], vacia: '' },
	{ id: 'skills', nombre: 'Skills', grupos: ['Skills'], vacia: 'You haven\'t discovered any skills yet. You discover them by doing things.' },
	{ id: 'cuerpo', nombre: 'Body', grupos: ['Body'], vacia: 'There\'s nothing to tell about your body.' },
	{ id: 'origen', nombre: 'Background', grupos: ['Race', 'Background', 'Traits', 'Reputation'], vacia: 'There\'s nothing to tell about your past.' },
	{ id: 'hechizos', nombre: 'Spells', grupos: ['Spells'], vacia: 'You don\'t know any spells yet.' },
];

const STATS_DE_COMBATE: readonly Stat[] = ['punteria', 'esquiva', 'armadura', 'critico', 'staminaMaxima', 'recuperacionDeStamina', 'estorbo'];
const STATS_DE_SIGILO: readonly Stat[] = ['sigilo', 'percepcion'];
const OTROS_STATS: readonly Stat[] = ['saludMaxima', 'pesoMaximo', 'velocidad', 'rangoVision', 'visionEnLaOscuridad', 'aprendizaje', 'ritmoDeRecoleccion', 'pesca', 'forzarCerraduras', 'ritmoDeCrafteo', 'alerta', 'abrigo', 'manaMaximo', 'regeneracionDeMana', 'lanzarHechizos', 'cupoDePersonas', 'cupoDeAnimales'];

/** Qué hace cada stat, en una frase para el jugador. */
export const DESCRIPCIONES_DE_STATS: Record<Stat, string> = {
	STR: 'Adds to the damage of your blows, to how much you can carry and to your stamina.',
	DEX: 'Gives accuracy and dodge.',
	INT: 'Makes you learn faster and cast spells better: gives learning, mana and spellcasting.',
	CUN: 'Gives a higher chance of critical hits, and stealth: it helps you go unnoticed.',
	WIS: 'Gives alertness (the chance of waking up when an enemy comes near), perception, mana and mana recovery.',
	CON: 'Gives max health, stamina and stamina recovery.',
	saludMaxima: 'How much health you have when fully healed.',
	pesoMaximo: 'How many kg you can carry, counting what you are wearing.',
	velocidad: 'How fast you act: the higher it is, the less time each action takes.',
	rangoVision: 'How many tiles away you can see.',
	visionEnLaOscuridad: 'How many tiles away you can see without light.',
	punteria: 'Each point above the enemy\'s dodge adds 5 % to your chance to hit it.',
	esquiva: 'Each point above the enemy\'s accuracy takes 5 % from its chance to hit you.',
	armadura: 'How much it takes from each blow you receive, wherever it lands. Each piece of armor adds to the parts it covers: see Body.',
	critico: 'The chance, in %, that a blow deals double damage.',
	aprendizaje: 'How much you learn when practicing a skill, in %.',
	ritmoDeRecoleccion: 'How fast you chop, dig and gather, in %: the higher it is, the less time it takes.',
	pesca: 'How much it adds, in %, to the chance of a bite each time you try. Fishing raises it.',
	forzarCerraduras: 'Your skill at picking locks, in %: the lock\'s difficulty is taken from it.',
	ritmoDeCrafteo: 'How fast you craft, in %: each crafting skill adds to it only for its own recipes.',
	alerta: 'The chance, in %, of waking up each moment an enemy is near while you sleep.',
	abrigo: 'How many °C your clothes add to the temperature you feel. Being wet takes from it.',
	manaMaximo: 'How much mana you have when it is full. Spells spend it.',
	regeneracionDeMana: 'How much mana you recover each minute.',
	lanzarHechizos: 'Your chance, in %, of casting a spell, before its difficulty: each school of magic adds to it only for its own spells.',
	sigilo: 'How hard it is for enemies to notice you.',
	percepcion: 'How quickly you notice someone sneaking around.',
	staminaMaxima: 'Fighting, running and swimming spend stamina. With less than a quarter you are winded, and with none, spent: you hit and dodge worse.',
	recuperacionDeStamina: 'How much stamina you recover each second, unless you fought, ran or swam.',
	estorbo: 'How much your armor gets in the way. Each point takes 1 dodge, 2 stealth and 2 spellcasting, and makes everything that tires you cost 5 % more stamina.',
	cupoDePersonas: 'How many people can follow you at once. Speechcraft raises it.',
	cupoDeAnimales: 'How many animals can follow you at once, not counting the ones you ride. Animal handling raises it.',
};

/** Cuándo da su bonificación cada tipo de skill, al final de `Por nivel: ...`. */
const CUANDO_APLICA: Record<DatosSkill['aplica'], string> = {
	ataque: ', when fighting with it',
	equipo: ', with an item of this skill equipped',
	siempre: '',
	crafteo: ', when crafting its recipes',
	hechizo: ', when casting its spells',
};

/** Una línea de la pantalla del personaje: el texto de la lista y lo que se ve al resaltarla. */
export type LineaDelPersonaje = {
	id: string,
	grupo: GrupoDelPersonaje,
	texto: string,
	detalle: string[],
};

/**
 * Lo de arriba de la pantalla del personaje (AMI-1 de `specs/archivo/58-amenaza-creciente.md`): los días sobrevividos y cuánto subió con el
 * tiempo el peligro de lo que falta explorar.
 */
export function lineasDeSupervivencia(transcurrido = Tiempo.obtenerTranscurrido()): string[] {
	return [
		`Day ${ diasSobrevividos(transcurrido) } of your survival`,
		`Unexplored lands grow more dangerous with time: +${ nivelPorTiempo(transcurrido) } danger.`,
	];
}

/**
 * Lo que muestra la pantalla del personaje (SKI-2): la raza, si tiene, con lo que cambia (RAI-3 de `specs/archivo/26-razas.md`), sus traits,
 * con los innatos marcados (TRI-3 de `specs/archivo/27-traits.md`), los stats
 * por grupo, con su valor y su explicación, y las skills que descubrió (MEN-4 de `specs/mejoras-menores.md`) con su nivel y su práctica. Solo lee al actor.
 */
export function vistaDelPersonaje(actor: Entidad): LineaDelPersonaje[] {
	const raza = razaDe(actor);
	const trasfondo = trasfondoDe(actor);
	const innatos = traitsInnatos(actor.raza);
	return [
		...(raza ? [{ id: 'raza', grupo: 'Race' as const, texto: mayuscula(raza.nombre), detalle: [raza.descripcion, ...describirRaza(raza)] }] : []),
		...(trasfondo ? [{
			id: 'trasfondo', grupo: 'Background' as const, texto: mayuscula(trasfondo.nombre), detalle: [trasfondo.descripcion, ...describirTrasfondo(trasfondo)],
		}] : []),
		...traitsDe(actor).map((trait): LineaDelPersonaje => ({
			id: `trait:${ trait.id }`,
			grupo: 'Traits',
			texto: `${ mayuscula(trait.nombre) }${ innatos.includes(trait.id) ? ' (innate)' : '' }`,
			detalle: [trait.descripcion, ...describirTrait(trait)],
		})),
		...lineasDeReputacion(actor),
		// PCI-2 de `specs/archivo/50-partes-del-cuerpo.md`.
		...lineasDelCuerpo(actor).map((linea): LineaDelPersonaje => ({ ...linea, grupo: 'Body' })),
		...ATRIBUTOS.map((stat) => lineaDeStat(actor, stat, 'Attributes')),
		...STATS_DE_COMBATE.map((stat) => lineaDeStat(actor, stat, 'Combat')),
		...STATS_DE_SIGILO.map((stat) => lineaDeStat(actor, stat, 'Stealth')),
		lineaDeEncumbrance(actor),
		...OTROS_STATS.map((stat) => lineaDeStat(actor, stat, 'Other')),
		...RegistroDeSkills.todas().filter(({ id }) => Skills.descubierta(actor, id)).map((skill) => lineaDeSkill(actor, skill)),
		// Los hechizos que conoce (APHI-6 de `specs/archivo/35-aprender-hechizos.md`), con lo que se sabe de cada uno.
		...hechizosConocidos(actor).map((hechizo): LineaDelPersonaje => ({
			id: `hechizo:${ hechizo.id }`,
			grupo: 'Spells',
			texto: `${ nombreDelHechizo(hechizo) } · ${ hechizo.costo } mp`,
			detalle: describirHechizo(actor, hechizo),
		})),
	];
}

/** Cómo se dice cada actitud en la línea de la reputación. */
const NOMBRES_DE_ACTITUDES: Record<Actitud, string> = { aliado: 'ally', neutral: 'neutral', hostil: 'hostile' };

/**
 * La reputación con cada facción que no es implacable ni la propia (RB-13 de `specs/archivo/reputacion-bidireccional.md`), con su
 * valor y su actitud: `Villagers: -50 (hostile)`, en el orden de los datos.
 */
function lineasDeReputacion(actor: Entidad): LineaDelPersonaje[] {
	return Facciones.todas().filter(({ id, implacable }) => !implacable && id !== actor.faccion).map(({ id, nombre }) => {
		const valor = reputacionCon(actor, id);
		return {
			id: `reputacion:${ id }`,
			grupo: 'Reputation',
			texto: `${ mayuscula(nombre) }: ${ valor } (${ NOMBRES_DE_ACTITUDES[actitudDeValor(valor)] })`,
			detalle: [
				'How the faction sees you. It drops when you attack one of them.',
				...(id === FACCION_DE_LAS_ALDEAS ? ['It rises when you do jobs for their villages, and drops when you fail them.'] : []),
				`At ${ UMBRAL_HOSTIL } or less, they are hostile to you; at ${ UMBRAL_ALIADO } or more, they are your allies.`,
				...(id === FACCION_DE_LAS_ALDEAS
					? [`At ${ REPUTACION_PARA_EL_DESCUENTO } or more, their merchants charge you ${ DESCUENTO_POR_REPUTACION }% less and pay you ${ DESCUENTO_POR_REPUTACION }% more.`]
					: []),
			],
		};
	});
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

/** Cuánto carga de más (STMI-3 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`): `Encumbrance: none`, `Encumbrance: overloaded`. */
function lineaDeEncumbrance(actor: Entidad): LineaDelPersonaje {
	const penalidad = penalidadPorLaCarga(actor);
	return {
		id: 'encumbrance',
		grupo: 'Other',
		texto: `Encumbrance: ${ nombreDelEncumbrance(actor) ?? 'none' }`,
		detalle: [
			`You can carry up to ${ CARGA_MAXIMA } times your max weight, but over it you are slower and tire faster.`,
			`${ cargaParaElSidebar(actor).texto }${ penalidad ? `: ${ penalidad }` : '' }`,
		],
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
 * Las recetas que enseña la práctica de la skill (API-5 de `specs/archivo/22-aprender-recetas.md`), con su nivel y marcando las que el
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

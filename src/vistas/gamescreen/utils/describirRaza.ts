import { Actitud } from '../../../datos/esquemas/facciones';
import { DatosRaza } from '../../../datos/esquemas/razas';
import { Facciones, actitudDeValor } from '../../../entidades/Facciones';
import { RegistroDeNecesidades } from '../../../entidades/necesidades/RegistroDeNecesidades';
import { RegistroDeSkills } from '../../../entidades/skills/RegistroDeSkills';
import { RegistroDeTraits } from '../../../entidades/traits/RegistroDeTraits';
import { DatosModificador } from '../../../datos/esquemas/componentes';
import { NOMBRES_DE_STATS } from './describirStat';

/** Cómo se dice que la raza no tiene una necesidad y que la siente más rápido o más despacio (`hungry`). */
const NECESIDADES: Record<string, { sin: string, adjetivo: string }> = {
	hunger: { sin: 'Never needs to eat.', adjetivo: 'hungry' },
	thirst: { sin: 'Never needs to drink.', adjetivo: 'thirsty' },
	fatigue: { sin: 'Never needs to sleep.', adjetivo: 'tired' },
};

/** Cómo trata una facción a los de la raza, con su nombre (`Predators`). */
const ACTITUDES: Record<Actitud, (faccion: string) => string> = {
	aliado: (faccion) => `${ faccion } are your allies.`,
	neutral: (faccion) => `${ faccion } leave you alone unless provoked.`,
	hostil: (faccion) => `${ faccion } are hostile to you.`,
};

/**
 * Lo que cambia la raza (RAI-2 de `specs/archivo/26-razas.md`), una línea por cosa y en el orden de los datos: los stats
 * (`+2 Constitution`), sus traits innatos (`Innate: dark sight.`, TRI-2 de `specs/archivo/27-traits.md`), las skills con que empieza, el
 * ritmo de las necesidades y cómo la tratan las facciones. Lo usan la ventana de partida nueva y la pantalla del personaje.
 */
export function describirRaza(raza: DatosRaza): string[] {
	return [
		...(raza.modificadores ?? []).map(lineaDeModificador),
		...(raza.traits ?? []).map((id) => `Innate: ${ RegistroDeTraits.existe(id) ? RegistroDeTraits.obtener(id).nombre : id }.`),
		...Object.entries(raza.skills ?? {}).map(([id, nivel]) => `Starts with ${ nombreDeSkill(id) } ${ nivel }.`),
		...lineasDeNecesidades(raza.necesidades),
		...Object.entries(raza.relaciones ?? {}).map(([id, valor]) => ACTITUDES[actitudDeValor(valor)](mayuscula(Facciones.obtener(id)?.nombre ?? id))),
	];
}

/** Un modificador de stat, como lo cambia la raza o un trait: `+2 Constitution`, `×0.5 Alertness`. */
export function lineaDeModificador({ stat, tipo, valor }: DatosModificador): string {
	return tipo === 'suma'
		? `${ valor < 0 ? '-' : '+' }${ numero(Math.abs(valor)) } ${ NOMBRES_DE_STATS[stat] }`
		: `×${ numero(valor) } ${ NOMBRES_DE_STATS[stat] }`;
}

/** El ritmo de cada necesidad que cambia (`Gets hungry 25 % slower.`, `Never needs to sleep.`), en el orden de los datos. */
export function lineasDeNecesidades(necesidades: Record<string, number> | undefined): string[] {
	return Object.entries(necesidades ?? {}).filter(([, factor]) => factor !== 1).map(([id, factor]) => lineaDeNecesidad(id, factor));
}

function lineaDeNecesidad(id: string, factor: number): string {
	const textos = NECESIDADES[id];
	const nombre = RegistroDeNecesidades.existe(id) ? RegistroDeNecesidades.obtener(id).nombre : id;
	if (factor === 0) return textos?.sin ?? `No ${ nombre }.`;
	const porcentaje = Math.round(Math.abs(1 - factor) * 100);
	const sentido = factor < 1 ? 'slower' : 'faster';
	return textos ? `Gets ${ textos.adjetivo } ${ porcentaje } % ${ sentido }.` : `${ mayuscula(nombre) } grows ${ porcentaje } % ${ sentido }.`;
}

function nombreDeSkill(id: string): string {
	return RegistroDeSkills.existe(id) ? RegistroDeSkills.obtener(id).nombre : id;
}

/** Sin decimales de más: 1.1, no 1.1000000001. */
function numero(valor: number): string {
	return String(Math.round(valor * 100) / 100);
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}

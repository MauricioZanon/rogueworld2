import { RangoDeDaño, ataqueDe, rangoDeDaño } from '../../../entidades/combate';
import Entidad from '../../../entidades/Entidad';
import { Ranura, itemsEquipados, simularEquipo } from '../../../entidades/equipo';
import Item from '../../../entidades/Item';
import { ATRIBUTOS, STATS_DERIVADOS, Stat, Stats } from '../../../entidades/stats/stats';
import { CombateMostrado } from '../../../store/store';
import { NOMBRES_DE_STATS, describirStat } from './describirStat';

/** Cómo se llama cada ranura en la interfaz. */
export const NOMBRES_DE_RANURAS: Record<Ranura, string> = {
	manoPrincipal: 'Mano principal',
	manoSecundaria: 'Mano secundaria',
	cabeza: 'Cabeza',
	torso: 'Torso',
	piernas: 'Piernas',
	pies: 'Pies',
	espalda: 'Espalda',
};

/** La ranura en una frase: `No llevas nada para la cabeza.` */
export const RANURAS_EN_FRASE: Record<Ranura, string> = {
	manoPrincipal: 'la mano principal',
	manoSecundaria: 'la mano secundaria',
	cabeza: 'la cabeza',
	torso: 'el torso',
	piernas: 'las piernas',
	pies: 'los pies',
	espalda: 'la espalda',
};

/** Los stats que se comparan, en el orden en que se muestran: primero los de combate. */
const STATS_COMPARADOS: readonly Stat[] = [
	'armadura', 'esquiva', 'punteria', 'critico',
	...ATRIBUTOS,
	...STATS_DERIVADOS.filter((stat) => !['armadura', 'esquiva', 'punteria', 'critico'].includes(stat)),
];

export function textoDelRango({ min, max }: RangoDeDaño): string {
	return min === max ? String(min) : `${ min }–${ max }`;
}

/**
 * Qué cambia si el actor se pone el item, respecto de lo que lleva (EQI-4): el daño (`Daño 3–7 (ahora 1–4)`) y cada
 * stat que cambia (`Armadura 2 (ahora 0)`), con los valores efectivos. Sin cambios, una lista vacía.
 */
export function compararConLoEquipado(actor: Entidad, item: Item): string[] {
	const simulado = simularEquipo(actor, item);
	const lineas: string[] = [];
	const ahora = textoDelRango(rangoDeDaño(actor));
	const despues = textoDelRango(rangoDeDaño(simulado));
	if (ahora !== despues) {
		lineas.push(`Daño ${ despues } (ahora ${ ahora })`);
	}
	STATS_COMPARADOS.forEach((stat) => {
		const antes = Stats.valor(actor, stat);
		const valor = Stats.valor(simulado, stat);
		if (valor !== antes) {
			lineas.push(`${ NOMBRES_DE_STATS[stat] } ${ valor } (ahora ${ antes })`);
		}
	});
	return lineas;
}

/** El ataque del actor en una línea: `Ataque 3–7 (short sword)`, o `Ataque 1–4 (sin arma)`. */
export function textoDelAtaque(actor: Entidad): string {
	const { arma } = ataqueDe(actor);
	return `Ataque ${ textoDelRango(rangoDeDaño(actor)) } (${ arma ? arma.nombreComp.nombre : 'sin arma' })`;
}

/** El ataque y la armadura del jugador para el sidebar (EQI-6). */
export function combateParaElSidebar(jugador: Entidad): CombateMostrado {
	return {
		ataque: textoDelAtaque(jugador),
		armadura: `Armadura ${ Stats.valor(jugador, 'armadura') }`,
		explicacionArmadura: describirStat(jugador, 'armadura'),
	};
}

/** Lo que lleva puesto un actor, para describirlo (EQI-7): `Lleva: rusty dagger, wooden shield`, o `null` si nada. */
export function loQueLleva(actor: Entidad): string | null {
	const items = itemsEquipados(actor);
	return items.length > 0 ? `Lleva: ${ items.map((item) => item.nombreComp.nombre).join(', ') }` : null;
}

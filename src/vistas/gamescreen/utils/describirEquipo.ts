import { RangoDeDaño, ataqueADistancia, ataqueDe, rangoDeDaño } from '../../../entidades/combate';
import { armaADistancia, municionPara, nombreDeLaMunicion } from '../../../entidades/distancia';
import Entidad from '../../../entidades/Entidad';
import { Ranura, itemsEquipados, simularEquipo } from '../../../entidades/equipo';
import Item from '../../../entidades/Item';
import { ATRIBUTOS, STATS_DERIVADOS, Stat, Stats } from '../../../entidades/stats/stats';
import { CombateMostrado } from '../../../store/store';
import { armaduraPorParte, cambiosDeArmadura } from './describirCuerpo';
import { NOMBRES_DE_STATS, describirStat } from './describirStat';

/** Cómo se llama cada ranura en la interfaz. */
export const NOMBRES_DE_RANURAS: Record<Ranura, string> = {
	manoPrincipal: 'Main hand',
	manoSecundaria: 'Off hand',
	cabeza: 'Head',
	torso: 'Torso',
	brazos: 'Arms',
	piernas: 'Legs',
	pies: 'Feet',
	espalda: 'Back',
	cuello: 'Neck',
	anillo: 'Ring',
};

/** La ranura en una frase: `No llevas nada para la cabeza.` */
export const RANURAS_EN_FRASE: Record<Ranura, string> = {
	manoPrincipal: 'the main hand',
	manoSecundaria: 'the off hand',
	cabeza: 'the head',
	torso: 'the torso',
	brazos: 'the arms',
	piernas: 'the legs',
	pies: 'the feet',
	espalda: 'the back',
	cuello: 'the neck',
	anillo: 'a finger',
};

/** Los stats que se comparan, en el orden en que se muestran: primero los de combate. La armadura, aparte: es de cada parte. */
const STATS_COMPARADOS: readonly Stat[] = [
	'esquiva', 'punteria', 'critico',
	...ATRIBUTOS,
	...STATS_DERIVADOS.filter((stat) => !['armadura', 'esquiva', 'punteria', 'critico'].includes(stat)),
];

export function textoDelRango({ min, max }: RangoDeDaño): string {
	return min === max ? String(min) : `${ min }–${ max }`;
}

/**
 * Qué cambia si el actor se pone el item, respecto de lo que lleva (EQI-4): el daño (`Daño 3–7 (ahora 1–4)`) y cada
 * stat que cambia (`Dodge 6 (now 10)`), con los valores efectivos, y la armadura en las partes en que cambia (`Armor: Torso 2 (now 0)`, PCA-3 de
 * `specs/archivo/50-partes-del-cuerpo.md`). Sin cambios, una lista vacía.
 */
export function compararConLoEquipado(actor: Entidad, item: Item): string[] {
	const simulado = simularEquipo(actor, item);
	const lineas: string[] = [];
	const ahora = textoDelRango(rangoDeDaño(actor));
	const despues = textoDelRango(rangoDeDaño(simulado));
	if (ahora !== despues) {
		lineas.push(`Damage ${ despues } (now ${ ahora })`);
	}
	const armadura = cambiosDeArmadura(actor, simulado);
	if (armadura) {
		lineas.push(`Armor: ${ armadura }`);
	}
	STATS_COMPARADOS.forEach((stat) => {
		const antes = Stats.valor(actor, stat);
		const valor = Stats.valor(simulado, stat);
		if (valor !== antes) {
			lineas.push(`${ NOMBRES_DE_STATS[stat] } ${ valor } (now ${ antes })`);
		}
	});
	return lineas;
}

/** El ataque del actor en una línea: `Ataque 3–7 (short sword)`, o `Ataque 1–4 (sin arma)`. */
export function textoDelAtaque(actor: Entidad): string {
	const { arma } = ataqueDe(actor);
	return `Attack ${ textoDelRango(rangoDeDaño(actor)) } (${ arma ? arma.nombreComp.nombre : 'unarmed' })`;
}

/** El ataque y la armadura del jugador para la ventana de equipo (EQI-6). */
export function resumenDeCombate(jugador: Entidad): CombateMostrado {
	return {
		ataque: textoDelAtaque(jugador),
		armadura: `Armor: ${ armaduraPorParte(jugador) }`,
		explicacionArmadura: `What a blow loses where it lands: the armor on that part and what protects the whole body (${ describirStat(jugador, 'armadura') }).`,
		...(armaADistancia(jugador) ? { distancia: textoDelDisparo(jugador) } : {}),
	};
}

/** El disparo del arma a distancia de la mano (DII-6), con lo que suma la munición que saldría: `Ranged 3–7 (9 arrows)`, o `(no arrows)` sin munición. */
function textoDelDisparo(jugador: Entidad): string {
	const arma = armaADistancia(jugador);
	const municion = municionPara(jugador);
	const cuantas = municion ? `${ municion.cantidad === 1 ? '1 ' : '' }${ municion.nombreConCantidad() }` : `no ${ nombreDeLaMunicion(arma) }`;
	return `Ranged ${ textoDelRango(ataqueADistancia(jugador, municion).daño) } (${ cuantas })`;
}

/** Lo que lleva puesto un actor, para describirlo (EQI-7): `Lleva: rusty dagger, wooden shield`, o `null` si nada. */
export function loQueLleva(actor: Entidad): string | null {
	const items = itemsEquipados(actor);
	return items.length > 0 ? `Carries: ${ items.map((item) => item.nombreComp.nombre).join(', ') }` : null;
}

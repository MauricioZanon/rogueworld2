import RNG from '../utils/RNG/RNG';
import type Entidad from './Entidad';
import { itemEn } from './equipo';
import type Item from './Item';
import { Stats } from './stats/stats';

/**
 * Las fórmulas del combate cuerpo a cuerpo (spec `specs/archivo/combate-con-stats.md`). Todo sale de stats
 * (`punteria`, `esquiva`, `armadura`, `critico`, `STR`), así que el equipo, los efectos y los traits los cambian con
 * modificadores. `Acciones.atacar` usa `resolverAtaque`; la interfaz y la peligrosidad, las funciones puras.
 */

/** El ataque de un actor sin `combateComp`. */
export const DAÑO_DESARMADO_POR_DEFECTO = Object.freeze({ min: 1, max: 2 });
/** La chance de acertar con la misma puntería que la esquiva del defensor. */
export const CHANCE_BASE_DE_ACERTAR = 0.75;
/** Lo que suma (o resta) a la chance de acertar cada punto de diferencia entre la puntería y la esquiva. */
export const CHANCE_POR_PUNTO = 0.05;
/** Nunca es seguro acertar ni fallar. */
export const CHANCE_MINIMA_DE_ACERTAR = 0.05;
export const CHANCE_MAXIMA_DE_ACERTAR = 0.95;
/** El tope de la chance de crítico. */
export const CHANCE_MAXIMA_DE_CRITICO = 0.25;
/** Un crítico multiplica el daño, antes de la armadura. */
export const MULTIPLICADOR_DE_CRITICO = 2;

/** Las tiradas de un ataque: en el juego salen del `RNG`; los tests las fijan. */
export type Dados = {
	/** De 0 a 1 (sin incluirlo): acierta si es menor que la chance. */
	acierto: () => number,
	/** Un entero entre `min` y `max`, los dos incluidos. */
	daño: (min: number, max: number) => number,
	/** De 0 a 1 (sin incluirlo): es crítico si es menor que la chance. */
	critico: () => number,
};

export type ResultadoDeAtaque = {
	acerto: boolean,
	critico: boolean,
	/** La tirada de daño, antes de la fuerza, el crítico y la armadura (0 si falló). */
	tirada: number,
	/** El daño que recibe el defensor (0 si falló o si la armadura lo absorbió entero). */
	daño: number,
	/** Cuánto del golpe frenó la armadura. */
	absorbido: number,
};

export type RangoDeDaño = { min: number, max: number };

const DADOS_DEL_RNG: Dados = {
	acierto: () => RNG.getRandom(),
	daño: (min, max) => RNG.getRandomEntre(min, max),
	critico: () => RNG.getRandom(),
};

function entre(valor: number, minimo: number, maximo: number): number {
	return Math.min(maximo, Math.max(minimo, valor));
}

/** La tirada de daño del ataque natural, antes de la fuerza. */
export function dañoDesarmado(atacante: Entidad): RangoDeDaño {
	return atacante.combateComp?.dañoDesarmado ?? DAÑO_DESARMADO_POR_DEFECTO;
}

/** Con qué ataca: la tirada de daño (antes de la fuerza) y el arma, si tiene una puesta. */
export type Ataque = { daño: RangoDeDaño, arma?: Item };

/**
 * El ataque del actor (spec `specs/archivo/equipo.md`, EQC-1): el del arma que tiene en la mano principal o, sin arma, el
 * natural.
 */
export function ataqueDe(atacante: Entidad): Ataque {
	const arma = itemEn(atacante, 'manoPrincipal');
	return arma?.armaComp ? { daño: arma.armaComp.daño, arma } : { daño: dañoDesarmado(atacante) };
}

/** Lo que la fuerza suma (o resta) a cada golpe: `⌊(STR − 10) / 2⌋`. */
export function bonificacionDeFuerza(atacante: Entidad): number {
	return Math.floor((Stats.valor(atacante, 'STR') - 10) / 2);
}

/** De 0 a 1. */
export function chanceDeAcertar(atacante: Entidad, defensor: Entidad): number {
	const diferencia = Stats.valor(atacante, 'punteria') - Stats.valor(defensor, 'esquiva');
	return entre(CHANCE_BASE_DE_ACERTAR + (CHANCE_POR_PUNTO * diferencia), CHANCE_MINIMA_DE_ACERTAR, CHANCE_MAXIMA_DE_ACERTAR);
}

/** De 0 a 1: el stat `critico` está en %. */
export function chanceDeCritico(atacante: Entidad): number {
	return Math.min(CHANCE_MAXIMA_DE_CRITICO, Stats.valor(atacante, 'critico') / 100);
}

/** El daño de un golpe sin crítico ni armadura: la tirada más la fuerza, como mínimo 1. */
function dañoDelGolpe(tirada: number, bonificacion: number): number {
	return Math.max(1, tirada + bonificacion);
}

/** El daño de un golpe que acierta, sin crítico ni armadura. */
export function rangoDeDaño(atacante: Entidad): RangoDeDaño {
	const { min, max } = ataqueDe(atacante).daño;
	const bonificacion = bonificacionDeFuerza(atacante);
	return { min: dañoDelGolpe(min, bonificacion), max: dañoDelGolpe(max, bonificacion) };
}

/** Lo que le llega al defensor de un golpe que acertó: con el crítico y la armadura. */
function aplicarArmadura(golpe: number, armadura: number): { daño: number, absorbido: number } {
	const absorbido = Math.min(golpe, armadura);
	return { daño: golpe - absorbido, absorbido };
}

/**
 * Tira un ataque del atacante al defensor, sin cambiar nada. Consume del `RNG` (si no se pasan `dados`), en orden,
 * la tirada de acierto y, si acierta, la del daño y la del crítico.
 */
export function resolverAtaque(atacante: Entidad, defensor: Entidad, dados: Dados = DADOS_DEL_RNG): ResultadoDeAtaque {
	if (dados.acierto() >= chanceDeAcertar(atacante, defensor)) {
		return { acerto: false, critico: false, tirada: 0, daño: 0, absorbido: 0 };
	}
	const { min, max } = ataqueDe(atacante).daño;
	const tirada = dados.daño(min, max);
	const critico = dados.critico() < chanceDeCritico(atacante);
	const golpe = dañoDelGolpe(tirada, bonificacionDeFuerza(atacante)) * (critico ? MULTIPLICADOR_DE_CRITICO : 1);
	return { acerto: true, critico, tirada, ...aplicarArmadura(golpe, Stats.valor(defensor, 'armadura')) };
}

/** El daño promedio de un ataque (contando los fallos, los críticos y la armadura), sin azar. */
export function dañoEsperado(atacante: Entidad, defensor: Entidad): number {
	const { min, max } = ataqueDe(atacante).daño;
	const bonificacion = bonificacionDeFuerza(atacante);
	const armadura = Stats.valor(defensor, 'armadura');
	const chanceCritico = chanceDeCritico(atacante);
	let total = 0;
	for (let tirada = min; tirada <= max; tirada++) {
		const golpe = dañoDelGolpe(tirada, bonificacion);
		total += ((1 - chanceCritico) * aplicarArmadura(golpe, armadura).daño)
			+ (chanceCritico * aplicarArmadura(golpe * MULTIPLICADOR_DE_CRITICO, armadura).daño);
	}
	return chanceDeAcertar(atacante, defensor) * total / (max - min + 1);
}

/** Qué tan peligroso parece un actor para el jugador (ver `peligrosidad`). */
export const PELIGROSIDADES = ['inofensivo', 'masDebil', 'parejo', 'masFuerte', 'mortal'] as const;
export type Peligrosidad = typeof PELIGROSIDADES[number];

/**
 * Los topes de la razón entre los turnos que tarda el jugador en matar al actor y los que tarda el actor en matar al
 * jugador: por debajo de cada uno, esa peligrosidad (por encima del último, `mortal`).
 */
const TOPES_DE_PELIGROSIDAD: [number, Peligrosidad][] = [
	[0.1, 'inofensivo'],
	[0.6, 'masDebil'],
	[1.5, 'parejo'],
	[4, 'masFuerte'],
];

/** Cuántos turnos tarda, en promedio, el atacante en matar al defensor con la vida que tiene. */
function turnosParaMatar(atacante: Entidad, defensor: Entidad): number {
	const esperado = dañoEsperado(atacante, defensor);
	return esperado > 0 ? Math.max(0, defensor.statsComp?.salud?.actual ?? 0) / esperado : Infinity;
}

/**
 * Qué tan peligroso es el actor para el jugador, con valores esperados (sin azar) y la vida actual de los dos. Si no
 * le puede hacer daño al jugador, es inofensivo; si el jugador no se lo puede hacer a él, mortal.
 */
export function peligrosidad(actor: Entidad, jugador: Entidad): Peligrosidad {
	const delActor = turnosParaMatar(actor, jugador);
	if (delActor === Infinity) return 'inofensivo';
	const delJugador = turnosParaMatar(jugador, actor);
	if (delJugador === Infinity) return 'mortal';
	const razon = delJugador / delActor;
	return TOPES_DE_PELIGROSIDAD.find(([tope]) => razon < tope)?.[1] ?? 'mortal';
}

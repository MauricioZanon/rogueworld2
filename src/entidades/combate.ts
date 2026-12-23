import type { DatosAlGolpear, TipoDeDaño } from '../datos/esquemas/componentes';
import type { DatosParte } from '../datos/esquemas/cuerpos';
import Mapa from '../mapa/Mapa';
import { estaIluminado } from '../utils/FOV/luz';
import RNG from '../utils/RNG/RNG';
import { armaduraEn, armadurasPorTamaño, dañoParaMatar, destruiria, noPuedeEmpuñar, partesDe } from './cuerpo';
import { estaRoto, factorDeDaño } from './durabilidad';
import type Entidad from './Entidad';
import { itemEn } from './equipo';
import type Item from './Item';
import { contraLosRasgos, ContraLosRasgos } from './rasgos';
import { PARTE_TORSO } from './RegistroDeCuerpos';
import { Stats } from './stats/stats';

/**
 * Las fórmulas del combate cuerpo a cuerpo (spec `specs/archivo/09-combate-con-stats.md`). Todo sale de stats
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
/**
 * Lo que pierde la chance de acertar por cada tile de distancia después del primero (spec
 * `specs/archivo/13-ataques-a-distancia.md`): a 8 tiles, 21 %. Un golpe cuerpo a cuerpo está siempre a 1.
 */
export const PENALIZACION_POR_DISTANCIA = 0.03;
/** El tope de la chance de crítico. */
export const CHANCE_MAXIMA_DE_CRITICO = 0.25;
/** Un crítico multiplica el daño, antes de la armadura. */
export const MULTIPLICADOR_DE_CRITICO = 2;

/** Por cuánto multiplica el golpe un arma o una munición de plata (flag `PLATA`) contra un `NO_MUERTO`, antes de la armadura (MTL-4 de `specs/archivo/60-materiales-y-equipo.md`). */
export const MULTIPLICADOR_CONTRA_NO_MUERTOS = 1.5;

/** Las tiradas de un ataque: en el juego salen del `RNG`; los tests las fijan. */
export type Dados = {
	/** De 0 a 1 (sin incluirlo): acierta si es menor que la chance. */
	acierto: () => number,
	/** Un entero entre `min` y `max`, los dos incluidos. */
	daño: (min: number, max: number) => number,
	/**
	 * El id de la parte del defensor en que pega, de las de su cuerpo (PCG-2 de `specs/archivo/50-partes-del-cuerpo.md`). Sin el campo (unos dados de
	 * un test), el torso.
	 */
	parte?: (partes: readonly DatosParte[]) => string,
	/** De 0 a 1 (sin incluirlo): es crítico si es menor que la chance. */
	critico: () => number,
	/**
	 * De 0 a 1 (sin incluirlo), una por entrada de `alGolpear`: hiere si es menor que su chance (HERC-2 de
	 * `specs/archivo/19-heridas-y-enfermedades.md`). Sin el campo (unos dados de un test), nunca hiere.
	 */
	herida?: () => number,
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
	/** Los efectos que le aplica el golpe (las heridas de `alGolpear`), sin repetir; vacío si falló, no hizo daño o mata. */
	efectos: string[],
	/** La parte en que pegó, si acertó y el defensor tiene partes. */
	parte?: string,
	/** El defensor resiste ese tipo de daño (CRR-2 de `specs/archivo/61-criaturas.md`). */
	resistido?: true,
	/** El defensor casi no lo sintió: no es de plata ni mágico, o lo que pida su `soloLoDaña` (CRR-3). */
	atraviesa?: true,
};

export type RangoDeDaño = { min: number, max: number };

const DADOS_DEL_RNG: Dados = {
	acierto: () => RNG.getRandom(),
	daño: (min, max) => RNG.getRandomEntre(min, max),
	parte: (partes) => parteAlAzar(partes, RNG.getRandom()),
	critico: () => RNG.getRandom(),
	herida: () => RNG.getRandom(),
};

/** La parte que le toca a esa tirada (de 0 a 1), con su tamaño como peso. */
function parteAlAzar(partes: readonly DatosParte[], tirada: number): string {
	let resto = tirada * partes.reduce((total, { tamaño }) => total + tamaño, 0);
	for (const { id, tamaño } of partes) {
		if (resto < tamaño) return id;
		resto -= tamaño;
	}
	return partes[partes.length - 1].id;
}

/** Dónde pega el golpe: la parte de los dados, o `undefined` si el defensor no tiene partes (no tira). */
function dondePega(defensor: Entidad, dados: Dados): string | undefined {
	const partes = partesDe(defensor);
	if (partes.length === 0) return undefined;
	return dados.parte ? dados.parte(partes) : PARTE_TORSO;
}

function entre(valor: number, minimo: number, maximo: number): number {
	return Math.min(maximo, Math.max(minimo, valor));
}

/** La tirada de daño del ataque natural, antes de la fuerza. */
export function dañoDesarmado(atacante: Entidad): RangoDeDaño {
	return atacante.combateComp?.dañoDesarmado ?? DAÑO_DESARMADO_POR_DEFECTO;
}

/** Cómo ataca: un golpe, un disparo (con un arma a distancia) o un item arrojado. */
export type TipoDeAtaque = 'cuerpoACuerpo' | 'disparo' | 'arrojar';

/**
 * Con qué ataca: la tirada de daño (antes de la fuerza), el arma (la que tiene en la mano, en un golpe o un disparo, o
 * el item arrojado), cómo ataca, si el daño suma la bonificación de fuerza (un disparo no: la fuerza es del arco) y lo que
 * hace el golpe además del daño (`alGolpear`, HERC-1 de `specs/archivo/19-heridas-y-enfermedades.md`: la daga sangra). `plata` y `magico`, si
 * lo que pega (el arma, lo arrojado o la munición) es de plata o está encantado (los flags `PLATA` y `ENCANTADO`).
 */
export type Ataque = {
	daño: RangoDeDaño, arma?: Item, tipo: TipoDeAtaque, conFuerza: boolean, alGolpear?: DatosAlGolpear, tipoDeDaño?: TipoDeDaño, plata?: true, magico?: true,
};

/** Cómo lastima un arma que no lo dice, por su skill (PCD-4 de `specs/archivo/50-partes-del-cuerpo.md`): las demás golpean. */
export const TIPO_DE_DAÑO_POR_SKILL: Readonly<Record<string, TipoDeDaño>> = Object.freeze({
	short_blades: 'corte', long_blades: 'corte', axes: 'corte', spears: 'perforacion', bows: 'perforacion', blunt_weapons: 'contundente', throwing: 'contundente',
});

/** Cómo lastima el ataque (PCD-4): lo que dicen los datos, lo de la skill del arma o, sin arma, contundente. Golpear con un arco no perfora. */
export function tipoDeDañoDe({ tipoDeDaño, arma, tipo }: Ataque): TipoDeDaño {
	if (tipoDeDaño) return tipoDeDaño;
	const datos = arma?.armaComp;
	if (!datos || (datos.disparo && tipo !== 'disparo')) return 'contundente';
	return datos.tipoDeDaño ?? TIPO_DE_DAÑO_POR_SKILL[datos.skill] ?? 'contundente';
}

/** El daño de un item arrojado sin `arrojadizoComp` (un pan, una moneda). */
export const DAÑO_ARROJADO_POR_DEFECTO = Object.freeze({ min: 1, max: 2 });

/**
 * El ataque cuerpo a cuerpo del actor (spec `specs/archivo/10-equipo.md`, EQC-1): el del arma que tiene en la mano principal
 * o, sin arma, el natural. Con un arma a dos manos que no puede empuñar por un brazo inutilizado, también el natural (PCC-4 de
 * `specs/archivo/50-partes-del-cuerpo.md`), y con una rota (DUG-3 de `specs/archivo/54-desgaste-y-reparacion.md`).
 */
export function ataqueDe(atacante: Entidad): Ataque {
	const arma = itemEn(atacante, 'manoPrincipal');
	return arma?.armaComp && !estaRoto(arma) && !noPuedeEmpuñar(atacante, arma)
		? { daño: arma.armaComp.daño, arma, tipo: 'cuerpoACuerpo', conFuerza: true, ...conAlGolpear(arma.armaComp.alGolpear), ...conPlata(arma) }
		: {
			daño: dañoDesarmado(atacante), tipo: 'cuerpoACuerpo', conFuerza: true, ...conAlGolpear(atacante.combateComp?.alGolpear),
			...(atacante.combateComp?.tipoDeDaño ? { tipoDeDaño: atacante.combateComp.tipoDeDaño } : {}),
		};
}

/**
 * El disparo del arma a distancia que tiene en la mano principal (sin la fuerza), o `null` si no tiene una. Con la `municion`, más lo que
 * suma ella (`municionComp`, ARMA-2 de `specs/archivo/60-materiales-y-equipo.md`).
 */
export function ataqueADistancia(atacante: Entidad, municion?: Item | null): Ataque | null {
	const arma = itemEn(atacante, 'manoPrincipal');
	const disparo = arma?.armaComp?.disparo;
	if (!disparo) return null;
	const suma = municion?.municionComp?.daño ?? 0;
	const daño = suma ? { min: disparo.daño.min + suma, max: disparo.daño.max + suma } : disparo.daño;
	return { daño, arma, tipo: 'disparo', conFuerza: false, ...conAlGolpear(disparo.alGolpear), ...conPlata(municion) };
}

/** Lo que hace arrojar el item: su `arrojadizoComp` o `DAÑO_ARROJADO_POR_DEFECTO`, más la fuerza. */
export function ataqueArrojando(item: Item): Ataque {
	// Una daga rota se arroja como cualquier cosa (DUG-3).
	if (estaRoto(item)) return { daño: DAÑO_ARROJADO_POR_DEFECTO, arma: item, tipo: 'arrojar', conFuerza: true, tipoDeDaño: 'contundente' };
	return {
		daño: item.arrojadizoComp?.daño ?? DAÑO_ARROJADO_POR_DEFECTO, arma: item, tipo: 'arrojar', conFuerza: true,
		...conAlGolpear(item.arrojadizoComp?.alGolpear),
		...(item.arrojadizoComp?.tipoDeDaño ? { tipoDeDaño: item.arrojadizoComp.tipoDeDaño } : {}),
		...conPlata(item),
	};
}

/** Los campos `plata` y `magico` del ataque, solo si lo que pega es de plata o está encantado. */
function conPlata(item: Item | null | undefined): { plata?: true, magico?: true } {
	return { ...(item?.flags.has('PLATA') ? { plata: true } : {}), ...(item?.flags.has('ENCANTADO') ? { magico: true } : {}) };
}

/** El campo `alGolpear` del ataque, solo si tiene: así un ataque sin heridas sigue siendo igual a uno sin el campo. */
function conAlGolpear(alGolpear: DatosAlGolpear | undefined): { alGolpear?: DatosAlGolpear } {
	return alGolpear?.length ? { alGolpear } : {};
}

/** Lo que la fuerza suma (o resta) a cada golpe: `⌊(STR − 10) / 2⌋`. */
export function bonificacionDeFuerza(atacante: Entidad): number {
	return Math.floor((Stats.valor(atacante, 'STR') - 10) / 2);
}

/** La `punteria` con que ataca ahora: la de quien no soporta la luz (el troglodita, CRS-2 de `specs/archivo/61-criaturas.md`) baja en un tile iluminado. */
export function punteriaDe(atacante: Entidad): number {
	const punteria = Stats.valor(atacante, 'punteria');
	const molestia = atacante.visionComp?.molestaLaLuz;
	return molestia && atacante.posicion && estaIluminado(Mapa.obtenerTile(atacante.posicion)) ? punteria - molestia : punteria;
}

/**
 * De 0 a 1, a esa distancia (en tiles; un golpe, a 1). Contra un defensor desprevenido (un golpe a traición, SIGT-2 de
 * `specs/archivo/39-sigilo.md`), su esquiva cuenta 0.
 */
export function chanceDeAcertar(atacante: Entidad, defensor: Entidad, distancia = 1, desprevenido = false): number {
	const esquiva = desprevenido ? 0 : Stats.valor(defensor, 'esquiva');
	const diferencia = punteriaDe(atacante) - esquiva;
	const penalizacion = PENALIZACION_POR_DISTANCIA * Math.max(0, distancia - 1);
	return entre(CHANCE_BASE_DE_ACERTAR + (CHANCE_POR_PUNTO * diferencia) - penalizacion, CHANCE_MINIMA_DE_ACERTAR, CHANCE_MAXIMA_DE_ACERTAR);
}

/** De 0 a 1: el stat `critico` está en %. */
export function chanceDeCritico(atacante: Entidad): number {
	return Math.min(CHANCE_MAXIMA_DE_CRITICO, Stats.valor(atacante, 'critico') / 100);
}

/**
 * El daño de un golpe sin crítico ni armadura: la tirada más la fuerza, menos lo que pierde el arma por estar gastada (DUG-2 de
 * `specs/archivo/54-desgaste-y-reparacion.md`), como mínimo 1.
 */
function dañoDelGolpe(tirada: number, bonificacion: number, arma: Item | undefined): number {
	return Math.max(1, Math.round(Math.max(1, tirada + bonificacion) * factorDeDaño(arma)));
}

/** Lo que hacen los rasgos del defensor con el ataque (CRR-2 y CRR-3 de `specs/archivo/61-criaturas.md`). */
function rasgosContra(defensor: Entidad, ataque: Ataque): ContraLosRasgos {
	return contraLosRasgos(defensor, { tipo: tipoDeDañoDe(ataque), plata: ataque.plata, magico: ataque.magico });
}

/** El golpe contra ese defensor: la plata hace más a un no muerto (MTL-4), y sus rasgos lo cambian. Puede quedar en 0. */
function golpeContra(defensor: Entidad | undefined, ataque: Ataque, golpe: number): number {
	if (!defensor) return golpe;
	const plata = ataque.plata && defensor.flags.has('NO_MUERTO') ? MULTIPLICADOR_CONTRA_NO_MUERTOS : 1;
	return Math.round(golpe * plata * rasgosContra(defensor, ataque).factor);
}

/** Lo que suma la fuerza al ataque: nada si es un disparo. */
function bonificacionDelAtaque(atacante: Entidad, ataque: Ataque): number {
	return ataque.conFuerza ? bonificacionDeFuerza(atacante) : 0;
}

/** El daño de un ataque que acierta (por defecto, el cuerpo a cuerpo), sin crítico ni armadura. Con el `defensor`, contra él. */
export function rangoDeDaño(atacante: Entidad, ataque: Ataque = ataqueDe(atacante), defensor?: Entidad): RangoDeDaño {
	const bonificacion = bonificacionDelAtaque(atacante, ataque);
	const conTirada = (tirada: number): number => golpeContra(defensor, ataque, dañoDelGolpe(tirada, bonificacion, ataque.arma));
	return { min: conTirada(ataque.daño.min), max: conTirada(ataque.daño.max) };
}

/** Lo que le llega al defensor de un golpe que acertó: con el crítico y la armadura. */
function aplicarArmadura(golpe: number, armadura: number): { daño: number, absorbido: number } {
	const absorbido = Math.min(golpe, armadura);
	return { daño: golpe - absorbido, absorbido };
}

/**
 * Con qué ataca, desde qué distancia y si el defensor está desprevenido (`estaDesprevenido` en `sigilo.ts`): por defecto, un golpe
 * cuerpo a cuerpo (`ataqueDe`), a 1 tile, a alguien que lo espera.
 */
export type OpcionesDeAtaque = { ataque?: Ataque, distancia?: number, desprevenido?: boolean };

/**
 * Tira un ataque del atacante al defensor, sin cambiar nada. Consume del `RNG` (si no se pasan `dados`), en orden,
 * la tirada de acierto y, si acierta, la del daño, la de la parte en que pega (si el defensor tiene), la del crítico y, si hace daño sin matar y no es crítico, una por
 * cada entrada de `alGolpear` del ataque (las heridas). Contra un desprevenido (`opciones.desprevenido`, SIGT-2 de
 * `specs/archivo/39-sigilo.md`), su esquiva cuenta 0 y, cuerpo a cuerpo, el golpe es crítico sin tirar (no consume esa tirada). Para un ataque arrojado, el atacante tiene que ser
 * la vista del ataque (`vistaDelAtaque` en `distancia.ts`), que tiene la bonificación de la skill de arrojar.
 */
export function resolverAtaque(atacante: Entidad, defensor: Entidad, dados: Dados = DADOS_DEL_RNG, opciones: OpcionesDeAtaque = {}): ResultadoDeAtaque {
	const ataque = opciones.ataque ?? ataqueDe(atacante);
	const desprevenido = !!opciones.desprevenido;
	if (dados.acierto() >= chanceDeAcertar(atacante, defensor, opciones.distancia, desprevenido)) {
		return { acerto: false, critico: false, tirada: 0, daño: 0, absorbido: 0, efectos: [] };
	}
	const { min, max } = ataque.daño;
	const tirada = dados.daño(min, max);
	const parte = dondePega(defensor, dados);
	const critico = (desprevenido && ataque.tipo === 'cuerpoACuerpo') || dados.critico() < chanceDeCritico(atacante);
	const golpe = golpeContra(defensor, ataque, dañoDelGolpe(tirada, bonificacionDelAtaque(atacante, ataque), ataque.arma)) * (critico ? MULTIPLICADOR_DE_CRITICO : 1);
	const { daño, absorbido } = aplicarArmadura(golpe, armaduraEn(defensor, parte));
	const mata = parte ? destruiria(defensor, parte, daño) : daño >= (defensor.statsComp?.salud?.actual ?? Infinity);
	const efectos = daño > 0 && !mata ? tirarHeridas(ataque.alGolpear ?? [], critico, dados) : [];
	const { resistido, atraviesa } = rasgosContra(defensor, ataque);
	return {
		acerto: true, critico, tirada, daño, absorbido, efectos, ...(parte ? { parte } : {}), ...(resistido ? { resistido } : {}), ...(atraviesa ? { atraviesa } : {}),
	};
}

/**
 * Los efectos que aplica un golpe que hizo daño y no mata (HERC-2): por cada entrada de `alGolpear`, en orden, una
 * tirada de `dados.herida` contra su chance; con un crítico, todas sin tirar. Sin `dados.herida`, ninguna.
 */
function tirarHeridas(alGolpear: DatosAlGolpear, critico: boolean, dados: Dados): string[] {
	const efectos = new Set<string>();
	alGolpear.forEach(({ chance, efectos: ids }) => {
		if (critico || (dados.herida !== undefined && dados.herida() < chance / 100)) {
			ids.forEach((id) => efectos.add(id));
		}
	});
	return [...efectos];
}

/**
 * El daño promedio de un ataque (contando los fallos, los críticos y la armadura de cada parte, con su tamaño como peso: PCA-2 de
 * `specs/archivo/50-partes-del-cuerpo.md`), sin azar.
 */
export function dañoEsperado(atacante: Entidad, defensor: Entidad, opciones: OpcionesDeAtaque = {}): number {
	const ataque = opciones.ataque ?? ataqueDe(atacante);
	const { min, max } = ataque.daño;
	const bonificacion = bonificacionDelAtaque(atacante, ataque);
	const armaduras = armadurasPorTamaño(defensor);
	const queEntra = (golpe: number): number => armaduras.reduce((total, { armadura, peso }) => total + (peso * aplicarArmadura(golpe, armadura).daño), 0);
	const chanceCritico = chanceDeCritico(atacante);
	let total = 0;
	for (let tirada = min; tirada <= max; tirada++) {
		const golpe = golpeContra(defensor, ataque, dañoDelGolpe(tirada, bonificacion, ataque.arma));
		total += ((1 - chanceCritico) * queEntra(golpe)) + (chanceCritico * queEntra(golpe * MULTIPLICADOR_DE_CRITICO));
	}
	return chanceDeAcertar(atacante, defensor, opciones.distancia) * total / (max - min + 1);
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

/** Cuántos turnos tarda, en promedio, el atacante en matar al defensor a golpes, como está ahora. */
function turnosParaMatar(atacante: Entidad, defensor: Entidad): number {
	const esperado = dañoEsperado(atacante, defensor);
	return esperado > 0 ? dañoParaMatar(defensor) / esperado : Infinity;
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
	return peligrosidadDeLaRazon(delJugador / delActor);
}

function peligrosidadDeLaRazon(razon: number): Peligrosidad {
	return TOPES_DE_PELIGROSIDAD.find(([tope]) => razon < tope)?.[1] ?? 'mortal';
}

/**
 * Qué tan peligrosos son varios actores a la vez para el jugador (HBB-3 de `specs/archivo/48-herramientas-de-balance.md`), con
 * valores esperados: el jugador los mata de a uno, en ese orden, mientras le pegan todos los que siguen vivos. La razón es la vida
 * que perdería por la que tiene; con un solo actor, la misma que `peligrosidad`.
 */
export function peligrosidadDeGrupo(actores: readonly Entidad[], jugador: Entidad): Peligrosidad {
	if (actores.length === 1) return peligrosidad(actores[0], jugador);
	const dañosDelGrupo = actores.map((actor) => dañoEsperado(actor, jugador));
	if (dañosDelGrupo.every((daño) => daño <= 0)) return 'inofensivo';
	const vida = dañoParaMatar(jugador);
	if (vida <= 0) return 'mortal';
	let dañoRecibido = 0;
	for (let i = 0; i < actores.length; i++) {
		const turnos = turnosParaMatar(jugador, actores[i]);
		if (turnos === Infinity) return 'mortal';
		const dañoDeLosVivos = dañosDelGrupo.slice(i).reduce((total, daño) => total + daño, 0);
		dañoRecibido += turnos * dañoDeLosVivos;
	}
	return peligrosidadDeLaRazon(dañoRecibido / vida);
}

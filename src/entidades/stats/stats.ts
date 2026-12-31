import { modificadoresDelDolor } from '../dolor';
import type Entidad from '../Entidad';
import { modificadoresDeEncumbrance, nivelPorCarga, pesoCargado } from '../encumbrance';
import { STATS_POR_ESTORBO, modificadoresDelEstorbo } from '../estorbo';
import { fuentesDelEscudoInutil, modificadoresDelCuerpo } from '../partes';
import { modificadoresDeRaza } from '../razas/razas';
import { modificadoresPorElGrupo } from '../sigiloDelGrupo';
import { modificadoresDeSkills } from '../skills/bonificaciones';
import { modificadoresDeTraits } from '../traits/traits';
import { DERIVADOS } from './derivados';
import { Atributo, ExplicacionDeStat, Modificador, ParteDeStat, Stat, esAtributo } from './tipos';

export * from './tipos';

/** Margen para los errores de redondeo al multiplicar decimales (12 × 1.15...). */
const EPSILON = 1e-9;

const SIN_FUENTES: readonly string[] = [];
/** Los stats que se leen con un decimal. */
const CON_DECIMAL: ReadonlySet<Stat> = new Set<Stat>(['recuperacionDeStamina']);

/**
 * La única puerta de entrada a los stats: todo lo que usa un stat lo lee con `Stats.valor`, que suma los
 * modificadores de la instancia a la base (la de los datos, o la fórmula de un derivado). Funciona con cualquier
 * `Entidad`, así que también con las armadas a mano en los tests.
 */
export const Stats = {

	/** El valor efectivo: `(base + sumas) × multiplicadores`, redondeado hacia abajo (ver `redondear`) y nunca menor que el mínimo. */
	valor(entidad: Entidad, stat: Stat): number {
		return soloElValor(entidad, stat);
	},

	/** El valor y de dónde sale: la base y cada modificador, en el orden en que se agregaron. */
	explicar,

	/**
	 * La base de un atributo en la definición, sin lo elegido al crear al personaje (CRP-2 de `specs/archivo/28-creacion-de-personaje.md`): la
	 * creación de personaje elige alrededor de ella.
	 */
	baseDeLaDefinicion(entidad: Entidad, atributo: Atributo): number {
		return entidad.statsComp?.base?.[atributo] ?? 0;
	},

	/** Agrega el modificador al estado de la entidad. Si la vida máxima baja de la actual, la actual baja con ella. */
	agregarModificador(entidad: Entidad, modificador: Modificador): void {
		entidad.modificadores = [...(entidad.modificadores ?? []), { ...modificador }];
		ajustarSalud(entidad);
	},

	/** Quita todos los modificadores guardados de la fuente y devuelve cuántos quitó (los de las skills no se quitan). */
	quitarModificadores(entidad: Entidad, fuente: string): number {
		const antes = entidad.modificadores ?? [];
		entidad.modificadores = antes.filter((modificador) => modificador.fuente !== fuente);
		ajustarSalud(entidad);
		return antes.length - entidad.modificadores.length;
	},

};

/**
 * El `valor` de `explicar`, sin armar la explicación: la misma cuenta, en el mismo orden. Se lee decenas de veces por turno de cada actor, y con las
 * partes y sus textos era un tercio de lo que tardaba un turno.
 */
function soloElValor(entidad: Entidad, stat: Stat): number {
	const { valor: base, minimo } = baseDe(entidad, stat);
	const escudoInutil = stat === 'esquiva' ? fuentesDelEscudoInutil(entidad, () => soloElValor(entidad, 'saludMaxima')) : SIN_FUENTES;
	let suma = base;
	let producto = 1;
	const contar = (modificadores: readonly Modificador[], salvo: readonly string[]): void => {
		for (const { stat: suStat, tipo, valor, fuente } of modificadores) {
			if (suStat !== stat || salvo.includes(fuente)) continue;
			if (tipo === 'suma') suma += valor;
			else producto *= valor;
		}
	};
	contar(modificadoresDeRaza(entidad), SIN_FUENTES);
	contar(modificadoresDeTraits(entidad), SIN_FUENTES);
	if (entidad.modificadores) contar(entidad.modificadores, escudoInutil);
	contar(modificadoresDeSkills(entidad, stat), escudoInutil);
	contar(modificadoresPorLoQueLleva(entidad, stat), SIN_FUENTES);
	contar(modificadoresPorLoQueSufre(entidad, stat), SIN_FUENTES);
	return Math.max(minimo, redondear(stat, suma * producto));
}

function explicar(entidad: Entidad, stat: Stat): ExplicacionDeStat {
	const { valor: base, descripcion, minimo } = baseDe(entidad, stat);
	const partes: ParteDeStat[] = [{ tipo: 'base', valor: base, descripcion }];
	const delStat = (modificadores: Modificador[]): Modificador[] => modificadores.filter((modificador) => modificador.stat === stat);
	// Los de la raza y los de los traits van primero y son lo natural del personaje: cuentan en `base` (RAZ-2 de
	// `specs/archivo/26-razas.md`, TRA-2 de `specs/archivo/27-traits.md`).
	const deLaRaza = delStat([...modificadoresDeRaza(entidad), ...modificadoresDeTraits(entidad)]);
	// Los de las skills no se guardan: salen del nivel y del equipo en cada lectura (ver `skills/bonificaciones.ts`).
	const deLosDatos = delStat([...(entidad.modificadores ?? []), ...modificadoresDeSkills(entidad)]);
	const otros = [...sinElEscudoInutil(entidad, stat, deLosDatos), ...modificadoresPorLoQueLleva(entidad, stat), ...modificadoresPorLoQueSufre(entidad, stat)];
	[...deLaRaza, ...otros].forEach((modificador) => {
		partes.push({ tipo: modificador.tipo, valor: modificador.valor, nombre: modificador.nombre, fuente: modificador.fuente });
	});
	const calculado = redondear(stat, aplicar(base, [...deLaRaza, ...otros]));
	if (calculado < minimo) {
		partes.push({ tipo: 'minimo', valor: minimo });
	}
	const natural = redondear(stat, aplicar(base, deLaRaza));
	return { stat, valor: Math.max(minimo, calculado), base: Math.max(minimo, natural), partes };
}

/**
 * Los que salen de lo que lleva, que tampoco se guardan (spec `specs/archivo/49-stamina-encumbrance-y-velocidad.md`): el estorbo de la armadura
 * (ESB-2) y el encumbrance, que solo cambia la `velocidad` (CRG-1). Lo que vende un mercader no lo lleva encima.
 */
function modificadoresPorLoQueLleva(entidad: Entidad, stat: Stat): Modificador[] {
	if (STATS_POR_ESTORBO[stat]) {
		const delEstorbo = modificadoresDelEstorbo(stat, soloElValor(entidad, 'estorbo'));
		// Quienes lo siguen lo hacen notar más (SEO-7 de `specs/archivo/66-seguidores.md`).
		return stat === 'sigilo' ? [...delEstorbo, ...modificadoresPorElGrupo(entidad)] : delEstorbo;
	}
	if (stat !== 'velocidad' || !entidad.inventarioComp || entidad.comercio) return [];
	return modificadoresDeEncumbrance(nivelPorCarga(pesoCargado(entidad), soloElValor(entidad, 'pesoMaximo')));
}

/**
 * Los de las partes dañadas del cuerpo (PCC-1 de `specs/archivo/50-partes-del-cuerpo.md`) y los del dolor (DLR-3), que tampoco se guardan. La vida
 * máxima, de la que sale la resistencia de las partes, no depende de ninguno de los dos.
 */
function modificadoresPorLoQueSufre(entidad: Entidad, stat: Stat): Modificador[] {
	return [...modificadoresDelCuerpo(entidad, stat, () => soloElValor(entidad, 'saludMaxima')), ...modificadoresDelDolor(entidad, stat)];
}

/** Sin la esquiva del escudo si el actor no lo puede levantar (PCC-2): la del escudo y la de su skill. */
function sinElEscudoInutil(entidad: Entidad, stat: Stat, modificadores: Modificador[]): Modificador[] {
	if (stat !== 'esquiva') return modificadores;
	const fuentes = fuentesDelEscudoInutil(entidad, () => soloElValor(entidad, 'saludMaxima'));
	return fuentes.length ? modificadores.filter(({ fuente }) => !fuentes.includes(fuente)) : modificadores;
}

/**
 * Hacia abajo, al entero; los de `CON_DECIMAL`, al décimo (un +10 % sobre 3 no se notaría: COCI-3 de
 * `specs/archivo/55-agricultura-y-conservacion.md`).
 */
function redondear(stat: Stat, valor: number): number {
	const partes = CON_DECIMAL.has(stat) ? 10 : 1;
	return Math.floor((valor * partes) + EPSILON) / partes;
}

/** `(base + sumas) × multiplicadores`, sin redondear. */
function aplicar(base: number, modificadores: Modificador[]): number {
	let suma = base;
	let producto = 1;
	modificadores.forEach((modificador) => {
		if (modificador.tipo === 'suma') {
			suma += modificador.valor;
		} else {
			producto *= modificador.valor;
		}
	});
	return suma * producto;
}

function baseDe(entidad: Entidad, stat: Stat): { valor: number, descripcion: string, minimo: number } {
	if (esAtributo(stat)) {
		// La base es la de la definición más la elegida al crear al personaje (CRP-2 de `specs/archivo/28-creacion-de-personaje.md`).
		const valor = (entidad.statsComp?.base?.[stat] ?? 0) + (entidad.atributos?.[stat] ?? 0);
		return { valor, descripcion: `base ${ valor }`, minimo: 0 };
	}
	const derivado = DERIVADOS[stat];
	const { valor, descripcion } = derivado.base(entidad, (atributo) => Stats.valor(entidad, atributo));
	return { valor, descripcion, minimo: derivado.minimo };
}

/** La salud actual no puede pasar de la máxima: si un modificador la bajó, la actual baja con ella. */
function ajustarSalud(entidad: Entidad): void {
	const salud = entidad.statsComp?.salud;
	if (!salud) return;
	const maxima = Stats.valor(entidad, 'saludMaxima');
	if (salud.actual > maxima) {
		salud.actual = maxima;
	}
}

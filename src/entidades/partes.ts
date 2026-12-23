import type { DatosConsecuencia, DatosParte, EstadoConConsecuencias, Impedimento } from '../datos/esquemas/cuerpos';
import { RegistroDeEfectos } from './efectos/RegistroDeEfectos';
import type Entidad from './Entidad';
import { RegistroDeCuerpos } from './RegistroDeCuerpos';
import type { Modificador, Stat } from './stats/tipos';

/**
 * Las partes del cuerpo y lo que le hacen a los stats (spec `specs/archivo/50-partes-del-cuerpo.md`, puntos 2 y 4). Sin dependencias de `Stats`, que
 * lo importa: la resistencia de una parte sale de la vida máxima, y acá la recibe de quien llama. El resto del código usa `cuerpo.ts`,
 * que se la da.
 */

export type EstadoDeParte = 'sana' | EstadoConConsecuencias;

/** Desde qué fracción de su resistencia está en cada estado, del más grave al más leve. */
export const UMBRALES_DE_PARTE: readonly (readonly [EstadoConConsecuencias, number])[] = [['inutilizada', 1], ['malherida', 0.5], ['herida', 0.25]];

/** Cómo se dice cada estado, para el jugador. */
export const TEXTOS_DE_ESTADO: Readonly<Record<EstadoDeParte, string>> = Object.freeze({
	sana: 'unhurt', herida: 'hurt', malherida: 'badly hurt', inutilizada: 'disabled',
});

/** Margen para los errores de redondeo de las fracciones (0.6 × 50...). */
const EPSILON = 1e-9;

/** La fuente de los modificadores de una parte. */
export function fuenteDeLaParte(id: string): string {
	return `cuerpo:${ id }`;
}

/** Las partes de su cuerpo, en orden; vacío si no tiene (el cuerpo `simple`, una entidad armada a mano). */
export function partesDe(actor: Entidad): readonly DatosParte[] {
	return RegistroDeCuerpos.buscar(actor.cuerpo)?.partes ?? [];
}

/** La parte de su cuerpo con ese id, o `undefined`. */
export function parteDe(actor: Entidad, id: string | undefined): DatosParte | undefined {
	return id === undefined ? undefined : partesDe(actor).find((parte) => parte.id === id);
}

/** El daño acumulado en la parte. */
export function dañoEnParte(actor: Entidad, id: string): number {
	return actor.partes?.[id] ?? 0;
}

/** El estado que le da a una parte ese daño, con esa resistencia. */
export function estadoPorDaño(daño: number, resistencia: number): EstadoDeParte {
	if (daño <= 0) return 'sana';
	return UMBRALES_DE_PARTE.find(([, fraccion]) => daño + EPSILON >= fraccion * resistencia)?.[0] ?? 'sana';
}

/** Si un efecto de la parte la deja inutilizada (una fractura, entablillada o no). */
export function estaInutilizadaPorUnEfecto(actor: Entidad, id: string): boolean {
	return (actor.efectos ?? []).some((activo) => activo.parte === id && !!RegistroDeEfectos.obtener(activo.id).inutiliza);
}

/** El estado de la parte: el de su daño o, con una fractura, inutilizada. */
export function estadoConVidaMaxima(actor: Entidad, parte: DatosParte, vidaMaxima: number): EstadoDeParte {
	if (estaInutilizadaPorUnEfecto(actor, parte.id)) return 'inutilizada';
	return estadoPorDaño(dañoEnParte(actor, parte.id), parte.resistencia * vidaMaxima);
}

/** Si hay algo que mirar: sin daño ni efectos en las partes, todas están sanas (casi siempre). */
function tieneAlgoEnLasPartes(actor: Entidad): boolean {
	return actor.partes !== undefined || !!actor.efectos?.some(({ parte }) => parte !== undefined);
}

/** Las consecuencias de cada parte que no está sana. Una vital no llega a inutilizada sin matar: como mucho, las de malherida. */
function consecuenciasDe(actor: Entidad, vidaMaxima: number): { parte: DatosParte, estado: EstadoConConsecuencias, consecuencia: DatosConsecuencia }[] {
	return partesDe(actor).flatMap((parte) => {
		const suyo = estadoConVidaMaxima(actor, parte, vidaMaxima);
		const estado = parte.vital && suyo === 'inutilizada' ? 'malherida' : suyo;
		const consecuencia = estado === 'sana' ? undefined : parte.consecuencias?.[estado];
		return estado === 'sana' || !consecuencia ? [] : [{ parte, estado, consecuencia }];
	});
}

/** Lo que le hace al actor esa parte en su estado, o `undefined` si está sana o no le hace nada. */
export function consecuenciaConVidaMaxima(actor: Entidad, id: string, vidaMaxima: number): DatosConsecuencia | undefined {
	return consecuenciasDe(actor, vidaMaxima).find(({ parte }) => parte.id === id)?.consecuencia;
}

/** Si la parte sirve para andar: inutilizada, no deja correr. */
function sirveParaAndar(parte: DatosParte): boolean {
	return !!parte.consecuencias?.inutilizada?.impide?.includes('correr');
}

/** Las partes con las que anda: las dos piernas, las cuatro patas. Un cuerpo sin partes, ninguna. */
export function partesParaAndar(actor: Entidad): readonly DatosParte[] {
	return partesDe(actor).filter(sirveParaAndar);
}

/** Si todas las partes con las que anda (las dos piernas, las cuatro patas) están inutilizadas: se arrastra (PCC-3). */
export function seArrastraConVidaMaxima(actor: Entidad, vidaMaxima: number): boolean {
	if (!tieneAlgoEnLasPartes(actor)) return false;
	const paraAndar = partesParaAndar(actor);
	return paraAndar.length > 0 && paraAndar.every((parte) => estadoConVidaMaxima(actor, parte, vidaMaxima) === 'inutilizada');
}

/**
 * Lo que las partes dañadas le cambian al stat (PCC-1): se calcula en cada lectura, no se guarda. `vidaMaxima` se pide solo si hace falta.
 * Al que se arrastra, la velocidad le queda en el mínimo del stat.
 */
export function modificadoresDelCuerpo(actor: Entidad, stat: Stat, vidaMaxima: () => number): Modificador[] {
	if (!tieneAlgoEnLasPartes(actor) || !statsQueCambia(partesDe(actor)).has(stat)) return [];
	const maxima = vidaMaxima();
	const modificadores = consecuenciasDe(actor, maxima).flatMap(({ parte, estado, consecuencia }): Modificador[] => (
		(consecuencia.modificadores ?? []).filter((modificador) => modificador.stat === stat)
			.map((modificador) => ({ ...modificador, fuente: fuenteDeLaParte(parte.id), nombre: `${ TEXTOS_DE_ESTADO[estado] } ${ parte.nombre }` }))
	));
	if (stat === 'velocidad' && seArrastraConVidaMaxima(actor, maxima)) {
		modificadores.push({ fuente: fuenteDeLaParte('legs'), nombre: 'can\'t stand', stat, tipo: 'multiplicador', valor: 0 });
	}
	return modificadores;
}

/** Los stats que cambia cada cuerpo, por su lista de partes: los datos son inmutables, y esto se pregunta en cada lectura de un stat. */
const STATS_POR_CUERPO = new WeakMap<readonly DatosParte[], ReadonlySet<Stat>>();

/** Los stats que cambia alguna consecuencia de esas partes. */
function statsQueCambia(partes: readonly DatosParte[]): ReadonlySet<Stat> {
	let stats = STATS_POR_CUERPO.get(partes);
	if (!stats) {
		stats = new Set(partes.flatMap(({ consecuencias }) => Object.values(consecuencias ?? {}).flatMap((una) => (una?.modificadores ?? []).map(({ stat }) => stat))));
		STATS_POR_CUERPO.set(partes, stats);
	}
	return stats;
}

/** La primera parte que, en su estado, impide eso, o `undefined` (PCC-2). */
export function parteQueImpideConVidaMaxima(actor: Entidad, que: Impedimento, vidaMaxima: () => number): DatosParte | undefined {
	if (!tieneAlgoEnLasPartes(actor)) return undefined;
	return consecuenciasDe(actor, vidaMaxima()).find(({ consecuencia }) => consecuencia.impide?.includes(que))?.parte;
}

/**
 * Las fuentes de los modificadores del escudo que no puede levantar (PCC-2): el escudo puesto y su skill, que entonces no dan esquiva. Vacío
 * si lo puede usar o no lleva uno.
 */
export function fuentesDelEscudoInutil(actor: Entidad, vidaMaxima: () => number): readonly string[] {
	const escudo = actor.inventarioComp?.equipo?.manoSecundaria;
	if (!escudo?.armaduraComp || !parteQueImpideConVidaMaxima(actor, 'escudo', vidaMaxima)) return [];
	const { skill } = escudo.armaduraComp;
	return [`equipo:${ escudo.idInstancia }`, ...(skill ? [`skill:${ skill }`] : [])];
}

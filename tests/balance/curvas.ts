import { aceptaNivel } from '../../src/datos/esquemas/niveles';
import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import { RegistroDeEncuentros } from '../../src/mapa/locaciones/RegistroDeEncuentros';
import { IdEntidad } from '../../src/types/types';
import { crearArena, Pelea, ResumenDeSimulacion } from './arena';
import { Politica } from './BotAI';

/**
 * Las curvas objetivo (HBC de `specs/archivo/48-herramientas-de-balance.md`): qué tan difícil tiene que ser cada pelea para el jugador con
 * el perfil del nivel del mundo, jugada por cada bot. `curvas.test.ts` las defiende en el CI y el reporte marca lo que queda afuera.
 */

/** Las peleas de cada curva en los tests, y cuánto se les perdona por el ruido de pocas muestras (en fracción: 10 puntos). */
export const PELEAS_DE_LAS_CURVAS = 100;
export const TOLERANCIA_DE_LAS_CURVAS = 0.1;

/** El enemigo con que se miden las curvas de cada nivel del mundo; los que faltan llegan con 60 y 61. */
const ENEMIGO_TIPICO: Readonly<Record<number, IdEntidad>> = { 1: 'goblin', 2: 'bandit', 3: 'bear', 4: 'necromancer' };

/** El enemigo típico de un nivel, o `null` si todavía no hay (60, 61). */
export function enemigoTipico(nivel: number): IdEntidad | null {
	return ENEMIGO_TIPICO[nivel] ?? null;
}

/**
 * Los enemigos que se encuentran en un nivel del mundo, sin repetir: el típico, los de los grupos de `encuentros.json` que lo aceptan y la
 * fauna de los biomas que pelea y lo acepta.
 */
export function enemigosDelNivel(nivel: number): IdEntidad[] {
	const deLosGrupos = RegistroDeEncuentros.todos()
		.filter(({ niveles }) => aceptaNivel(niveles, nivel))
		.flatMap(({ jefe, miembros }) => [...(jefe === undefined ? [] : [jefe]), ...miembros.map(({ id }) => id)]);
	const fauna = RegistroDeBiomas.todos()
		.flatMap((bioma) => bioma.fauna?.especies ?? [])
		.filter(({ id, niveles }) => aceptaNivel(niveles, nivel) && pelea(id));
	const tipico = enemigoTipico(nivel);
	return [...new Set([...(tipico ? [tipico] : []), ...deLosGrupos, ...fauna.map(({ id }) => id)])] as IdEntidad[];
}

/** Si un animal ataca, aunque sea cuando lo provocan: los que huyen de todos no son enemigos. */
function pelea(id: string): boolean {
	return Definiciones.obtener(id).aiComp.distanciaDeHuida === undefined;
}

/** El jefe de cada nivel: hasta las criaturas (61), ninguno. */
export const JEFES_POR_NIVEL: Readonly<Record<number, IdEntidad>> = {};

export function jefeDeNivel(nivel: number): IdEntidad | null {
	return JEFES_POR_NIVEL[nivel] ?? null;
}

/** Lo que se mide de un resumen: la fracción de victorias, la de victorias o escapes, o la mediana de la vida perdida. */
export type Medicion = 'victorias' | 'victoriasOEscapes' | 'vidaPerdida';
/** Un criterio: la medición entre `min` y `max` (fracciones, los dos incluidos). */
export type Criterio = { medicion: Medicion, min?: number, max?: number };

/** Una fila de la tabla de curvas: contra qué pelea el jugador de cada nivel y qué se espera de cada bot. */
export type Curva = {
	id: string,
	nombre: string,
	/** Los enemigos de la pelea del nivel, o `null` si el contenido todavía no la tiene, con el motivo. */
	enemigos: (nivel: number) => readonly IdEntidad[] | null,
	/** Si la sala tiene una salida detrás del jugador (para poder escapar). */
	conSalida: boolean,
	criterios: Readonly<Record<Politica, readonly Criterio[]>>,
	/** Por qué no se puede pelear todavía en algún nivel (lo que falta). */
	falta: string,
};

const varios = (cuantos: number) => (nivel: number): IdEntidad[] | null => {
	const tipico = enemigoTipico(nivel);
	return tipico ? Array.from({ length: cuantos }, () => tipico) : null;
};

/** HBC-1, fila 1: un enemigo típico del nivel. */
export const UN_ENEMIGO_TIPICO: Curva = {
	id: 'uno',
	nombre: '1 typical enemy',
	enemigos: varios(1),
	conSalida: false,
	criterios: {
		temerario: [{ medicion: 'victorias', min: 0.85 }, { medicion: 'vidaPerdida', min: 0.3, max: 0.6 }],
		prudente: [{ medicion: 'victorias', min: 0.95 }],
	},
	falta: 'el enemigo típico del nivel (57, 60, 61)',
};

/** HBC-1, fila 2: dos a la vez. */
export const DOS_A_LA_VEZ: Curva = {
	id: 'dos',
	nombre: '2 at once',
	enemigos: varios(2),
	conSalida: false,
	criterios: {
		temerario: [{ medicion: 'victorias', min: 0.4, max: 0.7 }],
		prudente: [{ medicion: 'victorias', min: 0.8 }],
	},
	falta: 'el enemigo típico del nivel (57, 60, 61)',
};

/** HBC-1, fila 3: tres a la vez. */
export const TRES_A_LA_VEZ: Curva = {
	id: 'tres',
	nombre: '3 at once',
	enemigos: varios(3),
	conSalida: false,
	criterios: {
		temerario: [{ medicion: 'victorias', max: 0.15 }],
		prudente: [{ medicion: 'victorias', min: 0.5 }],
	},
	falta: 'el enemigo típico del nivel (57, 60, 61)',
};

/** HBC-1, fila 4: uno de dos niveles más; la sala tiene una salida, porque escapar también vale. */
export const DOS_NIVELES_MAS: Curva = {
	id: 'masFuerte',
	nombre: '1 enemy of level N + 2',
	enemigos: (nivel) => {
		const tipico = enemigoTipico(nivel + 2);
		return tipico ? [tipico] : null;
	},
	conSalida: true,
	criterios: {
		temerario: [{ medicion: 'victorias', max: 0.2 }],
		prudente: [{ medicion: 'victoriasOEscapes', min: 0.7 }],
	},
	falta: 'el enemigo típico de dos niveles más (57, 60, 61)',
};

/** HBC-1, fila 5: el jefe del nivel. */
export const EL_JEFE: Curva = {
	id: 'jefe',
	nombre: 'the level boss',
	enemigos: (nivel) => {
		const jefe = jefeDeNivel(nivel);
		return jefe ? [jefe] : null;
	},
	conSalida: false,
	criterios: {
		temerario: [{ medicion: 'victorias', max: 0.1 }],
		prudente: [{ medicion: 'victorias', min: 0.4 }],
	},
	falta: 'los jefes (61)',
};

export const CURVAS: readonly Curva[] = [UN_ENEMIGO_TIPICO, DOS_A_LA_VEZ, TRES_A_LA_VEZ, DOS_NIVELES_MAS, EL_JEFE];

/** La pelea de la curva para el perfil de ese nivel y ese bot, o `null` si el contenido no la tiene todavía. */
export function peleaDeLaCurva(curva: Curva, nivel: number, politica: Politica): (() => Pelea) | null {
	const enemigos = curva.enemigos(nivel);
	if (!enemigos) return null;
	return () => crearArena({
		jugador: nivel,
		politica,
		enemigos,
		salidas: curva.conSalida ? [{ x: -1, y: 7 }] : [],
	});
}

export function medir(medicion: Medicion, resumen: ResumenDeSimulacion): number {
	if (medicion === 'victorias') return resumen.victorias;
	if (medicion === 'victoriasOEscapes') return resumen.victorias + resumen.escapes;
	return resumen.vidaPerdida.mediana;
}

const NOMBRES_DE_MEDICIONES: Record<Medicion, string> = {
	victorias: 'wins',
	victoriasOEscapes: 'wins or escapes',
	vidaPerdida: 'median life lost',
};

const porcentaje = (valor: number): string => `${ Math.round(valor * 100) } %`;

/** El criterio en palabras, para el reporte: `wins ≥ 85 %`, `median life lost 30 % to 60 %`. */
export function describirCriterio({ medicion, min, max }: Criterio): string {
	const nombre = NOMBRES_DE_MEDICIONES[medicion];
	if (min !== undefined && max !== undefined) return `${ nombre } ${ porcentaje(min) } to ${ porcentaje(max) }`;
	if (min !== undefined) return `${ nombre } ≥ ${ porcentaje(min) }`;
	return `${ nombre } ≤ ${ porcentaje(max) }`;
}

export type Evaluacion = { cumple: boolean, detalles: string[] };

/**
 * Si el resumen cumple todos los criterios, con la tolerancia (HBC-2), y qué midió de cada uno: `wins 72 % (wants ≥ 85 %)`.
 */
export function evaluar(criterios: readonly Criterio[], resumen: ResumenDeSimulacion, tolerancia = 0): Evaluacion {
	const detalles: string[] = [];
	let cumple = true;
	criterios.forEach((criterio) => {
		const valor = medir(criterio.medicion, resumen);
		const dentro = (criterio.min === undefined || valor >= criterio.min - tolerancia)
			&& (criterio.max === undefined || valor <= criterio.max + tolerancia);
		cumple &&= dentro;
		detalles.push(`${ NOMBRES_DE_MEDICIONES[criterio.medicion] } ${ porcentaje(valor) } (wants ${ describirCriterio(criterio).slice(NOMBRES_DE_MEDICIONES[criterio.medicion].length + 1) })`);
	});
	return { cumple, detalles };
}

/** La clave de una curva de un nivel con un bot: `1 uno temerario`. */
export function claveDeCurva(nivel: number, curva: Curva, politica: Politica): string {
	return `${ nivel } ${ curva.id } ${ politica }`;
}

/**
 * Las curvas que el contenido de hoy no cumple (medido con `PELEAS_DE_LAS_CURVAS` peleas, diciembre 2026), con lo que dan: `curvas.test.ts`
 * las deja como `test.todo` y el reporte las marca. Las ajusta el balance del combate (64), que vacía esta lista.
 */
export const CURVAS_PENDIENTES: Readonly<Record<string, string>> = {
	'1 uno temerario': 'wins 100 % losing 3 % of its life: the goblin is no match for the soldier (64)',
	'1 dos temerario': 'wins 100 % (64)',
	'1 tres temerario': 'wins 100 % (64)',
	'2 uno temerario': 'wins 100 % losing 3 % of its life against the bandit (64)',
	'2 dos temerario': 'wins 100 % (64)',
	'2 tres temerario': 'wins 100 % (64)',
	'2 masFuerte temerario': 'wins 100 % against the necromancer (64)',
	// El oso, desde que es más rápido que el jugador (49) y cada golpe duele (50): alejarse no sirve.
	'3 uno temerario': 'wins 43 % losing all of its life against the bear (64)',
	'3 uno prudente': 'wins 45 %: it backs away from a bear it can\'t outrun (64)',
	'3 dos temerario': 'wins 0 % against two bears (64)',
	'3 dos prudente': 'wins 0 % against two bears (64)',
	'3 tres prudente': 'wins 0 % against three bears (64)',
	'4 dos temerario': 'wins 15 % against two necromancers (64)',
	'4 dos prudente': 'wins 57 % against two necromancers (64)',
	'4 tres prudente': 'wins 0 % against three necromancers (64)',
};

import { aceptaNivel } from '../../src/datos/esquemas/niveles';
import Definiciones from '../../src/entidades/Definiciones';
import { RegistroDeBiomas } from '../../src/mapa/biomas/RegistroDeBiomas';
import { RegistroDeEncuentros } from '../../src/mapa/locaciones/RegistroDeEncuentros';
import { IdEntidad } from '../../src/types/types';
import { crearArena, Pelea, ResumenDeSimulacion } from './arena';
import { Politica } from './BotAI';
import { IdEscenario } from './escenarios';
import { NIVELES_DEL_MUNDO } from './perfiles';

/**
 * Las curvas objetivo (HBC de `specs/archivo/48-herramientas-de-balance.md`): qué tan difícil tiene que ser cada pelea para el jugador con
 * el perfil del nivel del mundo, jugada por cada bot. `curvas.test.ts` las defiende en el CI y el reporte marca lo que queda afuera.
 */

/** Las peleas de cada curva en los tests, y cuánto se les perdona por el ruido de pocas muestras (en fracción: 10 puntos). */
export const PELEAS_DE_LAS_CURVAS = 100;
export const TOLERANCIA_DE_LAS_CURVAS = 0.1;

/**
 * El enemigo con que se miden las curvas de cada nivel del mundo, uno distinto por nivel: el mismo en dos seguidos no puede ser un duelo en los
 * dos y demasiado para el primero.
 */
const ENEMIGO_TIPICO: Readonly<Record<number, string>> = {
	1: 'goblin', 2: 'bandit', 3: 'bear', 4: 'cave_crawler', 5: 'deserter_knight', 6: 'cave_bear', 7: 'wyvern', 8: 'rune_golem',
};

/** El enemigo típico de un nivel, o `null` si no hay (más allá del último). */
export function enemigoTipico(nivel: number): IdEntidad | null {
	return (ENEMIGO_TIPICO[nivel] as IdEntidad) ?? null;
}

/** Los que no están en ningún lugar de un nivel más bajo, aunque su grupo lo acepte: los constructos, solo en el salón enano y las ruinas de abajo. */
const NIVEL_DE_SU_LUGAR: Readonly<Record<string, number>> = { rune_golem: 8 };

/**
 * Los enemigos que se encuentran en un nivel del mundo, sin repetir: el típico, los de los grupos de `encuentros.json` que lo aceptan y la
 * fauna de los biomas que pelea y lo acepta.
 */
export function enemigosDelNivel(nivel: number): IdEntidad[] {
	const deLosGrupos = RegistroDeEncuentros.todos()
		.filter(({ niveles }) => aceptaNivel(niveles, nivel))
		.flatMap(({ jefe, miembros }) => [...(jefe === undefined ? [] : [jefe]), ...miembros.map(({ id }) => id)]);
	const fauna = [...RegistroDeBiomas.todos(), ...RegistroDeBiomas.delSubsuelo()]
		.flatMap((bioma) => bioma.fauna?.especies ?? [])
		.filter(({ id, niveles }) => aceptaNivel(niveles, nivel) && pelea(id));
	const tipico = enemigoTipico(nivel);
	return [...new Set([...(tipico ? [tipico] : []), ...deLosGrupos, ...fauna.map(({ id }) => id)])]
		.filter((id) => nivel >= (NIVEL_DE_SU_LUGAR[id] ?? 1)) as IdEntidad[];
}

/** Si un animal ataca, aunque sea cuando lo provocan: los que huyen de todos no son enemigos. */
function pelea(id: string): boolean {
	return Definiciones.obtener(id).aiComp.distanciaDeHuida === undefined;
}

/** El jefe de cada nivel (CRE-3 de `specs/archivo/61-criaturas.md` y LPD-2 de `specs/archivo/62-locaciones-por-nivel.md`): los que faltan no tienen uno todavía. */
export const JEFES_POR_NIVEL: Readonly<Record<number, IdEntidad>> = { 4: 'bandit_captain', 5: 'goblin_warchief', 6: 'barrow_lord', 8: 'elder_wyvern' };

export function jefeDeNivel(nivel: number): IdEntidad | null {
	return JEFES_POR_NIVEL[nivel] ?? null;
}

/**
 * Lo que se mide de un resumen: la fracción de victorias, la de victorias o escapes, la de muertes, la mediana de la vida perdida, la de las partes que
 * quedan malheridas (en partes, no en fracción) o la fracción de las peleas que dejan alguna malherida.
 */
export type Medicion = 'victorias' | 'victoriasOEscapes' | 'muertes' | 'vidaPerdida' | 'partesMalheridas' | 'conMalheridas';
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
	/** Si la sala tiene un tabique con un paso de un tile (`TABIQUE`) del lado del jugador. */
	conPaso?: boolean,
	criterios: Readonly<Record<Politica, readonly Criterio[]>>,
	/** Por qué no se puede pelear todavía en algún nivel (lo que falta). */
	falta: string,
};

const varios = (cuantos: number) => (nivel: number): IdEntidad[] | null => {
	const tipico = enemigoTipico(nivel);
	return tipico ? Array.from({ length: cuantos }, () => tipico) : null;
};

/**
 * El tabique de las peleas contra varios: el jugador empieza detrás. Es el terreno que un jugador con cuidado busca antes de pelear contra más
 * de uno; el temerario lo cruza y pelea en campo abierto.
 */
export const TABIQUE = { x: 3, paso: 7 };

/** HBC-1, fila 1: un enemigo típico del nivel. */
export const UN_ENEMIGO_TIPICO: Curva = {
	id: 'uno',
	nombre: '1 typical enemy',
	enemigos: varios(1),
	conSalida: false,
	criterios: {
		temerario: [{ medicion: 'victorias', min: 0.85 }, { medicion: 'vidaPerdida', min: 0.3, max: 0.6 }],
		prudente: [{ medicion: 'victorias', min: 0.95 }, { medicion: 'partesMalheridas', max: 0 }],
	},
	falta: 'el enemigo típico del nivel (57, 60, 61)',
};

/** HBC-1, fila 2: dos a la vez. */
export const DOS_A_LA_VEZ: Curva = {
	id: 'dos',
	nombre: '2 at once',
	enemigos: varios(2),
	conSalida: false,
	conPaso: true,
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
	conPaso: true,
	criterios: {
		temerario: [{ medicion: 'victorias', max: 0.15 }],
		prudente: [{ medicion: 'victorias', min: 0.5 }, { medicion: 'conMalheridas', min: 0.5 }],
	},
	falta: 'el enemigo típico del nivel (57, 60, 61)',
};

/** Los niveles del mundo en que el jugador estrena un escalón de equipo (`tests/materiales/escalones.ts`). */
const NIVELES_QUE_ESTRENAN_ESCALON: readonly number[] = [3, 5, 7];

/**
 * El enemigo del nivel siguiente (las decisiones de `specs/archivo/64-balance-del-combate.md`): con cuidado se puede ir un poco más lejos que el equipo que
 * se tiene. Al temerario se le pide perder solo donde el nivel siguiente estrena un escalón de equipo (`UN_NIVEL_MAS_CON_OTRO_ESCALON`): dentro
 * del mismo, dos niveles seguidos se distinguen por un punto de cada skill, y no alcanza para que lo que es un duelo en uno sea la muerte en el otro.
 */
export const UN_NIVEL_MAS: Curva = {
	id: 'siguiente',
	nombre: '1 enemy of level N + 1',
	enemigos: (nivel) => {
		const tipico = enemigoTipico(nivel + 1);
		return tipico ? [tipico] : null;
	},
	conSalida: false,
	criterios: { temerario: [], prudente: [{ medicion: 'victorias', min: 0.6 }] },
	falta: 'el enemigo típico del nivel siguiente: no hay niveles después del último',
};

export const UN_NIVEL_MAS_CON_OTRO_ESCALON: Curva = {
	id: 'otroEscalon',
	nombre: '1 enemy of level N + 1, a gear tier above',
	enemigos: (nivel) => (NIVELES_QUE_ESTRENAN_ESCALON.includes(nivel + 1) ? UN_NIVEL_MAS.enemigos(nivel) : null),
	conSalida: false,
	criterios: { temerario: [{ medicion: 'victorias', max: 0.5 }], prudente: [] },
	falta: 'nada: el nivel siguiente es del mismo escalón de equipo',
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
	falta: 'el enemigo típico de dos niveles más: no hay niveles después del último',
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
	falta: 'un jefe de ese nivel',
};

export const CURVAS: readonly Curva[] = [UN_ENEMIGO_TIPICO, DOS_A_LA_VEZ, TRES_A_LA_VEZ, UN_NIVEL_MAS, UN_NIVEL_MAS_CON_OTRO_ESCALON, DOS_NIVELES_MAS, EL_JEFE];

/**
 * BCO-1: lo que se le pide a cada criatura en cada nivel en que se la encuentra. La vida que cuesta un duelo se mide con el típico: las que vienen en
 * grupo o ayudan de lejos (los murciélagos, los arqueros) cuestan menos de a una, y ninguna puede ser más que un duelo.
 */
export const CUALQUIER_CRIATURA: Curva['criterios'] = {
	temerario: [{ medicion: 'victorias', min: 0.85 }],
	prudente: [{ medicion: 'victorias', min: 0.95 }],
};

/** Lo que se le pide a esa criatura, sola, contra el perfil de ese nivel: la curva del jefe, la del típico o la de cualquiera. */
export function criteriosDeLaCriatura(id: IdEntidad, nivel: number): Curva['criterios'] | null {
	if (id === enemigoTipico(nivel)) return UN_ENEMIGO_TIPICO.criterios;
	// Un jefe se mide en su nivel, con la curva `EL_JEFE`.
	if (Definiciones.obtener(id).jefe) return id === jefeDeNivel(nivel) ? EL_JEFE.criterios : null;
	return CUALQUIER_CRIATURA;
}

/** El primer nivel en que se encuentra cada criatura: donde es más peligrosa. */
export function criaturasPorNivel(): { nivel: number, criaturas: IdEntidad[] }[] {
	const vistas = new Set<IdEntidad>();
	return NIVELES_DEL_MUNDO.map((nivel) => {
		const criaturas = enemigosDelNivel(nivel).filter((id) => !vistas.has(id));
		criaturas.forEach((id) => vistas.add(id));
		return { nivel, criaturas };
	});
}

/** La pelea de la curva para el perfil de ese nivel y ese bot, o `null` si el contenido no la tiene todavía. */
export function peleaDeLaCurva(curva: Curva, nivel: number, politica: Politica): (() => Pelea) | null {
	const enemigos = curva.enemigos(nivel);
	if (!enemigos) return null;
	return () => crearArena({
		jugador: nivel,
		politica,
		enemigos,
		salidas: curva.conSalida ? [{ x: -1, y: 7 }] : [],
		...(curva.conPaso ? { tabique: TABIQUE } : {}),
	});
}

/** Una curva de un escenario: el lugar de un jefe con todos los suyos, para el perfil de su primer nivel. */
export type CurvaDeEscenario = { escenario: IdEscenario, nivel: number, criterios: Curva['criterios'] };

/** Las peleas de cada una en los tests: menos que en las demás, porque son más largas. */
export const PELEAS_DE_LOS_ESCENARIOS = 30;

/** Lo que se le pide a un escenario: que el temerario muera al menos esa fracción de las veces y el prudente, como mucho esa otra. */
const muere = (temerario: number, prudente: number): Curva['criterios'] => ({
	temerario: [{ medicion: 'muertes', min: temerario }],
	prudente: [{ medicion: 'muertes', max: prudente }],
});

/**
 * BES-1: despejar una locación entera. Entrar corriendo es morir; el prudente puede retirarse, descansar y volver (`retirada` en `escenarios.ts`), y
 * se cuentan las muertes: si no muere, cuenta como ganado (BES-2).
 */
export const CURVAS_DE_ESCENARIOS: readonly CurvaDeEscenario[] = [
	{ escenario: 'cripta', nivel: 1, criterios: muere(0.5, 0.15) },
	{ escenario: 'campamento', nivel: 2, criterios: muere(0.7, 0.2) },
	{ escenario: 'cueva', nivel: 2, criterios: muere(0.7, 0.2) },
	{ escenario: 'manada', nivel: 2, criterios: muere(0.6, 0.25) },
	{ escenario: 'fortin', nivel: 4, criterios: muere(0.8, 0.25) },
	{ escenario: 'fortaleza', nivel: 5, criterios: muere(0.85, 0.3) },
	{ escenario: 'tumulo', nivel: 6, criterios: muere(0.9, 0.35) },
];

/** La clave de una curva de escenario con un bot: `escenario fortin temerario`. */
export function claveDeEscenario({ escenario }: CurvaDeEscenario, politica: Politica): string {
	return `escenario ${ escenario } ${ politica }`;
}

export function medir(medicion: Medicion, resumen: ResumenDeSimulacion): number {
	switch (medicion) {
		case 'victorias': return resumen.victorias;
		case 'victoriasOEscapes': return resumen.victorias + resumen.escapes;
		case 'muertes': return resumen.muertes;
		case 'partesMalheridas': return resumen.partesMalheridas.mediana;
		case 'conMalheridas': return resumen.resultados.filter(({ partesDañadas }) => partesDañadas.length > 0).length / resumen.resultados.length;
		default: return resumen.vidaPerdida.mediana;
	}
}

const NOMBRES_DE_MEDICIONES: Record<Medicion, string> = {
	victorias: 'wins',
	victoriasOEscapes: 'wins or escapes',
	muertes: 'dies',
	vidaPerdida: 'median life lost',
	partesMalheridas: 'median badly hurt parts',
	conMalheridas: 'leaves a badly hurt part',
};

/** Un valor en palabras: un porcentaje o, las partes, su número. */
const enPalabras = (medicion: Medicion, valor: number): string => (medicion === 'partesMalheridas' ? String(valor) : `${ Math.round(valor * 100) } %`);

/** El criterio en palabras, para el reporte: `wins ≥ 85 %`, `median life lost 30 % to 60 %`. */
export function describirCriterio({ medicion, min, max }: Criterio): string {
	const nombre = NOMBRES_DE_MEDICIONES[medicion];
	const porcentaje = (valor: number): string => enPalabras(medicion, valor);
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
		detalles.push(`${ NOMBRES_DE_MEDICIONES[criterio.medicion] } ${ enPalabras(criterio.medicion, valor) } (wants ${ describirCriterio(criterio).slice(NOMBRES_DE_MEDICIONES[criterio.medicion].length + 1) })`);
	});
	return { cumple, detalles };
}

/** La clave de una curva de un nivel con un bot: `1 uno temerario`. */
export function claveDeCurva(nivel: number, curva: Curva, politica: Politica): string {
	return `${ nivel } ${ curva.id } ${ politica }`;
}

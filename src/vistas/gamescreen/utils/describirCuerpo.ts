import type { DatosConsecuencia, DatosParte, Impedimento } from '../../../datos/esquemas/cuerpos';
import { armaduraEn, consecuenciaDe, dañoEnParte, estaFracturada, estadoDeParte, partesDe, resistenciaDeParte, tiempoParaCurarse } from '../../../entidades/cuerpo';
import { DOLOR_MAXIMO, DOLOR_QUE_BAJA, NivelDeDolor, PENALIDAD_POR_DOLOR, TEXTOS_DEL_DOLOR, UMBRALES_DE_DOLOR, dolorDe, dolorQueSiente, nivelDeDolor } from '../../../entidades/dolor';
import { EfectoActivo, Efectos } from '../../../entidades/efectos/Efectos';
import { IDS_EFECTOS } from '../../../entidades/efectos/RegistroDeEfectos';
import { loQueCalmaElDolor } from '../../../entidades/efectos/tratamientos';
import type Entidad from '../../../entidades/Entidad';
import { EstadoDeParte, TEXTOS_DE_ESTADO, estaInutilizadaPorUnEfecto } from '../../../entidades/partes';
import { descripcionCompleta, tiempoRestante } from './describirEfecto';
import { NOMBRES_DE_STATS } from './describirStat';

/**
 * El cuerpo y el dolor del jugador, en texto (spec `specs/archivo/50-partes-del-cuerpo.md`, punto 8): el sidebar (PCI-1), la sección `Body` de la
 * pantalla del personaje (PCI-2) y la armadura de cada parte (PCA-3).
 */

/** Un efecto de una parte en el sidebar, con su `title`. */
export type EfectoDeParteMostrado = { id: string, texto: string, descripcion: string };
/** Una parte que no está sana, como la muestra el sidebar: `L. arm: hurt, bleeding`. */
export type ParteMostrada = {
	id: string,
	nombre: string,
	/** `hurt`, `broken`...; vacío si solo la afecta un efecto. */
	estado: string,
	/** Qué tan grave es, de 1 a 3: el color. */
	nivel: number,
	/** Lo que le cambia y cuánto falta para que se cure. */
	titulo: string,
	efectos: EfectoDeParteMostrado[],
};
/** El cuerpo y el dolor del jugador, como los muestra el sidebar. Sin nada que mostrar en `partes`, está sano; `dolor`, solo si molesta. */
export type CuerpoMostrado = { partes: ParteMostrada[], dolor: { texto: string, titulo: string, nivel: number } | null };

const GRAVEDAD: Record<EstadoDeParte, number> = { sana: 1, herida: 1, malherida: 2, inutilizada: 3 };
const GRAVEDAD_DEL_DOLOR: Record<NivelDeDolor, number> = { leve: 1, fuerte: 2, muyFuerte: 3, insoportable: 3 };

/** Qué no deja hacer cada impedimento. */
const IMPEDIMENTOS: Record<Impedimento, string> = {
	correr: 'can\'t run',
	dosManos: 'can\'t use two-handed weapons',
	escudo: 'can\'t use a shield',
	descansar: 'can\'t rest',
};

/** Lo que no deja hacer cada nivel de dolor (DLR-3), contando lo de los anteriores. */
const LO_QUE_IMPIDE_EL_DOLOR: Record<NivelDeDolor, string> = {
	leve: '',
	fuerte: 'You can\'t rest.',
	muyFuerte: 'You can\'t rest, sleep or read.',
	insoportable: 'You can\'t rest, sleep or read, and sometimes you can\'t even move.',
};

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** `unhurt`, `badly hurt`... o `broken`, si la inutilizó una fractura (entablillada o no) y no los golpes. */
function textoDelEstado(actor: Entidad, parte: DatosParte): string {
	return estaInutilizadaPorUnEfecto(actor, parte.id) ? 'broken' : TEXTOS_DE_ESTADO[estadoDeParte(actor, parte.id)];
}

function efectosDe(actor: Entidad, parte: DatosParte): EfectoActivo[] {
	return Efectos.activos(actor).filter((activo) => activo.parte === parte.id);
}

/** Los efectos de la parte, salvo la fractura, que ya dice el estado. Los que la inutilizan, con lo que falta: `splinted (6 days)`. */
function efectosMostrados(actor: Entidad, parte: DatosParte): EfectoDeParteMostrado[] {
	return efectosDe(actor, parte).filter(({ id }) => id !== IDS_EFECTOS.fractura).map((activo) => {
		const { id, nombre, inutiliza } = Efectos.obtener(activo.id);
		const queda = tiempoRestante(activo.restante);
		return { id, texto: inutiliza && queda ? `${ nombre } (${ queda })` : nombre, descripcion: descripcionCompleta(activo) };
	});
}

/** `-25 speed, can't run`: lo que cambia una consecuencia. Sin nada, vacío. */
function textoDeConsecuencia(consecuencia: DatosConsecuencia | undefined): string {
	const cambios = (consecuencia?.modificadores ?? []).map(({ stat, tipo, valor }) => {
		const cuanto = tipo === 'suma' ? valor : Math.round((valor - 1) * 100);
		return `${ cuanto > 0 ? '+' : '' }${ cuanto }${ tipo === 'suma' ? '' : ' %' } ${ NOMBRES_DE_STATS[stat].toLowerCase() }`;
	});
	return [...cambios, ...(consecuencia?.impide ?? []).map((que) => IMPEDIMENTOS[que])].join(', ');
}

/** `Its wounds will heal in about 4 days...`, o que no se cura sola. Sin daño, `undefined`. */
function textoDeLaCuracion(actor: Entidad, parte: DatosParte): string | undefined {
	if (estaFracturada(actor, parte.id)) return 'It won\'t heal until you put a splint on it.';
	const tiempo = tiempoParaCurarse(actor, parte.id);
	return tiempo === null ? undefined : `Its wounds will heal in about ${ tiempoRestante(tiempo) }, sooner if you sleep or bandage it.`;
}

/** Si se muestra en el sidebar: no está sana o la afecta algo malo. Una parte sana y vendada, no. */
function estaMal(actor: Entidad, parte: DatosParte): boolean {
	return estadoDeParte(actor, parte.id) !== 'sana' || efectosDe(actor, parte).some(({ id }) => Efectos.obtener(id).perjudicial);
}

function parteMostrada(actor: Entidad, parte: DatosParte): ParteMostrada {
	const estado = estadoDeParte(actor, parte.id);
	const cambia = textoDeConsecuencia(consecuenciaDe(actor, parte.id));
	const fractura = efectosDe(actor, parte).find(({ id }) => id === IDS_EFECTOS.fractura);
	return {
		id: parte.id,
		nombre: parte.corto ?? mayuscula(parte.nombre),
		estado: estado === 'sana' ? '' : textoDelEstado(actor, parte),
		nivel: GRAVEDAD[estado],
		titulo: [cambia ? `${ mayuscula(cambia) }.` : '', fractura ? descripcionCompleta(fractura) : '', textoDeLaCuracion(actor, parte)].filter(Boolean).join(' '),
		efectos: efectosMostrados(actor, parte),
	};
}

/** `Left arm: hurt, bleeding`: la parte en una línea, con lo que tiene. `sinNada` es lo que dice si no tiene ni daño que importe ni efectos. */
export function descripcionDeParte(actor: Entidad, parte: DatosParte, sinNada = 'scratched'): string {
	const { estado, efectos } = parteMostrada(actor, parte);
	return `${ mayuscula(parte.nombre) }: ${ [estado, ...efectos.map(({ texto }) => texto)].filter(Boolean).join(', ') || sinNada }`;
}

/** Lo que explica el dolor: cuánto es, qué baja, qué impide y qué lo calma. */
function explicacionDelDolor(actor: Entidad, nivel: NivelDeDolor): string {
	return [
		`You feel ${ Math.ceil(dolorQueSiente(actor)) } of ${ DOLOR_MAXIMO }: ${ PENALIDAD_POR_DOLOR[nivel] } to STR, DEX, INT, CUN and perception.`,
		LO_QUE_IMPIDE_EL_DOLOR[nivel],
		`It eases by ${ DOLOR_QUE_BAJA } each minute, but a broken or infected part keeps hurting.`,
		`It is dulled by: ${ loQueCalmaElDolor().join(', ') }.`,
	].filter(Boolean).join(' ');
}

/** Lo que muestra el sidebar (PCI-1): las partes que no están sanas y el dolor, si molesta. `null` si su cuerpo no tiene partes. */
export function cuerpoParaElSidebar(actor: Entidad): CuerpoMostrado | null {
	const partes = partesDe(actor);
	if (partes.length === 0) return null;
	const nivel = nivelDeDolor(actor);
	return {
		partes: partes.filter((parte) => estaMal(actor, parte)).map((parte) => parteMostrada(actor, parte)),
		dolor: nivel && { texto: `Pain: ${ TEXTOS_DEL_DOLOR[nivel] }`, titulo: explicacionDelDolor(actor, nivel), nivel: GRAVEDAD_DEL_DOLOR[nivel] },
	};
}

/** Si se ven igual: el sidebar solo se redibuja si cambió algo. */
export function esElMismoCuerpo(a: CuerpoMostrado | null, b: CuerpoMostrado | null): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

/** Una línea del cuerpo en la pantalla del personaje. */
type LineaDelCuerpo = { id: string, texto: string, detalle: string[] };

/**
 * Las líneas del cuerpo en la pantalla del personaje (PCI-2): cada parte con su estado y su armadura (`Left leg: badly hurt, bleeding · armor 1`) y, en el
 * detalle, sus efectos, lo que cambia y cuánto falta para curarse; y el dolor.
 */
export function lineasDelCuerpo(actor: Entidad): LineaDelCuerpo[] {
	const partes = partesDe(actor);
	return partes.length === 0 ? [] : [...partes.map((parte) => lineaDeParte(actor, parte)), lineaDelDolor(actor)];
}

function lineaDelDolor(actor: Entidad): LineaDelCuerpo {
	const nivel = nivelDeDolor(actor);
	if (nivel) return { id: 'dolor', texto: `Pain: ${ TEXTOS_DEL_DOLOR[nivel] }`, detalle: [explicacionDelDolor(actor, nivel)] };
	const siente = dolorDe(actor) > 0 ? ` You feel ${ Math.ceil(dolorQueSiente(actor)) } of ${ DOLOR_MAXIMO }.` : '';
	return { id: 'dolor', texto: 'Pain: none', detalle: [`Every blow hurts. From ${ UMBRALES_DE_DOLOR.leve } of ${ DOLOR_MAXIMO } on, pain weakens you.${ siente }`] };
}

function lineaDeParte(actor: Entidad, parte: DatosParte): LineaDelCuerpo {
	const cambia = textoDeConsecuencia(consecuenciaDe(actor, parte.id));
	const curacion = textoDeLaCuracion(actor, parte);
	const efectos = efectosDe(actor, parte).map((activo) => {
		const queda = tiempoRestante(activo.restante);
		return `${ mayuscula(Efectos.obtener(activo.id).nombre) }${ queda ? ` (${ queda })` : '' }: ${ descripcionCompleta(activo) }`;
	});
	return {
		id: `parte:${ parte.id }`,
		texto: `${ descripcionDeParte(actor, parte, TEXTOS_DE_ESTADO.sana) } · armor ${ armaduraEn(actor, parte.id) }`,
		detalle: [
			`Damage: ${ Math.ceil(dañoEnParte(actor, parte.id)) } of ${ Math.round(resistenciaDeParte(actor, parte.id)) }.${ parte.vital ? ' At the maximum, you die.' : '' }`,
			...(cambia ? [`${ mayuscula(cambia) }.`] : []),
			...efectos,
			...(curacion ? [curacion] : []),
		],
	};
}

/**
 * Las partes con su valor, juntando las que son el mismo miembro (los dos brazos: `arms`) si el valor es igual en todas. En el orden del
 * cuerpo.
 */
function juntarMiembros<T>(partes: readonly DatosParte[], valorDe: (parte: DatosParte) => T): { nombre: string, valor: T }[] {
	const vistos = new Set<string>();
	return partes.flatMap((parte) => {
		const plural = parte.miembro?.plural;
		const valor = valorDe(parte);
		const iguales = partes.filter((otra) => otra.miembro?.plural === plural);
		if (!plural || iguales.length < 2 || iguales.some((otra) => valorDe(otra) !== valor)) return [{ nombre: parte.nombre, valor }];
		if (vistos.has(plural)) return [];
		vistos.add(plural);
		return [{ nombre: plural, valor }];
	});
}

/** Los nombres de esas partes, en el orden del cuerpo, juntando los miembros que están todos: `torso, arms`. */
export function nombresDePartes(partes: readonly DatosParte[]): string {
	return juntarMiembros(partes, () => true).map(({ nombre }) => nombre).join(', ');
}

/** La armadura de cada parte: `Head 0, Torso 3, Arms 3, Legs 0` (PCA-3); en un cuerpo sin partes, un solo número. */
export function armaduraPorParte(actor: Entidad): string {
	const partes = partesDe(actor);
	if (partes.length === 0) return String(armaduraEn(actor));
	return juntarMiembros(partes, (parte) => armaduraEn(actor, parte.id)).map(({ nombre, valor }) => `${ mayuscula(nombre) } ${ valor }`).join(', ');
}

/** Las partes en las que cambia la armadura con otro equipo (`simulado`): `Torso 2 (now 0), Arms 2 (now 0)`. Sin cambios, vacío. */
export function cambiosDeArmadura(actor: Entidad, simulado: Entidad): string {
	const cambio = (id?: string): string | null => {
		const [antes, despues] = [armaduraEn(actor, id), armaduraEn(simulado, id)];
		return antes === despues ? null : `${ despues } (now ${ antes })`;
	};
	const partes = partesDe(actor);
	if (partes.length === 0) return cambio() ?? '';
	return juntarMiembros(partes, (parte) => cambio(parte.id)).filter(({ valor }) => valor).map(({ nombre, valor }) => `${ mayuscula(nombre) } ${ valor }`).join(', ');
}

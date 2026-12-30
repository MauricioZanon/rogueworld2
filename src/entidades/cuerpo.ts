import type { DatosConsecuencia, DatosParte, Impedimento } from '../datos/esquemas/cuerpos';
import { IDS_EFECTOS, RegistroDeEfectos } from './efectos/RegistroDeEfectos';
import { esInvulnerable } from './debug/interruptores';
import { armaduraDeLaPieza, estaRoto } from './durabilidad';
import type Entidad from './Entidad';
import { itemsEquipados, motivoParaNoEquipar } from './equipo';
import type Item from './Item';
import { EstadoDeParte, consecuenciaConVidaMaxima, dañoEnParte, estadoConVidaMaxima, parteDe, parteQueImpideConVidaMaxima, partesDe, seArrastraConVidaMaxima } from './partes';
import { CUERPO_HUMANOIDE, RegistroDeCuerpos } from './RegistroDeCuerpos';
import { Stats } from './stats/stats';

export { dañoEnParte, parteDe, partesDe };
export type { EstadoDeParte };

/**
 * El cuerpo de los actores (spec `specs/archivo/50-partes-del-cuerpo.md`): en qué estado está cada parte, qué le impide, cuánta armadura la
 * cubre, cómo se lastima y cómo se cura. Los datos están en `cuerpos.json`; el daño de cada parte, en `actor.partes` (estado que se
 * guarda). Lo que las partes le cambian a los stats lo suma `Stats` (ver `partes.ts`).
 */

/**
 * Cuánto de su resistencia se cura una parte por día de juego (CUR-1). Durmiendo 8 horas por noche, una malherida tarda de 4 a 6 días, y
 * tratada, un tercio menos (BSH-2 de `specs/archivo/65-balance-de-supervivencia.md`).
 */
export const CURACION_DE_PARTES = 0.125;
/** Por cuánto se multiplica durmiendo y con la parte tratada (el efecto `tended`). */
export const MULTIPLICADOR_DURMIENDO = 2;
export const MULTIPLICADOR_TRATADA = 1.5;

const MS_POR_SEGUNDO = 1000;
const MS_POR_DIA = 24 * 60 * 60 * MS_POR_SEGUNDO;

function vidaMaxima(actor: Entidad): number {
	return Stats.valor(actor, 'saludMaxima');
}

/** Cuánto daño aguanta la parte: una fracción de la vida máxima. 0 si no la tiene. */
export function resistenciaDeParte(actor: Entidad, id: string): number {
	return (parteDe(actor, id)?.resistencia ?? 0) * vidaMaxima(actor);
}

/** El estado de la parte, por su daño o por una fractura (PCG-1). `sana` si no la tiene. */
export function estadoDeParte(actor: Entidad, id: string): EstadoDeParte {
	const parte = parteDe(actor, id);
	return parte ? estadoConVidaMaxima(actor, parte, vidaMaxima(actor)) : 'sana';
}

/** La primera parte que, en su estado, impide eso, o `undefined`. */
export function parteQueImpide(actor: Entidad, que: Impedimento): DatosParte | undefined {
	return parteQueImpideConVidaMaxima(actor, que, () => vidaMaxima(actor));
}

/** Si alguna parte, en su estado, lo impide (PCC-2). */
export function impide(actor: Entidad, que: Impedimento): boolean {
	return parteQueImpide(actor, que) !== undefined;
}

/** Lo que le hace la parte en su estado (los modificadores y lo que impide), o `undefined`. */
export function consecuenciaDe(actor: Entidad, id: string): DatosConsecuencia | undefined {
	return consecuenciaConVidaMaxima(actor, id, vidaMaxima(actor));
}

/** Si ya no se tiene en pie: todas las partes con las que anda están inutilizadas. */
export function seArrastra(actor: Entidad): boolean {
	return seArrastraConVidaMaxima(actor, vidaMaxima(actor));
}

/** Si el item es un arma a dos manos y el actor no la puede empuñar, por un brazo inutilizado. */
export function noPuedeEmpuñar(actor: Entidad, item: Item | undefined): boolean {
	return !!item?.armaComp?.dosManos && impide(actor, 'dosManos');
}

/** Lo que se le dice a quien no puede empuñar el arma: `You can't wield the spear with your arm like this.` */
export function textoDeNoPuedeEmpuñar(item: Item): string {
	return `You can't wield the ${ item.nombreComp.nombre } with your arm like this.`;
}

/** Por qué no se lo puede poner ahora: está roto (DUG-3 de `specs/archivo/54-desgaste-y-reparacion.md`), `motivoParaNoEquipar` o, un arma a dos manos, por el brazo (PCC-2). */
export function motivoParaNoPonerse(actor: Entidad, item: Item): string | undefined {
	if (estaRoto(item)) return 'It\'s broken.';
	return motivoParaNoEquipar(actor, item) ?? (noPuedeEmpuñar(actor, item) ? textoDeNoPuedeEmpuñar(item) : undefined);
}

/** Si la pieza protege la parte (PCD-5): la que dice `cubre` o, sin él, las de su ranura. */
export function cubreLaParte(item: Pick<Entidad, 'armaduraComp'>, parte: DatosParte): boolean {
	const armadura = item.armaduraComp;
	if (!armadura) return false;
	return armadura.cubre ? armadura.cubre.includes(parte.id) : !!parte.ranuras?.includes(armadura.ranura);
}

/** Las partes del cuerpo humanoide que protege la pieza, en orden. */
export function partesQueCubre(item: Pick<Entidad, 'armaduraComp'>): DatosParte[] {
	return (RegistroDeCuerpos.buscar(CUERPO_HUMANOIDE)?.partes ?? []).filter((parte) => cubreLaParte(item, parte));
}

/** Las piezas puestas que le restan algo a un golpe: las que cubren la parte o, sin una (un cuerpo sin partes), todas. */
function piezasQueProtegen(actor: Entidad, parte: DatosParte | undefined): Item[] {
	return itemsEquipados(actor).filter((item) => armaduraDeLaPieza(item) > 0 && (!parte || cubreLaParte(item, parte)));
}

/** Las que le restan algo a un golpe en esa parte (por id): las que se gastan con él (DUD-2 de `specs/archivo/54-desgaste-y-reparacion.md`). */
export function piezasQueCubren(actor: Entidad, id?: string): Item[] {
	return piezasQueProtegen(actor, parteDe(actor, id));
}

/** Lo que suman, con lo que pierden por estar gastadas (DUG-2). */
function armaduraDeLasPiezas(actor: Entidad, parte: DatosParte | undefined): number {
	return piezasQueProtegen(actor, parte).reduce((total, item) => total + armaduraDeLaPieza(item), 0);
}

/**
 * Cuánto le resta a un golpe en esa parte (PCA-1): el stat `armadura` (lo natural, los efectos y los hechizos, que protegen todo el cuerpo)
 * más la de las piezas que la cubren. En un cuerpo sin partes, la de todas las piezas.
 */
export function armaduraEn(actor: Entidad, id?: string): number {
	return Stats.valor(actor, 'armadura') + armaduraDeLasPiezas(actor, parteDe(actor, id));
}

/** Con qué peso cae un golpe en cada armadura: una por parte, con su tamaño; en un cuerpo sin partes, una sola. */
export function armadurasPorTamaño(actor: Entidad): { armadura: number, peso: number }[] {
	const entera = Stats.valor(actor, 'armadura');
	const partes = partesDe(actor);
	if (partes.length === 0) return [{ armadura: entera + armaduraDeLasPiezas(actor, undefined), peso: 1 }];
	const total = partes.reduce((suma, { tamaño }) => suma + tamaño, 0);
	return partes.map((parte) => ({ armadura: entera + armaduraDeLasPiezas(actor, parte), peso: parte.tamaño / total }));
}

/** Si la parte es vital y ese golpe, con el daño que ya tiene, la destruye: mata (PCG-3). */
export function destruiria(actor: Entidad, id: string | undefined, daño: number): boolean {
	const parte = parteDe(actor, id);
	return !!parte?.vital && daño > 0 && dañoEnParte(actor, parte.id) + daño >= resistenciaDeParte(actor, parte.id);
}

/**
 * Cuánto daño hace falta, en promedio, para matarlo a golpes: cada uno cae en una parte según su tamaño y solo matan los que destruyen una
 * vital (PCG-3), así que es más que la vida. En un cuerpo sin partes, la vida que le queda.
 */
export function dañoParaMatar(actor: Entidad): number {
	const partes = partesDe(actor);
	const vida = Math.max(0, actor.statsComp?.salud?.actual ?? 0);
	if (partes.length === 0 || vida <= 0) return vida;
	const total = partes.reduce((suma, { tamaño }) => suma + tamaño, 0);
	const ritmo = partes.filter(({ vital }) => vital).reduce((suma, { id, tamaño }) => {
		const queda = Math.max(1, resistenciaDeParte(actor, id) - dañoEnParte(actor, id));
		return suma + (tamaño / (total * queda));
	}, 0);
	return 1 / ritmo;
}

/**
 * Le suma el daño a la parte, hasta su resistencia (PCG-2). Devuelve la causa de la muerte si destruyó una parte vital. Al jugador
 * invulnerable del menú de debug le queda en 1 menos que su resistencia, como la vida en 1.
 */
export function lastimarParte(actor: Entidad, id: string | undefined, daño: number): string | undefined {
	const parte = parteDe(actor, id);
	if (!parte || daño <= 0) return undefined;
	const resistencia = resistenciaDeParte(actor, parte.id);
	const mata = destruiria(actor, parte.id, daño);
	const salvada = mata && esInvulnerable(actor);
	const acumulado = Math.min(salvada ? Math.max(0, resistencia - 1) : resistencia, dañoEnParte(actor, parte.id) + daño);
	fijarDaño(actor, parte.id, acumulado);
	return mata && !salvada ? parte.muerte : undefined;
}

/** Guarda el daño de la parte; sin daño, no queda anotada, y sin ninguna parte dañada, no queda el campo. */
function fijarDaño(actor: Entidad, id: string, daño: number): void {
	const partes = { ...actor.partes };
	delete partes[id];
	if (daño > 0) partes[id] = daño;
	if (Object.keys(partes).length > 0) {
		actor.partes = partes;
	} else {
		delete actor.partes;
	}
}

/** Si la parte está fracturada sin entablillar: no se cura. */
export function estaFracturada(actor: Entidad, id: string): boolean {
	return tieneElEfecto(actor, id, IDS_EFECTOS.fractura);
}

function tieneElEfecto(actor: Entidad, parte: string, efecto: string): boolean {
	return (actor.efectos ?? []).some((activo) => activo.id === efecto && activo.parte === parte);
}

/**
 * Lo que las partes se curan en `milisegundos` de juego (CUR-1): `CURACION_DE_PARTES` de su resistencia por día, el doble durmiendo y una
 * vez y media mientras dura que estén tratadas. Una fractura sin entablillar no deja curar la parte.
 */
export function curarPartes(actor: Entidad, milisegundos: number, durmiendo: boolean): void {
	Object.entries(actor.partes ?? {}).forEach(([id, daño]) => {
		if (estaFracturada(actor, id)) return;
		const conVenda = Math.min(milisegundos, tiempoTratada(actor, id));
		const rinde = (milisegundos - conVenda) + (conVenda * MULTIPLICADOR_TRATADA);
		fijarDaño(actor, id, daño - (curacionPorMs(actor, id, durmiendo) * rinde));
	});
}

/** Le cura esos puntos a cada parte dañada, salvo a las fracturadas (el trol que se regenera, CRR-4 de `specs/archivo/61-criaturas.md`). */
export function curarPuntosDeLasPartes(actor: Entidad, puntos: number): void {
	Object.entries(actor.partes ?? {}).forEach(([id, daño]) => {
		if (!estaFracturada(actor, id)) fijarDaño(actor, id, daño - puntos);
	});
}

/** Lo deja con esa fracción de su vida (al menos 1), y el resto, repartido como daño en cada parte del cuerpo. */
export function dejarConVida(actor: Entidad, fraccion: number): void {
	const { salud } = actor.statsComp;
	salud.actual = Math.max(1, Math.ceil(vidaMaxima(actor) * fraccion));
	partesDe(actor).forEach(({ id }) => fijarDaño(actor, id, Math.floor(resistenciaDeParte(actor, id) * (1 - fraccion))));
}

/**
 * Cuánto baja el daño de la parte por milisegundo, sin contar si está tratada: más con los efectos que curan las partes (bien alimentado, COCI-3 de
 * `specs/archivo/55-agricultura-y-conservacion.md`).
 */
function curacionPorMs(actor: Entidad, id: string, durmiendo: boolean): number {
	const porEfectos = (actor.efectos ?? []).reduce((total, activo) => total * (RegistroDeEfectos.obtener(activo.id).curacionDePartes ?? 1), 1);
	return CURACION_DE_PARTES * resistenciaDeParte(actor, id) * (durmiendo ? MULTIPLICADOR_DURMIENDO : 1) * porEfectos / MS_POR_DIA;
}

/** Los milisegundos que le quedan a la parte tratada (0 si no lo está). */
function tiempoTratada(actor: Entidad, id: string): number {
	const tratada = (actor.efectos ?? []).find((activo) => activo.id === IDS_EFECTOS.tratada && activo.parte === id);
	return tratada ? tratada.restante ?? Infinity : 0;
}

/**
 * Cuántos milisegundos despierto le faltan a la parte para quedar sin daño, o `null` si no se cura sola (fracturada sin entablillar) o no
 * tiene daño.
 */
export function tiempoParaCurarse(actor: Entidad, id: string): number | null {
	const daño = dañoEnParte(actor, id);
	const porMs = curacionPorMs(actor, id, false);
	if (daño <= 0 || porMs <= 0 || estaFracturada(actor, id)) return null;
	const tratada = tiempoTratada(actor, id);
	const curaLaVenda = tratada * porMs * MULTIPLICADOR_TRATADA;
	return curaLaVenda >= daño ? daño / (porMs * MULTIPLICADOR_TRATADA) : tratada + ((daño - curaLaVenda) / porMs);
}

/**
 * Las partes del objetivo en las que sirve el item (PCE-2 y PCI-5), en el orden del cuerpo: primero las que tienen un efecto que quita o
 * convierte (la venda, las que sangran) y después, si deja uno de parte (`tended`), las lastimadas que no lo tienen. Vacío si el item no
 * trata partes o no hay ninguna.
 */
export function partesQueTrata(item: Pick<Entidad, 'usoComp'>, objetivo: Entidad): DatosParte[] {
	const uso = item.usoComp;
	if (!uso) return [];
	const quita = [...(uso.quitaEfectos ?? []), ...(uso.convierte ? [uso.convierte.de] : [])];
	const deja = (uso.efectos ?? []).filter((id) => RegistroDeEfectos.obtener(id).porParte);
	const conEfecto = partesDe(objetivo).filter(({ id }) => quita.some((efecto) => tieneElEfecto(objetivo, id, efecto)));
	const lastimadas = partesDe(objetivo).filter((parte) => !conEfecto.includes(parte) && dañoEnParte(objetivo, parte.id) > 0
		&& deja.some((efecto) => !tieneElEfecto(objetivo, parte.id, efecto)));
	return [...conEfecto, ...lastimadas];
}

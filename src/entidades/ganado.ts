import { diaDeJuego, estacionEn, finDelDiaDeJuego, MS_POR_DIA_DE_JUEGO } from '../utils/tiempo/calendario';
import { Tiempo } from '../utils/tiempo/Tiempo';
import type Entidad from './Entidad';

/**
 * Lo que come, da y cría un animal de corral (spec `specs/archivo/68-domar-y-criar.md`, puntos 2 y 3), un día por vez y sin tocar el mapa: cuántos
 * tiles, cuánto pasto y cuánto forraje hay lo dice quien llama (`mapa/corrales.ts`). Sin el `RNG` ni dependencias.
 */

/** Cuántos días sin comer aguanta (COR-6). */
export const DIAS_SIN_COMER = 10;
/** Cuántos tiles del corral necesita cada animal para que nazca uno más (GAN-3). */
export const LUGAR_POR_ANIMAL = 4;
/** Hasta cuántos días de nacido es una cría (GAN-3). */
export const DIAS_DE_CRECER = 30;
/** A la intemperie en invierno come por esto (COR-7). */
export const RACIONES_A_LA_INTEMPERIE = 2;

/** Los decimales que se pierden al sumar partes de una ración. */
const MARGEN = 1e-9;

/** Cómo va un animal manso (GAN-2). Los días son los de `diaDeJuego`. */
export type EstadoDelGanado = {
	/** El último día que se calculó. */
	dia: number,
	/** Lo que le sobró de la última unidad de forraje que comió, en raciones. */
	racion?: number,
	/** Cuántos días seguidos lleva sin comer. */
	sinComer: number,
	/** Los días comido desde que dio por última vez. */
	progreso: number,
	/** Cuántas veces se le puede sacar lo que da. */
	listo: number,
	/** Los días comido, con pareja, desde su última cría. */
	cria: number,
};

/** Las unidades de cada item que hay para comer, en el orden en que se gastan. */
export type Existencias = { id: string, cantidad: number }[];

/** Un día en un corral: cuántos tiles de pasto alimentan, cuántos están techados, lo que hay en los comederos y si es invierno. */
export type DiaDelCorral = { pasto: number, techados: number, existencias: Existencias, invierno: boolean };

/** El de un animal recién amansado: el primer día que se cuenta es el de hoy, cuando termine. */
export function nuevoEstadoDelGanado(ahora = Tiempo.obtenerTranscurrido()): EstadoDelGanado {
	return { dia: diaDeJuego(ahora) - 1, sinComer: 0, progreso: 0, listo: 0, cria: 0 };
}

/** El mediodía de ese día de juego: con él se mira la estación y el tiempo que hizo. */
export function mediodiaDe(dia: number): number {
	return finDelDiaDeJuego(dia * MS_POR_DIA_DE_JUEGO) - (MS_POR_DIA_DE_JUEGO / 2);
}

/** Si en ese momento todavía es una cría (GAN-3): ni da ni cría. */
export function esCria(animal: Entidad, ahora = Tiempo.obtenerTranscurrido()): boolean {
	return animal.nacioEn !== undefined && ahora - animal.nacioEn < DIAS_DE_CRECER * MS_POR_DIA_DE_JUEGO;
}

/** El cadáver que deja: el de una cría es la mitad (GAN-3). */
export function cadaverDe(actor: Entidad): string | undefined {
	return actor.ganado && esCria(actor) ? actor.ganado.cria.cadaver : actor.cadaver;
}

/** Las raciones que hay para ese animal. */
function racionesPara(animal: Entidad, existencias: Existencias): number {
	const { forraje } = animal.ganado;
	return existencias.reduce((total, { id, cantidad }) => total + (forraje[id] ? cantidad / forraje[id] : 0), 0);
}

/** Gasta esas raciones, en el orden de su `forraje`, de a unidades enteras. Devuelve lo que sobró de la última. */
function gastar(animal: Entidad, existencias: Existencias, raciones: number): number {
	let faltan = raciones;
	for (const [id, porRacion] of Object.entries(animal.ganado.forraje)) {
		const hay = existencias.find((uno) => uno.id === id);
		if (!hay) continue;
		const unidades = Math.min(hay.cantidad, Math.ceil((faltan * porRacion) - MARGEN));
		hay.cantidad -= unidades;
		faltan -= unidades / porRacion;
		if (faltan <= MARGEN) break;
	}
	return Math.max(0, -faltan);
}

/**
 * Comen todos los de un corral, en orden (COR-4, COR-5, COR-7): el pasto que les toca y, lo que falta, de los comederos. Resta lo que
 * comieron de `existencias`. Al que no le alcanza no come nada del comedero: no lo malgasta. Devuelve los que comieron.
 */
export function comerUnDia(animales: readonly Entidad[], estados: readonly EstadoDelGanado[], { pasto, techados, existencias, invierno }: DiaDelCorral): boolean[] {
	let libre = invierno ? 0 : pasto;
	return animales.map((animal, i) => {
		const estado = estados[i];
		const necesita = invierno && i >= techados ? RACIONES_A_LA_INTEMPERIE : 1;
		const pasta = Math.min(libre, necesita * animal.ganado.pasto);
		libre -= pasta;
		const falta = necesita - (pasta / animal.ganado.pasto);
		if (falta <= MARGEN) return true;
		const guardado = estado.racion ?? 0;
		if (guardado + racionesPara(animal, existencias) < falta - MARGEN) return false;
		estado.racion = guardado >= falta ? guardado - falta : gastar(animal, existencias, falta - guardado);
		return true;
	});
}

/** Si en ese momento la especie da lo suyo (GAN-1). */
export function daEn(animal: Entidad, momento = Tiempo.obtenerTranscurrido()): boolean {
	const { produce } = animal;
	return !!produce && !esCria(animal, momento) && (!produce.estaciones || produce.estaciones.includes(estacionEn(momento)));
}

/** Un día comido más para dar (GAN-2): hasta `maximo` veces. Devuelve si hoy hay una más. Con `lleno`, no hay lugar para otra. */
export function producir(animal: Entidad, estado: EstadoDelGanado, momento: number, lleno = estado.listo >= animal.produce?.maximo): boolean {
	if (!daEn(animal, momento)) return false;
	estado.progreso = Math.min(animal.produce.cada, estado.progreso + 1);
	if (estado.progreso < animal.produce.cada || lleno) return false;
	estado.progreso = 0;
	return true;
}

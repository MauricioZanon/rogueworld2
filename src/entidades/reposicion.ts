import { Eventos } from '../utils/eventos/Eventos';
import { Tiempo } from '../utils/tiempo/Tiempo';
import { ID_MONEDA, monedasDe } from './comercio';
import Definiciones from './Definiciones';
import type Entidad from './Entidad';
import EntidadFactory from './EntidadFactory';
import { agregarAlInventario, quitarDelInventario } from './inventario';
import { IdEntidad } from '../types/types';

/**
 * Los mercaderes reponen (spec `specs/archivo/53-renovacion-del-mundo.md`, punto 3): cada `DIAS_PARA_REPONER` días, al abrir la
 * conversación, vuelven a tener lo que les dieron sus datos (y las monedas de su nivel), y descartan lo que el jugador les vendió
 * hace más de `DIAS_PARA_DESCARTAR` días. Perezoso y por fecha (`repuestoEn`): nada corre mientras el jugador está lejos. Lo que les
 * dio el botín de la aldea al crearse no se repone.
 */

/** Cada cuántos días reponen (RNM-2). */
export const DIAS_PARA_REPONER = 7;
/** A cuántos días de comprárselo al jugador descartan un item al reponer (RNM-2): se lo vendieron a otro. */
export const DIAS_PARA_DESCARTAR = 14;

const MS_POR_DIA = 24 * 3_600_000;

/**
 * Lo que repone el mercader, en ids y cantidades: el `inventarioComp.inicial` de su definición (con sus monedas) más `monedas`
 * (las de su nivel, que le da la fábrica). Sin las del botín.
 */
export function mercanciaDeLosDatos(mercader: Entidad, monedas = 0): Record<string, number> {
	const mercancia: Record<string, number> = {};
	const inicial = Definiciones.obtener(mercader.id).inventarioComp?.inicial ?? [];
	inicial.forEach((entrada) => {
		const { id, cantidad } = typeof entrada === 'string' ? { id: entrada, cantidad: 1 } : { id: entrada.id, cantidad: entrada.cantidad ?? 1 };
		mercancia[id] = (mercancia[id] ?? 0) + cantidad;
	});
	if (monedas > 0) mercancia[ID_MONEDA] = (mercancia[ID_MONEDA] ?? 0) + monedas;
	return mercancia;
}

/** Lo anota como recién repuesto (RNM-1): lo que repone (`mercanciaDeLosDatos`) y la fecha. Lo llaman las fábricas al crearlo. */
export function prepararReposicion(mercader: Entidad, monedas = 0, ahora = Tiempo.obtenerTranscurrido()): void {
	mercader.mercanciaInicial = mercanciaDeLosDatos(mercader, monedas);
	mercader.repuestoEn = ahora;
}

/**
 * Repone al mercader si pasaron `DIAS_PARA_REPONER` días desde la última vez (RNM-2): descarta lo que le compró al jugador hace más
 * de `DIAS_PARA_DESCARTAR` días y lo podrido (el pan de hace una semana), le agrega de `mercanciaInicial` lo que le falte (sin
 * contar lo comprado) y sube las monedas hasta las de su nivel. Emite `reponer`. Uno que nunca se preparó (de una partida de antes) se prepara ahora, con las monedas que tiene.
 * Devuelve si repuso.
 */
export function reponer(mercader: Entidad, ahora = Tiempo.obtenerTranscurrido()): boolean {
	if (!mercader.comercio || !mercader.inventarioComp) return false;
	if (mercader.repuestoEn === undefined || !mercader.mercanciaInicial) {
		const deLosDatos = mercanciaDeLosDatos(mercader)[ID_MONEDA] ?? 0;
		prepararReposicion(mercader, Math.max(0, monedasDe(mercader) - deLosDatos), ahora);
		return false;
	}
	if (ahora - mercader.repuestoEn < DIAS_PARA_REPONER * MS_POR_DIA) return false;
	const { items } = mercader.inventarioComp;
	items.filter(({ compradoEn, podrido }) => podrido || (compradoEn !== undefined && ahora - compradoEn > DIAS_PARA_DESCARTAR * MS_POR_DIA))
		.forEach((item) => quitarDelInventario(mercader, item));
	Object.entries(mercader.mercanciaInicial).forEach(([id, cantidad]) => {
		if (!Definiciones.existe(id)) return;
		const tiene = mercader.inventarioComp.items
			.filter((item) => item.id === id && item.compradoEn === undefined)
			.reduce((total, item) => total + item.cantidad, 0);
		const falta = cantidad - tiene;
		if (falta <= 0) return;
		if (Definiciones.obtener(id).apilable) {
			agregarAlInventario(mercader, EntidadFactory.crearItem(id as IdEntidad, falta));
		} else {
			for (let i = 0; i < falta; i++) agregarAlInventario(mercader, EntidadFactory.crearItem(id as IdEntidad));
		}
	});
	mercader.repuestoEn = ahora;
	Eventos.emitir('reponer', { mercader });
	return true;
}

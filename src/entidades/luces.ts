import type { DatosLuzItem } from '../datos/esquemas/componentes';
import { actualizarPortador, radioDeLuzDeEfectos } from './efectos/luzDeEfectos';
import Mapa from '../mapa/Mapa';
import { Direcciones } from '../mapa/Direcciones';
import { Eventos } from '../utils/eventos/Eventos';
import Definiciones from './Definiciones';
import type Entidad from './Entidad';
import { RANURAS, fuenteDelEquipo, itemEn, itemsEquipados, ponerEquipo } from './equipo';
import { quitarDelInventario } from './inventario';
import type Item from './Item';
import { Stats } from './stats/stats';

/**
 * Las luces que se llevan (spec `specs/archivo/16-luz-y-fuego.md`, punto 3): la antorcha, el farol. Dan luz encendidas y equipadas,
 * en la mano secundaria (ver `equipo.ts`), y se gastan con el reloj de su portador. Un item encendido solo puede estar
 * equipado: al quitárselo, se apaga (`sacarEquipo`). Estas funciones cambian el estado sin costo; las acciones
 * (`Acciones.encender`, `apagar`, `recargar`) las usan.
 */

/** Cuando al combustible de una luz del jugador le queda esto, la consola avisa (`luzPorAgotarse`). */
export const AVISO_DE_COMBUSTIBLE_MS = 5 * 60 * 1000;

/** La luz encendida que lleva puesta el actor, o `undefined`. */
export function luzEncendida(actor: Entidad): Item | undefined {
	return itemsEquipados(actor).find((item) => item.luzComp && item.encendida);
}

/**
 * Hasta cuántos tiles ilumina el actor: lo más grande entre la luz encendida que lleva y la de sus efectos (la luz mágica, HEZ-7 de
 * `specs/archivo/34-mana-y-hechizos.md`); 0 si no da luz.
 */
export function radioDeLuz(actor: Entidad): number {
	return Math.max((luzEncendida(actor)?.luzComp as DatosLuzItem | undefined)?.radio ?? 0, radioDeLuzDeEfectos(actor));
}

/** La luz que tiene puesta, encendida o no. */
export function luzEquipada(actor: Entidad): Item | undefined {
	return itemsEquipados(actor).find((item) => item.luzComp);
}

/** Si lleva el item: en el inventario o puesto. */
function lleva(actor: Entidad, item: Item): boolean {
	return !!actor.inventarioComp?.items.includes(item) || itemsEquipados(actor).includes(item);
}

/** Si está puesto. */
function estaEquipado(actor: Entidad, item: Item): boolean {
	return itemsEquipados(actor).includes(item);
}

/** La primera pila del inventario con la que se recarga la luz, o `undefined`. */
function recargaPara(actor: Entidad, item: Item): Item | undefined {
	const id = item.luzComp?.recarga;
	return id ? actor.inventarioComp?.items.find((otro) => otro.idDefinicion === id) : undefined;
}

/** Cómo se llama la recarga de la luz en plural (`flasks of lamp oil`), para los motivos. */
function nombreDeLaRecarga(item: Item): string {
	const { nombre, plural } = Definiciones.obtener(item.luzComp.recarga).nombreComp;
	return plural ?? nombre;
}

/**
 * Si el actor tiene con qué encender algo (ANT-2): un item `ENCENDEDOR` en el inventario (el yesquero), una luz
 * encendida con `prendeFuego` puesta (la antorcha) o una feature que quema en su tile o al lado (la fogata).
 */
export function tieneConQueEncender(actor: Entidad): boolean {
	if (actor.inventarioComp?.items.some((item) => item.flags.has('ENCENDEDOR'))) return true;
	if (luzEncendida(actor)?.luzComp?.prendeFuego) return true;
	if (!actor.posicion) return false;
	const aqui = Mapa.obtenerTile(actor.posicion);
	return [aqui, ...Direcciones.TODAS.map((direccion) => Mapa.obtenerTile(actor.posicion, direccion))].some((tile) => tile.quema());
}

/** Lo que dice un motivo cuando no tiene con qué encender. */
export const SIN_CON_QUE_ENCENDER = 'You have nothing to light it with.';

/** Por qué el actor no puede encender el item ahora, o `undefined` si puede (ANT-2). */
export function motivoParaNoEncender(actor: Entidad, item: Item): string | undefined {
	if (!item.luzComp) return 'You can\'t light that.';
	if (!lleva(actor, item)) return 'You aren\'t carrying it.';
	if (item.encendida) return `The ${ item.nombreComp.nombre } is already lit.`;
	if (item.restante <= 0) {
		if (!item.luzComp.recarga) return `The ${ item.nombreComp.nombre } is burnt out.`;
		if (!recargaPara(actor, item)) return `The ${ item.nombreComp.nombre } is empty.`;
	}
	if (!tieneConQueEncender(actor)) return SIN_CON_QUE_ENCENDER;
	return undefined;
}

/**
 * Enciende el item: si está vacío, lo recarga con lo que lleva; si no está puesto, se lo pone (lo que ocupaba la mano
 * vuelve al inventario). No revisa el motivo. Devuelve lo que se quitó para ponérselo y si lo recargó.
 */
export function encenderLuz(actor: Entidad, item: Item): { quitados: Item[]; recargada: boolean } {
	let recargada = false;
	if (item.restante <= 0) {
		recargada = llenar(actor, item);
	}
	let quitados: Item[] = [];
	if (!estaEquipado(actor, item)) {
		const items = actor.inventarioComp.items;
		items.splice(items.indexOf(item), 1);
		quitados = ponerEquipo(actor, item);
	}
	item.encendida = true;
	actualizarPortador(actor);
	return { quitados, recargada };
}

/** Lo que haría el comando de la luz (LUZI-2): apagar o encender un item, o por qué no puede ninguna de las dos. */
export type AlternarLuz = { accion: 'apagar' | 'encender'; item: Item; motivo?: undefined } | { accion: 'ninguna'; motivo: string };

/**
 * Qué hace el comando de la luz (LUZI-2 de `specs/archivo/16-luz-y-fuego.md`): apaga la luz encendida que tiene puesta; si no,
 * enciende la que tiene puesta o, si no, la primera del inventario que pueda encender. Si no puede, el motivo de la
 * luz que tiene puesta o de la primera del inventario, o que no tiene ninguna.
 */
export function luzParaAlternar(actor: Entidad): AlternarLuz {
	const encendida = luzEncendida(actor);
	if (encendida) return { accion: 'apagar', item: encendida };
	const luces = [luzEquipada(actor), ...(actor.inventarioComp?.items ?? []).filter((item) => item.luzComp)].filter(Boolean);
	const encendible = luces.find((item) => !motivoParaNoEncender(actor, item));
	if (encendible) return { accion: 'encender', item: encendible };
	if (!luces.length) return { accion: 'ninguna', motivo: 'You have no light source.' };
	return { accion: 'ninguna', motivo: motivoParaNoEncender(actor, luces[0]) };
}

/** Por qué el actor no puede apagar el item, o `undefined` si puede (ANT-3). */
export function motivoParaNoApagar(actor: Entidad, item: Item): string | undefined {
	if (!item.luzComp || !estaEquipado(actor, item) || !item.encendida) return `The ${ item.nombreComp.nombre } isn't lit.`;
	return undefined;
}

/** Apaga la luz (sigue puesta). */
export function apagarLuz(actor: Entidad, item: Item): void {
	item.encendida = false;
	actualizarPortador(actor);
}

/** Por qué el actor no puede recargar el item, o `undefined` si puede (ANT-4). */
export function motivoParaNoRecargar(actor: Entidad, item: Item): string | undefined {
	if (!item.luzComp?.recarga) return 'It can\'t be refilled.';
	if (!lleva(actor, item)) return 'You aren\'t carrying it.';
	if (item.restante >= item.combustibleMaximo) return 'It\'s already full.';
	if (!recargaPara(actor, item)) return `You have no ${ nombreDeLaRecarga(item) }.`;
	return undefined;
}

/** Gasta una unidad de la recarga del inventario y deja la luz llena. Devuelve si la gastó. */
export function llenar(actor: Entidad, item: Item): boolean {
	const recarga = recargaPara(actor, item);
	if (!recarga) return false;
	quitarDelInventario(actor, recarga, 1);
	item.restante = item.combustibleMaximo;
	return true;
}

/**
 * Gasta el combustible de las luces encendidas que lleva puestas el actor durante `milisegundos` de juego (ANT-5). Lo
 * llama el `EventManager` al reprogramarlo (y al ponerlo al día). Al terminarse, la que no se recarga (la antorcha) se
 * consume y desaparece del equipo; la otra queda puesta, apagada y vacía. Avisa con `luzPorAgotarse` al quedarle
 * `AVISO_DE_COMBUSTIBLE_MS` y con `luzAgotada` al terminarse.
 */
export function avanzarLuces(actor: Entidad, milisegundos: number): void {
	for (const ranura of RANURAS) {
		const item = itemEn(actor, ranura);
		if (!item?.luzComp || !item.encendida) continue;
		const antes = item.restante;
		item.restante = Math.max(0, antes - milisegundos);
		if (item.restante <= 0) {
			agotar(actor, item, ranura);
		} else if (antes > AVISO_DE_COMBUSTIBLE_MS && item.restante <= AVISO_DE_COMBUSTIBLE_MS) {
			Eventos.emitir('luzPorAgotarse', { actor, item });
		}
	}
}

function agotar(actor: Entidad, item: Item, ranura: typeof RANURAS[number]): void {
	item.encendida = false;
	const consumida = !item.luzComp.recarga;
	if (consumida) {
		delete actor.inventarioComp.equipo[ranura];
		Stats.quitarModificadores(actor, fuenteDelEquipo(item));
	}
	actualizarPortador(actor);
	Eventos.emitir('luzAgotada', { actor, item, consumida });
}

/** Lo vuelve a registrar como portador si da luz (una encendida o un efecto): después de reconstruirlo (`deserializar`). */
export function registrarPortador(actor: Entidad): void {
	actualizarPortador(actor);
}

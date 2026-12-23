import Mapa from '../mapa/Mapa';
import { distanciaEntre } from '../mapa/Posicion';
import Tile from '../mapa/Tile';
import { trayectoria, veElTile } from '../utils/FOV/FOV';
import { actorQueVe } from './AI-states/emboscada';
import { motivoParaNoAtacar } from './acciones/motivoParaNoAtacar';
import { Ataque, TipoDeAtaque, ataqueADistancia, ataqueArrojando, chanceDeAcertar } from './combate';
import { noPuedeEmpuñar, textoDeNoPuedeEmpuñar } from './cuerpo';
import Definiciones from './Definiciones';
import { estaRoto, textoDeRoto } from './durabilidad';
import Entidad from './Entidad';
import { itemEn } from './equipo';
import type Item from './Item';
import { estaDesprevenido } from './sigilo';
import { Stats } from './stats/stats';

/**
 * Los ataques a distancia (spec `specs/archivo/13-ataques-a-distancia.md`): con qué dispara un actor, qué puede arrojar, hasta dónde y
 * por qué no puede. Las acciones (`acciones/Disparar.ts`, `acciones/Arrojar.ts`) y `accionesPosibles` lo usan; sin
 * dependencias de `Acciones`.
 */

/** Cuántos kg puede arrojar por cada punto de `STR`: 2.5 kg con `STR` 10. */
export const KG_ARROJABLES_POR_STR = 0.25;
/** Un margen para los errores de redondeo al comparar pesos. */
const MARGEN = 1e-9;

/**
 * El actor como lo ven las cuentas de un ataque de ese tipo. Para `arrojar`, una vista de lectura en la que la skill
 * del ataque es la de arrojar (ver `skillDelAtaque`), así que `Stats` le suma su bonificación y no la del arma de la
 * mano; para los demás tipos, el mismo actor. No cambia al actor (como `simularEquipo`).
 */
export function vistaDelAtaque(actor: Entidad, tipo: TipoDeAtaque): Entidad {
	if (tipo !== 'arrojar') return actor;
	const vista: Entidad = Object.create(actor);
	vista.arrojando = true;
	return vista;
}

/** El arma a distancia que tiene en la mano principal, o `undefined`. */
export function armaADistancia(actor: Entidad): Item | undefined {
	const arma = itemEn(actor, 'manoPrincipal');
	return arma?.armaComp?.disparo ? arma : undefined;
}

/**
 * La pila del inventario que dispararía (ARMA-2 de `specs/archivo/60-materiales-y-equipo.md`): de las de la munición del arma, la que más daño suma y, a
 * igual daño, la primera en el orden de los datos. Contra un no muerto, antes que nada, la de plata; si no, la de plata es la última: se guarda.
 */
export function municionPara(actor: Entidad, objetivo?: Entidad | null): Item | null {
	const municiones = armaADistancia(actor)?.armaComp.disparo.municion ?? [];
	const items = actor.inventarioComp?.items ?? [];
	const pilas = municiones.map((id) => items.find((item) => item.idDefinicion === id)).filter((pila) => pila);
	const conPlata = objetivo?.flags.has('NO_MUERTO') ? Infinity : -Infinity;
	const cuantoSirve = (pila: Item): number => (pila.flags.has('PLATA') ? conPlata : pila.municionComp?.daño ?? 0);
	return pilas.reduce<Item | null>((mejor, pila) => (mejor && cuantoSirve(mejor) >= cuantoSirve(pila) ? mejor : pila), null);
}

/** El nombre de la munición del arma, en plural (`arrows`): el de la primera de su lista. */
export function nombreDeLaMunicion(arma: Item): string {
	const { nombre, plural } = Definiciones.obtener(arma.armaComp.disparo.municion[0]).nombreComp;
	return plural ?? nombre;
}

/**
 * Por qué el actor no puede disparar (DIS-4), en una frase para el jugador, o `undefined` si puede: tiene que tener un
 * arma a distancia en la mano principal y munición. Con un tile, además, que el tile sirva de objetivo (ver
 * `motivoDelObjetivo`): un actor que ve, a su alcance, que es su enemigo y con el camino libre.
 */
export function motivoParaNoDisparar(actor: Entidad, tile?: Tile): string | undefined {
	const arma = armaADistancia(actor);
	if (!arma) return 'You aren\'t holding a ranged weapon.';
	if (estaRoto(arma)) return textoDeRoto(arma);
	if (noPuedeEmpuñar(actor, arma)) return textoDeNoPuedeEmpuñar(arma);
	if (!municionPara(actor)) return `You have no ${ nombreDeLaMunicion(arma) }.`;
	if (!tile) return undefined;
	return motivoDelObjetivo(actor, tile, arma.armaComp.disparo.alcance, { propio: 'You can\'t shoot yourself.', necesitaActor: true });
}

/** Hasta cuántos tiles arroja el item: `⌊STR / 2⌋ − ⌊peso⌋`, como mínimo 1. */
export function alcanceDeArrojar(actor: Entidad, item: Item): number {
	return Math.max(1, Math.floor(Stats.valor(actor, 'STR') / 2) - Math.floor(item.pesoUnitario + MARGEN));
}

/**
 * Por qué el actor no puede arrojar el item (DIS-5), o `undefined` si puede: tiene que llevarlo en el inventario (no
 * puesto) y no puede pesar más de `STR × KG_ARROJABLES_POR_STR` kg. Con un tile, además, que sirva de objetivo: uno que
 * ve, a su alcance de arrojar, con el camino libre; puede estar vacío, y si tiene un actor, tiene que ser su enemigo.
 */
export function motivoParaNoArrojar(actor: Entidad, item: Item, tile?: Tile): string | undefined {
	if (!actor.inventarioComp?.items.includes(item)) return 'You aren\'t carrying it.';
	if (item.pesoUnitario > (Stats.valor(actor, 'STR') * KG_ARROJABLES_POR_STR) + MARGEN) return 'It\'s too heavy to throw.';
	if (!tile) return undefined;
	return motivoDelObjetivo(actor, tile, alcanceDeArrojar(actor, item), { propio: 'You can\'t throw it at your feet.', necesitaActor: false });
}

/** Si lleva algo que puede arrojar. */
export function algoParaArrojar(actor: Entidad): boolean {
	return (actor.inventarioComp?.items ?? []).some((item) => !motivoParaNoArrojar(actor, item));
}

/**
 * Por qué el tile no sirve de objetivo, en este orden: es el del actor (`propio`), no lo ve, no hay nadie (si hace falta
 * un actor), está más lejos que el alcance, el actor que hay no es su enemigo, la trayectoria está cortada por un tile
 * opaco o hay otro actor en el camino.
 */
function motivoDelObjetivo(actor: Entidad, tile: Tile, alcance: number, { propio, necesitaActor }: { propio: string, necesitaActor: boolean }): string | undefined {
	if (tile === Mapa.obtenerTile(actor.posicion)) return propio;
	if (!veElTile(actor, tile)) return 'You can\'t see there.';
	const otro = actorQueVe(actor, tile);
	if (necesitaActor && !otro) return 'There\'s nobody there.';
	if (distanciaEntre(actor.posicion, tile.posicion) > alcance) return `It's out of range (${ alcance } tiles).`;
	const motivoDelActor = otro ? motivoParaNoAtacar(actor, otro) : undefined;
	if (motivoDelActor) return motivoDelActor;
	const camino = trayectoria(actor.posicion, tile.posicion);
	if (!camino) return 'You can\'t see there.';
	const intermedios = camino.slice(0, -1);
	if (intermedios.some((paso) => paso.terreno?.flags.has('OPACO'))) return 'Something is in the way.';
	const enElCamino = intermedios.map((paso) => actorQueVe(actor, paso)).find((enElPaso) => enElPaso);
	if (enElCamino) return `The ${ enElCamino.nombreComp?.nombre ?? enElCamino.id } is in the way.`;
	return undefined;
}

/** El ataque de disparar (al `objetivo`, si hay: elige la munición) o de arrojar el item: para las cuentas de la interfaz (la chance, el daño). */
export function ataqueParaApuntar(actor: Entidad, item?: Item, objetivo?: Entidad | null): Ataque | null {
	return item ? ataqueArrojando(item) : ataqueADistancia(actor, municionPara(actor, objetivo));
}

/**
 * La chance (de 0 a 1) de acertarle al actor del tile con ese ataque, a la distancia que está. Un desprevenido no esquiva
 * (SIGT-2 de `specs/archivo/39-sigilo.md`).
 */
export function chanceADistancia(actor: Entidad, tile: Tile, ataque: Ataque): number {
	return chanceDeAcertar(vistaDelAtaque(actor, ataque.tipo), tile.actor, distanciaEntre(actor.posicion, tile.posicion), estaDesprevenido(tile.actor, actor));
}

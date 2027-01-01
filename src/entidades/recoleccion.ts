import { DatosItemRecolectado, DatosRecoleccion } from '../datos/esquemas/componentes';
import Mapa from '../mapa/Mapa';
import { distanciaEntre } from '../mapa/Posicion';
import Tile from '../mapa/Tile';
import { IdEntidad } from '../types/types';
import { Eventos } from '../utils/eventos/Eventos';
import { refrescarVisionDelJugador } from '../utils/FOV/FOV';
import RNG from '../utils/RNG/RNG';
import { estacionEn } from '../utils/tiempo/calendario';
import Definiciones from './Definiciones';
import { gastar } from './desgaste';
import type Entidad from './Entidad';
import EntidadFactory from './EntidadFactory';
import { herramientaPara, motivoSinHerramienta, tiempoConHerramienta } from './herramientas';
import { agregarAlInventario, cantidadQuePuedeCargar } from './inventario';
import type Item from './Item';
import { revisar } from './perecedero';
import { IDS_SKILLS } from './skills/RegistroDeSkills';
import { Skills } from './skills/Skills';
import { Stats } from './stats/stats';

/**
 * Recolectar (spec `specs/archivo/17-herramientas-y-recoleccion.md`, punto 2): sacar de un terreno o una feature lo que da (talar un árbol,
 * juntar bayas, minar una pared), con la herramienta que pide; también de un item del tile (carnear un cadáver, spec
 * `specs/archivo/18-fauna-y-caza.md`, punto 2). El tiempo lo pasa la actividad `recolectar` (`actividades/recolectar.ts`); acá están
 * las reglas y lo que pasa al terminar.
 */

/** De qué parte del tile es el recurso: el terreno, la feature o uno de sus items. */
export type ParteDelTile = 'terreno' | 'feature' | 'item';

/**
 * El recurso de un tile: de qué parte es, su definición, lo que da, cuál es de los de la definición (`cual`, su índice en `recolecciones`)
 * y, si es un item, cuál.
 */
export type Recurso = { parte: ParteDelTile; definicion: Entidad; recoleccion: DatosRecoleccion; cual: number; item?: Item };

/** Lo que dio una recolección: lo que fue al inventario y lo que quedó en el suelo (cada pila con lo recibido). */
export type Obtenido = { obtenidos: Item[]; enElSuelo: Item[] };

const MS_POR_SEGUNDO = 1000;
/** Cuántos segundos de recolección dan un punto de práctica: con dos horas por día, el nivel 5 lleva dos meses (BPR-2 de `specs/archivo/64-balance-del-combate.md`). */
const SEGUNDOS_POR_PUNTO_DE_PRACTICA = 180;
const NADA = 'There\'s nothing to gather there.';

/**
 * El item del tile que es un recurso, de arriba hacia abajo (CAD-2): el primero con `recoleccion` o, con `id`, el primero
 * de esa definición que lo sea. `null` si no hay.
 */
function itemRecolectable(tile: Tile, id?: string): Item | null {
	// No se carnea adentro de un cofre (CTN-8 de `specs/archivo/24-contenedores.md`).
	const items = tile.itemsVisibles;
	for (let i = items.length - 1; i >= 0; i--) {
		const item = items[i];
		if (item.recoleccion && (id === undefined || item.id === id)) return item;
	}
	return null;
}

/**
 * La definición de esa parte del tile. De los items, la del recurso de más arriba o, con `recurso`, la de esa
 * definición si el tile todavía tiene uno.
 */
function definicionEn(tile: Tile, parte: ParteDelTile, recurso?: string): Entidad | null {
	if (parte === 'item') return itemRecolectable(tile, recurso)?.definicion ?? null;
	// El terreno efectivo: bajo la nieve no se corta el pasto (RNI-3 de `specs/archivo/53-renovacion-del-mundo.md`).
	return (parte === 'feature' ? tile.feature : tile.terrenoEfectivo) ?? null;
}

/** Todos los recursos de la definición: `recolecciones` o, en una sin la lista (un item), el de `recoleccion`. */
export function recoleccionesDe(definicion: Entidad): readonly DatosRecoleccion[] {
	return definicion.recolecciones ?? (definicion.recoleccion ? [definicion.recoleccion] : []);
}

/**
 * Si ese recurso se puede sacar en ese tile: arar (`superficie`), solo en la superficie y sin una feature encima; el hoyo en el hielo (`pone`),
 * sin una feature encima y con agua dulce debajo (HIE-2 de `specs/archivo/67-pesca-y-botes.md`).
 */
function sirveEn(tile: Tile, { superficie, pone }: DatosRecoleccion): boolean {
	if (pone !== undefined) return !tile.feature && tile.terreno.flags.has('AGUA') && !tile.terreno.aguaSalada;
	return !superficie || (tile.posicion.cz === 0 && !tile.feature);
}

/**
 * Los recursos del tile (REC-2, CAD-2): el del item de más arriba que es un recurso (un cadáver), si hay; si no, los de su feature; si no,
 * los de su terreno (el pasto se corta y se ara: AGR-1 de `specs/archivo/55-agricultura-y-conservacion.md`). Vacío si nada tiene.
 */
export function recursosDe(tile: Tile): Recurso[] {
	const item = itemRecolectable(tile);
	if (item) return [{ parte: 'item', definicion: item.definicion, recoleccion: item.recoleccion, cual: 0, item }];
	for (const parte of ['feature', 'terreno'] as const) {
		const definicion = definicionEn(tile, parte);
		const recursos = (definicion ? recoleccionesDe(definicion) : [])
			.map((recoleccion, cual) => ({ parte, definicion, recoleccion, cual }))
			.filter(({ recoleccion }) => sirveEn(tile, recoleccion));
		if (recursos.length) return recursos;
	}
	return [];
}

/**
 * El recurso del tile que se mina (MEN-5 de `specs/mejoras-menores.md`), o `null`: un terreno que cierra el paso y se abre cavando (una
 * pared, una veta, un derrumbe).
 */
export function recursoParaMinar(tile: Tile): Recurso | null {
	return recursosDe(tile).find(({ parte, definicion, recoleccion }) => (
		parte === 'terreno' && definicion.flags.has('INTRANSITABLE') && recoleccion.herramienta?.cualidad === 'CAVAR'
	)) ?? null;
}

/** El primer recurso del tile: el del comando recolectar. */
export function recursoDe(tile: Tile): Recurso | null {
	return recursosDe(tile)[0] ?? null;
}

/**
 * Por qué el actor no puede recolectar el recurso del tile (REC-2), o `undefined` si puede: tiene que estar en el tile o
 * al lado, el tile tiene que tener un recurso sin otro actor encima, y el actor tiene que llevar la herramienta.
 */
export function motivoParaNoRecolectar(actor: Entidad, tile: Tile, recurso = recursoDe(tile)): string | undefined {
	return motivoParaElRecurso(actor, tile, recurso);
}

/**
 * Por qué no puede seguir con la recolección de esa parte del tile (la actividad, al empezar, retomar o en cada paso):
 * además de los motivos de `motivoParaNoRecolectar`, que el recurso sea el mismo (`The tree is gone.`).
 */
export function motivoParaSeguir(actor: Entidad, tile: Tile, parte: ParteDelTile, recurso: string, cual = 0): string | undefined {
	const definicion = definicionEn(tile, parte, recurso);
	const recoleccion = definicion && recoleccionesDe(definicion)[cual];
	if (definicion?.id !== recurso || !recoleccion || !sirveEn(tile, recoleccion)) {
		return `The ${ Definiciones.obtener(recurso).nombreComp.nombre } is gone.`;
	}
	return motivoParaElRecurso(actor, tile, { parte, definicion, recoleccion, cual });
}

function motivoParaElRecurso(actor: Entidad, tile: Tile, recurso: Recurso | null): string | undefined {
	if (!actor.posicion || distanciaEntre(actor.posicion, tile.posicion) > 1) return 'It\'s too far away.';
	if (!recurso) return NADA;
	const { estaciones } = recurso.recoleccion;
	if (estaciones && !estaciones.includes(estacionEn())) return fueraDeEstacion(recurso.recoleccion);
	if (tile.actor && tile.actor !== actor) return `The ${ tile.actor.nombreComp?.nombre ?? tile.actor.id } is in the way.`;
	const { herramienta } = recurso.recoleccion;
	return herramienta ? motivoSinHerramienta(actor, herramienta.cualidad, herramienta.nivel) : undefined;
}

/**
 * Por qué no se junta fuera de sus estaciones (RNR-5 de `specs/archivo/53-renovacion-del-mundo.md`): `There are no berries this time of
 * year.`, con el plural de lo primero que da.
 */
function fueraDeEstacion({ da }: DatosRecoleccion): string {
	const nombre = da[0] ? Definiciones.obtener(da[0].id).nombreComp : undefined;
	return `There are no ${ nombre?.plural ?? nombre?.nombre ?? 'plants' } this time of year.`;
}

/**
 * Cuánto tarda el actor en recolectarlo, en ms (REC-3): el `tiempo` de los datos, por lo que lo apura o lo demora su mejor
 * herramienta (`tiempoConHerramienta`), y dividido por su `ritmoDeRecoleccion`.
 */
export function duracionDeRecoleccion(actor: Entidad, recoleccion: DatosRecoleccion): number {
	const { herramienta, tiempo } = recoleccion;
	return Math.round(tiempo * MS_POR_SEGUNDO * tiempoConHerramienta(actor, herramienta) * 100 / Stats.valor(actor, 'ritmoDeRecoleccion'));
}

/** Los puntos de práctica que da terminarlo (REC-7): uno cada `SEGUNDOS_POR_PUNTO_DE_PRACTICA` del tiempo de los datos, con decimales. */
export function puntosDePractica(recoleccion: DatosRecoleccion): number {
	return recoleccion.tiempo / SEGUNDOS_POR_PUNTO_DE_PRACTICA;
}

/**
 * Termina la recolección de esa parte del tile (REC-4 a REC-7): la transforma (y recalcula el FOV del jugador si la ve),
 * le da al actor lo que sale (lo que no entra queda en su tile), practica la skill y emite `recolectar`. De los items,
 * el de la definición `recurso` (sin ella, el de más arriba). `cual`, si tiene varios. No mira los motivos: eso lo hace la actividad.
 */
export function completarRecoleccion(actor: Entidad, tile: Tile, parte: ParteDelTile, recurso?: string, cual = 0): Obtenido {
	const definicion = definicionEn(tile, parte, recurso);
	const recoleccion = recoleccionesDe(definicion)[cual];
	// Lo que sale de un cadáver está tan podrido como él (PUD-4 de `specs/archivo/55-agricultura-y-conservacion.md`).
	const podredumbre = parte === 'item' ? podredumbreDe(itemRecolectable(tile, definicion.id)) : undefined;
	transformar(tile, parte, definicion, recoleccion);
	// Si lo ve: una pared minada deja ver lo de atrás, y la memoria tiene que recordar el tile como quedó.
	refrescarVisionDelJugador(tile, actor.flags.has('JUGADOR') ? actor : undefined);
	// La que usó, antes de recibir nada (DUD-3 de `specs/archivo/54-desgaste-y-reparacion.md`).
	const { herramienta } = recoleccion;
	const usada = herramienta && herramientaPara(actor, herramienta.cualidad, herramienta.nivel);
	const obtenido = dar(actor, recoleccion.da, podredumbre);
	Eventos.emitir('recolectar', { actor, tile, recoleccion, ...obtenido });
	if (usada) gastar(usada, actor);
	Skills.practicar(actor, IDS_SKILLS.recoleccion, puntosDePractica(recoleccion));
	return obtenido;
}

/** Cuánto se pudrió el item hasta ahora, o `undefined` si no se pudre. */
function podredumbreDe(item: Item | null): number | undefined {
	if (!item) return undefined;
	revisar(item);
	return item.podredumbre;
}

/**
 * En qué queda (REC-5): el terreno, en `queda` o en su `pisoEquivalente`; la feature, en `queda` o en nada; el item
 * desaparece (CAD-3). Con `pone`, el terreno sigue igual, con esa feature encima. Los ids se validaron al cargar.
 */
function transformar(tile: Tile, parte: ParteDelTile, definicion: Entidad, { queda, pone }: DatosRecoleccion): void {
	if (pone !== undefined) {
		tile.feature = EntidadFactory.obtenerDefinicion(pone as IdEntidad);
	} else if (parte === 'item') {
		tile.quitarItem(itemRecolectable(tile, definicion.id));
	} else if (parte === 'terreno') {
		tile.terreno = EntidadFactory.obtenerDefinicion((queda ?? definicion.pisoEquivalente) as IdEntidad);
	} else {
		tile.feature = queda ? EntidadFactory.obtenerDefinicion(queda as IdEntidad) : null;
	}
}

/**
 * Lo que da (REC-6): cada entrada, tirada con el `RNG` en orden, al inventario lo que entra y el resto al suelo. Con
 * `podredumbre` (la del cadáver), lo perecedero empieza con ella (PUD-4).
 */
function dar(actor: Entidad, da: DatosItemRecolectado[], podredumbre?: number): Obtenido {
	// Lo que no siempre sale (la lombriz) tira su chance antes que la cantidad.
	return entregar(actor, da.filter(({ chance }) => chance === undefined || RNG.getRandom() < chance).map(({ id, cantidad }) => {
		const item = EntidadFactory.crearItem(id as IdEntidad, tirar(cantidad));
		if (podredumbre !== undefined && item.podredumbre !== undefined) item.podredumbre = podredumbre;
		return item;
	}));
}

/**
 * Le da al actor los items nuevos (REC-6; también lo crafteado, CRA-7 de `specs/archivo/21-recetas-y-crafteo.md`): a su inventario lo
 * que entra por peso sin encumbrance (nadie decidió cargar de más), el resto a su tile, arriba de lo que hubiera. Devuelve cada parte con lo que recibió.
 */
export function entregar(actor: Entidad, items: Item[]): Obtenido {
	const obtenido: Obtenido = { obtenidos: [], enElSuelo: [] };
	items.forEach((item) => {
		const total = item.cantidad;
		const entran = cantidadQuePuedeCargar(actor, item, 1);
		if (entran > 0) {
			// Con todo, `separar` devuelve el mismo item; con menos, una parte nueva y el resto queda en `item`.
			const parte = item.separar(entran);
			agregarAlInventario(actor, parte);
			obtenido.obtenidos.push(parte);
		}
		if (entran < total) {
			obtenido.enElSuelo.push(item);
		}
	});
	// Al tile del actor, arriba de lo que hubiera. Si se junta con una pila igual, la del evento conserva lo que recibió.
	const tile = Mapa.obtenerTile(actor.posicion);
	obtenido.enElSuelo.forEach((item) => tile.agregarItem(item));
	return obtenido;
}

function tirar(cantidad: DatosItemRecolectado['cantidad']): number {
	if (cantidad === undefined) return 1;
	if (typeof cantidad === 'number') return cantidad;
	return RNG.getRandomEntre(cantidad.min, cantidad.max);
}

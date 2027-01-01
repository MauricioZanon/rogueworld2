import { DatosCantidadDeReceta, DatosReceta } from '../../datos/esquemas/recetas';
import { Direcciones } from '../../mapa/Direcciones';
import { itemsAccesibles } from '../contenedores';
import { bajoTecho, estaTechado, juntoAUnMuro, tieneApoyo } from '../../mapa/habitaciones';
import Mapa from '../../mapa/Mapa';
import { PosicionLocal, distanciaEntre, obtenerGlobal, obtenerLocal } from '../../mapa/Posicion';
import Tile from '../../mapa/Tile';
import { IdEntidad } from '../../types/types';
import { Eventos } from '../../utils/eventos/Eventos';
import { refrescarVisionDelJugador } from '../../utils/FOV/FOV';
import { CUALIDADES, Cualidad } from '../cualidades';
import { conoceReceta } from './conocimiento';
import Definiciones from '../Definiciones';
import { gastar } from '../desgaste';
import type Entidad from '../Entidad';
import EntidadFactory from '../EntidadFactory';
import { itemsEquipados } from '../equipo';
import { conArticulo, ejemploDeHerramienta, nivelComoHerramienta, tiempoConElItem, unidadDe } from '../herramientas';
import { quitarDelInventario } from '../inventario';
import type Item from '../Item';
import { tieneConQueEncender } from '../luces';
import { Obtenido, entregar } from '../recoleccion';
import { RegistroDeSkills } from '../skills/RegistroDeSkills';
import { Skills } from '../skills/Skills';
import { Stats } from '../stats/stats';
import { Tipo } from '../Tipos';

/**
 * Craftear (spec `specs/archivo/21-recetas-y-crafteo.md`, punto 2): qué se puede hacer con lo que hay cerca (el inventario y el suelo de los
 * tiles a 6 o menos, con sus contenedores), cuánto tarda y lo que pasa al terminar. El tiempo lo pasa la actividad `craftear`
 * (`actividades/craftear.ts`).
 */

/** Lo que hace falta para hacer algo: lo de una receta sin lo que da. También lo que pide reparar (`reparacion.ts`). */
export type Requisitos = Pick<DatosReceta, 'componentes' | 'herramientas' | 'encender' | 'cerca' | 'alSol' | 'skill' | 'nivel' | 'tiempo'>;

/** Un item cercano y dónde está: en el inventario (sin tile) o en el suelo de ese tile. */
export type ItemCercano = { item: Item; tile: Tile | null };

/** Un componente de una receta: sus alternativas, la que se usaría si alcanza alguna, y cuánto hay de ella cerca. */
export type ComponenteDelPlan = {
	alternativas: readonly DatosCantidadDeReceta[];
	/** La primera alternativa que alcanza, con su cantidad; `null` si ninguna. */
	elegida: { id: string; cantidad: number } | null;
	/** Cuánto hay cerca de la elegida o, si no alcanza ninguna, de la primera (descontando lo que usan los anteriores). */
	hay: number;
};

const MS_POR_SEGUNDO = 1000;
/** Cuántos segundos de crafteo dan un punto de práctica: el mismo ritmo que la recolección (BPR-2 de `specs/archivo/64-balance-del-combate.md`). */
const SEGUNDOS_POR_PUNTO_DE_PRACTICA = 180;
const NO_PUEDE = 'You can\'t craft.';
/** Con lo que empieza el motivo de una receta a la que le falta algo. */
export const FALTA = 'Missing: ';
/** Una receta que el actor no conoce (CON-4 de `specs/archivo/22-aprender-recetas.md`) o que no existe. */
export const NO_LA_CONOCE = 'You don\'t know how to make that.';
export const SIN_LUGAR = 'There\'s no room next to you to build it.';
/** Los motivos de `motivoParaConstruirEn` que no nombran lo que hay en el tile (CONS-2 de `specs/archivo/23-construccion-y-muebles.md`). */
export const DONDE_ESTAS = 'You can\'t build where you stand.';
export const LEJOS = 'It\'s too far away.';
export const CON_ITEMS = 'Move the items out of the way first.';
/** Una receta con `terrenos` y `bajoTierra` (el sótano de raíces) en otro terreno de la superficie. */
export const SOLO_EN_TIERRA = 'It has to be dug into bare earth, or built underground.';
/** Los de techar (TCH-3 de `specs/archivo/56-refugio-y-base.md`). */
export const SIN_APOYO = 'There\'s nothing to hold up a roof here.';
export const YA_TECHADO = 'There\'s already a roof there.';

/** El actor como lo ven las cuentas de la receta (RCD-3): solo la skill de la receta aplica entre las de crafteo. */
export function vistaDelCrafteo(actor: Entidad, receta: Requisitos): Entidad {
	const vista: Entidad = Object.create(actor);
	vista.crafteando = receta.skill;
	return vista;
}

/** A cuántos tiles están los items, los fuegos y los talleres que se pueden usar para craftear (MEN-6 de `specs/mejoras-menores.md`). */
export const RADIO_DEL_CRAFTEO = 6;

/** Los tiles al alcance mientras dura `conElAlcanceFijo`. */
let alcanceFijo: { actor: Entidad; tiles: readonly Tile[] } | null = null;

/**
 * Hace las cuentas de `cuentas` (las de todas las recetas de la pantalla) buscando los tiles al alcance del actor una sola vez. Solo para
 * leer: en el medio, ni el actor ni el terreno pueden cambiar. Los items se leen cada vez.
 */
export function conElAlcanceFijo<T>(actor: Entidad, cuentas: () => T): T {
	const anterior = alcanceFijo;
	alcanceFijo = actor.posicion ? { actor, tiles: buscarTilesAlAlcance(actor) } : null;
	try {
		return cuentas();
	} finally {
		alcanceFijo = anterior;
	}
}

/**
 * Los tiles cuyos items, fuegos y talleres puede usar el actor: a `RADIO_DEL_CRAFTEO` o menos y a los que se llega sin salir del radio ni atravesar paredes o
 * puertas cerradas (lo que hay en la habitación de al lado no cuenta). Del más cercano al más lejano: el propio, los de al lado en el orden
 * de las direcciones y los demás.
 */
function tilesAlAlcance(actor: Entidad): readonly Tile[] {
	return alcanceFijo?.actor === actor ? alcanceFijo.tiles : buscarTilesAlAlcance(actor);
}

function buscarTilesAlAlcance(actor: Entidad): Tile[] {
	const centro = obtenerGlobal(actor.posicion);
	const LADO = (2 * RADIO_DEL_CRAFTEO) + 1;
	const vistos = new Uint8Array(LADO * LADO);
	const anillos: Tile[][] = Array.from({ length: RADIO_DEL_CRAFTEO + 1 }, () => []);
	const cola: { dx: number; dy: number }[] = [{ dx: 0, dy: 0 }];
	vistos[(RADIO_DEL_CRAFTEO * LADO) + RADIO_DEL_CRAFTEO] = 1;
	// La cola crece mientras se recorre.
	for (const { dx, dy } of cola) {
		const tile = Mapa.obtenerTile(obtenerLocal({ x: centro.x + dx, y: centro.y + dy, z: centro.z }));
		anillos[Math.max(Math.abs(dx), Math.abs(dy))].push(tile);
		// Un árbol o una pared se alcanzan, pero no se pasa por ellos. Del propio tile se sale siempre.
		if ((dx || dy) && tile.terrenoEfectivo?.flags.has('INTRANSITABLE')) continue;
		for (const { x, y } of Direcciones.TODAS) {
			const otro = { dx: dx + x, dy: dy + y };
			if (Math.max(Math.abs(otro.dx), Math.abs(otro.dy)) > RADIO_DEL_CRAFTEO) continue;
			const indice = ((otro.dy + RADIO_DEL_CRAFTEO) * LADO) + otro.dx + RADIO_DEL_CRAFTEO;
			if (vistos[indice]) continue;
			vistos[indice] = 1;
			cola.push(otro);
		}
	}
	return anillos.flat();
}

/**
 * Los items que puede usar el actor como componentes (CRA-1): los de su inventario y, de arriba hacia abajo, los del
 * suelo de los tiles a su alcance (`tilesAlAlcance`; también adentro de un cofre que no está cerrado con llave: CTN-8 de
 * `specs/archivo/24-contenedores.md`), del más cercano al más lejano, sin los podridos. Lo que tiene puesto no.
 */
export function itemsCercanos(actor: Entidad): ItemCercano[] {
	const cercanos: ItemCercano[] = (actor.inventarioComp?.items ?? []).map((item) => ({ item, tile: null }));
	if (actor.posicion) {
		tilesAlAlcance(actor).forEach((tile) => {
			[...itemsAccesibles(tile)].reverse().forEach((item) => cercanos.push({ item, tile }));
		});
	}
	return cercanos.filter(({ item }) => !item.podrido);
}

/** Lo que puede usar como herramienta (CRA-1): lo que lleva, también puesto, y los items del suelo cercano. */
function posiblesHerramientas(actor: Entidad): Item[] {
	const enElSuelo = actor.posicion ? tilesAlAlcance(actor).flatMap((tile) => [...itemsAccesibles(tile)]) : [];
	return [...(actor.inventarioComp ? [...actor.inventarioComp.items, ...itemsEquipados(actor)] : []), ...enElSuelo];
}

/** Si tiene con qué encender (`tieneConQueEncender`) o hay a su alcance un encendedor (el yesquero) o algo que quema (la fogata). */
export function tieneConQueEncenderCerca(actor: Entidad): boolean {
	return tieneConQueEncender(actor) || posiblesHerramientas(actor).some((item) => item.flags.has('ENCENDEDOR'))
		|| (!!actor.posicion && tilesAlAlcance(actor).some((tile) => tile.quema()));
}

/** El mayor nivel de la cualidad entre lo que lleva el actor (también puesto) y los items del suelo cercano (CRA-1). */
export function nivelDeCualidadCerca(actor: Entidad, cualidad: Cualidad): number {
	return Math.max(0, ...posiblesHerramientas(actor).map((item) => nivelComoHerramienta(item, cualidad)));
}

/**
 * Las herramientas con que haría la receta: por cada cualidad que pide, la que la hace más rápido (la de más nivel y menos gastada:
 * `tiempoConElItem`) de las que llegan al nivel, y por cuánto multiplica el tiempo; a igual tiempo, la primera, y lo que lleva antes que lo del suelo.
 */
function herramientasQueUsa(actor: Entidad, receta: Requisitos): { item: Item; tiempo: number }[] {
	const posibles = posiblesHerramientas(actor);
	return (receta.herramientas ?? []).flatMap(({ cualidad, nivel = 1 }) => {
		const lasQueSirven = posibles
			.filter((item) => nivelComoHerramienta(item, cualidad) >= nivel)
			.map((item) => ({ item, tiempo: tiempoConElItem(item, cualidad, nivel) }));
		return lasQueSirven.length ? [lasQueSirven.reduce((mejor, otra) => (mejor.tiempo <= otra.tiempo ? mejor : otra))] : [];
	});
}

/** Gasta una vez cada herramienta con que hizo la receta (DUD-3 de `specs/archivo/54-desgaste-y-reparacion.md`). */
export function gastarHerramientas(actor: Entidad, receta: Requisitos): void {
	new Set(herramientasQueUsa(actor, receta).map(({ item }) => item)).forEach((item) => gastar(item, actor));
}

/** Cuántas unidades de cada definición hay cerca. */
function disponibles(actor: Entidad): Map<string, number> {
	const cuantos = new Map<string, number>();
	itemsCercanos(actor).forEach(({ item }) => cuantos.set(item.id, (cuantos.get(item.id) ?? 0) + item.cantidad));
	return cuantos;
}

/**
 * Qué usaría la receta (CRA-2): por cada componente, la primera alternativa que alcanza con lo que hay cerca,
 * descontando lo que ya usan los componentes anteriores (dos componentes de ramas suman).
 */
export function planDeReceta(actor: Entidad, receta: Requisitos): ComponenteDelPlan[] {
	const quedan = disponibles(actor);
	return receta.componentes.map((alternativas) => {
		const elegida = alternativas.find(({ id, cantidad = 1 }) => (quedan.get(id) ?? 0) >= cantidad);
		if (!elegida) return { alternativas, elegida: null, hay: quedan.get(alternativas[0].id) ?? 0 };
		const cantidad = elegida.cantidad ?? 1;
		const hay = quedan.get(elegida.id);
		quedan.set(elegida.id, hay - cantidad);
		return { alternativas, elegida: { id: elegida.id, cantidad }, hay };
	});
}

/** `2 branches`, `a stone`: una cantidad de una definición, con artículo si es una. */
export function cantidadDe(id: string, cantidad = 1): string {
	const { nombre, plural, incontable } = Definiciones.obtener(id).nombreComp;
	return cantidad === 1 ? unidadDe({ nombre, incontable }) : `${ cantidad } ${ plural ?? nombre }`;
}

/** `2 plant fibers or a flask of lamp oil`: las alternativas de un componente. */
export function textoDelComponente(alternativas: readonly DatosCantidadDeReceta[]): string {
	return alternativas.map(({ id, cantidad }) => cantidadDe(id, cantidad)).join(' or ');
}

/** `a tool to cut (like a rusty dagger)`, `a tool to dig at level 2 (like a pickaxe)`. */
export function textoDeLaHerramienta(cualidad: Cualidad, nivel = 1): string {
	const ejemplo = ejemploDeHerramienta(cualidad, nivel);
	const deNivel = nivel > 1 ? ` at level ${ nivel }` : '';
	return `a tool to ${ CUALIDADES[cualidad].verbo }${ deNivel }${ ejemplo ? ` (like ${ ejemplo })` : '' }`;
}

/** `something to light it with (like a tinderbox)`. */
export function textoDeEncender(): string {
	const ejemplo = Definiciones.todas().find((definicion) => definicion.tipo === Tipo.ITEM && definicion.flags.has('ENCENDEDOR'));
	return `something to light it with${ ejemplo ? ` (like ${ conArticulo(ejemplo.nombreComp.nombre) })` : '' }`;
}

/** `to be near a campfire, a brazier, a fire or a furnace`; con `alSol`, `to be near a drying rack or out in the open`. */
export function textoDeCerca(cerca: readonly string[], alSol?: boolean): string {
	const nombres = cerca.map((id) => cantidadDe(id));
	const lista = nombres.length === 1 ? nombres[0] : `${ nombres.slice(0, -1).join(', ') } or ${ nombres[nombres.length - 1] }`;
	return `to be near ${ lista }${ alSol ? ' or out in the open' : '' }`;
}

/** `woodworking 1`: la skill y el nivel que pide la receta. */
export function textoDeLaSkill(receta: Requisitos): string {
	return `${ RegistroDeSkills.obtener(receta.skill).nombre } ${ receta.nivel }`;
}

/** Si tiene el nivel de skill que pide la receta (sin nivel, siempre). */
export function tieneElNivel(actor: Entidad, receta: Requisitos): boolean {
	return !receta.skill || Skills.nivel(actor, receta.skill) >= (receta.nivel ?? 0);
}

/** Si tiene cerca una de las features que pide la receta (sin `cerca`, siempre): en un tile a su alcance. */
export function tieneCerca(actor: Entidad, receta: Requisitos): boolean {
	if (!receta.cerca || (receta.alSol && !!actor.posicion && !bajoTecho(actor.posicion))) return true;
	return !!actor.posicion && tilesAlAlcance(actor).some(({ feature }) => feature && receta.cerca.some((id) => sirveDe(feature, id)));
}

/** Si la feature es esa o un taller que cuenta como ella (LPA-2 de `specs/archivo/62-locaciones-por-nivel.md`): la muela del molino, como un molinillo. */
export function sirveDe(feature: Entidad, id: string): boolean {
	return feature.id === id || feature.taller?.como === id;
}

/** Por cuánto divide el tiempo de la receta el mejor taller que hay cerca de los que le sirven (el `ritmo` de su `taller`); sin ninguno, 1. */
function ritmoDelTaller(actor: Entidad, { cerca }: Requisitos): number {
	if (!cerca || !actor.posicion) return 1;
	return Math.max(1, ...tilesAlAlcance(actor).map(({ feature }) => (feature?.taller && cerca.includes(feature.taller.como) ? feature.taller.ritmo ?? 1 : 1)));
}

/**
 * Lo que le falta al actor para la receta (CRA-3), en orden: el nivel de la skill, las herramientas, algo con qué
 * encender, la feature cercana y los componentes. Vacío si tiene todo.
 */
export function faltantes(actor: Entidad, receta: Requisitos): string[] {
	const faltan: string[] = [];
	if (!tieneElNivel(actor, receta)) faltan.push(textoDeLaSkill(receta));
	(receta.herramientas ?? []).forEach(({ cualidad, nivel = 1 }) => {
		if (nivelDeCualidadCerca(actor, cualidad) < nivel) faltan.push(textoDeLaHerramienta(cualidad, nivel));
	});
	if (receta.encender && !tieneConQueEncenderCerca(actor)) faltan.push(textoDeEncender());
	if (!tieneCerca(actor, receta)) faltan.push(textoDeCerca(receta.cerca, receta.alSol));
	planDeReceta(actor, receta)
		.filter(({ elegida }) => !elegida)
		.forEach(({ alternativas }) => faltan.push(textoDelComponente(alternativas)));
	return faltan;
}

/**
 * Si la receta se construye (CONS-1 de `specs/archivo/23-construccion-y-muebles.md`): su resultado es una feature (la fogata, un mueble) o
 * un terreno (un muro, una puerta), que va en un tile de al lado.
 */
export function seConstruye(receta: DatosReceta): boolean {
	const { tipo } = Definiciones.obtener(receta.resultado.id);
	return tipo === Tipo.FEATURE || tipo === Tipo.TERRENO;
}

/**
 * Por qué el actor no puede construir en ese tile (CONS-2), o `undefined` si puede: tiene que estar al lado (no el
 * propio), tener piso sin agua (o el agua de sus `terrenos`, sin helar: la nasa y la balsa de `specs/archivo/67-pesca-y-botes.md`) y no tener feature, actor ni items; con la `receta`, además, ser de sus `terrenos` si los pide (con `bajoTierra`,
 * en la superficie: PUD-3 de `specs/archivo/55-agricultura-y-conservacion.md`), tener un muro al lado (`juntoAMuro`) y no ser ya lo que
 * construye. La que `techa` tiene sus propias reglas (`motivoParaTechar`), y la que va `sobre` algo empezado pide esa feature en lugar de ninguna.
 */
export function motivoParaConstruirEn(actor: Entidad, tile: Tile, receta?: DatosReceta): string | undefined {
	if (!actor.posicion) return NO_PUEDE;
	const distancia = distanciaEntre(actor.posicion, tile.posicion);
	if (distancia === 0) return DONDE_ESTAS;
	if (distancia > 1) return LEJOS;
	if (receta?.techa) return motivoParaTechar(tile);
	const { terreno } = tile;
	const enElAgua = !!terreno?.flags.has('AGUA') && !!receta?.terrenos?.includes(terreno.id);
	if (!enElAgua && (!terreno?.flags.has('PISO') || terreno.flags.has('AGUA'))) return `You can't build on the ${ nombreDe(terreno) }.`;
	if (enElAgua && tile.terrenoEfectivo !== terreno) return 'The water is frozen.';
	if (receta?.sobre) {
		if (tile.feature?.id !== receta.sobre) return soloSobre(receta);
	} else if (tile.feature) {
		return `There's already ${ conArticulo(nombreDe(tile.feature)) } there.`;
	}
	if (tile.actor) return `The ${ nombreDe(tile.actor) } is in the way.`;
	if (tile.items.length) return CON_ITEMS;
	if (!receta) return undefined;
	if (loQueQueda(tile, receta) === terreno) return `There's already ${ conArticulo(nombreDe(terreno)) } there.`;
	if (receta.terrenos && !(receta.bajoTierra && tile.posicion.cz > 0) && !receta.terrenos.includes(terreno.id)) return soloEnSusTerrenos(receta);
	if (receta.juntoAMuro && !juntoAUnMuro(tile)) return `${ mayuscula(loQueHaceLaReceta(receta, { articulo: true })) } needs a wall behind it.`;
	return undefined;
}

/**
 * Por qué no se puede techar el tile (TCH-3 de `specs/archivo/56-refugio-y-base.md`), o `undefined` si se puede: el piso tiene que techarse (`alTechar`),
 * no tener techo, tener de dónde sostenerlo (`tieneApoyo`) y a nadie en el medio. Los muebles y los items no molestan.
 */
function motivoParaTechar(tile: Tile): string | undefined {
	if (!tile.terreno?.alTechar) {
		return estaTechado(tile) && tile.terreno?.flags.has('PISO') ? YA_TECHADO : `You can't roof the ${ nombreDe(tile.terreno) }.`;
	}
	if (estaTechado(tile)) return YA_TECHADO;
	if (tile.actor) return `The ${ nombreDe(tile.actor) } is in the way.`;
	return tieneApoyo(tile) ? undefined : SIN_APOYO;
}

/** `You need to stand next to an unfinished forge.`: dónde se hace una receta con `sobre`. */
function soloSobre(receta: DatosReceta): string {
	return `You need to stand next to ${ conArticulo(nombreDe(Definiciones.obtener(receta.sobre))) }.`;
}

/** `It has to go on grass floor or forest floor.`: dónde va una receta con `terrenos`. */
function soloEnSusTerrenos(receta: DatosReceta): string {
	return receta.bajoTierra ? SOLO_EN_TIERRA : `It has to go on ${ receta.terrenos.map((id) => nombreDe(Definiciones.obtener(id))).join(' or ') }.`;
}

/**
 * Lo que queda en el tile al construir la receta: su resultado; si `techa`, el piso techado que le toca al de ahí; y un piso construido bajo un
 * techo queda techado (el de madera, sobre la tierra techada).
 */
function loQueQueda(tile: Tile, receta: DatosReceta): Entidad {
	const construido = Definiciones.obtener(receta.resultado.id);
	const { alTechar } = receta.techa ? tile.terreno : construido;
	const techado = receta.techa || tile.terreno?.flags.has('TECHADO');
	return techado && alTechar ? Definiciones.obtener(alTechar) : construido;
}

function mayuscula(texto: string): string {
	return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Los tiles de al lado donde el actor puede construir (CONS-2), en el orden de las direcciones; con la `receta`, los que le sirven a ella. */
export function lugaresParaConstruir(actor: Entidad, receta?: DatosReceta): Tile[] {
	if (!actor.posicion) return [];
	return Direcciones.TODAS.map((direccion) => Mapa.obtenerTile(actor.posicion, direccion))
		.filter((tile) => motivoParaConstruirEn(actor, tile, receta) === undefined);
}

function nombreDe(entidad: Entidad | null | undefined): string {
	return entidad?.nombreComp?.nombre ?? entidad?.id ?? 'ground';
}

/**
 * Por qué el actor no puede hacer la receta ahora (CRA-3, CONS-3), o `undefined` si puede: `Missing: ` y lo que falta
 * (`Missing: woodworking 1; 2 branches.`) y, si se construye, que haya lugar (en `origen`, si se eligió: el motivo
 * de ese tile). Antes que nada, que la conozca (CON-4 de `specs/archivo/22-aprender-recetas.md`).
 */
export function motivoParaNoCraftear(actor: Entidad, receta: DatosReceta, origen?: PosicionLocal): string | undefined {
	if (!actor.inventarioComp || !actor.posicion) return NO_PUEDE;
	if (!conoceReceta(actor, receta)) return NO_LA_CONOCE;
	const faltan = faltantes(actor, receta);
	if (faltan.length) return `${ FALTA }${ faltan.join('; ') }.`;
	if (!seConstruye(receta)) return undefined;
	if (origen) return motivoParaConstruirEn(actor, Mapa.obtenerTile(origen), receta);
	if (lugaresParaConstruir(actor, receta).length) return undefined;
	return porQueNoHayLugar(actor, receta);
}

/** Sin ningún lugar para la receta: qué le falta a alguno en que se podría construir otra cosa, o que no hay lugar. */
function porQueNoHayLugar(actor: Entidad, receta: DatosReceta): string {
	if (receta.techa) {
		const motivos = Direcciones.TODAS.map((direccion) => motivoParaTechar(Mapa.obtenerTile(actor.posicion, direccion)));
		return [SIN_APOYO, YA_TECHADO].find((motivo) => motivos.includes(motivo)) ?? 'There\'s nothing you can roof next to you.';
	}
	if (receta.sobre) return soloSobre(receta);
	const [otro] = lugaresParaConstruir(actor);
	return otro ? motivoParaConstruirEn(actor, otro, receta) : SIN_LUGAR;
}

/**
 * Cuánto tarda el actor en hacer la receta, en ms (CRA-4): el `tiempo` de los datos dividido por su ritmo de crafteo para ella, menos con
 * herramientas mejores que las que pide (CUAL-3 de `specs/archivo/60-materiales-y-equipo.md`) y más con una gastada (DUG-2 de
 * `specs/archivo/54-desgaste-y-reparacion.md`). Si usa varias, manda la que la hace más lenta. Un taller mejor la acelera (`ritmoDelTaller`).
 */
export function duracionDeCrafteo(actor: Entidad, receta: Requisitos): number {
	const herramientas = herramientasQueUsa(actor, receta);
	const conHerramientas = herramientas.length ? Math.max(...herramientas.map(({ tiempo }) => tiempo)) : 1;
	const ritmo = Stats.valor(vistaDelCrafteo(actor, receta), 'ritmoDeCrafteo') * ritmoDelTaller(actor, receta);
	return Math.round(receta.tiempo * MS_POR_SEGUNDO * conHerramientas * 100 / ritmo);
}

/** Los puntos de práctica que da terminarla (CRA-7): uno cada `SEGUNDOS_POR_PUNTO_DE_PRACTICA` del tiempo de los datos, con decimales. */
export function puntosDePractica(receta: Requisitos): number {
	return receta.tiempo / SEGUNDOS_POR_PUNTO_DE_PRACTICA;
}

/** El verbo de la receta en inglés: el de los datos o, por defecto, `make` (`build` para lo que se construye). */
export function verboDeLaReceta(receta: DatosReceta): string {
	return receta.verbo ?? (seConstruye(receta) ? 'build' : 'make');
}

/** Los nombres de lo que da la receta: el suyo, si tiene uno propio (`roof`), o el de su resultado. */
function nombreDelResultado(receta: DatosReceta): { nombre: string, plural?: string, incontable?: true } {
	return receta.nombre ? { nombre: receta.nombre } : Definiciones.obtener(receta.resultado.id).nombreComp;
}

/** `stone axe`, `5 arrows`: lo que da la receta, sin artículo. */
export function nombreDeLaReceta(receta: DatosReceta): string {
	const { cantidad = 1 } = receta.resultado;
	const { nombre, plural } = nombreDelResultado(receta);
	return cantidad === 1 ? nombre : `${ cantidad } ${ plural ?? nombre }`;
}

/**
 * `arrows`, `short bow`: lo que da la receta sin la cantidad, en plural si da más de uno; con `articulo`, `a short bow`
 * (para decir qué se aprende: spec `specs/archivo/22-aprender-recetas.md`, API-3, API-4).
 */
export function loQueHaceLaReceta(receta: DatosReceta, { articulo = false } = {}): string {
	const { cantidad = 1 } = receta.resultado;
	const { nombre, plural, incontable } = nombreDelResultado(receta);
	if (cantidad > 1) return plural ?? nombre;
	return articulo ? unidadDe({ nombre, incontable }) : nombre;
}

/** `a stone axe`, `5 arrows`: lo que da la receta, con el artículo o la cantidad. */
export function cantidadDeLaReceta(receta: DatosReceta): string {
	return (receta.resultado.cantidad ?? 1) > 1 ? nombreDeLaReceta(receta) : loQueHaceLaReceta(receta, { articulo: true });
}

/** `make a stone axe`, `build a campfire`, `cook a piece of roasted meat`: la acción de la receta. */
export function accionDeLaReceta(receta: DatosReceta): string {
	return `${ verboDeLaReceta(receta) } ${ cantidadDeLaReceta(receta) }`;
}

/** `Making a stone axe`: la acción en gerundio, con mayúscula (para el panel de la actividad). */
export function gerundioDeLaReceta(receta: DatosReceta): string {
	const verbo = verboDeLaReceta(receta);
	const gerundio = /[^e]e$/.test(verbo) ? `${ verbo.slice(0, -1) }ing` : `${ verbo }ing`;
	return `${ gerundio.charAt(0).toUpperCase() }${ gerundio.slice(1) } ${ cantidadDeLaReceta(receta) }`;
}

/**
 * Termina la receta (CRA-7): gasta los componentes del plan (primero los del inventario, después los del suelo, en el
 * orden de `itemsCercanos`), da el resultado (un item, al inventario lo que entra y el resto al suelo del actor; una
 * feature o un terreno, en el tile de `origen`: CONS-4 de `specs/archivo/23-construccion-y-muebles.md`), emite `craftear` y practica la
 * skill. No mira los motivos: eso lo hace la actividad.
 */
export function completarCrafteo(actor: Entidad, receta: DatosReceta, origen?: PosicionLocal): Obtenido {
	gastarHerramientas(actor, receta);
	gastarComponentes(actor, receta);
	let obtenido: Obtenido = { obtenidos: [], enElSuelo: [] };
	let tile: Tile | undefined;
	if (seConstruye(receta)) {
		tile = Mapa.obtenerTile(origen);
		const construido = loQueQueda(tile, receta);
		if (construido.tipo === Tipo.TERRENO) {
			tile.terreno = construido;
		} else {
			tile.feature = construido;
		}
		// Un muro tapa lo de atrás; una feature cambia lo que se recuerda del tile.
		refrescarVisionDelJugador(tile, actor.flags.has('JUGADOR') ? actor : undefined);
	} else {
		// Con lo que devuelve: el frasco vacío del agua que usó (HRV-3 de `specs/archivo/55-agricultura-y-conservacion.md`).
		const items = [receta.resultado, ...(receta.devuelve ?? [])];
		obtenido = entregar(actor, items.map((item) => EntidadFactory.crearItem(item.id as IdEntidad, item.cantidad)));
	}
	Eventos.emitir('craftear', { actor, receta, ...obtenido, ...(tile ? { tile } : {}) });
	if (receta.skill) Skills.practicar(actor, receta.skill, puntosDePractica(receta));
	return obtenido;
}

/** Gasta los componentes que elige el plan. No mira si alcanzan. */
export function gastarComponentes(actor: Entidad, receta: Requisitos): void {
	const cercanos = itemsCercanos(actor);
	planDeReceta(actor, receta).forEach(({ elegida }) => consumir(actor, cercanos, elegida.id, elegida.cantidad));
}

/** Gasta `cantidad` unidades de la definición de los items cercanos, en su orden. */
function consumir(actor: Entidad, cercanos: ItemCercano[], id: string, cantidad: number): void {
	let falta = cantidad;
	for (const { item, tile } of cercanos) {
		if (falta === 0) return;
		if (item.id !== id || item.cantidad === 0) continue;
		const usa = Math.min(item.cantidad, falta);
		if (tile) {
			tile.quitarItem(item, usa);
		} else {
			quitarDelInventario(actor, item, usa);
		}
		falta -= usa;
	}
}

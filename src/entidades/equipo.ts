import { actualizarPortador } from './efectos/luzDeEfectos';
import type Entidad from './Entidad';
import type Item from './Item';
import { RANURAS, Ranura } from './ranuras';
import { Modificador, Stats } from './stats/stats';

/**
 * El equipo (spec `specs/archivo/10-equipo.md`): lo que un actor con inventario lleva puesto, por ranura. Un arma (`armaComp`) va
 * en la mano principal, y una a dos manos ocupa también la secundaria; una armadura (`armaduraComp`), en su ranura.
 * Lo equipado sale de `inventarioComp.items` y pasa a `inventarioComp.equipo`, y da sus modificadores (la `armadura`
 * de una armadura es un `+N` a `armadura`) con la fuente `equipo:<idInstancia>`. Estas funciones cambian el estado sin
 * costo ni eventos: las acciones (`Acciones.equipar`, `Acciones.desequipar`) las usan, y `crearEntidad`, para el
 * equipo inicial.
 */

export { RANURAS };
export type { Ranura };

/**
 * Cuántos turnos cuesta poner o quitar algo de cada ranura (multiplica el costo de la acción, ver
 * `AIComp.multiplicadorDeCosto`): una armadura de torso tarda más que un arma.
 */
export const COSTO_DE_RANURA: Readonly<Record<Ranura, number>> = Object.freeze({
	manoPrincipal: 1,
	manoSecundaria: 1,
	cabeza: 2,
	torso: 5,
	piernas: 4,
	pies: 3,
	espalda: 2,
	cuello: 1,
	anillo: 1,
});

/** Lo que hace falta de un item para saber dónde va: sirve con un `Item` o con una definición. */
type Equipable = Pick<Entidad, 'armaComp' | 'armaduraComp' | 'luzComp'>;

/**
 * La ranura en que va el item, o `null` si no se equipa. Un arma a dos manos va en la mano principal, y una luz (la
 * antorcha), en la secundaria (LUZD-1 de `specs/archivo/16-luz-y-fuego.md`).
 */
export function ranuraDe(item: Equipable): Ranura | null {
	if (item.armaComp) return 'manoPrincipal';
	if (item.luzComp) return 'manoSecundaria';
	return item.armaduraComp?.ranura ?? null;
}

/** Todas las ranuras que ocupa: un arma a dos manos, las dos manos. */
export function ranurasQueOcupa(item: Equipable): Ranura[] {
	if (item.armaComp?.dosManos) return ['manoPrincipal', 'manoSecundaria'];
	const ranura = ranuraDe(item);
	return ranura ? [ranura] : [];
}

/** El item guardado en esa ranura (un arma a dos manos está solo en la mano principal). */
export function itemEn(actor: Entidad, ranura: Ranura): Item | undefined {
	return actor.inventarioComp?.equipo?.[ranura];
}

/** Lo que ocupa la ranura: el item que está en ella o, en la mano secundaria, un arma a dos manos. */
export function ocupanteDe(actor: Entidad, ranura: Ranura): Item | undefined {
	return RANURAS.map((otra) => itemEn(actor, otra)).find((item) => item && ranurasQueOcupa(item).includes(ranura));
}

/** Lo que tiene puesto, en el orden de las ranuras. */
export function itemsEquipados(actor: Entidad): Item[] {
	return RANURAS.map((ranura) => itemEn(actor, ranura)).filter((item) => item);
}

/** Los items que lleva (sin los puestos) que van en esa ranura. */
export function itemsParaLaRanura(actor: Entidad, ranura: Ranura): Item[] {
	return (actor.inventarioComp?.items ?? []).filter((item) => ranuraDe(item) === ranura);
}

/** Lo que habría que quitarse para ponerse el item: lo que ocupa cualquiera de sus ranuras, sin repetir. */
export function loQueQuitaria(actor: Entidad, item: Item): Item[] {
	const ocupantes = ranurasQueOcupa(item).map((ranura) => ocupanteDe(actor, ranura)).filter((otro) => otro && otro !== item);
	return [...new Set(ocupantes)];
}

/** La fuente de los modificadores del item mientras está puesto. */
export function fuenteDelEquipo(item: Item): string {
	return `equipo:${ item.idInstancia }`;
}

/** Los modificadores que da el item puesto: la armadura de una armadura y los `modificadores` de sus datos. */
export function modificadoresDe(item: Item): Modificador[] {
	const fuente = fuenteDelEquipo(item);
	const nombre = item.nombreComp.nombre;
	const datos = item.armaComp ?? item.armaduraComp;
	const modificadores: Modificador[] = (datos?.modificadores ?? []).map((modificador) => ({ ...modificador, fuente, nombre }));
	const armadura = item.armaduraComp?.armadura ?? 0;
	const abrigo = item.armaduraComp?.abrigo ?? 0;
	if (abrigo !== 0) {
		modificadores.unshift({ fuente, nombre, stat: 'abrigo', tipo: 'suma', valor: abrigo });
	}
	if (armadura > 0) {
		modificadores.unshift({ fuente, nombre, stat: 'armadura', tipo: 'suma', valor: armadura });
	}
	return modificadores;
}

/**
 * Una copia de lectura del actor como quedaría con el item puesto (y sin lo que se quitaría), para comparar sus stats y
 * su ataque antes de equiparlo. No cambia al actor: tiene sus propios modificadores y su propio equipo, y el resto lo
 * lee del actor.
 */
export function simularEquipo(actor: Entidad, item: Item): Entidad {
	const ranura = ranuraDe(item);
	const quitados = loQueQuitaria(actor, item);
	const fuentes = new Set(quitados.map(fuenteDelEquipo));
	const equipo = Object.fromEntries(Object.entries(actor.inventarioComp?.equipo ?? {}).filter(([, otro]) => !quitados.includes(otro)));
	const simulado: Entidad = Object.create(actor);
	simulado.modificadores = [...(actor.modificadores ?? []).filter((modificador) => !fuentes.has(modificador.fuente)), ...modificadoresDe(item)];
	simulado.inventarioComp = { ...actor.inventarioComp, equipo: ranura ? { ...equipo, [ranura]: item } : equipo };
	return simulado;
}

/** Cuánto cuesta ponerse el item quitándose `quitados`: el costo de su ranura más el de la de cada uno. */
export function costoDeEquipar(item: Item, quitados: Item[]): number {
	return [item, ...quitados].reduce((total, otro) => total + COSTO_DE_RANURA[ranuraDe(otro)], 0);
}

/**
 * Le pone el item al actor, que ya no tiene que estar en sus items: lo que ocupaba sus ranuras vuelve al final del
 * inventario (y pierde sus modificadores) y el item agrega los suyos. Devuelve lo que le quitó. Lanza un error si el
 * item no se equipa o el actor no tiene inventario.
 */
export function ponerEquipo(actor: Entidad, item: Item): Item[] {
	const ranura = ranuraDe(item);
	const inventario = actor.inventarioComp;
	if (!ranura || !inventario) {
		throw new Error(`${ actor.id } no se puede equipar ${ item.idDefinicion } ${ item.idInstancia }`);
	}
	const quitados = loQueQuitaria(actor, item);
	quitados.forEach((otro) => sacarEquipo(actor, ranuraDe(otro)));
	inventario.equipo = { ...inventario.equipo, [ranura]: item };
	modificadoresDe(item).forEach((modificador) => Stats.agregarModificador(actor, modificador));
	// Lo que concede puede dar luz (MAGI-2 de `specs/archivo/38-contenido-magico.md`).
	actualizarPortador(actor);
	return quitados;
}

/**
 * Le quita al actor el item de esa ranura, con sus modificadores, y lo pone al final del inventario. Una luz encendida se
 * apaga: solo da luz puesta (ANT-3 de `specs/archivo/16-luz-y-fuego.md`). Devuelve el item o `null`.
 */
export function sacarEquipo(actor: Entidad, ranura: Ranura): Item | null {
	const item = itemEn(actor, ranura);
	if (!item) return null;
	delete actor.inventarioComp.equipo[ranura];
	Stats.quitarModificadores(actor, fuenteDelEquipo(item));
	actor.inventarioComp.items.push(item);
	if (item.encendida) item.encendida = false;
	// Una luz encendida o lo que concedía (MAGI-2) daban luz.
	actualizarPortador(actor);
	return item;
}

/** Un margen para los errores de redondeo de sumar decimales. */
const MARGEN_DE_PESO = 1e-9;

/**
 * Por qué no se puede quitar lo de la ranura (MOC-2 de `specs/archivo/24-contenedores.md`), o `undefined`: sin una mochila, el
 * actor cargaría más de lo que puede (`You'd be carrying too much without the leather backpack: 41/30 kg.`).
 */
export function motivoParaNoQuitar(actor: Entidad, ranura: Ranura): string | undefined {
	const item = itemEn(actor, ranura);
	if (!item) return undefined;
	const simulado: Entidad = Object.create(actor);
	simulado.modificadores = (actor.modificadores ?? []).filter((modificador) => modificador.fuente !== fuenteDelEquipo(item));
	return motivoPorLaCarga(actor, simulado, [item]);
}

/**
 * Por qué no se puede poner el item (MOC-2), o `undefined`: quitaría una mochila y el actor cargaría más de lo que puede
 * con el item puesto.
 */
export function motivoParaNoEquipar(actor: Entidad, item: Item): string | undefined {
	const quitados = loQueQuitaria(actor, item);
	return quitados.length ? motivoPorLaCarga(actor, simularEquipo(actor, item), quitados) : undefined;
}

/** Si el peso máximo baja y lo que carga el actor ya no entra, el motivo, que nombra lo que se quita. */
function motivoPorLaCarga(actor: Entidad, despues: Entidad, quitados: Item[]): string | undefined {
	const antes = Stats.valor(actor, 'pesoMaximo');
	const maximo = Stats.valor(despues, 'pesoMaximo');
	const carga = [...(actor.inventarioComp?.items ?? []), ...itemsEquipados(actor)].reduce((total, otro) => total + otro.peso, 0);
	if (maximo >= antes || carga <= maximo + MARGEN_DE_PESO) return undefined;
	const sin = quitados.map((quitado) => quitado.nombreComp.nombre).join(' and ');
	return `You'd be carrying too much without the ${ sin }: ${ Math.round(carga * 10) / 10 }/${ maximo } kg.`;
}

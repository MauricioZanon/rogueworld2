import type { DatosReparacion } from '../datos/esquemas/definiciones';
import { Eventos } from '../utils/eventos/Eventos';
import { Requisitos, faltantes, gastarComponentes, gastarHerramientas, puntosDePractica, textoDeLaSkill, tieneElNivel } from './crafteo/crafteo';
import { RegistroDeRecetas } from './crafteo/RegistroDeRecetas';
import { dejarEntero } from './desgaste';
import { fraccionDeDurabilidad } from './durabilidad';
import type Entidad from './Entidad';
import { itemsEquipados } from './equipo';
import type Item from './Item';
import { Skills } from './skills/Skills';

/**
 * Reparar (spec `specs/archivo/54-desgaste-y-reparacion.md`, punto 4): deja el item entero con la skill con que se fabrica, sin tener que conocer la
 * receta. El tiempo lo pasa la actividad `reparar` (`actividades/reparar.ts`).
 */

/** Qué parte de los componentes de la receta pide reparar un item roto. */
export const FRACCION_DE_REPARACION = 0.5;
/** Qué parte del tiempo de la receta lleva reparar un item roto. */
export const FRACCION_DE_TIEMPO_DE_REPARACION = 0.5;
/** Un margen para los errores de redondeo antes de ir hacia arriba. */
const MARGEN = 1e-9;

const NO_HACE_FALTA = 'It doesn\'t need repairs.';
const NO_LO_LLEVA = 'You aren\'t carrying it.';
const NO_PUEDE = 'You can\'t repair things.';

/** Con qué se hace el item: la primera receta que lo da o la `reparacion` de sus datos. */
function comoSeHace(item: Item): DatosReparacion | undefined {
	return RegistroDeRecetas.todas().find(({ resultado }) => resultado.id === item.id) ?? item.reparacion;
}

/**
 * Lo que pide repararlo (RPR-1): los componentes y el tiempo de hacerlo, por la fracción que le falta y por la de reparar, hacia arriba; las
 * herramientas, los muebles y la skill, como están. `null` si está entero o no se gasta.
 */
export function requisitosDeReparacion(item: Item): Requisitos | null {
	const falta = 1 - fraccionDeDurabilidad(item);
	const datos = falta > 0 ? comoSeHace(item) : undefined;
	if (!datos) return null;
	const { componentes, herramientas, cerca, skill, nivel, tiempo } = datos;
	const parte = (total: number, fraccion: number): number => Math.max(1, Math.ceil((total * falta * fraccion) - MARGEN));
	return {
		componentes: componentes.map((alternativas) => alternativas.map(({ id, cantidad = 1 }) => ({ id, cantidad: parte(cantidad, FRACCION_DE_REPARACION) }))),
		tiempo: parte(tiempo, FRACCION_DE_TIEMPO_DE_REPARACION),
		...(herramientas ? { herramientas } : {}),
		...(cerca ? { cerca } : {}),
		...(skill ? { skill } : {}),
		...(nivel ? { nivel } : {}),
	};
}

/** El item que lleva el actor, en el inventario o puesto, con ese id de instancia. */
export function itemQueLleva(actor: Entidad, idInstancia: number | undefined): Item | undefined {
	return [...(actor.inventarioComp?.items ?? []), ...itemsEquipados(actor)].find((item) => item.idInstancia === idInstancia);
}

/** Lo que lleva el actor, puesto o en el inventario, que no está entero: primero lo puesto. */
export function itemsParaReparar(actor: Entidad): Item[] {
	return [...itemsEquipados(actor), ...(actor.inventarioComp?.items ?? [])].filter((item) => requisitosDeReparacion(item) !== null);
}

/**
 * Por qué no lo puede reparar (RPR-2), o `undefined` si puede: tiene que llevarlo, no puede estar entero, hace falta la skill (no conocer la
 * receta) y lo mismo que para craftear (`Missing: 2 iron ingots.`).
 */
export function motivoParaNoReparar(actor: Entidad, item: Item): string | undefined {
	if (!actor.inventarioComp || !actor.posicion) return NO_PUEDE;
	if (itemQueLleva(actor, item.idInstancia) !== item) return NO_LO_LLEVA;
	const requisitos = requisitosDeReparacion(item);
	if (!requisitos) return NO_HACE_FALTA;
	if (!tieneElNivel(actor, requisitos)) return `You need ${ textoDeLaSkill(requisitos) } to repair the ${ item.nombreComp.nombre }.`;
	const faltan = faltantes(actor, requisitos);
	return faltan.length ? `Missing: ${ faltan.join('; ') }.` : undefined;
}

/**
 * Termina la reparación (RPR-3): gasta los componentes y las herramientas como el crafteo, lo deja entero, emite `reparado` y practica la skill.
 * La práctica es la del tiempo que pide: la mitad de la de la receta si estaba roto, y menos si le faltaba menos (así, reparar algo casi
 * entero no enseña más que fabricarlo). No mira los motivos: eso lo hace la actividad.
 */
export function completarReparacion(actor: Entidad, item: Item): void {
	const requisitos = requisitosDeReparacion(item);
	// Antes de dejarlo entero: un martillo gastado se puede arreglar con él mismo.
	gastarHerramientas(actor, requisitos);
	gastarComponentes(actor, requisitos);
	dejarEntero(item, actor);
	Eventos.emitir('reparado', { actor, item });
	if (requisitos.skill) Skills.practicar(actor, requisitos.skill, puntosDePractica(requisitos));
}

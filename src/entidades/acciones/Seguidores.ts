import { distanciaEntre } from '../../mapa/Posicion';
import { Eventos } from '../../utils/eventos/Eventos';
import { esMoneda, pagar } from '../comercio';
import type Entidad from '../Entidad';
import { itemsEquipados, ranuraDe, sacarEquipo } from '../equipo';
import { agregarAlInventario, puedeCargar, quitarDelInventario } from '../inventario';
import type Item from '../Item';
import { nombreDe } from '../monturas';
import { comidaParaElSabueso, esUnLiberado, motivoParaNoAlimentar, motivoParaNoContratar, motivoParaNoLiberar } from '../reclutar';
import { desvincular, jefeDe, motivoParaNoUnirse, vincular } from '../seguidores';
import { mandarALaAldea } from '../volverALaAldea';

/**
 * Las acciones sobre los seguidores (spec `specs/archivo/66-seguidores.md`). Cada una es un turno; si no se puede, devuelve `false` sin hacer nada. Las
 * órdenes no son acciones: `ordenar` (`seguidores.ts`) no gasta el turno.
 */

/** El actor empieza a seguir al jefe (SEG-5). */
export function unirse(actor: Entidad, jefe: Entidad): boolean {
	if (motivoParaNoUnirse(actor, jefe)) return false;
	vincular(actor, jefe);
	return true;
}

/** Por qué el jefe no puede despedirlo (SEG-5), o `undefined`: no lo sigue o no está al lado. */
export function motivoParaNoDespedir(jefe: Entidad, actor: Entidad): string | undefined {
	if (jefeDe(actor) !== jefe) return `The ${ nombreDe(actor) } doesn't follow you.`;
	if (!actor.posicion || !jefe.posicion || distanciaEntre(jefe.posicion, actor.posicion) > 1) return `You have to be next to the ${ nombreDe(actor) }.`;
	return undefined;
}

/** El jefe lo despide (SEG-5). */
export function despedir(jefe: Entidad, actor: Entidad): boolean {
	if (motivoParaNoDespedir(jefe, actor)) return false;
	desvincular(actor, 'despedido');
	return true;
}

/** Lo contrata (SEC-3): le paga el `precio` y lo sigue. */
export function contratar(actor: Entidad, otro: Entidad): boolean {
	if (motivoParaNoContratar(actor, otro) || motivoParaNoUnirse(otro, actor)) return false;
	pagar(actor, otro, otro.contrato.precio);
	vincular(otro, actor);
	return true;
}

/** Le da carne al sabueso, que se come una y se queda con él (SEC-4). */
export function alimentar(actor: Entidad, otro: Entidad): boolean {
	if (motivoParaNoAlimentar(actor, otro) || motivoParaNoUnirse(otro, actor)) return false;
	quitarDelInventario(actor, comidaParaElSabueso(actor), 1);
	vincular(otro, actor);
	return true;
}

/** Suelta al cautivo (SEC-5): lo hace la actividad `liberar` al terminar. Avisa con `liberado`. */
export function liberar(actor: Entidad, otro: Entidad): boolean {
	if (motivoParaNoLiberar(actor, otro)) return false;
	delete otro.atado;
	Eventos.emitir('liberado', { actor, cautivo: otro });
	return true;
}

/** Le dice al liberado que vuelva a su casa (SEC-5): va a la aldea más cercana, que se lo agradece al llegar. */
export function mandarACasa(actor: Entidad, otro: Entidad): boolean {
	if (!esUnLiberado(otro) || !actor.posicion || distanciaEntre(actor.posicion, otro.posicion) > 1) return false;
	mandarALaAldea(otro, { premio: true });
	return !!otro.vuelve;
}

/** Por qué no se le puede pedir ese item a un seguidor (SEL-5), o `undefined`: lo que tenía al llegar y lo que cobró no lo da. */
export function motivoParaNoPedirle(jefe: Entidad, actor: Entidad, item: Item): string | undefined {
	const motivo = motivoParaNoPasarse(jefe, actor);
	if (motivo) return motivo;
	return esMoneda(item) || actor.seguidor.suyos.includes(item.idInstancia) ? 'That\'s theirs.' : undefined;
}

/** Por qué no se pueden pasar cosas (SEL-5), o `undefined`: no lo sigue o no está al lado. */
export function motivoParaNoPasarse(jefe: Entidad, actor: Entidad): string | undefined {
	return actor.inventarioComp ? motivoParaNoDespedir(jefe, actor) : `The ${ nombreDe(actor) } can't carry anything.`;
}

/** Todo lo que lleva el seguidor: lo del inventario y lo puesto. */
export function loQueLleva(actor: Entidad): Item[] {
	return [...(actor.inventarioComp?.items ?? []), ...itemsEquipados(actor)];
}

/** El jefe le da esa cantidad del item (SEL-5), si puede cargarlo. */
export function darle(jefe: Entidad, actor: Entidad, item: Item, cantidad = item.cantidad): boolean {
	if (motivoParaNoPasarse(jefe, actor) || !jefe.inventarioComp?.items.includes(item) || !item.esCantidadValida(cantidad)) return false;
	if (!puedeCargar(actor, item, cantidad)) return false;
	const pila = agregarAlInventario(actor, quitarDelInventario(jefe, item, cantidad));
	// Si se juntó con una pila suya, desde ahora es de los dos: se le puede pedir.
	actor.seguidor.suyos = actor.seguidor.suyos.filter((id) => id !== pila.idInstancia);
	Eventos.emitir('pasarle', { de: jefe, a: actor, item: pila, cantidad });
	return true;
}

/** El jefe le pide esa cantidad del item (SEL-5), también uno que tiene puesto. */
export function pedirle(jefe: Entidad, actor: Entidad, item: Item, cantidad = item.cantidad): boolean {
	if (motivoParaNoPedirle(jefe, actor, item) || !loQueLleva(actor).includes(item) || !item.esCantidadValida(cantidad)) return false;
	if (!puedeCargar(jefe, item, cantidad)) return false;
	if (itemsEquipados(actor).includes(item)) sacarEquipo(actor, ranuraDe(item));
	const pila = agregarAlInventario(jefe, quitarDelInventario(actor, item, cantidad));
	Eventos.emitir('pasarle', { de: actor, a: jefe, item: pila, cantidad });
	return true;
}

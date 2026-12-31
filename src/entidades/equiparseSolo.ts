import { dañoEsperado } from './combate';
import { estaRoto } from './durabilidad';
import type Entidad from './Entidad';
import { itemEn, loQueQuitaria, motivoParaNoEquipar, ranuraDe, simularEquipo } from './equipo';
import type Item from './Item';
import { claseDe } from './registroDeSeguidores';

/**
 * Lo que un seguidor se pone solo (SEL-6 de `specs/archivo/66-seguidores.md`): un arma con la que pega más que con la que tiene, o una armadura o un
 * escudo que protege más que lo que se quitaría. Un animal no usa equipo.
 */

/** Cuánto más tiene que pegar el arma nueva: por menos, no vale un turno. */
const MEJORA_MINIMA = 1.05;

/** El primer item de los que lleva que le conviene ponerse, o `null`. */
export function equipoMejor(actor: Entidad): Item | null {
	if (claseDe(actor) === 'animal') return null;
	return (actor.inventarioComp?.items ?? []).find((item) => leConviene(actor, item)) ?? null;
}

function leConviene(actor: Entidad, item: Item): boolean {
	const ranura = ranuraDe(item);
	if (!ranura || estaRoto(item) || motivoParaNoEquipar(actor, item)) return false;
	if (item.armaComp) {
		// Un arma de disparo necesita munición y otra manera de pelear: conserva la que trajo.
		if (item.armaComp.disparo || itemEn(actor, 'manoPrincipal')?.armaComp?.disparo) return false;
		const simulado = simularEquipo(actor, item);
		return protege(loQueQuitaria(actor, item).filter((otro) => !otro.armaComp)) === 0
			&& dañoEsperado(simulado, actor) > dañoEsperado(actor, actor) * MEJORA_MINIMA;
	}
	if (!item.armaduraComp) return false;
	const quitaria = loQueQuitaria(actor, item);
	// Un escudo no reemplaza a un arma a dos manos.
	return !quitaria.some((otro) => otro.armaComp) && protege([item]) > protege(quitaria);
}

/** Lo que protegen esas piezas, enteras o no. */
function protege(items: readonly Item[]): number {
	return items.filter((item) => !estaRoto(item)).reduce((total, { armaduraComp }) => {
		const esquiva = (armaduraComp?.modificadores ?? []).filter(({ stat, tipo }) => stat === 'esquiva' && tipo === 'suma').reduce((suma, { valor }) => suma + valor, 0);
		return total + (armaduraComp?.armadura ?? 0) + esquiva;
	}, 0);
}

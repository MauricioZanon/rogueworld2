import type Item from './Item';

/**
 * Cuánto le queda a un item que se gasta y qué le hace (spec `specs/archivo/54-desgaste-y-reparacion.md`): sus datos dicen cuántos usos aguanta
 * entero (`durabilidad`) y cada instancia guarda los que le quedan. Solo lee; lo que lo cambia está en `desgaste.ts`. Sin dependencias: lo
 * usan `Item`, el equipo, los stats y el combate.
 */

/** En qué estado está, según la fracción que le queda (DUG-1). */
export type EstadoDeDesgaste = 'entero' | 'gastado' | 'muyGastado' | 'roto';

/** Hasta qué fracción (incluida) de su durabilidad está así. */
export const UMBRALES_DE_DESGASTE = Object.freeze({ gastado: 0.5, muyGastado: 0.25 });

/** Qué parte del daño pierde un arma. Una rota no ataca (`ataqueDe`): lo que pierde es el arma entera. */
export const PERDIDA_DE_DAÑO: Readonly<Record<EstadoDeDesgaste, number>> = Object.freeze({ entero: 0, gastado: 0.2, muyGastado: 0.4, roto: 0 });

/** Por cuánto multiplica una herramienta el tiempo de lo que se hace con ella. Una rota no sirve (`nivelComoHerramienta`). */
export const LENTITUD_POR_DESGASTE: Readonly<Record<EstadoDeDesgaste, number>> = Object.freeze({ entero: 1, gastado: 1.25, muyGastado: 1.5, roto: 1 });

/** Qué parte de su valor se paga por él (BEC-1 de `specs/archivo/65-balance-de-supervivencia.md`). Roto vale lo que se le puede sacar. */
export const VALOR_POR_DESGASTE: Readonly<Record<EstadoDeDesgaste, number>> = Object.freeze({ entero: 1, gastado: 0.7, muyGastado: 0.4, roto: 0.1 });

/** Lo que hace falta de un item: también sirve una definición, que está siempre entera. */
type Gastable = Partial<Pick<Item, 'durabilidad' | 'durabilidadMaxima'>>;

/** Los usos que le quedan (DUR-4): sin el estado, los de la definición; `undefined` si no se gasta. */
export function durabilidadDe({ durabilidad, durabilidadMaxima }: Gastable): number | undefined {
	return durabilidadMaxima === undefined ? undefined : Math.min(durabilidad ?? durabilidadMaxima, durabilidadMaxima);
}

/** De 0 a 1; uno que no se gasta está siempre en 1. */
export function fraccionDeDurabilidad(item: Gastable): number {
	const queda = durabilidadDe(item);
	return queda === undefined ? 1 : queda / item.durabilidadMaxima;
}

export function estadoDeDesgaste(item: Gastable): EstadoDeDesgaste {
	const fraccion = fraccionDeDurabilidad(item);
	if (fraccion <= 0) return 'roto';
	if (fraccion <= UMBRALES_DE_DESGASTE.muyGastado) return 'muyGastado';
	return fraccion <= UMBRALES_DE_DESGASTE.gastado ? 'gastado' : 'entero';
}

/** Si está roto (DUG-3): no ataca, no protege, no sirve de herramienta y no se equipa hasta repararlo. */
export function estaRoto(item: Gastable | undefined | null): boolean {
	return !!item && estadoDeDesgaste(item) === 'roto';
}

/** Por cuánto se multiplica el daño de atacar con el item (DUG-2); sin arma, 1. */
export function factorDeDaño(item: Gastable | undefined): number {
	return item ? 1 - PERDIDA_DE_DAÑO[estadoDeDesgaste(item)] : 1;
}

/** Lo que resta la pieza a un golpe (DUG-2): 1 menos si está gastada, la mitad (hacia abajo) si está muy gastada y nada si está rota. */
export function armaduraDeLaPieza(item: Gastable & Pick<Item, 'armaduraComp'>): number {
	const armadura = item.armaduraComp?.armadura ?? 0;
	switch (estadoDeDesgaste(item)) {
		case 'entero':
			return armadura;
		case 'gastado':
			return Math.max(0, armadura - 1);
		case 'muyGastado':
			return Math.floor(armadura / 2);
		case 'roto':
			return 0;
	}
}

/** Lo que se le dice a quien ataca o dispara con el item roto: `Your short sword is broken.` */
export function textoDeRoto(item: Pick<Item, 'nombreComp'>): string {
	return `Your ${ item.nombreComp.nombre } is broken.`;
}

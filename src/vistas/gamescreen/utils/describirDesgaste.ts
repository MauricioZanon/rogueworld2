import {
	LENTITUD_POR_DESGASTE, PERDIDA_DE_DAÑO, armaduraDeLaPieza, durabilidadDe, estadoDeDesgaste
} from '../../../entidades/durabilidad';
import type Item from '../../../entidades/Item';

/**
 * Los usos que le quedan y lo que le cambia estar gastado (DUI-1 de `specs/archivo/54-desgaste-y-reparacion.md`): `Durability 300/300.`,
 * `Durability 120/300: worn, -20% damage.`, `Durability 0/60: broken, useless until repaired.` Nada si no se gasta.
 */
export function describirDurabilidad(item: Item): string | undefined {
	const queda = durabilidadDe(item);
	if (queda === undefined) return undefined;
	const usos = `Durability ${ queda }/${ item.durabilidadMaxima }`;
	const estado = estadoDeDesgaste(item);
	if (estado === 'entero') return `${ usos }.`;
	if (estado === 'roto') return `${ usos }: broken, useless until repaired.`;
	const cambios: string[] = [];
	if (item.armaComp) cambios.push(`-${ Math.round(PERDIDA_DE_DAÑO[estado] * 100) }% damage`);
	const armadura = item.armaduraComp?.armadura ?? 0;
	if (armadura > 0) cambios.push(`armor ${ armaduraDeLaPieza(item) } instead of ${ armadura }`);
	if (item.cualidades) cambios.push(`${ Math.round((LENTITUD_POR_DESGASTE[estado] - 1) * 100) }% slower as a tool`);
	return `${ usos }: ${ [item.nombreDelDesgaste, ...cambios].join(', ') }.`;
}

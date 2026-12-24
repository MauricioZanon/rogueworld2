import { monedasDe, motivoParaNoTratar, nombreDe } from './comercio';
import { Efectos } from './efectos/Efectos';
import type Entidad from './Entidad';

/**
 * Por qué el actor no puede alquilarle una cama al otro (LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`), o `undefined`: no tiene una posada, no se puede tratar con él, ya la
 * pagó o no le alcanzan las monedas.
 */
export function motivoParaNoAlquilar(actor: Entidad, posadero: Entidad): string | undefined {
	if (!posadero.posada) return `The ${ nombreDe(posadero) } doesn't rent beds.`;
	const motivo = motivoParaNoTratar(actor, posadero, 'rent you a bed');
	if (motivo) return motivo;
	const { precio, efecto } = posadero.posada;
	if (Efectos.tiene(actor, efecto)) return 'You already paid for a bed.';
	const monedas = monedasDe(actor);
	return precio > monedas ? `You need ${ precio } coins; you have ${ monedas }.` : undefined;
}

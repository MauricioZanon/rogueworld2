import { Eventos } from '../../utils/eventos/Eventos';
import { pagar } from '../comercio';
import { Efectos } from '../efectos/Efectos';
import type Entidad from '../Entidad';
import { motivoParaNoAlquilar } from '../posada';

/**
 * Le paga la noche al posadero (LPB-4 de `specs/archivo/62-locaciones-por-nivel.md`): desde ahora tiene el efecto de su `posada`, que es lo que piden las camas para dormir en ellas. Es
 * un turno; si no se puede (`motivoParaNoAlquilar`), devuelve `false` sin hacer nada. Emite `camaAlquilada`.
 */
export function alquilarCama(actor: Entidad, posadero: Entidad): boolean {
	if (motivoParaNoAlquilar(actor, posadero)) return false;
	const { precio, efecto } = posadero.posada;
	pagar(actor, posadero, precio);
	Efectos.aplicar(actor, efecto);
	Eventos.emitir('camaAlquilada', { actor, posadero, precio });
	return true;
}

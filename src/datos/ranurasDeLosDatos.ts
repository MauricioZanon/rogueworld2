import { Ranura } from '../entidades/ranuras';
import { DefinicionItem } from './esquemas/definiciones';

/**
 * Las ranuras que ocupa un item según sus datos (las mismas que `ranurasQueOcupa` en `entidades/equipo.ts`). La usan las
 * validaciones del equipo inicial de los actores y del equipo de los trasfondos.
 */
export function ranurasDeLosDatos(item: DefinicionItem): Ranura[] {
	if (item.armaComp) return item.armaComp.dosManos ? ['manoPrincipal', 'manoSecundaria'] : ['manoPrincipal'];
	if (item.luzComp) return ['manoSecundaria'];
	return item.armaduraComp ? [item.armaduraComp.ranura] : [];
}

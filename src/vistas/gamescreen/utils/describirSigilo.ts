import Entidad from '../../../entidades/Entidad';
import { andaSigiloso } from '../../../entidades/sigilo';
import Mapa from '../../../mapa/Mapa';
import { SigiloMostrado } from '../../../store/store';
import { estaIluminado } from '../../../utils/FOV/luz';
import { describirStat } from './describirStat';

/**
 * El sigilo del jugador para el sidebar (SIGI-2 de `specs/archivo/39-sigilo.md`): si anda sigiloso y si su tile está iluminado, que es de lo
 * que depende cuánto lo notan (`Stealth: Sneaking, in shadow`, `Stealth: Walking, lit`), con el stat explicado en el `title`.
 */
export function sigiloParaElSidebar(jugador: Entidad): SigiloMostrado {
	const modo = andaSigiloso(jugador) ? 'Sneaking' : 'Walking';
	const luz = estaIluminado(Mapa.obtenerTile(jugador.posicion)) ? 'lit' : 'in shadow';
	return { texto: `Stealth: ${ modo }, ${ luz }`, titulo: describirStat(jugador, 'sigilo') };
}

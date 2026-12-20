import { Efectos } from '../../../entidades/efectos/Efectos';
import type Entidad from '../../../entidades/Entidad';
import { EFECTO_AGITADO, EFECTO_EXHAUSTO, estaAgitado, estaExhausto, staminaDe } from '../../../entidades/stamina';
import { Stats } from '../../../entidades/stats/stats';
import type { StaminaMostrada } from '../../../store/store';
import { describirStat } from './describirStat';

/**
 * La stamina del jugador para el sidebar (STMI-1 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`): hacia abajo (tiene decimales), salvo que
 * un resto no se muestra como 0, que es estar exhausto; y, con poca, `Winded` o `Spent`, con lo que le hace.
 */
export function staminaParaElSidebar(jugador: Entidad): StaminaMostrada {
	const actual = staminaDe(jugador);
	const explicacion = `${ describirStat(jugador, 'staminaMaxima') }. Recovers ${ Stats.valor(jugador, 'recuperacionDeStamina') } per second while you aren't fighting or running.`;
	const datos = { actual: actual > 0 ? Math.max(1, Math.floor(actual)) : 0, max: Stats.valor(jugador, 'staminaMaxima'), explicacion };
	if (estaExhausto(jugador)) return { ...datos, estado: { texto: 'Spent', titulo: Efectos.obtener(EFECTO_EXHAUSTO).descripcion } };
	if (estaAgitado(jugador)) return { ...datos, estado: { texto: 'Winded', titulo: Efectos.obtener(EFECTO_AGITADO).descripcion } };
	return datos;
}

import { Eventos } from '../../utils/eventos/Eventos';
import { refrescarVisionDelJugador } from '../../utils/FOV/FOV';
import Definiciones from '../Definiciones';
import type Entidad from '../Entidad';
import { motivoParaNoAbrirSello, SELLOS, sellosDe } from '../sellos';

/**
 * El actor le pide al hechicero que abra los sellos de su torre (LPC-3 de `specs/archivo/62-locaciones-por-nivel.md`): cada uno queda en la puerta que tapaba. Es un turno; si
 * no se puede (`motivoParaNoAbrirSello`), devuelve `false` sin hacer nada. Emite `selloAbierto`.
 */
export function abrirSello(actor: Entidad, dueño: Entidad): boolean {
	if (motivoParaNoAbrirSello(actor, dueño)) return false;
	const sellos = sellosDe(dueño);
	sellos.forEach((tile) => {
		tile.terreno = Definiciones.obtener(SELLOS[tile.terreno.id]);
		refrescarVisionDelJugador(tile);
	});
	Eventos.emitir('selloAbierto', { actor, dueño, sellos });
	return true;
}

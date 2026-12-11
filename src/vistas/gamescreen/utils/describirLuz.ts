import Entidad from '../../../entidades/Entidad';
import { luzEncendida, radioDeLuz } from '../../../entidades/luces';
import { Stats } from '../../../entidades/stats/stats';
import Mapa from '../../../mapa/Mapa';
import { obtenerGlobal } from '../../../mapa/Posicion';
import { LuzMostrada } from '../../../store/store';
import { estaIluminado, hayLuzNatural } from '../../../utils/FOV/luz';
import { tiempoRestante } from './describirEfecto';

/**
 * Con qué ve el jugador (LUZI-6 de `specs/archivo/luz-y-fuego.md`): la luz que lleva encendida (`Light: torch (52 min)`), la
 * del día (`Light: daylight`), la de otra fuente que lo alcanza (`Light: lit`) o ninguna (`Light: dark`).
 */
export function luzParaElSidebar(jugador: Entidad): LuzMostrada {
	const encendida = luzEncendida(jugador);
	if (encendida) {
		return {
			texto: `Light: ${ encendida.nombreComp.nombre } (${ tiempoRestante(encendida.restante) })`,
			titulo: `Your ${ encendida.nombreComp.nombre } lights ${ radioDeLuz(jugador) } tiles around you.`,
		};
	}
	if (jugador.posicion && hayLuzNatural(obtenerGlobal(jugador.posicion).z)) {
		return { texto: 'Light: daylight', titulo: 'The sun lights everything you can see.' };
	}
	if (jugador.posicion && estaIluminado(Mapa.obtenerTile(jugador.posicion))) {
		return { texto: 'Light: lit', titulo: 'A light nearby lets you see around you.' };
	}
	const tiles = Stats.valor(jugador, 'visionEnLaOscuridad');
	return {
		texto: 'Light: dark',
		titulo: `Without light you only see ${ tiles } ${ tiles === 1 ? 'tile' : 'tiles' } around you.`,
	};
}

import { duerme } from '../../../entidades/actividades/durmiendo';
import Entidad from '../../../entidades/Entidad';
import { NivelDeSospecha, nivelDeSospecha } from '../../../entidades/sigilo';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { queSeVe } from './queSeVe';

/** La marca de un NPC que vigila al jugador: en qué celda va y qué símbolo. */
export type MarcaDeSospecha = { posicion: PosicionLocal; simbolo: '?' | '!' };

/** Dos símbolos distintos, no solo dos colores. El que no notó nada no lleva marca. */
const SIMBOLOS: Record<NivelDeSospecha, MarcaDeSospecha['simbolo'] | null> = {
	desprevenido: null,
	notando: '?',
	sospecha: '!',
};

/**
 * Las marcas que el mapa dibuja en la esquina de la celda de cada NPC que el jugador ve, que lo vigila y que todavía no lo
 * descubrió (SIGI-3 de `specs/archivo/39-sigilo.md`): `?` si lo está notando, `!` si sospecha o investiga. Dormido, ninguna.
 */
export function marcasDeSospecha(jugador: Entidad, verTodo = false): MarcaDeSospecha[] {
	if (!jugador?.posicion || !jugador.visionComp || duerme(jugador)) return [];
	return EventManager.obtenerCola().flatMap((npc) => {
		const nivel = npc.posicion ? nivelDeSospecha(npc, jugador) : null;
		const simbolo = nivel && SIMBOLOS[nivel];
		if (!simbolo) return [];
		const tile = Mapa.obtenerTile(npc.posicion);
		if (queSeVe(tile, jugador.visionComp, false, verTodo).tipo !== 'visible') return [];
		return [{ posicion: { ...npc.posicion }, simbolo }];
	});
}

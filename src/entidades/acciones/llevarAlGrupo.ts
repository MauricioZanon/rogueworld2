import Mapa from '../../mapa/Mapa';
import { PosicionLocal, distanciaEntre } from '../../mapa/Posicion';
import { actualizarVision } from '../../utils/FOV/FOV';
import { peleaConAlguien } from '../AI-states/grupo';
import type Entidad from '../Entidad';
import { lugarLibreAlLado } from '../monturas';
import { quedarseEsperando, seguidoresDe } from '../seguidores';

/** A cuántos tiles o menos de su jefe tiene que estar un seguidor para pasar con él por una escalera (SEM-2 de `specs/archivo/66-seguidores.md`). */
export const DISTANCIA_PARA_PASAR = 3;

/**
 * El jefe acaba de pasar por una escalera desde `origen` (SEM-2): van con él los que lo siguen o lo protegen, estaban cerca y no tienen a un
 * enemigo al lado, cada uno a un tile libre al lado de la llegada. Los demás, los que tampoco tienen lugar o los que quedaron lejos, esperan
 * donde están.
 */
export function llevarAlGrupo(jefe: Entidad, origen: PosicionLocal): void {
	for (const seguidor of seguidoresDe(jefe)) {
		const { orden } = seguidor.seguidor;
		if (orden === 'esperar' || !seguidor.posicion || seguidor.posicion.cz === jefe.posicion.cz) continue;
		const puede = orden !== 'atacar' && distanciaEntre(seguidor.posicion, origen) <= DISTANCIA_PARA_PASAR && !peleaConAlguien(seguidor);
		const lugar = puede ? lugarLibreAlLado(jefe, seguidor) : null;
		if (!lugar) {
			quedarseEsperando(seguidor);
			continue;
		}
		const tile = Mapa.obtenerTile(seguidor.posicion);
		if (tile.actor === seguidor) tile.actor = null;
		lugar.actor = seguidor;
		seguidor.aiComp.ultimaPosicionVista = undefined;
		seguidor.aiComp.estadoActual = 'idle';
		actualizarVision(seguidor);
	}
}

import { pesoGuardado } from '../../../entidades/contenedores';
import type Entidad from '../../../entidades/Entidad';
import { carroDe, nombreDe, tileDelCarro } from '../../../entidades/monturas';
import { boteDe } from '../../../entidades/transitabilidad';
import Mapa from '../../../mapa/Mapa';
import type Tile from '../../../mapa/Tile';

/**
 * Lo que monta y lo que arrastra el jugador, para el sidebar (MONI-4 de `specs/archivo/43-monturas-y-carros.md`): `Riding: horse`, `Cart: 35/200 kg`,
 * o los dos en una línea. `null` si va a pie y sin carro.
 */
export function monturaParaElSidebar(jugador: Entidad): string | null {
	const partes: string[] = [];
	if (jugador.montando) partes.push(`Riding: ${ nombreDe(jugador.montando) }`);
	const tile = tileDelCarro(jugador);
	if (tile) partes.push(`${ carroDe(tile).bote ? 'Dragging the raft' : 'Cart' }: ${ cargaDe(tile) }`);
	// Embarcado, lo que lleva el bote y quién va con él (BOT-5 de `specs/archivo/67-pesca-y-botes.md`).
	if (boteDe(jugador)) partes.push(`On the raft: ${ cargaDe(Mapa.obtenerTile(jugador.posicion)) }`);
	if (jugador.pasajero) partes.push(`With you: ${ jugador.pasajero.nombrePropio ?? nombreDe(jugador.pasajero) }`);
	return partes.length ? partes.join(' · ') : null;
}

function cargaDe(tile: Tile): string {
	return `${ Math.round(pesoGuardado(tile) * 10) / 10 }/${ tile.feature.contenedor.capacidad } kg`;
}

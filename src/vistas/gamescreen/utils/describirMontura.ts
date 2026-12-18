import { pesoGuardado } from '../../../entidades/contenedores';
import type Entidad from '../../../entidades/Entidad';
import { carroDe, nombreDe, tileDelCarro } from '../../../entidades/monturas';

/**
 * Lo que monta y lo que arrastra el jugador, para el sidebar (MONI-4 de `specs/archivo/43-monturas-y-carros.md`): `Riding: horse`, `Cart: 35/200 kg`,
 * o los dos en una línea. `null` si va a pie y sin carro.
 */
export function monturaParaElSidebar(jugador: Entidad): string | null {
	const partes: string[] = [];
	if (jugador.montando) partes.push(`Riding: ${ nombreDe(jugador.montando) }`);
	const tile = tileDelCarro(jugador);
	if (tile) {
		const peso = Math.round(pesoGuardado(tile) * 10) / 10;
		partes.push(`Cart: ${ peso }/${ carroDe(tile).contenedor.capacidad } kg`);
	}
	return partes.length ? partes.join(' · ') : null;
}

import type Tile from '../../mapa/Tile';
import { distanciaEntre } from '../../mapa/Posicion';
import { Eventos } from '../../utils/eventos/Eventos';
import { comidaPara, comio, loQueLeGusta, motivoParaNoDarleDeComer, PARTE_DEL_SUELO } from '../domar';
import type Entidad from '../Entidad';
import { quitarDelInventario } from '../inventario';
import { jefeDe } from '../registroDeSeguidores';

/**
 * Darle de comer a un animal que se amansa (spec `specs/archivo/68-domar-y-criar.md`, punto 1). Cada acción es un turno; si no se puede, devuelve
 * `false` sin hacer nada. Por qué no se puede y lo que suma cada comida están en `domar.ts`.
 */

/** Le da de comer de la mano (DOM-3): se gasta una unidad de lo que más le gusta. Emite `alimentado` y, si queda manso, `amansado`. */
export function darDeComer(actor: Entidad, animal: Entidad): boolean {
	if (motivoParaNoDarleDeComer(actor, animal)) return false;
	const item = quitarDelInventario(actor, comidaPara(actor, animal), 1);
	const yaEraSuyo = !!jefeDe(animal);
	comio(animal, actor);
	if (yaEraSuyo || !jefeDe(animal)) Eventos.emitir('alimentado', { actor, animal, item });
	return true;
}

/** El animal come una unidad de lo que hay en el suelo de su tile o de uno de al lado (DOM-3). Con el jugador de esa partida, suma la mitad. */
export function comerDelSuelo(animal: Entidad, tile: Tile, jugador?: Entidad): boolean {
	const item = loQueLeGusta(animal, tile.itemsVisibles);
	if (!item || distanciaEntre(animal.posicion, tile.posicion) > 1) return false;
	const comida = tile.quitarItem(item, 1);
	if (jugador) {
		const yaEraSuyo = !!jefeDe(animal);
		comio(animal, jugador, PARTE_DEL_SUELO);
		if (yaEraSuyo || !jefeDe(animal)) Eventos.emitir('alimentado', { actor: jugador, animal, item: comida, enElSuelo: true });
	}
	return true;
}

import Entidad from '../src/entidades/Entidad';

/**
 * Deja al jugador solo con el pan, como empezaba antes de las luces (`specs/archivo/16-luz-y-fuego.md`): las antorchas y el
 * yesquero iniciales cambiarían las posiciones, las letras y los pesos que esperan los tests del inventario.
 */
export function soloConPan<T extends Entidad>(jugador: T): T {
	jugador.inventarioComp.items.splice(1);
	return jugador;
}

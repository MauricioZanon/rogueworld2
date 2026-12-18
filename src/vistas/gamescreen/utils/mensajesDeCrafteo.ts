import { accionDeLaReceta } from '../../../entidades/crafteo/crafteo';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';
import { enumerar } from './mensajesDeRecoleccion';
import type { DatosReceta } from '../../../datos/esquemas/recetas';
import type Item from '../../../entidades/Item';

/**
 * Publica en la consola lo que craftea el jugador (CRI-4 de `specs/archivo/21-recetas-y-crafteo.md`): `You make a stone axe.`, `You build a
 * campfire.` y, si algo no le entró, dónde quedó. Lo de los demás actores, no. Devuelve la función que deja de escuchar
 * (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharCrafteos(): () => void {
	return Eventos.suscribir('craftear', ({ actor, receta, enElSuelo }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor !== player) return;
		agregarMensajeALaConsola(MensajeConsola.aviso(mensajeDeCrafteo(receta, enElSuelo)));
	});
}

/** `You make 5 arrows.`, y lo que quedó en el suelo: `You can't carry a stone axe: it's on the ground.` */
export function mensajeDeCrafteo(receta: DatosReceta, enElSuelo: Item[]): string {
	const hecho = `You ${ accionDeLaReceta(receta) }.`;
	return enElSuelo.length ? `${ hecho } You can't carry ${ enumerar(enElSuelo) }: it's on the ground.` : hecho;
}

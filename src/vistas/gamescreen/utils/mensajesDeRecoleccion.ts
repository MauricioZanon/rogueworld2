import { DatosRecoleccion } from '../../../datos/esquemas/componentes';
import { conArticulo } from '../../../entidades/herramientas';
import type Item from '../../../entidades/Item';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo que recolecta el jugador (RECI-4 de `specs/archivo/17-herramientas-y-recoleccion.md`): `You chop down the tree:
 * 3 logs and 2 branches.` y, si algo no le entró, dónde quedó. Lo de los demás actores, no. Devuelve la función que deja
 * de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharRecolecciones(): () => void {
	return Eventos.suscribir('recolectar', ({ actor, recoleccion, obtenidos, enElSuelo }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor !== player) return;
		agregarMensajeALaConsola(MensajeConsola.aviso(mensajeDeRecoleccion(recoleccion, obtenidos, enElSuelo)));
	});
}

/**
 * El mensaje de una recolección del jugador: la acción en segunda persona (`Chop down the tree` → `You chop down the
 * tree`), lo que recibió y lo que quedó en el suelo.
 */
export function mensajeDeRecoleccion(recoleccion: DatosRecoleccion, obtenidos: Item[], enElSuelo: Item[]): string {
	const accion = `You ${ recoleccion.accion.charAt(0).toLowerCase() }${ recoleccion.accion.slice(1) }`;
	const recibido = obtenidos.length ? `${ accion }: ${ enumerar(obtenidos) }.` : `${ accion }.`;
	return enElSuelo.length ? `${ recibido } You can't carry ${ enumerar(enElSuelo) }: it's on the ground.` : recibido;
}

/** `3 logs and 2 branches`, `a log`: cada pila con su cantidad (una sola unidad, con artículo). */
export function enumerar(items: Item[]): string {
	const nombres = items.map((item) => (item.cantidad === 1 && !item.nombreComp.incontable ? conArticulo(item.nombreConCantidad(1)) : item.nombreConCantidad()));
	if (nombres.length === 1) return nombres[0];
	return `${ nombres.slice(0, -1).join(', ') } and ${ nombres[nombres.length - 1] }`;
}

import type { DatosReceta } from '../../../datos/esquemas/recetas';
import { loQueHaceLaReceta } from '../../../entidades/crafteo/crafteo';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola las recetas que aprende el jugador (API-4 de `specs/archivo/aprender-recetas.md`): leyendo, `You learn to make
 * arrows and a short bow.`; con la práctica (después del aviso de la skill), `With practice, you figure out how to make
 * arrows.`. Lo de los demás actores, no. Devuelve la función que deja de escuchar (para el `useEffect` de la pantalla
 * de juego).
 */
export function escucharAprendizaje(): () => void {
	return Eventos.suscribir('aprenderRecetas', ({ actor, recetas, skill }) => {
		const { player, agregarMensajeALaConsola } = useStore.getState();
		if (actor !== player) return;
		agregarMensajeALaConsola(MensajeConsola.aviso(mensajeDeAprendizaje(recetas, !!skill)));
	});
}

/** `You learn to make arrows and a short bow.` o, con la práctica, `With practice, you figure out how to make arrows.` */
export function mensajeDeAprendizaje(recetas: readonly DatosReceta[], conPractica: boolean): string {
	const lista = enumerarRecetas(recetas);
	return conPractica ? `With practice, you figure out how to make ${ lista }.` : `You learn to make ${ lista }.`;
}

/** `arrows`, `arrows and a short bow`, `a, b and c`. */
function enumerarRecetas(recetas: readonly DatosReceta[]): string {
	const nombres = recetas.map((receta) => loQueHaceLaReceta(receta, { articulo: true }));
	return nombres.length === 1 ? nombres[0] : `${ nombres.slice(0, -1).join(', ') } and ${ nombres[nombres.length - 1] }`;
}

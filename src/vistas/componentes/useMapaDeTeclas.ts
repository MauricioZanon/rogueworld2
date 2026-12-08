import { useSyncExternalStore } from 'react';
import { MapaDeTeclas, mapaDeTeclasEnUso, suscribirseATeclas } from '../gamescreen/controllers/teclas';

/**
 * El mapa de teclas en uso, y el componente se vuelve a dibujar cuando cambia (al reasignar una tecla en las opciones).
 * Para los que muestran teclas fuera de una ventana, como la barra de acciones: las ventanas se dibujan al abrirse.
 */
export function useMapaDeTeclas(): MapaDeTeclas {
	return useSyncExternalStore(suscribirseATeclas, mapaDeTeclasEnUso);
}

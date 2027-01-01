import { distanciaEntre } from '../mapa/Posicion';
import type Entidad from './Entidad';
import { nombreDe } from './monturas';
import { ganadoDe, seguidoresDe } from './registroDeSeguidores';

/** A más tiles que estos del que lo sigue, el jefe se detiene a esperarlo (SEM-4). */
export const DISTANCIA_PARA_ESPERARLO = 8;

/** Los que siguen al jefe, también el ganado que lleva, y quedaron lejos (SEM-4). */
export function rezagados(jefe: Entidad): Entidad[] {
	return [...seguidoresDe(jefe), ...ganadoDe(jefe)].filter((seguidor) => (
		seguidor.seguidor.orden === 'seguir' && !!seguidor.posicion && distanciaEntre(jefe.posicion, seguidor.posicion) > DISTANCIA_PARA_ESPERARLO
	));
}

/** Por qué se detiene el jefe a esperar a ese (SEM-4), sin el punto: `your squire has fallen behind`. */
export function quedoAtras(seguidor: Entidad): string {
	return `${ seguidor.nombrePropio ?? `your ${ nombreDe(seguidor) }` } has fallen behind`;
}

import { distanciaEntre } from '../../mapa/Posicion';
import { EventManager } from '../../utils/event-manager/eventManager';
import { puedeVer } from '../../utils/FOV/FOV';
import Acciones from '../acciones/Acciones';
import { Estado } from '../componentes/AIComp';
import Entidad from '../Entidad';
import { sonEnemigos } from '../Facciones';

/**
 * El enemigo más cercano que la entidad ve (ver `puedeVer` y `sonEnemigos`), o `null`. Busca entre los actores de la
 * cola de turnos, que son todos los que tienen IA: recorrerlos es mucho más barato que recorrer los tiles del rango.
 * A igual distancia, el que actúa antes.
 */
export function enemigoALaVista(entidad: Entidad): Entidad | null {
	let masCercano: Entidad | null = null;
	let distanciaMinima = Infinity;
	for (const otro of EventManager.obtenerCola()) {
		if (!otro.posicion || !sonEnemigos(entidad, otro)) continue;
		const distancia = distanciaEntre(entidad.posicion, otro.posicion);
		if (distancia < distanciaMinima && puedeVer(entidad, otro)) {
			masCercano = otro;
			distanciaMinima = distancia;
		}
	}
	return masCercano;
}

/**
 * Pasa la entidad al estado `nuevo` y actúa con él en este mismo turno: un goblin que ve a un enemigo ya da el primer
 * paso hacia él. Si el estado nuevo es el mismo objeto que el actual (por ejemplo, un estado inexistente que usa el
 * de `idle`, ver `AIComp`), espera en lugar de volver a llamarlo.
 */
export function cambiarEstado(entidad: Entidad, nuevo: Estado): boolean {
	const ia = entidad.aiComp;
	const anterior = ia.estados[ia.estadoActual];
	ia.estadoActual = nuevo;
	const estado = ia.estados[nuevo];
	return estado === anterior ? Acciones.esperar(entidad) : estado.actuar(entidad);
}

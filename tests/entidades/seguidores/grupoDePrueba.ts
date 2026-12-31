import Actor from '../../../src/entidades/Actor';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import { vincular } from '../../../src/entidades/seguidores';
import Mapa from '../../../src/mapa/Mapa';
import { IdEntidad } from '../../../src/types/types';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { actualizarVision, calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { soloConPan } from '../../inventarioDePrueba';
import { actorEn, excavarArea } from '../AI-states/mapaDePrueba';

/** Un mundo vacío en `z = 1` con el jugador en (5, 5), en la cola, dentro de un área excavada de (0, 0) a `ancho` × `alto`. */
export function mundoConJugador(ancho = 30, alto = 10): Actor {
	RNG.setSemilla('seguidores');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	if (ancho > 0) excavarArea(0, 0, ancho, alto);
	const jugador = soloConPan(actorEn('player', 5, 5));
	calcularFOV(jugador);
	EventManager.agregar(jugador);
	return jugador;
}

/** Alguien en la cola, que ve lo que tiene alrededor. */
export function alguienEn(id: string, x: number, y: number, z = 1): Actor {
	const actor = actorEn(id as IdEntidad, x, y, z);
	EventManager.agregar(actor);
	actualizarVision(actor);
	return actor;
}

/** Uno que ya sigue al jefe. */
export function seguidorEn(jefe: Actor, id: string, x: number, y: number): Actor {
	const actor = alguienEn(id, x, y);
	vincular(actor, jefe);
	return actor;
}

export function conMonedas(actor: Actor, cantidad: number): Actor {
	if (cantidad > 0) agregarAlInventario(actor, EntidadFactory.crearItem('coin', cantidad));
	return actor;
}

/** Hace la acción del jugador y deja pasar el turno de los demás. */
export function hacer(accion: (jugador: Actor) => boolean): boolean {
	const consumio = EventManager.accionDelJugador(accion as Parameters<typeof EventManager.accionDelJugador>[0]);
	EventManager.avanzar();
	return consumio;
}

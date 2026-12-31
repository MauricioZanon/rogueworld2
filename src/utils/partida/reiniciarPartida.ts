import { Rastro } from '../../entidades/AI-states/rastro';
import { ContadorDeInstancias } from '../../entidades/contadorDeInstancias';
import { usarInvulnerabilidad } from '../../entidades/debug/interruptores';
import { reiniciarTiempoDelJugador } from '../../entidades/temperatura/temperatura';
import Mapa from '../../mapa/Mapa';
import { forzarTiempo } from '../../mapa/meteorologia/meteorologia';
import { EventManager } from '../event-manager/eventManager';
import { Tiempo } from '../tiempo/Tiempo';

/**
 * Descarta el estado de la partida en curso que vive en los singletons: la cola de turnos (y la partida terminada), el
 * mundo generado, el reloj y los ids de instancia. No toca la vista (el store) ni el `RNG`. Al agregar estado global
 * de la partida, reiniciarlo acá y guardarlo en `guardado.ts`.
 */
export function reiniciarEstadoDePartida(): void {
	// Sin esto, el jugador y los goblins de una partida anterior seguirían en la cola de turnos. También vacía el registro de los seguidores.
	EventManager.reiniciar();
	// También vacía los fuegos y las fuentes de luz, que son de sus tiles.
	Mapa.reiniciar();
	Tiempo.reiniciar();
	ContadorDeInstancias.reiniciar();
	// Por dónde pasó el jugador: no se guarda (IAS-1 de `specs/archivo/51-ia-tactica.md`).
	Rastro.reiniciar();
	// El último tiempo que vio el jugador: al empezar o cargar, el primero no se avisa.
	reiniciarTiempoDelJugador();
	// Los interruptores del menú de debug no son de la partida: no se guardan y se apagan (DBG-7 de `specs/archivo/menu-de-debug.md`).
	usarInvulnerabilidad(false);
	forzarTiempo(null);
}

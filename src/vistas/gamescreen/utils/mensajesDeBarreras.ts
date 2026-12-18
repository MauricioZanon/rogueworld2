import Definiciones from '../../../entidades/Definiciones';
import Entidad from '../../../entidades/Entidad';
import Mapa from '../../../mapa/Mapa';
import { distanciaEntre } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { Eventos } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/**
 * Publica en la consola lo que pasa con las puertas y los mecanismos (BARI-3 de `specs/archivo/20-cerraduras-y-barreras.md`): lo que
 * hace el jugador (`You unlock the door with the mausoleum key.`, `You pick the lock.`, `You pull the lever.`...), lo
 * que rompen los demás actores que ve (`The zombie breaks down the door!`) y los ruidos que no ve pero oye (`You hear a
 * loud crash.`). Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharBarreras(): () => void {
	const suscripciones = [
		Eventos.suscribir('abrirConLlave', ({ actor, llave, tile, parte }) => {
			if (esElJugador(actor)) avisar(`You unlock the ${ queSeAbrio(tile, parte) } with the ${ llave.nombreConCantidad(1) }.`);
		}),
		Eventos.suscribir('cerrarConLlave', ({ actor }) => {
			if (esElJugador(actor)) avisar('You lock the door.');
		}),
		Eventos.suscribir('destrabar', ({ actor }) => {
			if (esElJugador(actor)) avisar('You unbar the door.');
		}),
		Eventos.suscribir('forzar', ({ actor, metodo, exito, rompioLaGanzua, tile, parte }) => {
			if (esElJugador(actor)) avisar(mensajeDeForzar(metodo === 'ganzua', exito, rompioLaGanzua, queSeAbrio(tile, parte)));
		}),
		Eventos.suscribir('romper', ({ actor, tile, terreno, rompio }) => {
			if (!rompio) return;
			const nombre = nombreDelTerreno(terreno);
			if (esElJugador(actor)) {
				avisar(`You break down the ${ nombre }.`);
			} else if (loVe(tile) || (actor.posicion && loVe(Mapa.obtenerTile(actor.posicion)))) {
				avisar(`The ${ actor.nombreComp?.nombre ?? actor.id } breaks down the ${ nombre }!`);
			}
		}),
		Eventos.suscribir('accionar', ({ actor, accion }) => {
			if (esElJugador(actor)) avisar(`You ${ accion.charAt(0).toLowerCase() }${ accion.slice(1) }.`);
		}),
		Eventos.suscribir('ruido', ({ tile, radio, actor }) => {
			const jugador = useStore.getState().player;
			if (!jugador?.posicion || (actor && esElJugador(actor)) || loVe(tile)) return;
			if (distanciaEntre(jugador.posicion, tile.posicion) <= radio) avisar('You hear a loud crash.');
		}),
	];
	return () => suscripciones.forEach((dejarDeEscuchar) => dejarDeEscuchar());
}

/**
 * El mensaje de un intento del jugador de forzar una cerradura, con una ganzúa o con una pata de cabra, de una puerta o
 * de un cofre (`cosa`: CTI-5 de `specs/archivo/24-contenedores.md`).
 */
export function mensajeDeForzar(conGanzua: boolean, exito: boolean, rompioLaGanzua: boolean, cosa = 'door'): string {
	if (!conGanzua) return exito ? `You pry the ${ cosa } open, breaking the lock.` : `You fail to pry the ${ cosa } open.`;
	if (exito) return 'You pick the lock.';
	return rompioLaGanzua ? 'You fail to pick the lock. Your lockpick breaks.' : 'You fail to pick the lock.';
}

/** Lo que tenía la cerradura: una puerta o, la de un cofre, el cofre (después de abrirlo, el tile tiene el cofre abierto). */
function queSeAbrio(tile: Tile, parte: 'terreno' | 'feature'): string {
	return parte === 'feature' ? tile.feature?.nombreComp?.nombre ?? 'chest' : 'door';
}

function nombreDelTerreno(id: string): string {
	const nombre = Definiciones.obtener(id).nombreComp?.nombre ?? id;
	// `closed door`, `locked door`, `barred door`: para el jugador, una puerta.
	return /\bdoor$/.test(nombre) ? 'door' : nombre;
}

function esElJugador(actor: Entidad): boolean {
	return actor === useStore.getState().player;
}

function loVe(tile: Tile): boolean {
	return !!useStore.getState().player?.visionComp?.tilesVisibles?.has(tile);
}

function avisar(texto: string): void {
	useStore.getState().agregarMensajeALaConsola(MensajeConsola.aviso(texto));
}

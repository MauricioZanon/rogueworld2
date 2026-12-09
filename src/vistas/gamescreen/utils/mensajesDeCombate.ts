import Entidad from '../../../entidades/Entidad';
import Tile from '../../../mapa/Tile';
import { useStore } from '../../../store/store';
import { Eventos, EventosDeJuego } from '../../../utils/eventos/Eventos';
import { MensajeConsola } from './MensajeConsola';

/** Los colores de los mensajes de ataque: lo que le pasa al jugador se distingue también por el texto. */
export const COLORES_DE_ATAQUE = {
	/** El jugador ataca. */
	hecho: '#dddddd',
	/** Atacan al jugador. */
	recibido: '#ff8a80',
	/** Un ataque entre otros. */
	ajeno: '#aaaaaa',
};

/**
 * Publica en la consola los ataques y las muertes de los que el jugador se entera (spec
 * `specs/archivo/combate-con-stats.md`, punto 2): los de un combate y las muertes que causa un efecto (el veneno). Un
 * golpe que mata no tiene mensaje propio: alcanza con el de la muerte.
 * Devuelve la función que deja de escuchar (pensada para el `useEffect` de la pantalla de juego).
 */
export function escucharCombate(): () => void {
	const dejarDeEscucharAtaques = Eventos.suscribir('ataque', (ataque) => {
		if (!ataque.mata && elJugadorSeEntera(ataque.atacante, ataque.objetivo, ataque.tile)) {
			useStore.getState().agregarMensajeALaConsola(crearMensajeDeAtaque(ataque));
		}
	});
	const dejarDeEscucharMuertes = Eventos.suscribir('muerte', (muerte) => {
		if (elJugadorSeEntera(muerte.atacante, muerte.objetivo, muerte.tile)) {
			useStore.getState().agregarMensajeALaConsola(crearMensajeDeMuerte(muerte));
		}
	});
	return () => {
		dejarDeEscucharAtaques();
		dejarDeEscucharMuertes();
	};
}

type DatosDelTexto = Pick<EventosDeJuego['ataque'], 'atacante' | 'objetivo' | 'acerto' | 'critico' | 'daño'>;

/** `Golpeas al goblin: 3 de daño.`, `El goblin te falla.`, `¡Crítico! El goblin golpea al zombie: 8 de daño.`... */
export function textoDeAtaque({ atacante, objetivo, acerto, critico, daño }: DatosDelTexto, jugador: Entidad | null): string {
	const nombreAtacante = atacante.nombreComp.nombre;
	const nombreObjetivo = objetivo.nombreComp.nombre;
	let frase: string;
	if (atacante === jugador) {
		frase = !acerto ? `Fallas al ${ nombreObjetivo }`
			: `Golpeas al ${ nombreObjetivo }${ daño > 0 ? `: ${ daño } de daño` : ', pero no le haces daño' }`;
	} else if (objetivo === jugador) {
		frase = !acerto ? `El ${ nombreAtacante } te falla`
			: `El ${ nombreAtacante } te golpea${ daño > 0 ? `: ${ daño } de daño` : ', pero no te hace daño' }`;
	} else {
		frase = !acerto ? `El ${ nombreAtacante } falla al ${ nombreObjetivo }`
			: `El ${ nombreAtacante } golpea al ${ nombreObjetivo }${ daño > 0 ? `: ${ daño } de daño` : ', pero no le hace daño' }`;
	}
	return `${ critico ? '¡Crítico! ' : '' }${ frase }.`;
}

function crearMensajeDeAtaque(ataque: EventosDeJuego['ataque']): MensajeConsola {
	const jugador = useStore.getState().player;
	let color = COLORES_DE_ATAQUE.ajeno;
	if (ataque.atacante === jugador) color = COLORES_DE_ATAQUE.hecho;
	else if (ataque.objetivo === jugador) color = COLORES_DE_ATAQUE.recibido;
	const mensaje = new MensajeConsola();
	mensaje.agregar({ texto: textoDeAtaque(ataque, jugador), estilos: { color, fontWeight: ataque.critico ? 'bold' : undefined } });
	return mensaje;
}

/** El jugador participa en el combate o ve el tile donde pasa. */
function elJugadorSeEntera(atacante: Entidad | undefined, objetivo: Entidad, tile: Tile): boolean {
	const jugador = useStore.getState().player;
	if (!jugador) return false;
	return atacante === jugador || objetivo === jugador || !!jugador.visionComp?.tilesVisibles?.has(tile);
}

function crearMensajeDeMuerte({ atacante, objetivo, causa }: EventosDeJuego['muerte']): MensajeConsola {
	const mensaje = new MensajeConsola();
	if (!atacante) {
		const esElJugador = objetivo === useStore.getState().player;
		mensaje.agregar(
			{ texto: esElJugador ? 'Has muerto' : objetivo.nombreComp.nombre, estilos: { color: 'red', fontWeight: 'bold' } },
			{ texto: `${ esElJugador ? '' : ' ha muerto' }${ causa ? `: ${ causa }` : '' }.`, estilos: { color: 'white' } });
		return mensaje;
	}
	mensaje.agregar(
		{ texto: atacante.nombreComp.nombre, estilos: { color: 'blue', fontWeight: 'bold' } },
		{ texto: ' ha matado al ', estilos: { color: 'white' } },
		{ texto: objetivo.nombreComp.nombre, estilos: { color: 'red', fontWeight: 'bold' } },
		{ texto: '!', estilos: { color: 'white' } });
	return mensaje;
}

import { Efectos } from '../../../entidades/efectos/Efectos';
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

type DatosDelTexto = Pick<EventosDeJuego['ataque'], 'atacante' | 'objetivo' | 'acerto' | 'critico' | 'daño' | 'tipo' | 'proyectil'>;

/**
 * `You hit the goblin: 3 damage.`, `The goblin misses you.`, `Critical! The goblin hits the zombie: 8 damage.`... A
 * distancia (DII-3 de `specs/archivo/ataques-a-distancia.md`): `You shoot the goblin: 4 damage.`, `You shoot at the goblin and
 * miss.`, `The goblin throws a stone at you: 2 damage.`...
 */
export function textoDeAtaque(datos: DatosDelTexto, jugador: Entidad | null): string {
	const { atacante, objetivo, acerto, critico, daño, tipo } = datos;
	if (tipo !== 'cuerpoACuerpo') {
		return `${ critico ? 'Critical! ' : '' }${ fraseADistancia(datos, jugador) }.`;
	}
	const nombreAtacante = atacante.nombreComp.nombre;
	const nombreObjetivo = objetivo.nombreComp.nombre;
	let frase: string;
	if (atacante === jugador) {
		frase = !acerto ? `You miss the ${ nombreObjetivo }`
			: `You hit the ${ nombreObjetivo }${ daño > 0 ? `: ${ daño } damage` : ', but you do no damage' }`;
	} else if (objetivo === jugador) {
		frase = !acerto ? `The ${ nombreAtacante } misses you`
			: `The ${ nombreAtacante } hits you${ daño > 0 ? `: ${ daño } damage` : ', but does no damage' }`;
	} else {
		frase = !acerto ? `The ${ nombreAtacante } misses the ${ nombreObjetivo }`
			: `The ${ nombreAtacante } hits the ${ nombreObjetivo }${ daño > 0 ? `: ${ daño } damage` : ', but does no damage' }`;
	}
	return `${ critico ? 'Critical! ' : '' }${ frase }.`;
}

/** La frase de un disparo o de un item arrojado, sin el punto final. */
function fraseADistancia({ atacante, objetivo, acerto, daño, tipo, proyectil }: DatosDelTexto, jugador: Entidad | null): string {
	const esElAtacante = atacante === jugador;
	const sujeto = esElAtacante ? 'You' : `The ${ atacante.nombreComp.nombre }`;
	const alObjetivo = objetivo === jugador ? 'you' : `the ${ objetivo.nombreComp.nombre }`;
	const verbo = tipo === 'disparo' ? 'shoot' : 'throw';
	const conjugado = esElAtacante ? verbo : `${ verbo }s`;
	const que = tipo === 'arrojar' ? `${ conArticulo(proyectil?.nombreComp.nombre ?? 'something') } ` : '';
	if (!acerto) {
		const falla = esElAtacante ? 'miss' : 'misses';
		return `${ sujeto } ${ conjugado } ${ que }at ${ alObjetivo } and ${ falla }`;
	}
	// Disparar le pega al objetivo (`shoots the goblin`); arrojar, lanza algo hacia él (`throws a stone at the goblin`).
	const accion = tipo === 'disparo' ? `${ sujeto } ${ conjugado } ${ alObjetivo }` : `${ sujeto } ${ conjugado } ${ que }at ${ alObjetivo }`;
	if (daño > 0) return `${ accion }: ${ daño } damage`;
	return `${ accion }, but ${ esElAtacante ? 'you do' : 'does' } no damage`;
}

/** `a stone`, `an arrow`. */
function conArticulo(nombre: string): string {
	return `${ /^[aeiou]/i.test(nombre) ? 'an' : 'a' } ${ nombre }`;
}

function crearMensajeDeAtaque(ataque: EventosDeJuego['ataque']): MensajeConsola {
	const jugador = useStore.getState().player;
	let color = COLORES_DE_ATAQUE.ajeno;
	if (ataque.atacante === jugador) color = COLORES_DE_ATAQUE.hecho;
	else if (ataque.objetivo === jugador) color = COLORES_DE_ATAQUE.recibido;
	const mensaje = new MensajeConsola();
	mensaje.agregar({ texto: textoDeAtaque(ataque, jugador), estilos: { color, fontWeight: ataque.critico ? 'bold' : undefined } });
	const heridas = textoDeHeridas(ataque, jugador);
	if (heridas) mensaje.agregar({ texto: ` ${ heridas }`, estilos: { color } });
	return mensaje;
}

/**
 * Lo que le hizo el golpe a otro actor además del daño (HERI-4 de `specs/archivo/heridas-y-enfermedades.md`): `The goblin is bleeding
 * and wounded.` Los del jugador los avisa `mensajesDeEfectos`, con su tratamiento.
 */
export function textoDeHeridas({ objetivo, efectos }: Pick<EventosDeJuego['ataque'], 'objetivo' | 'efectos'>, jugador: Entidad | null): string | undefined {
	if (objetivo === jugador || !efectos?.length) return undefined;
	const nombres = efectos.map((id) => Efectos.obtener(id).nombre);
	const lista = nombres.length === 1 ? nombres[0] : `${ nombres.slice(0, -1).join(', ') } and ${ nombres[nombres.length - 1] }`;
	return `The ${ objetivo.nombreComp.nombre } is ${ lista }.`;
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
			{ texto: esElJugador ? 'You died' : objetivo.nombreComp.nombre, estilos: { color: 'red', fontWeight: 'bold' } },
			{ texto: `${ esElJugador ? '' : ' died' }${ causa ? `: ${ causa }` : '' }.`, estilos: { color: 'white' } });
		return mensaje;
	}
	mensaje.agregar(
		{ texto: atacante.nombreComp.nombre, estilos: { color: 'blue', fontWeight: 'bold' } },
		{ texto: ' killed the ', estilos: { color: 'white' } },
		{ texto: objetivo.nombreComp.nombre, estilos: { color: 'red', fontWeight: 'bold' } },
		{ texto: '!', estilos: { color: 'white' } });
	return mensaje;
}

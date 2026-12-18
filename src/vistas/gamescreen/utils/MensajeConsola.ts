import { CSSProperties } from 'react';
import { EventManager } from '../../../utils/event-manager/eventManager';

let ultimoId = 0;

/**
 * Los colores de la consola, cada uno con un significado fijo (COLC de `specs/archivo/mejoras-de-interfaz.md`): los nombres
 * de los actores según su actitud con el jugador, el daño que hace y el que recibe, la curación, los items y lo bueno o
 * lo malo que le pasa al jugador.
 */
export const COLORES_CONSOLA = {
	/** El texto de un mensaje simple. */
	aviso: '#bbbbbb',
	enemigo: '#ff7043',
	neutral: '#e0c27a',
	aliado: '#64b5f6',
	/** El daño que hace el jugador. */
	dañoHecho: '#ffd740',
	/** El daño que recibe el jugador. */
	dañoRecibido: '#ff5252',
	curacion: '#69f0ae',
	item: '#80cbc4',
	/** Algo bueno para el jugador: una skill que sube, un efecto que termina. */
	bueno: '#9ccc65',
	/** Algo malo para el jugador: un efecto perjudicial. */
	malo: '#ff8a65',
	/** La muerte del jugador. */
	muerte: '#ff1744',
	debug: '#d68cff',
	/** Un consejo de primera vez (CONS-3 de `specs/archivo/25-ayuda-en-el-juego.md`): empieza con `Tip:`, así que no solo el color lo distingue. */
	consejo: '#4dd0e1',
} as const;

/** Una parte de un texto que va con sus propios estilos (`resaltado`). */
export type Resalte = { texto: string; estilos: CSSProperties };

export class MensajeConsola {
	/** Único por mensaje: React lo usa como `key` (los mensajes nuevos se agregan al principio de la lista). */
	public readonly id = ++ultimoId;
	private readonly mensaje: PalabrasEstiladas[] = [];

	/**
	 * @param turno el turno del jugador en el que pasó (CONT-1): la consola agrupa los mensajes de cada turno. Por
	 * defecto, el turno en curso.
	 */
	constructor (public readonly turno: number = EventManager.turnoDelJugador()) {}

	public agregar (...parteDelMensaje: PalabrasEstiladas[]): void {
		this.mensaje.push(...parteDelMensaje);
	}

	public getMensaje (): PalabrasEstiladas[] {
		return this.mensaje;
	}

	/** El texto entero, sin estilos. */
	public texto (): string {
		return this.mensaje.map((parte) => parte.texto).join('');
	}

	/** Un mensaje de una sola parte, en el color de los avisos. */
	public static aviso (texto: string): MensajeConsola {
		const mensaje = new MensajeConsola();
		mensaje.agregar({ texto, estilos: { color: COLORES_CONSOLA.aviso } });
		return mensaje;
	}

	/** Un consejo de primera vez (`Tip: …`, ya con las teclas en uso), en su propio color. */
	public static consejo (texto: string): MensajeConsola {
		const mensaje = new MensajeConsola();
		mensaje.agregar({ texto, estilos: { color: COLORES_CONSOLA.consejo } });
		return mensaje;
	}

	/** Lo que hizo el menú de debug (DBG-6 de `specs/archivo/menu-de-debug.md`): `[debug] texto`, en su propio color. */
	public static debug (texto: string): MensajeConsola {
		const mensaje = new MensajeConsola();
		mensaje.agregar({ texto: `[debug] ${ texto }`, estilos: { color: COLORES_CONSOLA.debug } });
		return mensaje;
	}

	/**
	 * Un mensaje con partes resaltadas (COLC-1): cada aparición de un resalte, como palabra entera, va con sus estilos, y
	 * el resto, con los de base. Si dos resaltes se pisan, gana el más largo (`goblin archer` antes que `goblin`). El texto
	 * unido es el mismo.
	 */
	public static resaltado (texto: string, resaltes: readonly (Resalte | null | undefined)[], base: CSSProperties = { color: COLORES_CONSOLA.aviso }): MensajeConsola {
		const mensaje = new MensajeConsola();
		mensaje.agregar(...partesResaltadas(texto, resaltes, base));
		return mensaje;
	}
}

/** El texto partido en las partes de `resaltado`. */
export function partesResaltadas (texto: string, resaltes: readonly (Resalte | null | undefined)[], base: CSSProperties): PalabrasEstiladas[] {
	const validos = resaltes
		.filter((resalte): resalte is Resalte => !!resalte?.texto)
		.sort((a, b) => b.texto.length - a.texto.length);
	if (validos.length === 0) return [{ texto, estilos: base }];
	const patron = new RegExp(`(?<![\\w])(${ validos.map((resalte) => escapar(resalte.texto)).join('|') })(?![\\w])`, 'g');
	const partes: PalabrasEstiladas[] = [];
	let desde = 0;
	for (const encontrado of texto.matchAll(patron)) {
		const inicio = encontrado.index ?? 0;
		if (inicio > desde) partes.push({ texto: texto.slice(desde, inicio), estilos: base });
		const resalte = validos.find((posible) => posible.texto === encontrado[0]);
		partes.push({ texto: encontrado[0], estilos: { ...base, ...resalte?.estilos } });
		desde = inicio + encontrado[0].length;
	}
	if (desde < texto.length) partes.push({ texto: texto.slice(desde), estilos: base });
	return partes;
}

function escapar (texto: string): string {
	return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export type PalabrasEstiladas = {
	texto: string,
	estilos?: CSSProperties;
};

import { CSSProperties } from 'react';

let ultimoId = 0;

export class MensajeConsola {
	/** Único por mensaje: React lo usa como `key` (los mensajes nuevos se agregan al principio de la lista). */
	public readonly id = ++ultimoId;
	private readonly mensaje: PalabrasEstiladas[] = [];

	public agregar (...parteDelMensaje: PalabrasEstiladas[]): void {
		this.mensaje.push(...parteDelMensaje);
	}

	public getMensaje (): PalabrasEstiladas[] {
		return this.mensaje;
	}

	/** Un mensaje de una sola parte, en el color de los avisos. */
	public static aviso (texto: string): MensajeConsola {
		const mensaje = new MensajeConsola();
		mensaje.agregar({ texto, estilos: { color: '#bbb' } });
		return mensaje;
	}
}

export type PalabrasEstiladas = {
	texto: string,
	estilos?: CSSProperties;
};

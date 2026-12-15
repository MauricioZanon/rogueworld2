import React from 'react';
import { useStore } from '../../../store/store';
import { MensajeConsola } from '../utils/MensajeConsola';
import MensajeConsolaVC from './MensajeConsolaVC';

/**
 * La consola: lo nuevo arriba, con los mensajes de cada turno del jugador en un bloque (CONT-2 de
 * `specs/archivo/mejoras-de-interfaz.md`). Los bloques de los turnos anteriores se ven más apagados.
 */
export default function ConsolaVC(): React.JSX.Element {

	const mensajes = useStore((state) => state.mensajesConsola);

	return (
		<div className="consola">
			{ agruparPorTurno(mensajes).map((grupo, i) => (
				// El key es el id del primero y no el índice: los mensajes nuevos van al principio y correrían todos los índices.
				<div key={ grupo[0].id } className={ i === 0 ? 'turno-consola' : 'turno-consola turno-anterior' }>
					{ grupo.map((mensaje) => <MensajeConsolaVC key={ mensaje.id } mensaje={ mensaje }></MensajeConsolaVC>) }
				</div>
			)) }
		</div>
	);
}

/** Los mensajes seguidos del mismo turno, juntos y en el mismo orden. */
export function agruparPorTurno(mensajes: readonly MensajeConsola[]): MensajeConsola[][] {
	const grupos: MensajeConsola[][] = [];
	for (const mensaje of mensajes) {
		const ultimo = grupos[grupos.length - 1];
		if (ultimo && ultimo[0].turno === mensaje.turno) {
			ultimo.push(mensaje);
		} else {
			grupos.push([mensaje]);
		}
	}
	return grupos;
}

import React from 'react';
import { useStore } from '../../../store/store';
import MensajeConsolaVC from './MensajeConsolaVC';

export default function ConsolaVC(): React.JSX.Element {

	const mensajes = useStore((state) => state.mensajesConsola);

	function crearMensajes(): React.JSX.Element[] | React.JSX.Element {
		if (mensajes.length) {
			// El key es el id y no el índice: los mensajes nuevos van al principio y correrían todos los índices.
			return mensajes.map((mensaje) => <MensajeConsolaVC key={ mensaje.id } mensaje={ mensaje }></MensajeConsolaVC>);
		}
		return <></>;
	}

	return (
		<div className="consola">
			{ crearMensajes() }
		</div>
	);
}

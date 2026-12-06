import React from 'react';
import { useStore } from '../../../store/store';
import MensajeConsolaVC from './MensajeConsolaVC';

export default function ConsolaVC(): React.JSX.Element {

	const mensajes = useStore((state) => state.mensajesConsola);

	function crearMensajes(): React.JSX.Element[] | React.JSX.Element {
		if (mensajes.length) {
			return mensajes.map((mensaje, index) => <MensajeConsolaVC key={ index } mensaje={ mensaje }></MensajeConsolaVC>);
		}
		return <></>;
	}

	return (
		<div className="consola">
			{ crearMensajes() }
		</div>
	);
}
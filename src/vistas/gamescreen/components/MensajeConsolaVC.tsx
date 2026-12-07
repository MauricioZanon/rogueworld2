import React from 'react';
import { MensajeConsola } from '../utils/MensajeConsola';

export default function MensajeConsolaVC({ mensaje }: { mensaje: MensajeConsola }): React.JSX.Element {
	return (
		<div className="mensaje-consola">
			{ mensaje.getMensaje().map((parteMensaje, index) => <span key={ index } style={ parteMensaje.estilos }> { parteMensaje.texto }</span>) }
		</div>
	);
}

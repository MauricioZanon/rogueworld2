import React from 'react';
import { MensajeConsola } from '../utils/MensajeConsola';

/** Un mensaje: sus partes, una detrás de otra, cada una con sus estilos (el texto de cada parte trae sus espacios). */
export default function MensajeConsolaVC({ mensaje }: { mensaje: MensajeConsola }): React.JSX.Element {
	return (
		<div className="mensaje-consola">
			{ mensaje.getMensaje().map((parteMensaje, index) => <span key={ index } style={ parteMensaje.estilos }>{ parteMensaje.texto }</span>) }
		</div>
	);
}

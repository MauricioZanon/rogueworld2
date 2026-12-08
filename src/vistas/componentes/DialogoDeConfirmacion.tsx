import React from 'react';
import { TECLA_SALIR, mostrarTecla, teclaDeEvento } from '../gamescreen/controllers/teclas';
import { useTeclado } from './useTeclado';
import { FondoDeVentana } from './Ventana';

type Props = {
	pregunta: string;
	/** `true` si el jugador dijo que sí. */
	alResponder: (si: boolean) => void;
};

const TECLA_SI = 'Enter';

/**
 * Una pregunta con dos botones (VENT-3): "Sí (Enter)" y "No (Esc)". Escape o un clic fuera cuentan como "No".
 * Mientras está abierto es el dueño del teclado: las demás teclas no hacen nada.
 */
export default function DialogoDeConfirmacion({ pregunta, alResponder }: Props): React.JSX.Element {

	useTeclado((evento) => {
		const tecla = teclaDeEvento(evento);
		if (tecla === TECLA_SI) {
			alResponder(true);
			return true;
		}
		if (tecla === TECLA_SALIR) {
			alResponder(false);
			return true;
		}
		return false;
	});

	return (
		<FondoDeVentana alClic={ () => alResponder(false) }>
			<div className="ventana dialogo" role="alertdialog" aria-modal="true" aria-label={ pregunta } onClick={ (evento) => evento.stopPropagation() }>
				<p className="dialogo-pregunta">{ pregunta }</p>
				<div className="dialogo-botones">
					<button className="boton-dialogo" onClick={ () => alResponder(true) }>Sí ({ mostrarTecla(TECLA_SI) })</button>
					<button className="boton-dialogo" onClick={ () => alResponder(false) }>No ({ mostrarTecla(TECLA_SALIR) })</button>
				</div>
			</div>
		</FondoDeVentana>
	);
}

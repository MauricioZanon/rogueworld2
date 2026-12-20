import React from 'react';
import { useStore } from '../../../store/store';
import { useMapaDeTeclas } from '../../componentes/useMapaDeTeclas';
import PlayerViewController from '../controllers/PlayerViewController';
import { teclaVisible } from '../controllers/teclas';

/**
 * El botón que prende y apaga correr (STMI-2 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`), con su tecla y su estado: `R Run: on`. Un
 * clic hace lo mismo que la tecla; si no se puede, la consola dice por qué.
 */
export default function BotonDeCorrer(): React.JSX.Element {

	const corre = useStore((state) => state.correJugador);
	const deshabilitado = useStore((state) => state.ventana !== null || state.partidaTerminada);
	useMapaDeTeclas();
	const tecla = teclaVisible('correr');

	return (
		<button
			className="boton-de-accion boton-de-correr"
			aria-pressed={ corre }
			disabled={ deshabilitado }
			title="Running is twice as fast as walking, but it tires you and makes noise."
			// Sin tomar el foco: si no, Enter o Espacio lo volverían a pulsar en vez de llegar al juego.
			onMouseDown={ (evento) => evento.preventDefault() }
			onClick={ () => PlayerViewController.resolverBoton('correr') }
		>
			{ tecla && <kbd className="boton-de-accion-tecla">{ tecla }</kbd> }
			<span className="boton-de-accion-nombre">Run: { corre ? 'on' : 'off' }</span>
		</button>
	);
}

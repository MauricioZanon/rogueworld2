import React from 'react';
import { MotivosDeLaBarra, useStore } from '../../../store/store';
import { useMapaDeTeclas } from '../../componentes/useMapaDeTeclas';
import { COMANDOS_DE_LA_BARRA } from '../controllers/barraDeAcciones';
import { COMANDOS } from '../controllers/comandos';
import PlayerViewController from '../controllers/PlayerViewController';
import { teclaVisible } from '../controllers/teclas';

const HAY_UNA_VENTANA = 'Hay una ventana abierta.';

/**
 * Debajo del mapa, un botón por comando común con su nombre y su tecla (PANT-3): hacen lo mismo que la tecla. Uno que no
 * se puede usar ahora está deshabilitado y su `title` dice por qué (PANT-4, PANT-5); los motivos los copia el game loop
 * (`sincronizarSidebar`). Con una ventana abierta el juego está en pausa: todos deshabilitados.
 */
export default function BarraDeAcciones(): React.JSX.Element {

	const motivos: MotivosDeLaBarra = useStore((state) => state.motivosDeLaBarra);
	const hayVentana = useStore((state) => state.ventana !== null);
	// Con las opciones abiertas, la barra se sigue viendo: muestra enseguida las teclas que se cambian.
	useMapaDeTeclas();

	return (
		<nav className="barra-de-acciones" aria-label="Acciones">
			{ COMANDOS_DE_LA_BARRA.map((id) => {
				const motivo = hayVentana ? HAY_UNA_VENTANA : motivos[id];
				const tecla = teclaVisible(id);
				return (
					<button
						key={ id }
						className="boton-de-accion"
						disabled={ !!motivo }
						title={ motivo }
						// Sin tomar el foco: si no, Enter o Espacio lo volverían a pulsar en vez de llegar al juego.
						onMouseDown={ (evento) => evento.preventDefault() }
						onClick={ () => PlayerViewController.resolverBoton(id) }
					>
						<span className="boton-de-accion-nombre">{ COMANDOS[id].nombre }</span>
						{ tecla && <kbd className="boton-de-accion-tecla">{ tecla }</kbd> }
					</button>
				);
			}) }
		</nav>
	);
}

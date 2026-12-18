import React from 'react';
import { HechizoEnLaBarra, useStore } from '../../../store/store';
import { useMapaDeTeclas } from '../../componentes/useMapaDeTeclas';
import PlayerViewController from '../controllers/PlayerViewController';
import { textoDelHechizoDisponible } from '../controllers/lanzar';
import { IdComando, teclaVisible } from '../controllers/teclas';

const HAY_UNA_VENTANA = 'A window is open.';

/**
 * Debajo de la barra de acciones, un botón por hechizo que el jugador puede intentar lanzar (HEZI-2 de `specs/archivo/34-mana-y-hechizos.md`),
 * con su tecla (`1` a `9`), su nombre, cuántos pergaminos lleva y el costo. Uno que no se puede lanzar ahora está deshabilitado y su
 * `title` dice por qué; si se puede, qué hace y la chance. Un clic hace lo mismo que la tecla. Sin hechizos, no está. Los botones los
 * copia el game loop (`sincronizarSidebar`).
 */
export default function BarraDeHechizos(): React.JSX.Element | null {

	const hechizos: HechizoEnLaBarra[] = useStore((state) => state.hechizosDeLaBarra);
	const hayVentana = useStore((state) => state.ventana !== null);
	useMapaDeTeclas();

	if (hechizos.length === 0) return null;

	return (
		<nav className="barra-de-hechizos" aria-label="Spells">
			{ hechizos.map((hechizo, i) => {
				const comando = `hechizo_${ i + 1 }` as IdComando;
				const tecla = teclaVisible(comando);
				const motivo = hayVentana ? HAY_UNA_VENTANA : hechizo.motivo;
				return (
					<button
						key={ hechizo.id }
						className="boton-de-accion"
						disabled={ !!motivo }
						title={ motivo ?? hechizo.titulo }
						// Sin tomar el foco: si no, Enter o Espacio lo volverían a pulsar en vez de llegar al juego.
						onMouseDown={ (evento) => evento.preventDefault() }
						onClick={ () => PlayerViewController.resolverBoton(comando) }
					>
						{ tecla && <kbd className="boton-de-accion-tecla">{ tecla }</kbd> }
						<span className="boton-de-accion-nombre">{ textoDelHechizoDisponible(hechizo) }</span>
					</button>
				);
			}) }
		</nav>
	);
}

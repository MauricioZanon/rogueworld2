import React, { useState } from 'react';
import { seguidoresDe } from '../../../entidades/seguidores';
import { useStore } from '../../../store/store';
import ListaDeOpciones from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { cerrarOrdenes, darOrden, opcionesDeOrdenes } from '../controllers/controlOrdenes';
import { Tecla, mostrarTecla, teclasDe } from '../controllers/teclas';
import { describirSeguidor, nombreDelSeguidor } from '../utils/describirSeguidor';

const TECLA_SIGUIENTE: Tecla = 'Tab';

/**
 * Las órdenes a los seguidores (SEI-1 de `specs/archivo/66-seguidores.md`): una pestaña por cada uno (un clic o Tab), cómo está y las cuatro órdenes, con `1` a
 * `4`. Elegir una cierra la ventana. Su tecla también la cierra.
 */
export default function VentanaOrdenes(): React.JSX.Element {
	const [indice, setIndice] = useState(0);
	const seguidores = seguidoresDe(useStore.getState().player);
	const elegido = describirSeguidor(seguidores[Math.min(indice, seguidores.length - 1)]);

	function resolverTecla(tecla: Tecla): boolean {
		if (teclasDe('ordenes').includes(tecla)) cerrarOrdenes();
		else if (tecla === TECLA_SIGUIENTE) setIndice((indice + 1) % seguidores.length);
		else return false;
		return true;
	}

	return (
		<Ventana titulo="Orders" clase="ventana-ordenes" alCerrar={ cerrarOrdenes } alPresionarTecla={ resolverTecla }>
			{ seguidores.length > 1 && (
				<div className="crafteo-categorias" role="tablist" aria-label="Companions">
					{ seguidores.map((actor, i) => (
						<button
							key={ describirSeguidor(actor).id }
							role="tab"
							aria-selected={ i === indice }
							className={ 'crafteo-categoria' + (i === indice ? ' elegida' : '') }
							onClick={ () => setIndice(i) }
						>
							{ nombreDelSeguidor(actor) }
						</button>
					)) }
					<span className="crafteo-ayuda">({ mostrarTecla(TECLA_SIGUIENTE) })</span>
				</div>
			) }
			<div className={ `necesidad-nivel-${ elegido.nivel }` }>{ elegido.texto }</div>
			<div className="ordenes-detalle">{ elegido.titulo }</div>
			<ListaDeOpciones etiqueta="Orders" opciones={ opcionesDeOrdenes(elegido.id) } alElegir={ ({ id }) => darOrden(elegido.id, id) } />
		</Ventana>
	);
}

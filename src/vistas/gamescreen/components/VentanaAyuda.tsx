import React from 'react';
import { useStore } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { LineaDeAyuda, seccionesDeLaAyuda } from '../controllers/ayuda';
import { comandoDeTecla, teclasDe } from '../controllers/teclas';

function cerrar(): void {
	useStore.getState().setVentana(null);
}

/** Una línea con su nombre y sus teclas; sin nombre (un consejo), solo el texto. */
function Linea({ linea }: { linea: LineaDeAyuda }): React.JSX.Element {
	if (!linea.nombre) return <li className="ayuda-texto">{ linea.texto }</li>;
	return (
		<li>
			<span className="ayuda-nombre">{ linea.nombre }:</span>
			{ linea.teclas.map((tecla, i) => <React.Fragment key={ i }>{ ' ' }<kbd>{ tecla }</kbd></React.Fragment>) }
			{ linea.texto && <span className="ayuda-texto">{ ' ' }{ linea.texto }</span> }
		</li>
	);
}

/**
 * La ayuda de la pantalla de juego (AYUDA-1): los comandos por grupo con sus teclas y lo que hace el mouse, armada
 * desde el registro de comandos (`seccionesDeLaAyuda`). Desde acá se abren las opciones para cambiar las teclas. La
 * tecla de la ayuda también la cierra.
 */
export default function VentanaAyuda(): React.JSX.Element {

	const opciones: Opcion[] = [{ id: 'opciones', texto: 'Change the keys', teclas: teclasDe('opciones') }];

	return (
		<Ventana
			titulo="Help"
			alCerrar={ cerrar }
			alPresionarTecla={ (tecla) => {
				if (comandoDeTecla(tecla) !== 'ayuda') return false;
				cerrar();
				return true;
			} }
		>
			<div className="ayuda">
				{ seccionesDeLaAyuda().map((seccion) => (
					<section key={ seccion.titulo } className="ayuda-seccion">
						<h3>{ seccion.titulo }</h3>
						<ul>
							{ seccion.lineas.map((linea, i) => <Linea key={ `${ i }-${ linea.nombre }` } linea={ linea } />) }
						</ul>
					</section>
				)) }
			</div>
			<ListaDeOpciones
				etiqueta="Options"
				opciones={ opciones }
				alElegir={ () => useStore.getState().setVentana({ tipo: 'opciones' }) }
			/>
		</Ventana>
	);
}

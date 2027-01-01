import React, { useState } from 'react';
import { useStore } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import { TECLA_PESTAÑA, pasoDePestaña, pestañaAlPaso } from '../../componentes/tabs';
import Ventana from '../../componentes/Ventana';
import { Tecla, comandoDeTecla, mostrarTecla } from '../controllers/teclas';
import { PESTAÑAS_DEL_PERSONAJE, lineasDeSupervivencia, vistaDelPersonaje } from '../utils/describirPersonaje';

function cerrar(): void {
	useStore.getState().setVentana(null);
}

/**
 * La pantalla del personaje (spec `specs/archivo/12-skills-y-practica.md`, SKI-2): los stats y las habilidades, con una pestaña
 * por tema (un clic, Tab o Shift+Tab: MEN-3 de `specs/mejoras-menores.md`) y su lista, que se recorre con el mouse o las flechas. La línea resaltada muestra qué hace y de dónde sale (examinar es resaltar), en
 * una columna al lado de la lista: la ventana tiene un tamaño fijo y la lista se desplaza sola.
 * Arriba, los días sobrevividos y el peligro que sumaron (AMI-1 de `specs/archivo/58-amenaza-creciente.md`).
 * Solo muestra: elegir una línea no hace nada. Lee al jugador al dibujarse; con la ventana abierta, el juego está en
 * pausa.
 */
export default function VentanaPersonaje(): React.JSX.Element {

	const jugador = useStore((state) => state.player);

	const [pestaña, setPestaña] = useState(PESTAÑAS_DEL_PERSONAJE[0]);

	const opciones: Opcion[] = vistaDelPersonaje(jugador).filter(({ grupo }) => pestaña.grupos.includes(grupo)).map(({ id, grupo, texto, detalle }) => ({ id, grupo, texto, detalle }));

	/** La tecla del personaje la cierra, como la del equipo. Devuelve si la usó. */
	function resolverTecla(tecla: Tecla, evento: KeyboardEvent): boolean {
		const paso = pasoDePestaña(tecla, evento);
		if (paso) {
			setPestaña(pestañaAlPaso(PESTAÑAS_DEL_PERSONAJE, pestaña, paso));
			return true;
		}
		if (comandoDeTecla(tecla) !== 'personaje') return false;
		cerrar();
		return true;
	}

	return (
		<Ventana titulo={ jugador?.nombrePropio ? `Character: ${ jugador.nombrePropio }` : 'Character' } clase="ventana-personaje" alCerrar={ cerrar } alPresionarTecla={ resolverTecla }>
			<div className="personaje-supervivencia">
				{ lineasDeSupervivencia().map((linea) => <div key={ linea }>{ linea }</div>) }
			</div>
			<div className="crafteo-categorias" role="tablist" aria-label="Sections">
				{ PESTAÑAS_DEL_PERSONAJE.map((otra) => (
					<button
						key={ otra.id }
						role="tab"
						aria-selected={ otra === pestaña }
						className={ 'crafteo-categoria' + (otra === pestaña ? ' elegida' : '') }
						onClick={ () => setPestaña(otra) }
					>
						{ otra.nombre }
					</button>
				)) }
				<span className="crafteo-ayuda">({ mostrarTecla(TECLA_PESTAÑA) })</span>
			</div>
			{ opciones.length
				? <ListaDeOpciones key={ pestaña.id } etiqueta={ pestaña.nombre } opciones={ opciones } alElegir={ () => undefined } detalleAlLado />
				: <div className="crafteo-vacia">{ pestaña.vacia }</div> }
		</Ventana>
	);
}

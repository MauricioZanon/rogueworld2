import React from 'react';
import { useStore } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { Tecla, comandoDeTecla } from '../controllers/teclas';
import { lineasDeSupervivencia, vistaDelPersonaje } from '../utils/describirPersonaje';

function cerrar(): void {
	useStore.getState().setVentana(null);
}

/** La tecla del personaje la cierra, como la del equipo. Devuelve si la usó. */
function resolverTecla(tecla: Tecla): boolean {
	if (comandoDeTecla(tecla) !== 'personaje') return false;
	cerrar();
	return true;
}

/**
 * La pantalla del personaje (spec `specs/archivo/12-skills-y-practica.md`, SKI-2): los stats y las habilidades, en una lista que
 * se recorre con el mouse o las flechas. La línea resaltada muestra qué hace y de dónde sale (examinar es resaltar), en
 * una columna al lado de la lista: la ventana tiene un tamaño fijo y la lista se desplaza sola.
 * Arriba, los días sobrevividos y el peligro que sumaron (AMI-1 de `specs/archivo/58-amenaza-creciente.md`).
 * Solo muestra: elegir una línea no hace nada. Lee al jugador al dibujarse; con la ventana abierta, el juego está en
 * pausa.
 */
export default function VentanaPersonaje(): React.JSX.Element {

	const jugador = useStore((state) => state.player);

	const opciones: Opcion[] = vistaDelPersonaje(jugador).map(({ id, grupo, texto, detalle }) => ({ id, grupo, texto, detalle }));

	return (
		<Ventana titulo={ jugador?.nombrePropio ? `Character: ${ jugador.nombrePropio }` : 'Character' } clase="ventana-personaje" alCerrar={ cerrar } alPresionarTecla={ resolverTecla }>
			<div className="personaje-supervivencia">
				{ lineasDeSupervivencia().map((linea) => <div key={ linea }>{ linea }</div>) }
			</div>
			<ListaDeOpciones etiqueta="Stats and skills" opciones={ opciones } alElegir={ () => undefined } detalleAlLado />
		</Ventana>
	);
}

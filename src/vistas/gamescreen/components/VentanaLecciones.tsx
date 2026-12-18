import React from 'react';
import { PosicionLocal } from '../../../mapa/Posicion';
import ListaDeOpciones from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { aprenderDe, opcionesDeLecciones, textoDeMonedas, tituloDelNPC, volverALaConversacion } from '../controllers/conversacion';

type Props = { posicion: PosicionLocal };

/**
 * Lo que enseña un maestro (ALDI-4 de `specs/archivo/32-aldeas-npc-y-comercio.md`): las recetas y las skills, con el precio y la duración de la
 * lección, deshabilitadas con el motivo, y las monedas del jugador. Cerrarla vuelve a la conversación.
 */
export default function VentanaLecciones({ posicion }: Props): React.JSX.Element {
	const opciones = opcionesDeLecciones(posicion);
	return (
		<Ventana titulo={ `Learn from ${ tituloDelNPC(posicion) }` } clase="ventana-lecciones" alCerrar={ () => volverALaConversacion(posicion) }>
			{ opciones.length
				? <ListaDeOpciones etiqueta="Lessons" opciones={ opciones } alElegir={ (opcion) => aprenderDe(posicion, opcion.id) } />
				: <p>They have nothing to teach you.</p> }
			<div className="lecciones-monedas">{ textoDeMonedas() }</div>
		</Ventana>
	);
}

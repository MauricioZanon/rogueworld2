import React from 'react';
import { PosicionLocal } from '../../../mapa/Posicion';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import {
	IdOpcionDeConversacion, cerrarConversacion, elegirEnConversacion, loQueDice, opcionesDeConversacion, tituloDelNPC
} from '../controllers/conversacion';

type Props = { posicion: PosicionLocal; respuesta?: string };

/**
 * La conversación con un NPC (ALDI-2 de `specs/archivo/32-aldeas-npc-y-comercio.md`): su nombre, lo que dice (el saludo o la respuesta a lo
 * último que se le preguntó) y las opciones: comerciar, aprender, preguntar por novedades y despedirse.
 */
export default function VentanaConversacion({ posicion, respuesta }: Props): React.JSX.Element {
	const opciones: Opcion[] = opcionesDeConversacion(posicion);
	return (
		<Ventana titulo={ tituloDelNPC(posicion) } clase="ventana-conversacion" alCerrar={ cerrarConversacion }>
			<p className="conversacion-dice" aria-live="polite">{ loQueDice(posicion, respuesta) }</p>
			<ListaDeOpciones
				etiqueta="Say"
				opciones={ opciones }
				alElegir={ (opcion) => elegirEnConversacion(posicion, opcion.id as IdOpcionDeConversacion) }
			/>
		</Ventana>
	);
}

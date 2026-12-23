import React, { useState } from 'react';
import { PosicionLocal } from '../../../mapa/Posicion';
import ListaDeOpciones from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { accionesDeTrabajo, aceptarTrabajo, opcionesDeTrabajo } from '../controllers/controlEncargos';
import { tituloDelNPC, volverALaConversacion } from '../controllers/conversacion';

type Props = { posicion: PosicionLocal };

/**
 * Los encargos que ofrece un aldeano (`Any work?`, ENI-1 de `specs/archivo/59-encargos.md`): cada uno con su recompensa y su plazo, y al
 * resaltarlo, de qué se trata. Elegir uno muestra `Accept`, con el motivo si no se puede. Cerrarla vuelve a la conversación.
 */
export default function VentanaTrabajo({ posicion }: Props): React.JSX.Element {
	const [elegido, setElegido] = useState<string | null>(null);
	const opciones = opcionesDeTrabajo(posicion);
	const cual = opciones.find(({ id }) => id === elegido);
	return (
		<Ventana titulo={ `Work from ${ tituloDelNPC(posicion) }` } clase="ventana-encargos" alCerrar={ () => volverALaConversacion(posicion) }>
			{ opciones.length
				? <ListaDeOpciones etiqueta="Work" opciones={ opciones } alElegir={ ({ id }) => setElegido(id) } />
				: <p>They have no more work for you this week.</p> }
			{ cual && (
				<div className="inventario-acciones">
					<div className="inventario-acciones-titulo">{ cual.texto }:</div>
					<ListaDeOpciones key={ cual.id } etiqueta="Actions" opciones={ accionesDeTrabajo(posicion, cual.id) } alElegir={ () => aceptarTrabajo(posicion, cual.id) } />
				</div>
			) }
		</Ventana>
	);
}

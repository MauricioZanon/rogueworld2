import React from 'react';
import { useHistory } from 'react-router-dom';
import { VentanaAbierta, useStore } from '../../../store/store';
import DialogoDeConfirmacion from '../../componentes/DialogoDeConfirmacion';
import MenuContextual from './MenuContextual';
import VentanaAyuda from './VentanaAyuda';
import VentanaInventario from './VentanaInventario';
import VentanaOpciones from './VentanaOpciones';

const PREGUNTA_ABANDONAR = '¿Abandonar la partida? Todavía no se puede guardar: se pierde.';

/** Dibuja sobre el mapa la ventana abierta del store, si hay una. */
export default function CapaDeVentanas(): React.JSX.Element | null {

	const ventana: VentanaAbierta | null = useStore((state) => state.ventana);
	const history = useHistory();

	if (!ventana) return null;

	switch (ventana.tipo) {
		case 'inventario':
			return <VentanaInventario vista={ ventana } />;
		case 'menuContextual':
			return <MenuContextual menu={ ventana } />;
		case 'ayuda':
			return <VentanaAyuda />;
		case 'opciones':
			return <VentanaOpciones />;
		case 'abandonar':
			return (
				<DialogoDeConfirmacion
					pregunta={ PREGUNTA_ABANDONAR }
					alResponder={ (si) => {
						useStore.getState().setVentana(null);
						if (si) history.push('/');
					} }
				/>
			);
	}
}

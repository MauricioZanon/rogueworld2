import React from 'react';
import { useHistory } from 'react-router-dom';
import { VentanaAbierta, useStore } from '../../../store/store';
import DialogoDeConfirmacion from '../../componentes/DialogoDeConfirmacion';
import MenuContextual from './MenuContextual';
import VentanaAyuda from './VentanaAyuda';
import VentanaDescansar from './VentanaDescansar';
import VentanaEquipo from './VentanaEquipo';
import VentanaInventario from './VentanaInventario';
import VentanaOpciones from './VentanaOpciones';
import VentanaPersonaje from './VentanaPersonaje';
import VentanaRecogerParte from './VentanaRecogerParte';
import { Partida } from '../../../utils/partida/Partida';
import { MensajeConsola } from '../utils/MensajeConsola';

const PREGUNTA_ABANDONAR = '¿Guardar la partida y volver al menú?';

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
		case 'recogerParte':
			return <VentanaRecogerParte posicion={ ventana.posicion } />;
		case 'descansar':
			return <VentanaDescansar />;
		case 'equipo':
			return <VentanaEquipo />;
		case 'personaje':
			return <VentanaPersonaje />;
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
						if (!si) return;
						// Guarda y después vuelve (PART-4); si no se pudo guardar, sigue en el juego y dice por qué.
						Partida.guardar()
							.then(() => history.push('/'))
							.catch((error: Error) => useStore.getState().agregarMensajeALaConsola(
								MensajeConsola.aviso(`No se pudo guardar la partida: ${ error.message }`)
							));
					} }
				/>
			);
	}
}

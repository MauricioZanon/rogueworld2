import React from 'react';
import { useHistory } from 'react-router-dom';
import { VentanaAbierta, useStore } from '../../../store/store';
import Mapa from '../../../mapa/Mapa';
import DialogoDeConfirmacion from '../../componentes/DialogoDeConfirmacion';
import MenuContextual from './MenuContextual';
import VentanaAcciones from './VentanaAcciones';
import VentanaComercio from './VentanaComercio';
import VentanaContenedores from './VentanaContenedores';
import VentanaConversacion from './VentanaConversacion';
import VentanaCrafteo from './VentanaCrafteo';
import VentanaAyuda from './VentanaAyuda';
import VentanaDebug from './VentanaDebug';
import VentanaDescansar from './VentanaDescansar';
import VentanaEsperar from './VentanaEsperar';
import VentanaElegirParte from './VentanaElegirParte';
import VentanaEncargos from './VentanaEncargos';
import VentanaEnciclopedia from './VentanaEnciclopedia';
import VentanaEquipo from './VentanaEquipo';
import VentanaHechizos from './VentanaHechizos';
import VentanaInventario from './VentanaInventario';
import VentanaLecciones from './VentanaLecciones';
import VentanaMapa from './VentanaMapa';
import VentanaOpciones from './VentanaOpciones';
import VentanaOrdenes from './VentanaOrdenes';
import VentanaPersonaje from './VentanaPersonaje';
import VentanaPescar from './VentanaPescar';
import VentanaRecogerParte from './VentanaRecogerParte';
import VentanaTrabajo from './VentanaTrabajo';
import { Partida } from '../../../utils/partida/Partida';
import { MensajeConsola } from '../utils/MensajeConsola';
import { PREGUNTA_AGUA_SUCIA, PREGUNTA_BAJAR_AL_PROFUNDO, atacarConfirmado, beberAguaSucia, entrarAlFuego, intentar, preguntaParaEntrar } from '../controllers/accionesDelJugador';
import { preguntaComerPodrido, usarItem } from '../controllers/controlInventario';

const PREGUNTA_ABANDONAR = 'Save the game and go back to the menu?';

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
		case 'contenedores':
			return <VentanaContenedores vista={ ventana } />;
		case 'conversacion':
			return <VentanaConversacion posicion={ ventana.posicion } respuesta={ ventana.respuesta } />;
		case 'comercio':
			return <VentanaComercio vista={ ventana } />;
		case 'lecciones':
			return <VentanaLecciones posicion={ ventana.posicion } />;
		case 'atacarNeutral':
			return (
				<DialogoDeConfirmacion
					pregunta={ ventana.pregunta }
					alResponder={ (si) => {
						useStore.getState().setVentana(null);
						if (si) atacarConfirmado(ventana.accion, ventana.posicion, ventana.indice, ventana.hechizo);
					} }
				/>
			);
		case 'recogerParte':
			return <VentanaRecogerParte posicion={ ventana.posicion } />;
		case 'hechizos':
			return <VentanaHechizos />;
		case 'descansar':
			return <VentanaDescansar />;
		case 'esperar':
			return <VentanaEsperar />;
		case 'pescar':
			return <VentanaPescar posicion={ ventana.posicion } />;
		case 'equipo':
			return <VentanaEquipo />;
		case 'personaje':
			return <VentanaPersonaje />;
		case 'mapa':
			return <VentanaMapa inicial={ ventana.centro } />;
		case 'trabajo':
			return <VentanaTrabajo posicion={ ventana.posicion } />;
		case 'encargos':
			return <VentanaEncargos />;
		case 'ordenes':
			return <VentanaOrdenes />;
		case 'crafteo':
			return <VentanaCrafteo />;
		case 'enciclopedia':
			// Con el objetivo en la key: buscar otra cosa con la enciclopedia abierta arma la ventana de nuevo.
			return <VentanaEnciclopedia key={ JSON.stringify(ventana.objetivo ?? null) } />;
		case 'acciones':
			return <VentanaAcciones />;
		case 'ayuda':
			return <VentanaAyuda />;
		case 'opciones':
			return <VentanaOpciones />;
		case 'debug':
			// Con la posición del actor en la key: elegir otro actor arma un inspector nuevo.
			return <VentanaDebug key={ JSON.stringify(ventana.actor ?? null) } actor={ ventana.actor } />;
		case 'entrarAlFuego':
			return (
				<DialogoDeConfirmacion
					pregunta={ preguntaParaEntrar(ventana.posicion) }
					alResponder={ (si) => {
						useStore.getState().setVentana(null);
						if (si) entrarAlFuego(ventana.accion, ventana.posicion);
					} }
				/>
			);
		case 'bajarAlProfundo':
			return (
				<DialogoDeConfirmacion
					pregunta={ PREGUNTA_BAJAR_AL_PROFUNDO }
					alResponder={ (si) => {
						useStore.getState().setVentana(null);
						if (si) intentar(Mapa.obtenerTile(ventana.posicion), 'bajar', { confirmado: true });
					} }
				/>
			);
		case 'beberAguaSucia':
			return (
				<DialogoDeConfirmacion
					pregunta={ PREGUNTA_AGUA_SUCIA }
					alResponder={ (si) => {
						useStore.getState().setVentana(null);
						if (si) beberAguaSucia(ventana.posicion);
					} }
				/>
			);
		case 'comerPodrido':
			return (
				<DialogoDeConfirmacion
					pregunta={ preguntaComerPodrido(ventana.indice) }
					alResponder={ (si) => {
						useStore.getState().setVentana(null);
						if (si) usarItem(ventana.indice, { confirmado: true });
					} }
				/>
			);
		case 'elegirParte':
			return <VentanaElegirParte indice={ ventana.indice } />;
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
								MensajeConsola.aviso(`Couldn't save the game: ${ error.message }`)
							));
					} }
				/>
			);
	}
}

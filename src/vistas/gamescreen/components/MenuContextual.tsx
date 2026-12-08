import React from 'react';
import { IdAccion } from '../../../entidades/acciones/accionesPosibles';
import { MenuContextual as DatosDelMenu } from '../../../store/store';
import ListaDeOpciones from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { cerrarMenuContextual, elegirDelMenu, opcionesDelMenu, tituloDelMenu } from '../controllers/menuContextual';

/** Separación entre el cursor y el menú, en píxeles. */
const SEPARACION = 2;

type Props = { menu: DatosDelMenu };

/**
 * El menú del clic derecho (MOUSE-2): una ventana sin fondo junto al cursor, con lo que el jugador sabe del tile de
 * título y una lista con las acciones posibles. Escape, el botón o un clic fuera lo cierran. Como el juego está en
 * pausa mientras está abierto, las opciones se calculan al dibujarlo.
 */
export default function MenuContextual({ menu }: Props): React.JSX.Element {
	return (
		<Ventana
			titulo={ tituloDelMenu(menu.posicion) }
			alCerrar={ cerrarMenuContextual }
			junto={ { punto: menu.punto, separacion: SEPARACION } }
		>
			<ListaDeOpciones
				etiqueta="Acciones"
				opciones={ opcionesDelMenu(menu.posicion) }
				alElegir={ (opcion) => elegirDelMenu(menu.posicion, opcion.id as IdAccion) }
			/>
		</Ventana>
	);
}

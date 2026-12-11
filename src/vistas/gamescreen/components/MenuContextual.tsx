import React from 'react';
import { MenuContextual as DatosDelMenu } from '../../../store/store';
import ListaDeOpciones from '../../componentes/ListaDeOpciones';
import Ventana from '../../componentes/Ventana';
import { IdOpcionDelMenu, cerrarMenuContextual, elegirDelMenu, opcionesDelMenu, tituloDelMenu } from '../controllers/menuContextual';

/** Separación entre el cursor y el menú, en píxeles. */
const SEPARACION = 2;

type Props = { menu: DatosDelMenu };

/**
 * El menú del clic derecho (MOUSE-2): una ventana sin fondo junto al cursor (o centrada, si lo abrió el comando interactuar), con lo que el jugador sabe del tile de
 * título y una lista con las acciones posibles. Escape, el botón o un clic fuera lo cierran. Como el juego está en
 * pausa mientras está abierto, las opciones se calculan al dibujarlo.
 */
export default function MenuContextual({ menu }: Props): React.JSX.Element {
	return (
		<Ventana
			titulo={ tituloDelMenu(menu.posicion) }
			alCerrar={ cerrarMenuContextual }
			junto={ menu.punto ? { punto: menu.punto, separacion: SEPARACION } : undefined }
		>
			<ListaDeOpciones
				etiqueta="Actions"
				opciones={ opcionesDelMenu(menu.posicion) }
				alElegir={ (opcion) => elegirDelMenu(menu.posicion, opcion.id as IdOpcionDelMenu) }
			/>
		</Ventana>
	);
}

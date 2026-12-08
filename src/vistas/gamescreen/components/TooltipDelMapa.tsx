import React from 'react';
import { Tooltip, useStore } from '../../../store/store';
import { estiloJuntoAlCursor } from '../../componentes/juntoAlCursor';

/** Separación entre el cursor y el tooltip, en píxeles: más que la del menú, para no taparlo. */
const SEPARACION = 16;

/**
 * Lo que el jugador sabe del tile bajo el mouse (MOUSE-3), junto al cursor. Es HTML encima del canvas que no recibe
 * eventos. Con una ventana abierta no se muestra. Lo actualiza el game loop (`sincronizarTooltip`).
 */
export default function TooltipDelMapa(): React.JSX.Element | null {

	const tooltip: Tooltip | null = useStore((state) => state.tooltip);
	const hayVentana = useStore((state) => state.ventana !== null);

	if (!tooltip || hayVentana) return null;

	return (
		<div className="tooltip-del-mapa" role="tooltip" style={ estiloJuntoAlCursor(tooltip.punto, SEPARACION) }>
			{ tooltip.descripcion.map((linea, i) => <div key={ i }>{ linea }</div>) }
		</div>
	);
}

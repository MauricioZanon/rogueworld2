import React from 'react';
import { PosicionLocal } from '../../../mapa/Posicion';
import SelectorDeCantidad from '../../componentes/SelectorDeCantidad';
import Ventana from '../../componentes/Ventana';
import { cerrarRecogerParte, pilaParaRecogerParte, recogerParte } from '../controllers/menuContextual';

/** El peso con un decimal como máximo: las sumas de decimales dejan restos (0.30000000000000004). */
function redondear(peso: number): number {
	return Math.round(peso * 10) / 10;
}

type Props = { posicion: PosicionLocal };

/**
 * Cuántas unidades recoger de la pila de arriba del tile del jugador (PILI-4 de `specs/archivo/05-pilas-de-items.md`), desde el
 * menú contextual: el selector de cantidad, hasta lo que le entra, con el peso. Aceptar recoge; Escape la cierra. Como
 * el juego está en pausa mientras está abierta, la pila y el máximo se calculan al dibujarla.
 */
export default function VentanaRecogerParte({ posicion }: Props): React.JSX.Element | null {
	const pila = pilaParaRecogerParte(posicion);
	if (!pila) return null;
	const { item, maximo } = pila;
	return (
		<Ventana titulo="How many do you pick up?" alCerrar={ cerrarRecogerParte }>
			<div className="inventario-acciones-titulo">{ item.nombreConCantidad() }</div>
			<SelectorDeCantidad
				maximo={ maximo }
				detalle={ (cantidad) => `${ redondear(cantidad * item.pesoUnitario) } kg` }
				alConfirmar={ (cantidad) => recogerParte(posicion, cantidad) }
				alCancelar={ cerrarRecogerParte }
			/>
		</Ventana>
	);
}

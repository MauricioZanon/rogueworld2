import React, { useState } from 'react';
import { VistaInventario } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import SelectorDeCantidad from '../../componentes/SelectorDeCantidad';
import Ventana from '../../componentes/Ventana';
import { cerrarInventario, resolverTeclaDelInventario, soltarItem } from '../controllers/controlInventario';
import { teclasDe } from '../controllers/teclas';

/** El peso con un decimal como máximo: las sumas de decimales dejan restos (0.30000000000000004). */
function redondear(peso: number): number {
	return Math.round(peso * 10) / 10;
}

type Props = { vista: VistaInventario };

/**
 * El inventario (VENT-5): los items con sus letras y el peso. Viendo, elegir un item muestra sus acciones (por ahora,
 * soltar) en otra lista, que recibe las teclas antes que la de los items; soltando, elegirlo lo suelta. Soltar una pila
 * de más de una unidad pregunta cuántas con el selector de cantidad (PILI-3), que empieza en todas; Escape vuelve a la
 * lista. Cerrar (Escape, el botón o la tecla del inventario) vuelve al juego.
 */
export default function VentanaInventario({ vista }: Props): React.JSX.Element {

	const [elegido, setElegido] = useState<number | null>(null);
	/** El item del que se está eligiendo cuántas soltar. */
	const [soltando, setSoltando] = useState<number | null>(null);
	const itemElegido = elegido === null ? undefined : vista.items[elegido];
	const itemSoltando = soltando === null ? undefined : vista.items[soltando];

	const opciones: Opcion[] = vista.items.map((item, i) => ({
		id: String(i),
		letra: item.letra,
		texto: <><span style={ { color: item.color } }>{ item.simbolo }</span> { item.nombre }</>,
	}));

	const acciones: Opcion[] = [{ id: 'soltar', texto: 'Soltar', teclas: teclasDe('soltar') }];

	/** Un item suelto se suelta directo; de una pila, se pregunta cuántas. */
	function soltar(indice: number): void {
		if (vista.items[indice]?.cantidad > 1) {
			setSoltando(indice);
		} else {
			soltarItem(indice);
		}
	}

	function elegirItem(opcion: Opcion): void {
		const indice = Number(opcion.id);
		if (vista.modo === 'soltar') {
			soltar(indice);
		} else {
			setElegido(indice);
		}
	}

	function soltarCantidad(cantidad: number): void {
		const indice = soltando;
		setSoltando(null);
		soltarItem(indice, cantidad);
	}

	return (
		<Ventana
			titulo={ vista.modo === 'soltar' ? '¿Qué sueltas?' : 'Inventario' }
			alCerrar={ cerrarInventario }
			alPresionarTecla={ (tecla) => resolverTeclaDelInventario(tecla, vista.modo) }
		>
			<div className="inventario-peso" title={ vista.explicacionPeso }>Peso: { redondear(vista.peso) } / { vista.pesoMaximo } kg</div>
			{ vista.items.length === 0
				? <div>No llevas nada.</div>
				: <ListaDeOpciones etiqueta="Items" opciones={ opciones } alElegir={ elegirItem } /> }
			{ itemSoltando && (
				<div className="inventario-acciones">
					<div className="inventario-acciones-titulo">¿Cuántas sueltas? ({ itemSoltando.nombre })</div>
					{ /* Con la key, al elegir otra pila el selector vuelve a empezar en todas. */ }
					<SelectorDeCantidad
						key={ soltando }
						maximo={ itemSoltando.cantidad }
						detalle={ (cantidad) => `${ redondear(cantidad * itemSoltando.pesoUnitario) } kg` }
						alConfirmar={ soltarCantidad }
						alCancelar={ () => setSoltando(null) }
					/>
				</div>
			) }
			{ !itemSoltando && vista.modo === 'ver' && itemElegido && (
				<div className="inventario-acciones">
					<div className="inventario-acciones-titulo">{ itemElegido.nombre }:</div>
					{ /* Con la key, al elegir otro item la lista vuelve a montarse con su primera acción resaltada. */ }
					<ListaDeOpciones key={ elegido } etiqueta="Acciones" opciones={ acciones } alElegir={ () => soltar(elegido) } />
				</div>
			) }
		</Ventana>
	);
}

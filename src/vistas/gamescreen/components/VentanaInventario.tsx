import React, { useState } from 'react';
import { VerboDeUso } from '../../../datos/esquemas/componentes';
import { VistaInventario } from '../../../store/store';
import ListaDeOpciones, { Opcion } from '../../componentes/ListaDeOpciones';
import SelectorDeCantidad from '../../componentes/SelectorDeCantidad';
import Ventana from '../../componentes/Ventana';
import { equiparItem } from '../controllers/controlEquipo';
import { cerrarInventario, resolverTeclaDelInventario, soltarItem, usarItem } from '../controllers/controlInventario';
import { IdComando, teclasDe } from '../controllers/teclas';

/** El peso con un decimal como máximo: las sumas de decimales dejan restos (0.30000000000000004). */
function redondear(peso: number): number {
	return Math.round(peso * 10) / 10;
}

type Props = { vista: VistaInventario };

const TITULOS: Record<VistaInventario['modo'], string> = {
	ver: 'Inventario',
	soltar: '¿Qué sueltas?',
	usar: '¿Qué usas?',
	comer: '¿Qué comes o bebes?',
};

/** Cómo se llama la acción de uso de cada verbo, y el comando cuyas teclas la eligen (USOI-3). */
const ACCIONES_DE_USO: Record<VerboDeUso, { texto: string; comando: IdComando }> = {
	comer: { texto: 'Comer', comando: 'comer' },
	beber: { texto: 'Beber', comando: 'comer' },
	usar: { texto: 'Usar', comando: 'usar' },
};

/**
 * El inventario (VENT-5): los items con sus letras y el peso; al resaltar uno se ve su descripción (USOI-4). Viendo,
 * elegir un item muestra sus acciones (comer, beber o usar, si es usable (USOI-3); equipar, si es equipable, con lo
 * que cambiaría mientras está resaltada (EQI-3, EQI-4), y soltar) en otra lista, que recibe las teclas antes que la de
 * los items; soltando, elegirlo lo suelta; usando o comiendo, solo están los usables o lo que se come y se bebe
 * (los que no se pueden usar ahora, deshabilitados con el motivo), y elegirlo lo usa (USOI-2). Soltar una pila de más
 * de una unidad pregunta cuántas con el selector de cantidad (PILI-3), que empieza en todas; Escape vuelve a la lista.
 * Cerrar (Escape, el botón o la tecla del inventario) vuelve al juego.
 * `elegido` y `soltando` son posiciones en el inventario (`ItemMostrado.indice`).
 */
export default function VentanaInventario({ vista }: Props): React.JSX.Element {

	const [elegido, setElegido] = useState<number | null>(null);
	/** El item del que se está eligiendo cuántas soltar. */
	const [soltando, setSoltando] = useState<number | null>(null);
	const itemElegido = vista.items.find((item) => item.indice === elegido);
	const itemSoltando = vista.items.find((item) => item.indice === soltando);
	const usando = vista.modo === 'usar' || vista.modo === 'comer';

	const opciones: Opcion[] = vista.items.map((item) => ({
		id: String(item.indice),
		letra: item.letra,
		texto: <><span style={ { color: item.color } }>{ item.simbolo }</span> { item.nombre }</>,
		detalle: item.descripcion,
		...(usando ? { motivo: item.uso?.motivo } : {}),
	}));

	const accionDeUso = itemElegido?.uso && ACCIONES_DE_USO[itemElegido.uso.verbo];
	const acciones: Opcion[] = [
		...(accionDeUso
			? [{ id: 'usar', texto: accionDeUso.texto, teclas: teclasDe(accionDeUso.comando), motivo: itemElegido.uso.motivo }]
			: []),
		...(itemElegido?.comparacion
			? [{ id: 'equipar', texto: 'Equipar', teclas: teclasDe('equipo'), detalle: itemElegido.comparacion }]
			: []),
		{ id: 'soltar', texto: 'Soltar', teclas: teclasDe('soltar') },
	];

	function elegirAccion(opcion: Opcion): void {
		if (opcion.id === 'usar') {
			usarItem(elegido);
		} else if (opcion.id === 'equipar') {
			equiparItem(elegido);
		} else {
			soltar(elegido);
		}
	}

	/** Un item suelto se suelta directo; de una pila, se pregunta cuántas. */
	function soltar(indice: number): void {
		if (vista.items.find((item) => item.indice === indice)?.cantidad > 1) {
			setSoltando(indice);
		} else {
			soltarItem(indice);
		}
	}

	function elegirItem(opcion: Opcion): void {
		const indice = Number(opcion.id);
		if (vista.modo === 'soltar') {
			soltar(indice);
		} else if (usando) {
			usarItem(indice);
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
			titulo={ TITULOS[vista.modo] }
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
					<ListaDeOpciones key={ elegido } etiqueta="Acciones" opciones={ acciones } alElegir={ elegirAccion } />
				</div>
			) }
		</Ventana>
	);
}

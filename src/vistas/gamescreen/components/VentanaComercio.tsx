import React, { useState } from 'react';
import { ItemEnVenta, VistaComercio } from '../../../store/store';
import SelectorDeCantidad from '../../componentes/SelectorDeCantidad';
import Ventana from '../../componentes/Ventana';
import { comprarItem, venderItem } from '../controllers/controlComercio';
import { volverALaConversacion } from '../controllers/conversacion';
import { Tecla } from '../controllers/teclas';

type Columna = 'jugador' | 'mercader';

const ARRIBA: Tecla[] = ['ArrowUp', 'Numpad8'];
const ABAJO: Tecla[] = ['ArrowDown', 'Numpad2'];
const IZQUIERDA: Tecla[] = ['ArrowLeft', 'Numpad4'];
const DERECHA: Tecla[] = ['ArrowRight', 'Numpad6'];

type Props = { vista: VistaComercio };

function monedas(cantidad: number): string {
	return `${ cantidad } ${ cantidad === 1 ? 'coin' : 'coins' }`;
}

/**
 * La pantalla de comercio (ALDI-3 de `specs/archivo/aldeas-npc-y-comercio.md`): a la izquierda lo que lleva el jugador, que vende, y a la
 * derecha lo que vende el mercader, cada columna con las monedas de su dueño y cada item con su precio por unidad
 * (`60 c`), deshabilitado con el motivo si no se puede. Las flechas mueven el resaltado y cambian de columna (también el
 * mouse); Enter o un clic compran o venden, y de una pila el selector pregunta cuántas y dice el precio. Cada operación
 * es un turno, pero la pantalla sigue abierta: el controlador la vuelve a armar. Cerrarla vuelve a la conversación.
 */
export default function VentanaComercio({ vista }: Props): React.JSX.Element {

	const [columna, setColumna] = useState<Columna>('mercader');
	const [resaltados, setResaltados] = useState<Record<Columna, number>>({ jugador: 0, mercader: 0 });
	const [eligiendo, setEligiendo] = useState<{ columna: Columna; item: ItemEnVenta } | null>(null);
	const [motivo, setMotivo] = useState<string | null>(null);

	const listas: Record<Columna, ItemEnVenta[]> = { jugador: vista.jugador.items, mercader: vista.mercader.items };
	const indice = (de: Columna): number => Math.max(0, Math.min(resaltados[de], listas[de].length - 1));
	const resaltado = listas[columna][indice(columna)];

	function resaltar(de: Columna, i: number): void {
		setColumna(de);
		setResaltados((anteriores) => ({ ...anteriores, [de]: i }));
	}

	function operar(de: Columna, item: ItemEnVenta, cantidad?: number): void {
		if (de === 'mercader') {
			comprarItem(item.indice, cantidad);
		} else {
			venderItem(item.indice, cantidad);
		}
	}

	function elegir(de: Columna, item: ItemEnVenta | undefined): void {
		if (!item) return;
		setMotivo(item.motivo ?? null);
		if (item.motivo) return;
		if (item.maximo > 1) {
			setEligiendo({ columna: de, item });
		} else {
			operar(de, item, 1);
		}
	}

	function resolverTecla(tecla: Tecla): boolean {
		if (ARRIBA.includes(tecla) || ABAJO.includes(tecla)) {
			const largo = listas[columna].length;
			if (largo) resaltar(columna, (indice(columna) + (ARRIBA.includes(tecla) ? -1 : 1) + largo) % largo);
		} else if (IZQUIERDA.includes(tecla)) {
			setColumna('jugador');
		} else if (DERECHA.includes(tecla)) {
			setColumna('mercader');
		} else if (tecla === 'Enter') {
			elegir(columna, resaltado);
		} else {
			return false;
		}
		return true;
	}

	function columnaDeItems(de: Columna, titulo: string, encabezado: string, vacia: string): React.JSX.Element {
		const items = listas[de];
		return (
			<div className={ 'contenedores-columna' + (columna === de ? ' activa' : '') } onMouseEnter={ () => setColumna(de) }>
				<div className="contenedores-titulo">{ titulo }</div>
				<div className="contenedores-peso">{ encabezado }</div>
				{ items.length === 0
					? <div className="contenedores-vacia">{ vacia }</div>
					: (
						<ul role="listbox" aria-label={ titulo }>
							{ items.map((item, i) => (
								<li
									key={ `${ item.indice }-${ item.nombre }` }
									role="option"
									aria-selected={ columna === de && i === indice(de) }
									aria-disabled={ item.motivo ? true : undefined }
									title={ item.motivo }
									className={ 'opcion' + (columna === de && i === indice(de) ? ' resaltada' : '') + (item.motivo ? ' deshabilitada' : '') }
									onMouseEnter={ () => resaltar(de, i) }
									onClick={ () => {
										resaltar(de, i);
										elegir(de, item);
									} }
								>
									<span style={ { color: item.color } }>{ item.simbolo }</span> { item.nombre }
									<span className="comercio-precio">{ item.precioUnitario ? `${ item.precioUnitario } c` : '—' }</span>
								</li>
							)) }
						</ul>
					) }
			</div>
		);
	}

	return (
		<Ventana titulo={ `Trade with ${ vista.titulo }` } clase="ventana-contenedores" alCerrar={ () => volverALaConversacion(vista.posicion) } alPresionarTecla={ resolverTecla }>
			<div className="contenedores-columnas">
				{ columnaDeItems('jugador', 'You (sell)', monedas(vista.jugador.monedas), 'You have nothing to sell.') }
				{ columnaDeItems('mercader', `${ vista.titulo } (buy)`, monedas(vista.mercader.monedas), 'Nothing for sale.') }
			</div>
			{ eligiendo && (
				<div className="inventario-acciones">
					<div className="inventario-acciones-titulo">How many? ({ eligiendo.item.nombre })</div>
					<SelectorDeCantidad
						key={ `${ eligiendo.columna }-${ eligiendo.item.indice }` }
						maximo={ eligiendo.item.maximo }
						detalle={ (cantidad) => monedas(cantidad * eligiendo.item.precioUnitario) }
						alConfirmar={ (cantidad) => {
							setEligiendo(null);
							operar(eligiendo.columna, eligiendo.item, cantidad);
						} }
						alCancelar={ () => setEligiendo(null) }
					/>
				</div>
			) }
			{ !eligiendo && resaltado && (
				<div className="lista-detalle" aria-live="polite">
					{ resaltado.descripcion.map((linea) => <div key={ linea }>{ linea }</div>) }
				</div>
			) }
			{ motivo && <div role="status" className="lista-motivo">{ motivo }</div> }
		</Ventana>
	);
}

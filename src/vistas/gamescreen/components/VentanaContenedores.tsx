import React, { useState } from 'react';
import { ItemParaPasar, VistaContenedores } from '../../../store/store';
import SelectorDeCantidad from '../../componentes/SelectorDeCantidad';
import { TECLA_PESTAÑA, pasoDePestaña } from '../../componentes/tabs';
import Ventana from '../../componentes/Ventana';
import {
	cerrarContenedores, elegirLugar, lugarAlPaso, pasarAlInventario, pasarAlLugar, tomarTodo
} from '../controllers/controlContenedores';
import { Tecla, comandoDeTecla, mostrarTecla, teclaVisible } from '../controllers/teclas';

/** El peso con un decimal como máximo. */
function redondear(peso: number): number {
	return Math.round(peso * 10) / 10;
}

type Columna = 'inventario' | 'lugar';

const ARRIBA: Tecla[] = ['ArrowUp', 'Numpad8'];
const ABAJO: Tecla[] = ['ArrowDown', 'Numpad2'];
const IZQUIERDA: Tecla[] = ['ArrowLeft', 'Numpad4'];
const DERECHA: Tecla[] = ['ArrowRight', 'Numpad6'];

type Props = { vista: VistaContenedores };

/**
 * La pantalla de dos columnas de los contenedores (CTI-2, CTI-3 de `specs/archivo/24-contenedores.md`): a la izquierda el
 * inventario y a la derecha el lugar elegido (el suelo o un contenedor), con una pestaña por lugar (un clic, Tab o Shift+Tab). Las
 * flechas arriba y abajo mueven el resaltado en la columna activa, izquierda y derecha cambian de columna (también el
 * mouse). Enter o un clic pasan el item resaltado al otro lado; de una pila, preguntan cuántas con el selector. La
 * tecla de recoger o `Take all` pasan todo lo del lugar. Lo que no entra está deshabilitado con el motivo. Cada pasada
 * es un turno, pero la pantalla sigue abierta: el controlador la vuelve a armar.
 */
export default function VentanaContenedores({ vista }: Props): React.JSX.Element {

	const [columna, setColumna] = useState<Columna>('lugar');
	const [resaltados, setResaltados] = useState<Record<Columna, number>>({ inventario: 0, lugar: 0 });
	/** La pila de la que se elige cuántas pasar. */
	const [eligiendo, setEligiendo] = useState<{ columna: Columna; item: ItemParaPasar } | null>(null);
	const [motivo, setMotivo] = useState<string | null>(null);

	const lugar = vista.lugares[vista.elegido];
	const listas: Record<Columna, ItemParaPasar[]> = { inventario: vista.inventario.items, lugar: lugar?.items ?? [] };
	// Si la lista se achicó (se pasó el último), el resaltado queda en el último.
	const indice = (de: Columna): number => Math.max(0, Math.min(resaltados[de], listas[de].length - 1));
	const resaltado = listas[columna][indice(columna)];

	function resaltar(de: Columna, i: number): void {
		setColumna(de);
		setResaltados((anteriores) => ({ ...anteriores, [de]: i }));
	}

	function pasar(de: Columna, item: ItemParaPasar, cantidad?: number): void {
		if (de === 'lugar') {
			pasarAlInventario(item.indice, cantidad);
		} else {
			pasarAlLugar(item.indice, cantidad);
		}
	}

	/** Un item suelto (o una pila de la que entra una sola) pasa directo; de una pila, se pregunta cuántas. */
	function elegir(de: Columna, item: ItemParaPasar | undefined): void {
		if (!item) return;
		setMotivo(item.motivo ?? null);
		if (item.motivo) return;
		if (item.maximo > 1) {
			setEligiendo({ columna: de, item });
		} else {
			pasar(de, item);
		}
	}

	function cambiarDeLugar(i: number): void {
		setEligiendo(null);
		setMotivo(null);
		setResaltados((anteriores) => ({ ...anteriores, lugar: 0 }));
		elegirLugar(i);
	}

	function resolverTecla(tecla: Tecla, evento: KeyboardEvent): boolean {
		const paso = pasoDePestaña(tecla, evento);
		const comando = comandoDeTecla(tecla);
		if (comando === 'transferir') {
			cerrarContenedores();
		} else if (comando === 'recoger') {
			tomarTodo();
		} else if (paso) {
			setEligiendo(null);
			setResaltados((anteriores) => ({ ...anteriores, lugar: 0 }));
			lugarAlPaso(paso);
		} else if (ARRIBA.includes(tecla) || ABAJO.includes(tecla)) {
			const largo = listas[columna].length;
			if (largo) resaltar(columna, (indice(columna) + (ARRIBA.includes(tecla) ? -1 : 1) + largo) % largo);
		} else if (IZQUIERDA.includes(tecla)) {
			setColumna('inventario');
		} else if (DERECHA.includes(tecla)) {
			setColumna('lugar');
		} else if (tecla === 'Enter') {
			elegir(columna, resaltado);
		} else {
			return false;
		}
		return true;
	}

	function columnaDeItems(de: Columna, titulo: string, encabezado: string, titleDelEncabezado?: string, vacia?: string): React.JSX.Element {
		const items = listas[de];
		return (
			<div className={ 'contenedores-columna' + (columna === de ? ' activa' : '') }>
				<div className="contenedores-titulo">{ titulo }</div>
				<div className="contenedores-peso" title={ titleDelEncabezado }>{ encabezado }</div>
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
									onClick={ () => {
										resaltar(de, i);
										elegir(de, item);
									} }
								>
									<span style={ { color: item.color } }>{ item.simbolo }</span> { item.nombre }
								</li>
							)) }
						</ul>
					) }
			</div>
		);
	}

	const capacidad = lugar?.capacidad ? `${ lugar.capacidad.peso } / ${ lugar.capacidad.maximo } kg` : '';

	return (
		<Ventana titulo="Move items" clase="ventana-contenedores" alCerrar={ cerrarContenedores } alPresionarTecla={ resolverTecla }>
			<div className="crafteo-categorias" role="tablist" aria-label="Places">
				{ vista.lugares.map((otro, i) => (
					<button
						key={ `${ otro.seguidor ?? '' } ${ otro.posicion.cx },${ otro.posicion.cy },${ otro.posicion.tx },${ otro.posicion.ty }` }
						role="tab"
						aria-selected={ i === vista.elegido }
						className={ 'crafteo-categoria' + (i === vista.elegido ? ' elegida' : '') }
						onClick={ () => cambiarDeLugar(i) }
					>
						{ otro.pestaña }
					</button>
				)) }
				<span className="crafteo-ayuda">({ mostrarTecla(TECLA_PESTAÑA) })</span>
			</div>
			<div className="contenedores-columnas">
				{ columnaDeItems(
					'inventario', 'You', `${ redondear(vista.inventario.peso) } / ${ vista.inventario.pesoMaximo } kg${ vista.inventario.encumbrance ? ` (${ vista.inventario.encumbrance })` : '' }`,
					vista.inventario.explicacionPeso, 'You aren\'t carrying anything.'
				) }
				{ columnaDeItems('lugar', lugar?.titulo ?? '', capacidad, undefined, lugar?.motivo ?? 'There\'s nothing here.') }
			</div>
			<div className="contenedores-botones">
				<button onClick={ tomarTodo } disabled={ !listas.lugar.length }>Take all ({ teclaVisible('recoger') })</button>
			</div>
			{ eligiendo && (
				<div className="inventario-acciones">
					<div className="inventario-acciones-titulo">How many? ({ eligiendo.item.nombre })</div>
					<SelectorDeCantidad
						key={ `${ eligiendo.columna }-${ eligiendo.item.indice }` }
						maximo={ eligiendo.item.maximo }
						detalle={ (cantidad) => `${ redondear(cantidad * eligiendo.item.pesoUnitario) } kg` }
						alConfirmar={ (cantidad) => {
							setEligiendo(null);
							pasar(eligiendo.columna, eligiendo.item, cantidad);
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

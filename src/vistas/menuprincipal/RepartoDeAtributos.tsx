import React, { useRef, useState } from 'react';
import { EleccionDePersonaje, conAtributo } from '../../entidades/creacion/creacion';
import { Tecla, teclaDeEvento } from '../gamescreen/controllers/teclas';
import { useTeclado } from '../componentes/useTeclado';
import { EXPLICACION_DE_LOS_ATRIBUTOS, filasDeAtributos } from './controlCreacion';

const ARRIBA: Tecla[] = ['ArrowUp', 'Numpad8'];
const ABAJO: Tecla[] = ['ArrowDown', 'Numpad2'];
const BAJAR: Tecla[] = ['ArrowLeft', 'Numpad4', '-', 'NumpadSubtract'];
const SUBIR: Tecla[] = ['ArrowRight', 'Numpad6', '+', 'NumpadAdd'];

type Props = {
	eleccion: EleccionDePersonaje;
	alCambiar: (eleccion: EleccionDePersonaje) => void;
};

/**
 * La pestaña de los atributos de la pantalla de creación (CRI-2 de `specs/archivo/creacion-de-personaje.md`): una fila por atributo con su
 * valor elegido (sin la raza), lo que cuesta, lo que hace y botones `−` y `+`, deshabilitados con el motivo. Con el teclado,
 * arriba y abajo eligen la fila e izquierda y derecha (o `-` y `+`) lo bajan y lo suben; si no se puede, el motivo se ve
 * debajo.
 */
export default function RepartoDeAtributos({ eleccion, alCambiar }: Props): React.JSX.Element {

	const filas = filasDeAtributos(eleccion);
	const [resaltada, setResaltada] = useState(0);
	const [motivo, setMotivo] = useState<string | null>(null);
	// Las teclas pueden llegar antes de que React vuelva a renderizar.
	const actual = useRef(resaltada);
	actual.current = resaltada;

	function resaltar(i: number): void {
		actual.current = i;
		setResaltada(i);
	}

	function cambiar(i: number, paso: 1 | -1): void {
		const fila = filas[i];
		resaltar(i);
		const motivoEnContra = paso > 0 ? fila.motivoParaSubir : fila.motivoParaBajar;
		setMotivo(motivoEnContra ?? null);
		if (motivoEnContra) return;
		alCambiar(conAtributo(eleccion, fila.stat, (eleccion.atributos?.[fila.stat] ?? 0) + paso));
	}

	useTeclado((evento) => {
		const tecla = teclaDeEvento(evento);
		if (ARRIBA.includes(tecla)) {
			resaltar((actual.current - 1 + filas.length) % filas.length);
			return true;
		}
		if (ABAJO.includes(tecla)) {
			resaltar((actual.current + 1) % filas.length);
			return true;
		}
		if (BAJAR.includes(tecla)) {
			cambiar(actual.current, -1);
			return true;
		}
		if (SUBIR.includes(tecla)) {
			cambiar(actual.current, 1);
			return true;
		}
		return false;
	});

	return (
		<div className="reparto-de-atributos">
			<ul role="listbox" aria-label="Attributes">
				{ filas.map((fila, i) => (
					<li
						key={ fila.stat }
						role="option"
						aria-selected={ i === resaltada }
						className={ 'opcion atributo' + (i === resaltada ? ' resaltada' : '') }
						onMouseEnter={ () => resaltar(i) }
					>
						<button
							className="atributo-boton"
							aria-label={ `Lower ${ fila.nombre }` }
							title={ fila.motivoParaBajar }
							disabled={ !!fila.motivoParaBajar }
							onClick={ () => cambiar(i, -1) }
						>−</button>
						<span className="atributo-nombre">{ fila.nombre }</span>
						<span className="atributo-valor">{ fila.valor }</span>
						<button
							className="atributo-boton"
							aria-label={ `Raise ${ fila.nombre }` }
							title={ fila.motivoParaSubir }
							disabled={ !!fila.motivoParaSubir }
							onClick={ () => cambiar(i, 1) }
						>+</button>
						<span className="atributo-costo">{ fila.diferencia }{ fila.costo ? ` (${ fila.costo })` : '' }</span>
					</li>
				)) }
			</ul>
			<div className="lista-detalle" aria-live="polite">{ filas[resaltada]?.descripcion }</div>
			{ motivo && <div role="status" className="lista-motivo">{ motivo }</div> }
			<div className="creacion-pista">{ EXPLICACION_DE_LOS_ATRIBUTOS }</div>
		</div>
	);
}

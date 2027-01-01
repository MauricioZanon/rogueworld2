import React, { useRef, useState } from 'react';
import { Tecla, mostrarTecla, teclaDeEvento } from '../gamescreen/controllers/teclas';
import { useTeclado } from './useTeclado';

/** Una opción de una `ListaDeOpciones`. */
export type Opcion = {
	/** Único en la lista: es la `key` de React. */
	id: string;
	texto: React.ReactNode;
	/** La letra con que se elige (`a`), si tiene. */
	letra?: string;
	/** Las teclas del comando que hace lo mismo (`teclasDe('soltar')`): se muestra la primera y cualquiera la elige. */
	teclas?: readonly Tecla[];
	/** Si no se puede elegir ahora, por qué, en una frase para el jugador. */
	motivo?: string;
	/** El grupo de la opción: se muestra un encabezado antes de la primera de cada grupo. */
	grupo?: string;
	/**
	 * Más información sobre la opción (qué cambia si se equipa un item): se ve debajo de la lista mientras está
	 * resaltada, con un clic o con las flechas. Una línea puede llevar formato (el símbolo de una entrada de la
	 * enciclopedia, en su color).
	 */
	detalle?: readonly React.ReactNode[];
};

type Props = {
	/** Para los lectores de pantalla: qué se elige ("Items", "Acciones"). */
	etiqueta: string;
	opciones: Opcion[];
	alElegir: (opcion: Opcion) => void;
	/** La opción resaltada al montarse; por defecto, la primera. */
	inicial?: number;
	/**
	 * El detalle va en una columna al lado de la lista, siempre visible (también vacío, para que el tamaño no cambie), y la
	 * lista se desplaza sola: para listas largas con detalles largos (la pantalla del personaje). La ventana tiene que
	 * darle una altura (ver `.ventana-personaje`).
	 */
	detalleAlLado?: boolean;
	/** El `detalle` ya dice por qué no se puede: el motivo no va al lado de cada opción deshabilitada (sigue en su `title` y al elegirla). */
	motivosEnElDetalle?: boolean;
};

const ARRIBA: Tecla[] = ['ArrowUp', 'Numpad8'];
const ABAJO: Tecla[] = ['ArrowDown', 'Numpad2'];

/**
 * Una lista para elegir (VENT-1): con un clic, con la letra o la tecla de una opción, o con las flechas (y el 8 y el 2
 * del numpad) y Enter. La opción resaltada sigue a las flechas y a los clics, no al mouse que pasa por encima. Una opción con `motivo` está deshabilitada:
 * el motivo se ve a su lado, en gris, y elegirla no la elige, solo lo repite debajo de la lista. El `detalle` de la
 * opción resaltada se ve debajo de la lista.
 */
export default function ListaDeOpciones({ etiqueta, opciones, alElegir, inicial = 0, detalleAlLado = false, motivosEnElDetalle = false }: Props): React.JSX.Element {

	const [resaltada, setResaltada] = useState(inicial);
	const [motivo, setMotivo] = useState<string | null>(null);
	// Si la lista se achicó, la resaltada pasa a la última.
	const indice = Math.max(0, Math.min(resaltada, opciones.length - 1));
	// Las teclas pueden llegar antes de que React vuelva a renderizar: la resaltada se lee de acá.
	const indiceActual = useRef(indice);
	indiceActual.current = indice;
	const lista = useRef<HTMLUListElement>(null);

	function resaltar(i: number): void {
		indiceActual.current = i;
		setResaltada(i);
	}

	function elegir(i: number): void {
		const opcion = opciones[i];
		if (!opcion) return;
		resaltar(i);
		setMotivo(opcion.motivo ?? null);
		if (!opcion.motivo) alElegir(opcion);
	}

	/** Con las flechas, la resaltada se lleva a la vista si la lista se desplaza (con un clic ya se ve). */
	function mover(paso: number): void {
		if (opciones.length === 0) return;
		const i = (indiceActual.current + paso + opciones.length) % opciones.length;
		resaltar(i);
		// jsdom no tiene `scrollIntoView`.
		lista.current?.querySelectorAll('[role="option"]')[i]?.scrollIntoView?.({ block: 'nearest' });
	}

	useTeclado((evento) => {
		const tecla = teclaDeEvento(evento);
		if (ARRIBA.includes(tecla)) {
			mover(-1);
			return true;
		}
		if (ABAJO.includes(tecla)) {
			mover(1);
			return true;
		}
		if (tecla === 'Enter') {
			elegir(indiceActual.current);
			return true;
		}
		const i = opciones.findIndex((opcion) => opcion.letra === tecla || opcion.teclas?.includes(tecla));
		if (i < 0) return false;
		elegir(i);
		return true;
	});

	return (
		<div className={ 'lista-de-opciones' + (detalleAlLado ? ' detalle-al-lado' : '') }>
			<ul role="listbox" aria-label={ etiqueta } ref={ lista }>
				{ opciones.map((opcion, i) => (
					<React.Fragment key={ opcion.id }>
						{ opcion.grupo && opcion.grupo !== opciones[i - 1]?.grupo && (
							<li role="presentation" className="opcion-grupo">{ opcion.grupo }</li>
						) }
						<li
							role="option"
							aria-selected={ i === indice }
							aria-disabled={ opcion.motivo ? true : undefined }
							title={ opcion.motivo }
							className={ 'opcion' + (i === indice ? ' resaltada' : '') + (opcion.motivo ? ' deshabilitada' : '') }
							onClick={ () => elegir(i) }
						>
							{ opcion.letra && <span className="opcion-letra">{ opcion.letra }) </span> }
							<span className="opcion-texto">{ opcion.texto }</span>
							{ opcion.teclas?.length > 0 && <span className="opcion-tecla"> ({ mostrarTecla(opcion.teclas[0]) })</span> }
							{ opcion.motivo && !motivosEnElDetalle && <span className="opcion-motivo"> { opcion.motivo }</span> }
						</li>
					</React.Fragment>
				)) }
			</ul>
			{ (detalleAlLado || opciones[indice]?.detalle?.length > 0) && (
				<div className="lista-detalle" aria-live="polite">
					{ (opciones[indice]?.detalle ?? []).map((linea, i) => <div key={ i }>{ linea }</div>) }
				</div>
			) }
			{ motivo && <div role="status" className="lista-motivo">{ motivo }</div> }
		</div>
	);
}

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
};

type Props = {
	/** Para los lectores de pantalla: qué se elige ("Items", "Acciones"). */
	etiqueta: string;
	opciones: Opcion[];
	alElegir: (opcion: Opcion) => void;
	/** La opción resaltada al montarse; por defecto, la primera. */
	inicial?: number;
};

const ARRIBA: Tecla[] = ['ArrowUp', 'Numpad8'];
const ABAJO: Tecla[] = ['ArrowDown', 'Numpad2'];

/**
 * Una lista para elegir (VENT-1): con un clic, con la letra o la tecla de una opción, o con las flechas (y el 8 y el 2
 * del numpad) y Enter. La opción resaltada sigue al mouse y a las flechas. Una opción con `motivo` está deshabilitada:
 * el motivo se ve a su lado, en gris, y elegirla no la elige, solo lo repite debajo de la lista.
 */
export default function ListaDeOpciones({ etiqueta, opciones, alElegir, inicial = 0 }: Props): React.JSX.Element {

	const [resaltada, setResaltada] = useState(inicial);
	const [motivo, setMotivo] = useState<string | null>(null);
	// Si la lista se achicó, la resaltada pasa a la última.
	const indice = Math.max(0, Math.min(resaltada, opciones.length - 1));
	// Las teclas pueden llegar antes de que React vuelva a renderizar: la resaltada se lee de acá.
	const indiceActual = useRef(indice);
	indiceActual.current = indice;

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

	function mover(paso: number): void {
		if (opciones.length === 0) return;
		resaltar((indiceActual.current + paso + opciones.length) % opciones.length);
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
		<div className="lista-de-opciones">
			<ul role="listbox" aria-label={ etiqueta }>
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
							onMouseEnter={ () => resaltar(i) }
							onClick={ () => elegir(i) }
						>
							{ opcion.letra && <span className="opcion-letra">{ opcion.letra }) </span> }
							<span className="opcion-texto">{ opcion.texto }</span>
							{ opcion.teclas?.length > 0 && <span className="opcion-tecla"> ({ mostrarTecla(opcion.teclas[0]) })</span> }
							{ opcion.motivo && <span className="opcion-motivo"> { opcion.motivo }</span> }
						</li>
					</React.Fragment>
				)) }
			</ul>
			{ motivo && <div role="status" className="lista-motivo">{ motivo }</div> }
		</div>
	);
}

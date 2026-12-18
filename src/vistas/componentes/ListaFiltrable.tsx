import React, { useState } from 'react';
import ListaDeOpciones, { Opcion } from './ListaDeOpciones';
import { useTeclado } from './useTeclado';

/** Una opción de una `ListaFiltrable`: con el texto por el que se busca, si `texto` no es un texto simple. */
export type OpcionFiltrable = Opcion & { busqueda?: string };

type Props = {
	etiqueta: string;
	opciones: OpcionFiltrable[];
	alElegir: (opcion: OpcionFiltrable) => void;
	detalleAlLado?: boolean;
	/** La opción resaltada al montarse, sin filtro (con uno, la primera de las que quedan). */
	inicial?: number;
};

/** Sin mayúsculas ni tildes: `Espadá` y `ESPADA` son `espada`. */
export function normalizar(texto: string): string {
	return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Las opciones cuyo texto (o `busqueda`) contiene lo buscado, sin mayúsculas ni tildes; sin buscar nada, todas. */
export function filtrarOpciones<T extends OpcionFiltrable>(opciones: T[], buscado: string): T[] {
	const normalizado = normalizar(buscado.trim());
	if (!normalizado) return opciones;
	return opciones.filter((opcion) => {
		const texto = opcion.busqueda ?? (typeof opcion.texto === 'string' ? opcion.texto : '');
		return normalizar(texto).includes(normalizado);
	});
}

/**
 * Una `ListaDeOpciones` con un filtro (DBG-4 de `specs/archivo/menu-de-debug.md`): lo que se escribe filtra las opciones por nombre
 * mientras se escribe, y Retroceso borra. Las flechas y Enter siguen moviendo y eligiendo, así que las opciones no tienen
 * letras. Para las listas largas del menú de debug (items, actores, efectos).
 */
export default function ListaFiltrable({ etiqueta, opciones, alElegir, detalleAlLado, inicial = 0 }: Props): React.JSX.Element {

	const [buscado, setBuscado] = useState('');
	const filtradas = filtrarOpciones(opciones, buscado);

	// Se monta después que la lista (que es su hijo), así que recibe las teclas antes: se queda solo con las que escriben.
	useTeclado((evento) => {
		if (evento.key === 'Backspace') {
			setBuscado((anterior) => anterior.slice(0, -1));
			return true;
		}
		if (evento.key?.length === 1) {
			setBuscado((anterior) => anterior + evento.key);
			return true;
		}
		return false;
	});

	return (
		<div className="lista-filtrable">
			<div className="crafteo-busqueda" aria-live="polite">
				Search: <span className="crafteo-texto-buscado">{ buscado }</span>
				<span className="crafteo-ayuda">{ buscado ? ' (Backspace deletes)' : ' type to filter' }</span>
			</div>
			{ filtradas.length > 0
				? <ListaDeOpciones key={ buscado } etiqueta={ etiqueta } opciones={ filtradas } alElegir={ alElegir } detalleAlLado={ detalleAlLado } inicial={ buscado ? 0 : inicial } />
				: <div className="lista-motivo">Nothing matches.</div> }
		</div>
	);
}

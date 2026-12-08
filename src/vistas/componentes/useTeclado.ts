import { createContext, useContext, useEffect, useRef } from 'react';
import { capturarTeclado } from './teclado';

/** Atiende una tecla y devuelve si la usó. */
export type ManejadorDeTecla = (evento: KeyboardEvent) => boolean;

/** Cómo captura el teclado un componente: devuelve la función para soltarlo. */
export type Capturar = (manejador: ManejadorDeTecla) => () => void;

/**
 * Fuera de una ventana, un componente es dueño de todo el teclado (`capturarTeclado`). Si usa una tecla, se evita lo
 * que haría el navegador con ella (por ejemplo, que Enter active el botón que tiene el foco).
 */
const capturarSolo: Capturar = (manejador) => capturarTeclado((evento) => {
	if (manejador(evento)) evento.preventDefault();
});

/** Una `Ventana` reemplaza la captura para su contenido: les pasa a sus listas las teclas que recibe. */
export const ContextoDeTeclado = createContext<Capturar>(capturarSolo);

/**
 * El componente recibe las teclas mientras está montado: todas, o dentro de una ventana, las que le pasa la ventana.
 * Captura una sola vez, al montarse (capturar en cada render cambiaría el orden de la pila); el manejador puede
 * cambiar en cada render y se usa siempre el último. Los atajos con ctrl, alt o meta son del navegador o de Electron.
 */
export function useTeclado(manejador: ManejadorDeTecla): void {
	const capturar = useContext(ContextoDeTeclado);
	const ultimo = useRef(manejador);
	ultimo.current = manejador;
	useEffect(() => capturar((evento) => {
		if (evento.ctrlKey || evento.altKey || evento.metaKey) return false;
		return ultimo.current(evento);
	}), [capturar]);
}

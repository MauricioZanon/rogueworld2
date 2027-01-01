import React, { useCallback, useRef } from 'react';
import { TECLA_SALIR, Tecla, mostrarTecla, teclaDeEvento } from '../gamescreen/controllers/teclas';
import { PuntoEnElMapa } from '../../store/store';
import { estiloJuntoAlCursor } from './juntoAlCursor';
import { Capturar, ContextoDeTeclado, ManejadorDeTecla, useTeclado } from './useTeclado';

type PropsFondo = {
	alClic: () => void;
	/** Sin oscurecer el mapa (el menú contextual): igual tapa los clics. */
	transparente?: boolean;
	children: React.ReactNode;
};

/**
 * Cubre el mapa detrás de una ventana o un diálogo: el mapa no recibe clics mientras hay uno abierto, y un clic en el
 * fondo (fuera de la ventana), también con el botón derecho, lo cierra. Los clics dentro de la ventana no llegan hasta
 * acá. El clic derecho no abre el menú del navegador.
 */
export function FondoDeVentana({ alClic, transparente = false, children }: PropsFondo): React.JSX.Element {
	function alClicDerecho(evento: React.MouseEvent): void {
		evento.preventDefault();
		if (evento.target === evento.currentTarget) alClic();
	}
	return (
		<div
			className={ 'fondo-de-ventana' + (transparente ? ' transparente' : '') }
			data-testid="fondo-de-ventana"
			onClick={ alClic }
			onContextMenu={ alClicDerecho }
		>
			{ children }
		</div>
	);
}

/** Para que un clic dentro de la ventana no llegue al fondo, que la cerraría. */
function detener(evento: React.MouseEvent): void {
	evento.stopPropagation();
}

/** Un clic derecho dentro de la ventana no la cierra ni abre el menú del navegador. */
function detenerMenu(evento: React.MouseEvent): void {
	evento.preventDefault();
	evento.stopPropagation();
}

type Props = {
	titulo: string;
	alCerrar: () => void;
	/** Las teclas que no usó ninguna lista del contenido, con su evento (para saber si es con shift). Devuelve si la usó. */
	alPresionarTecla?: (tecla: Tecla, evento: KeyboardEvent) => boolean;
	/** Para abrirla junto al cursor (el menú contextual) en vez de centrada, sin oscurecer el mapa. */
	junto?: { punto: PuntoEnElMapa; separacion: number };
	/** Una clase más para la ventana, para darle un tamaño propio (`ventana-personaje`, `ventana-inventario`). */
	clase?: string;
	children: React.ReactNode;
};

/**
 * Una ventana centrada sobre el mapa (VENT-2), con título, un botón para cerrarla que muestra su tecla y el contenido.
 * Con `junto`, en cambio, se abre junto al cursor y el mapa se sigue viendo. Mientras está abierta es la dueña del
 * teclado (VENT-4): las teclas van primero a los componentes de su contenido que usan `useTeclado` (el último que se
 * montó primero; si no la usa, al anterior); si ninguno la usa, Escape la cierra, y el resto va a `alPresionarTecla`.
 * Así, un paso dentro de la ventana (pedir una tecla, una confirmación) puede usar Escape para cancelar sin cerrarla.
 * Ninguna tecla llega al juego. La pausa del juego depende de que la ventana esté en el store (`avanzarElJuego`), no de
 * este componente.
 */
export default function Ventana({ titulo, alCerrar, alPresionarTecla, junto, clase, children }: Props): React.JSX.Element {

	const delContenido = useRef<ManejadorDeTecla[]>([]);
	const capturarParaElContenido: Capturar = useCallback((manejador) => {
		delContenido.current.push(manejador);
		return () => {
			delContenido.current = delContenido.current.filter((otro) => otro !== manejador);
		};
	}, []);

	useTeclado((evento) => {
		for (const manejador of [...delContenido.current].reverse()) {
			if (manejador(evento)) return true;
		}
		const tecla = teclaDeEvento(evento);
		if (tecla === TECLA_SALIR) {
			alCerrar();
			return true;
		}
		return alPresionarTecla?.(tecla, evento) ?? false;
	});

	return (
		<FondoDeVentana alClic={ alCerrar } transparente={ !!junto }>
			<div
				className={ 'ventana' + (junto ? ' junto-al-cursor' : '') + (clase ? ` ${ clase }` : '') }
				style={ junto ? estiloJuntoAlCursor(junto.punto, junto.separacion) : undefined }
				role="dialog"
				aria-modal="true"
				aria-label={ titulo }
				onClick={ detener }
				onContextMenu={ detenerMenu }
			>
				<div className="ventana-encabezado">
					<span className="ventana-titulo">{ titulo }</span>
					<button className="ventana-cerrar" aria-label={ `Close (${ mostrarTecla(TECLA_SALIR) })` } onClick={ alCerrar }>
						× { mostrarTecla(TECLA_SALIR) }
					</button>
				</div>
				<ContextoDeTeclado.Provider value={ capturarParaElContenido }>
					{ children }
				</ContextoDeTeclado.Provider>
			</div>
		</FondoDeVentana>
	);
}

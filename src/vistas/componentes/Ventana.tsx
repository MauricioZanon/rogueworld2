import React, { useCallback, useRef } from 'react';
import { TECLA_SALIR, Tecla, mostrarTecla, teclaDeEvento } from '../gamescreen/controllers/teclas';
import { Capturar, ContextoDeTeclado, ManejadorDeTecla, useTeclado } from './useTeclado';

type PropsFondo = {
	alClic: () => void;
	children: React.ReactNode;
};

/**
 * Cubre el mapa detrás de una ventana o un diálogo: el mapa no recibe clics mientras hay uno abierto, y un clic en el
 * fondo (fuera de la ventana) lo cierra. Los clics dentro de la ventana no llegan hasta acá.
 */
export function FondoDeVentana({ alClic, children }: PropsFondo): React.JSX.Element {
	return (
		<div className="fondo-de-ventana" data-testid="fondo-de-ventana" onClick={ alClic }>
			{ children }
		</div>
	);
}

/** Para que un clic dentro de la ventana no llegue al fondo, que la cerraría. */
function detener(evento: React.MouseEvent): void {
	evento.stopPropagation();
}

type Props = {
	titulo: string;
	alCerrar: () => void;
	/** Las teclas que no usó ninguna lista del contenido. Devuelve si la usó. */
	alPresionarTecla?: (tecla: Tecla) => boolean;
	children: React.ReactNode;
};

/**
 * Una ventana centrada sobre el mapa (VENT-2), con título, un botón para cerrarla que muestra su tecla y el contenido.
 * Mientras está abierta es la dueña del teclado (VENT-4): Escape la cierra, y el resto de las teclas va a las listas
 * de su contenido (la última que se montó primero; si no la usa, a la anterior) y, si ninguna la usa, a
 * `alPresionarTecla`. Ninguna llega al juego. La pausa del juego depende de que la ventana esté en el store
 * (`avanzarElJuego`), no de este componente.
 */
export default function Ventana({ titulo, alCerrar, alPresionarTecla, children }: Props): React.JSX.Element {

	const delContenido = useRef<ManejadorDeTecla[]>([]);
	const capturarParaElContenido: Capturar = useCallback((manejador) => {
		delContenido.current.push(manejador);
		return () => {
			delContenido.current = delContenido.current.filter((otro) => otro !== manejador);
		};
	}, []);

	useTeclado((evento) => {
		const tecla = teclaDeEvento(evento);
		if (tecla === TECLA_SALIR) {
			alCerrar();
			return true;
		}
		for (const manejador of [...delContenido.current].reverse()) {
			if (manejador(evento)) return true;
		}
		return alPresionarTecla?.(tecla) ?? false;
	});

	return (
		<FondoDeVentana alClic={ alCerrar }>
			<div className="ventana" role="dialog" aria-modal="true" aria-label={ titulo } onClick={ detener }>
				<div className="ventana-encabezado">
					<span className="ventana-titulo">{ titulo }</span>
					<button className="ventana-cerrar" aria-label={ `Cerrar (${ mostrarTecla(TECLA_SALIR) })` } onClick={ alCerrar }>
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

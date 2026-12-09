import React from 'react';
import { ActividadMostrada, useStore } from '../../../store/store';
import { useMapaDeTeclas } from '../../componentes/useMapaDeTeclas';
import { descartarActividad, detenerActividad, retomarActividad } from '../controllers/accionesDelJugador';
import { TECLA_SALIR, mostrarTecla, teclaVisible } from '../controllers/teclas';

/** Sin tomar el foco: si no, Enter o Espacio volverían a pulsar el botón en vez de llegar al juego. */
function sinFoco(evento: React.MouseEvent): void {
	evento.preventDefault();
}

/**
 * La actividad del jugador en el sidebar (ACTI-1): el nombre, la barra de progreso (con el porcentaje también en
 * texto) y el detalle. En curso, el botón para detenerla; pausada, por qué, y los botones para retomarla (deshabilitado
 * con el motivo si no se puede) o descartarla. Sin actividad, nada. Los datos los copia el game loop al store.
 */
export default function PanelDeActividad(): React.JSX.Element | null {

	const actividad: ActividadMostrada | null = useStore((state) => state.actividadJugador);
	// El botón Retomar muestra su tecla, que se puede cambiar en las opciones.
	useMapaDeTeclas();

	if (!actividad) return null;
	const { nombre, enCurso, porcentaje, detalle, pausa, motivoParaRetomar } = actividad;
	const teclaRetomar = teclaVisible('retomar');

	return (
		<section className="actividad" aria-label="Actividad">
			<div className="actividad-titulo">{ nombre }</div>
			{ pausa && <div className="actividad-pausa">Pausada: { pausa }.</div> }
			<div className="actividad-progreso">
				<div
					className="barra-de-progreso"
					role="progressbar"
					aria-label={ `Progreso: ${ nombre }` }
					aria-valuemin={ 0 }
					aria-valuemax={ 100 }
					aria-valuenow={ porcentaje }
				>
					<div className={ 'barra-de-progreso-relleno' + (enCurso ? '' : ' pausada') } style={ { width: `${ porcentaje }%` } } />
				</div>
				<span className="actividad-porcentaje">{ porcentaje } %</span>
			</div>
			<div className="actividad-detalle">{ detalle }</div>
			<div className="actividad-botones">
				{ enCurso ? (
					<button type="button" className="boton-dialogo" onMouseDown={ sinFoco } onClick={ detenerActividad }>
						Detener <kbd>{ mostrarTecla(TECLA_SALIR) }</kbd>
					</button>
				) : (
					<>
						<button
							type="button"
							className="boton-dialogo"
							disabled={ !!motivoParaRetomar }
							title={ motivoParaRetomar }
							onMouseDown={ sinFoco }
							onClick={ retomarActividad }
						>
							Retomar{ teclaRetomar && <> <kbd>{ teclaRetomar }</kbd></> }
						</button>
						<button type="button" className="boton-dialogo" onMouseDown={ sinFoco } onClick={ descartarActividad }>
							Descartar
						</button>
					</>
				) }
			</div>
			{ !enCurso && motivoParaRetomar && <div className="actividad-motivo">{ motivoParaRetomar }</div> }
		</section>
	);
}

import React, { useMemo, useRef, useState } from 'react';
import { MAXIMO_DE_LETRAS_DE_NOTA, borrarNota, escribirNota, notaEn } from '../../../entidades/mapaDelMundo/notas';
import { useStore } from '../../../store/store';
import Ventana from '../../componentes/Ventana';
import { useTeclado } from '../../componentes/useTeclado';
import {
	PuntoDelMapa, VISTA_POR_BOTON, celdasDelMapa, chunkDelPunto, conocimientoDelMapa, describirChunk, leyendaDelMapa,
	motivoParaViajarDesdeElMapa, vistaConElCursor, viajarDesdeElMapa
} from '../controllers/controlMapa';
import { TECLA_SALIR, Tecla, direccionDeTecla, mostrarTecla, teclaDeEvento } from '../controllers/teclas';
import { TITULO_DEL_PELIGRO, textoDelPeligro } from '../utils/describirZona';

const TECLA_VIAJAR: Tecla = 'Enter';
const TECLA_NOTA: Tecla = 'N';
const TECLA_BORRAR_NOTA: Tecla = 'Delete';
const TECLA_CENTRAR: Tecla = '@';
const TECLA_BORRAR_LETRA: Tecla = 'Backspace';

/** Dónde empieza el cursor, con la vista centrada en él (el objetivo de un encargo); por defecto, en el jugador. */
type Props = { inicial?: PuntoDelMapa };

function cerrar(): void {
	useStore.getState().setVentana(null);
}

/** Las flechas de la vista: hacia dónde corren el centro. */
const FLECHAS: readonly { texto: string, titulo: string, dx: number, dy: number }[] = [
	{ texto: '◀', titulo: 'Move the view west', dx: -1, dy: 0 },
	{ texto: '▲', titulo: 'Move the view north', dx: 0, dy: -1 },
	{ texto: '▼', titulo: 'Move the view south', dx: 0, dy: 1 },
	{ texto: '▶', titulo: 'Move the view east', dx: 1, dy: 0 },
];

/**
 * El mapa del mundo (spec `specs/archivo/33-mapa-del-mundo.md`, MAPI-2 a MAPI-5): una grilla de chunks del nivel del jugador, con un cursor que se mueve
 * con las teclas de movimiento o con el mouse; al lado, la descripción del chunk del cursor y lo que se puede hacer (viajar,
 * escribir o borrar su nota, mover la vista), con sus teclas. Mientras se escribe una nota, el teclado escribe. Lo que el
 * jugador conoce se calcula al abrirla: con la ventana abierta, el juego está en pausa.
 */
export default function VentanaMapa({ inicial }: Props): React.JSX.Element {
	return (
		<Ventana titulo="World map" clase="ventana-mapa" alCerrar={ cerrar }>
			<ContenidoDelMapa inicial={ inicial } />
		</Ventana>
	);
}

/** Lo de adentro de la ventana: dentro de ella, para recibir las teclas antes que la ventana (Escape cancela la nota). */
function ContenidoDelMapa({ inicial }: Props): React.JSX.Element {

	const jugador = useStore((state) => state.player);
	const conocimiento = useMemo(() => conocimientoDelMapa(jugador), [jugador]);
	const [cursor, setCursor] = useState<PuntoDelMapa>(inicial ?? conocimiento.jugador);
	const [centro, setCentro] = useState<PuntoDelMapa>(inicial ?? conocimiento.jugador);
	const [nota, setNota] = useState<string | null>(null);
	// Las notas se cambian en el jugador: esto solo hace que se vuelva a dibujar.
	const [, setVersion] = useState(0);
	// El mundo no cambia con la ventana abierta: el motivo de cada chunk se calcula una vez (el camino puede ser largo).
	const motivos = useRef(new Map<string, string | undefined>());

	const chunk = chunkDelPunto(conocimiento, cursor);
	const clave = `${ cursor.cx },${ cursor.cy }`;
	if (!motivos.current.has(clave)) motivos.current.set(clave, motivoParaViajarDesdeElMapa(jugador, chunk));
	const motivo = motivos.current.get(clave);
	const notaActual = notaEn(jugador, chunk);
	const lineaDelPeligro = textoDelPeligro(chunk);
	const celdas = celdasDelMapa(jugador, conocimiento, centro);
	const leyenda = leyendaDelMapa(conocimiento, celdas);

	function moverCursor(nuevo: PuntoDelMapa): void {
		setCursor(nuevo);
		setCentro(vistaConElCursor(centro, nuevo));
	}

	function viajar(punto: PuntoDelMapa = cursor): void {
		viajarDesdeElMapa(chunkDelPunto(conocimiento, punto));
	}

	function guardarNota(): void {
		escribirNota(jugador, chunk, nota ?? '');
		setNota(null);
		setVersion((version) => version + 1);
	}

	function quitarNota(): void {
		borrarNota(jugador, chunk);
		setVersion((version) => version + 1);
	}

	function centrar(): void {
		setCursor(conocimiento.jugador);
		setCentro(conocimiento.jugador);
	}

	function escribiendo(evento: KeyboardEvent): boolean {
		if (evento.key === TECLA_SALIR) {
			setNota(null);
		} else if (evento.key === TECLA_VIAJAR) {
			guardarNota();
		} else if (evento.key === TECLA_BORRAR_LETRA) {
			setNota(nota.slice(0, -1));
		} else if (evento.key.length === 1 && nota.length < MAXIMO_DE_LETRAS_DE_NOTA) {
			setNota(nota + evento.key);
		}
		// Mientras escribe, todas las teclas son de la nota.
		return true;
	}

	useTeclado((evento) => {
		if (nota !== null) return escribiendo(evento);
		const tecla = teclaDeEvento(evento);
		const direccion = direccionDeTecla(tecla);
		if (direccion) {
			moverCursor({ cx: cursor.cx + direccion.x, cy: cursor.cy + direccion.y });
			return true;
		}
		switch (tecla) {
			case TECLA_VIAJAR:
				viajar();
				return true;
			case TECLA_NOTA:
				setNota(notaActual ?? '');
				return true;
			case TECLA_BORRAR_NOTA:
				quitarNota();
				return true;
			case TECLA_CENTRAR:
				centrar();
				return true;
			default:
				return false;
		}
	});

	return (
		<>
			<div className="mapa-contenido">
				<div className="mapa-grilla" role="img" aria-label="Explored world">
					{ celdas.map((fila) => (
						<div key={ fila[0].cy } className="mapa-fila">
							{ fila.map((celda) => {
								const elegida = celda.cx === cursor.cx && celda.cy === cursor.cy;
								// Mientras escribe una nota, el cursor queda en su chunk: el mouse no lo mueve ni viaja.
								return (
									<span
										key={ celda.cx }
										className={ 'mapa-celda' + (elegida ? ' cursor' : '') }
										data-chunk={ `${ celda.cx },${ celda.cy }` }
										style={ celda.color ? { color: celda.color } : undefined }
										onMouseEnter={ () => {
											if (nota === null) setCursor({ cx: celda.cx, cy: celda.cy });
										} }
										onClick={ () => {
											if (nota === null) viajar(celda);
										} }
										onContextMenu={ (evento) => {
											evento.preventDefault();
											if (nota === null) setCursor({ cx: celda.cx, cy: celda.cy });
										} }
									>
										{ celda.simbolo }
									</span>
								);
							}) }
						</div>
					)) }
				</div>
				<div className="mapa-panel">
					<div className="mapa-descripcion" data-testid="mapa-descripcion" aria-live="polite">
						{ describirChunk(jugador, conocimiento, cursor, motivo).map((linea, i) => (
							<div key={ i } title={ linea === lineaDelPeligro ? TITULO_DEL_PELIGRO : undefined }>{ linea }</div>
						)) }
					</div>
					{ nota === null
						? (
							<div className="mapa-acciones">
								<button disabled={ !!motivo } title={ motivo } onClick={ () => viajar() }>
									Travel here <kbd>{ mostrarTecla(TECLA_VIAJAR) }</kbd>
								</button>
								<button onClick={ () => setNota(notaActual ?? '') }>
									{ notaActual === null ? 'Add a note' : 'Edit the note' } <kbd>{ mostrarTecla(TECLA_NOTA) }</kbd>
								</button>
								{ notaActual !== null && (
									<button onClick={ quitarNota }>
										Delete the note <kbd>{ mostrarTecla(TECLA_BORRAR_NOTA) }</kbd>
									</button>
								) }
								<button onClick={ centrar }>
									Center on you <kbd>{ mostrarTecla(TECLA_CENTRAR) }</kbd>
								</button>
								<div className="mapa-flechas">
									{ FLECHAS.map(({ texto, titulo, dx, dy }) => (
										<button
											key={ texto }
											title={ titulo }
											onClick={ () => setCentro({ cx: centro.cx + (dx * VISTA_POR_BOTON), cy: centro.cy + (dy * VISTA_POR_BOTON) }) }
										>
											{ texto }
										</button>
									)) }
								</div>
							</div>
						)
						: (
							<div className="mapa-nota">
								<div>Note: <span className="mapa-nota-texto">{ nota }</span><span className="mapa-nota-cursor">▌</span></div>
								<div className="mapa-ayuda">Type the note ({ mostrarTecla(TECLA_BORRAR_LETRA) } deletes).</div>
								<button onClick={ guardarNota }>Save <kbd>{ mostrarTecla(TECLA_VIAJAR) }</kbd></button>
								<button onClick={ () => setNota(null) }>Cancel <kbd>{ mostrarTecla(TECLA_SALIR) }</kbd></button>
							</div>
						) }
				</div>
			</div>
			<div className="mapa-leyenda" data-testid="mapa-leyenda">
				{ leyenda.map(({ simbolo, color, texto }) => (
					<span key={ `${ simbolo }|${ texto }` } className="mapa-leyenda-entrada">
						<span style={ { color } }>{ simbolo }</span> { texto }
					</span>
				)) }
			</div>
		</>
	);
}

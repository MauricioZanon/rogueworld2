import React from 'react';
import { Link } from 'react-router-dom';
import ConsolaVC from './ConsolaVC';
import { PosicionLocal } from '../../../mapa/Posicion';
import { AccionPendiente, Mirada, SaludJugador, VistaInventario, useStore } from '../../../store/store';

/**
 * Todo sale del store y no de las entidades o de `Tiempo`: cambian fuera de React y no provocarían un re-render.
 * El game loop los copia con `sincronizarSidebar`.
 */
/** El peso con un decimal como máximo: las sumas de decimales dejan restos (0.30000000000000004). */
function redondear(peso: number): number {
	return Math.round(peso * 10) / 10;
}

export default function SideBarVC(): React.JSX.Element {

	const centroPantalla: PosicionLocal = useStore((state) => state.centroPantalla);
	const salud: SaludJugador = useStore((state) => state.saludJugador);
	const hora: string = useStore((state) => state.hora);
	const partidaTerminada: boolean = useStore((state) => state.partidaTerminada);
	const mirada: Mirada | null = useStore((state) => state.mirada);
	const accionPendiente: AccionPendiente | null = useStore((state) => state.accionPendiente);
	const inventario: VistaInventario | null = useStore((state) => state.inventario);
	const itemsAqui: string[] = useStore((state) => state.itemsAqui);

	function posicion(): string {
		const {cx, cy, cz, tx, ty} = centroPantalla;
		return 'CX:' + cx + ' CY:' + cy + ' CZ:' + cz + ' | TX:' + tx + ' TY:' + ty;
	}

	return (
		<div className="side-bar">
			{ partidaTerminada && (
				<div className="partida-terminada">
					Has muerto
					<Link to="/" className="volver-al-menu">Volver al menú (Esc)</Link>
				</div>
			) }
			{ posicion() }
			<br />
			{ salud.actual } / { salud.max }
			<br />
			{ hora }
			<br />
			{ itemsAqui.length > 0 && <div className="items-aqui">Aquí hay: { itemsAqui.join(', ') }</div> }
			{ inventario && (
				<div className="inventario">
					<div className="inventario-titulo">
						{ inventario.modo === 'soltar' ? '¿Qué sueltas?' : 'Inventario' }
						<span className="inventario-peso"> { redondear(inventario.peso) } / { inventario.pesoMaximo } kg</span>
					</div>
					{ inventario.items.length === 0 && <div>No llevas nada.</div> }
					{ inventario.items.map((item) => (
						<div key={ item.letra }>
							{ item.letra }) <span style={ { color: item.color } }>{ item.simbolo }</span> { item.nombre }
						</div>
					)) }
					<div className="mirada-ayuda">
						{ inventario.modo === 'soltar' ? 'letra: soltar · Esc: cancelar' : 'd: soltar · i / Esc: cerrar' }
					</div>
				</div>
			) }
			{ mirada && (
				<div className="mirada">
					<div className="mirada-titulo">Mirando</div>
					{ mirada.descripcion.map((linea, i) => <div key={ i }>{ linea }</div>) }
					<div className="mirada-ayuda">numpad: mover · l / Esc: salir</div>
				</div>
			) }
			{ accionPendiente && (
				<div className="pregunta">
					{ accionPendiente.pregunta }
					<div className="mirada-ayuda">numpad: dirección · Esc: cancelar</div>
				</div>
			) }
			<ConsolaVC></ConsolaVC>
		</div>
	);
}

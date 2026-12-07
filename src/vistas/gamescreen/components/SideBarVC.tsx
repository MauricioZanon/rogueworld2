import React from 'react';
import ConsolaVC from './ConsolaVC';
import { PosicionLocal } from '../../../mapa/Posicion';
import { Mirada, SaludJugador, useStore } from '../../../store/store';

/**
 * Todo sale del store y no de las entidades o de `Tiempo`: cambian fuera de React y no provocarían un re-render.
 * El game loop los copia con `sincronizarSidebar`.
 */
export default function SideBarVC(): React.JSX.Element {

	const centroPantalla: PosicionLocal = useStore((state) => state.centroPantalla);
	const salud: SaludJugador = useStore((state) => state.saludJugador);
	const hora: string = useStore((state) => state.hora);
	const partidaTerminada: boolean = useStore((state) => state.partidaTerminada);
	const mirada: Mirada | null = useStore((state) => state.mirada);

	function posicion(): string {
		const {cx, cy, cz, tx, ty} = centroPantalla;
		return 'CX:' + cx + ' CY:' + cy + ' CZ:' + cz + ' | TX:' + tx + ' TY:' + ty;
	}

	return (
		<div className="side-bar">
			{ partidaTerminada && <div className="partida-terminada">Has muerto</div> }
			{ posicion() }
			<br />
			{ salud.actual } / { salud.max }
			<br />
			{ hora }
			<br />
			{ mirada && (
				<div className="mirada">
					<div className="mirada-titulo">Mirando</div>
					{ mirada.descripcion.map((linea, i) => <div key={ i }>{ linea }</div>) }
					<div className="mirada-ayuda">numpad: mover · l / Esc: salir</div>
				</div>
			) }
			<ConsolaVC></ConsolaVC>
		</div>
	);
}

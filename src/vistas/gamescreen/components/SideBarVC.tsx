import React from 'react';
import ConsolaVC from './ConsolaVC';
import { PosicionLocal } from '../../../mapa/Posicion';
import { SaludJugador, useStore } from '../../../store/store';

/**
 * Todo sale del store y no de las entidades o de `Tiempo`: cambian fuera de React y no provocarían un re-render.
 * El game loop los copia con `sincronizarSidebar`.
 */
export default function SideBarVC(): React.JSX.Element {

	const centroPantalla: PosicionLocal = useStore((state) => state.centroPantalla);
	const salud: SaludJugador = useStore((state) => state.saludJugador);
	const hora: string = useStore((state) => state.hora);
	const partidaTerminada: boolean = useStore((state) => state.partidaTerminada);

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
			<ConsolaVC></ConsolaVC>
		</div>
	);
}

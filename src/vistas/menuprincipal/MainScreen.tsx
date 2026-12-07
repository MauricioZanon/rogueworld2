import React, { MouseEventHandler } from 'react';
import EntidadFactory from '../../entidades/EntidadFactory';
import { crearMundoInicial } from '../../mapa/builder/WorldBuilder';
import './styles.css';
import { Link } from 'react-router-dom';
import { useStore } from '../../store/store';
import { NombreVista } from '../../App';
import { calcularFOV } from '../../utils/FOV/FOV';
import { EventManager } from '../../utils/event-manager/eventManager';
import Mapa from '../../mapa/Mapa';

export default class MainScreen extends React.Component {
	public render(): React.JSX.Element {
		return (
			<div className="menu">
				{ this.crearBoton('New game', 'game screen', 'boton-new-game', this.comenzarNuevoJuego) }
				<button className="boton boton-load-game">Load game</button>
				{ this.crearBoton('Entity creator', 'creador de entidades', 'boton-creador-de-entidades') }
				<button className="boton boton-salir">Exit</button>
			</div>
		);
	}

	private crearBoton(texto: string, path: NombreVista, clases: string, funcionOnclick?: MouseEventHandler): React.JSX.Element {
		return (
			<button onClick={ funcionOnclick } className={ 'boton ' + clases }>
				<Link to={ path }>
					{ texto }
				</Link>
			</button>
		);
	}

	private comenzarNuevoJuego(): void {
		// Sin esto, el jugador y los goblins de una partida anterior seguirían en la cola de turnos.
		EventManager.reiniciar();
		Mapa.reiniciar();
		const player = EntidadFactory.crearEntidad('player');
		useStore.getState().usarComoPlayer(player);
		calcularFOV(player);

		crearMundoInicial();
	}
}

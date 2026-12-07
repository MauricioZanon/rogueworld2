import React, { MouseEventHandler } from 'react';
import './styles.css';
import { Link } from 'react-router-dom';
import { NombreVista } from '../../App';
import { comenzarNuevaPartida } from '../../utils/partida/nuevaPartida';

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
		comenzarNuevaPartida();
	}
}

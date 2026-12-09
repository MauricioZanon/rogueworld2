import React from 'react';
import { createRoot } from 'react-dom/client';
import MainScreen from './vistas/menuprincipal/MainScreen';
import GameScreenVC from './vistas/gamescreen/GameScreenVC';
import { HashRouter as Router, Route } from 'react-router-dom';
import { Opciones } from './utils/opciones/Opciones';
import './styles.css';
import 'bootstrap/dist/css/bootstrap.min.css';
import './vistas/componentes/componentes.css';
import './vistas/menuprincipal/styles.css';

// Las teclas del jugador y el tamaño del texto, guardados fuera de la partida (AYUDA-4, TAM-4).
Opciones.cargar();

const mainElement = document.createElement('div');
mainElement.setAttribute('id', 'root');
document.body.appendChild(mainElement);

export type NombreVista = 'menu principal' | 'game screen';

export class App extends React.Component {
	render(): React.JSX.Element {
		return (
			<Router>
				<div>
					<Route path="/game screen" component={ GameScreenVC } />
					<Route path="/" exact component={ MainScreen } />
				</div>

			</Router>
		);
	}
}

createRoot(mainElement).render(<App></App>);

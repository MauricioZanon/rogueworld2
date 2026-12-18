import React, { useEffect, useState } from 'react';
import { useHistory } from 'react-router-dom';
import type { NombreVista } from '../../App';
import { personajeAleatorio } from '../../entidades/creacion/aleatorio';
import { EleccionDePersonaje, eleccionDelPersonaje, eleccionPorDefecto } from '../../entidades/creacion/creacion';
import { ModoDePartida } from '../../utils/partida/modo';
import { EstadoDelGuardado, Partida } from '../../utils/partida/Partida';
import RNG from '../../utils/RNG/RNG';
import DialogoDeConfirmacion from '../componentes/DialogoDeConfirmacion';
import ListaDeOpciones, { Opcion } from '../componentes/ListaDeOpciones';
import Ventana from '../componentes/Ventana';
import { CREAR_UNO_PROPIO, PERSONAJE_ALEATORIO, opcionesDePersonajes } from './controlCreacion';
import VentanaCreacion from './VentanaCreacion';

const PANTALLA_DE_JUEGO: NombreVista = 'game screen';

const PREGUNTA_REEMPLAZAR = 'There is already a saved game: starting a new one replaces it. Continue?';

/** Los modos de una partida nueva (PART-2), con lo que pasa al morir. */
const OPCIONES_DE_MODO: (Opcion & { id: ModoDePartida })[] = [
	{ id: 'normal', letra: 'n', texto: 'Normal: if you die, the saved game is deleted.' },
	{ id: 'explorador', letra: 'e', texto: 'Explorer: if you die, you can go back to the last save.' },
];

type Paso = 'menu' | 'confirmarReemplazo' | 'elegirModo' | 'elegirPersonaje' | 'crear';

const azar = (n: number): number => RNG.getRandomHasta(n);

/** La elección con que se abre la pantalla de creación según lo que se eligió en `Choose a character` (CRI-1). */
function eleccionDeLaOpcion(id: string): EleccionDePersonaje {
	if (id === CREAR_UNO_PROPIO) return eleccionPorDefecto();
	if (id === PERSONAJE_ALEATORIO) return personajeAleatorio(azar);
	return eleccionDelPersonaje(id, azar);
}

/**
 * El menú principal (PART-1 de `specs/archivo/08-guardar-y-cargar.md`): Continuar (si hay una partida guardada), Nueva partida
 * (si ya hay una guardada, confirma el reemplazo; después pregunta el modo, un personaje armado, uno aleatorio o uno propio, y abre la
 * pantalla de creación: spec `specs/archivo/28-creacion-de-personaje.md`, CRI-1) y Salir. Se usa con el mouse o con las
 * letras, las flechas y Enter, como las ventanas del juego.
 */
export default function MainScreen(): React.JSX.Element {

	const history = useHistory();
	/** `null` mientras se lee la partida guardada. */
	const [guardada, setGuardada] = useState<EstadoDelGuardado | null>(null);
	const [paso, setPaso] = useState<Paso>('menu');
	const [modo, setModo] = useState<ModoDePartida>('normal');
	const [eleccion, setEleccion] = useState<EleccionDePersonaje>({});
	const [error, setError] = useState<string | null>(null);
	const [ocupado, setOcupado] = useState(false);

	useEffect(() => {
		let montado = true;
		Partida.leerGuardada().then((estado) => {
			if (montado) setGuardada(estado);
		});
		return () => {
			montado = false;
		};
	}, []);

	if (!guardada) {
		return <div className="menu-principal" />;
	}

	const hayGuardada = guardada.tipo !== 'ninguna';
	const opciones: Opcion[] = [
		...(hayGuardada ? [{
			id: 'continuar',
			letra: 'c',
			texto: 'Continue',
			motivo: guardada.tipo === 'invalida' ? `It can't be loaded: ${ guardada.motivo }` : undefined,
		}] : []),
		{ id: 'nueva', letra: 'n', texto: 'New game' },
		{ id: 'salir', letra: 'q', texto: 'Quit' },
	];

	/** Una sola operación por vez: dos clics seguidos no cargan ni empiezan dos partidas. */
	function hacer(operacion: () => Promise<void>): void {
		if (ocupado) return;
		setOcupado(true);
		setError(null);
		operacion()
			.then(() => history.push(PANTALLA_DE_JUEGO))
			.catch((motivo: Error) => {
				setOcupado(false);
				setError(`Couldn't load the game: ${ motivo.message }`);
				setGuardada({ tipo: 'invalida', motivo: motivo.message });
				setPaso('menu');
			});
	}

	function elegir(opcion: Opcion): void {
		switch (opcion.id) {
			case 'continuar':
				hacer(() => Partida.continuar());
				break;
			case 'nueva':
				setPaso(hayGuardada ? 'confirmarReemplazo' : 'elegirModo');
				break;
			case 'salir':
				salir();
				break;
		}
	}

	return (
		<div className="menu-principal">
			<h1 className="menu-titulo">RogueWorld 2</h1>
			<ListaDeOpciones etiqueta="Main menu" opciones={ opciones } alElegir={ elegir } />
			{ error && <div role="alert" className="menu-error">{ error }</div> }
			{ paso === 'confirmarReemplazo' && (
				<DialogoDeConfirmacion pregunta={ PREGUNTA_REEMPLAZAR } alResponder={ (si) => setPaso(si ? 'elegirModo' : 'menu') } />
			) }
			{ paso === 'elegirModo' && (
				<Ventana titulo="New game" alCerrar={ () => setPaso('menu') }>
					<ListaDeOpciones
						etiqueta="Mode"
						opciones={ OPCIONES_DE_MODO }
						alElegir={ (opcion) => {
							setModo(opcion.id as ModoDePartida);
							setPaso('elegirPersonaje');
						} }
					/>
				</Ventana>
			) }
			{ paso === 'elegirPersonaje' && (
				<Ventana titulo="New game" clase="ventana-razas" alCerrar={ () => setPaso('elegirModo') }>
					<p className="ventana-pregunta">Choose a character</p>
					<ListaDeOpciones
						etiqueta="Characters"
						opciones={ opcionesDePersonajes() }
						alElegir={ (opcion) => {
							setEleccion(eleccionDeLaOpcion(opcion.id));
							setPaso('crear');
						} }
						detalleAlLado
					/>
				</Ventana>
			) }
			{ paso === 'crear' && (
				<VentanaCreacion
					eleccion={ eleccion }
					alCambiar={ setEleccion }
					alEmpezar={ () => hacer(() => Partida.empezarNueva(modo, eleccion)) }
					alVolver={ () => setPaso('elegirPersonaje') }
				/>
			) }
		</div>
	);
}

/** En Electron, cierra la app; en un navegador, la pestaña (si puede). */
function salir(): void {
	if (window.rogueworld) {
		window.rogueworld.salir();
	} else {
		window.close();
	}
}

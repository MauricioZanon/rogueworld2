import React, { useEffect, useState } from 'react';
import { useHistory } from 'react-router-dom';
import type { NombreVista } from '../../App';
import { ModoDePartida } from '../../utils/partida/modo';
import { EstadoDelGuardado, Partida } from '../../utils/partida/Partida';
import DialogoDeConfirmacion from '../componentes/DialogoDeConfirmacion';
import ListaDeOpciones, { Opcion } from '../componentes/ListaDeOpciones';
import Ventana from '../componentes/Ventana';

const PANTALLA_DE_JUEGO: NombreVista = 'game screen';

const PREGUNTA_REEMPLAZAR = 'Ya hay una partida guardada: empezar una nueva la reemplaza. ¿Seguir?';

/** Los modos de una partida nueva (PART-2), con lo que pasa al morir. */
const OPCIONES_DE_MODO: (Opcion & { id: ModoDePartida })[] = [
	{ id: 'normal', letra: 'n', texto: 'Normal: si mueres, la partida se borra.' },
	{ id: 'explorador', letra: 'e', texto: 'Explorador: si mueres, puedes volver al último guardado.' },
];

type Paso = 'menu' | 'confirmarReemplazo' | 'elegirModo';

/**
 * El menú principal (PART-1 de `specs/archivo/guardar-y-cargar.md`): Continuar (si hay una partida guardada), Nueva partida
 * (pregunta el modo y, si ya hay una guardada, antes confirma el reemplazo) y Salir. Se usa con el mouse o con las
 * letras, las flechas y Enter, como las ventanas del juego.
 */
export default function MainScreen(): React.JSX.Element {

	const history = useHistory();
	/** `null` mientras se lee la partida guardada. */
	const [guardada, setGuardada] = useState<EstadoDelGuardado | null>(null);
	const [paso, setPaso] = useState<Paso>('menu');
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
			texto: 'Continuar',
			motivo: guardada.tipo === 'invalida' ? `No se puede cargar: ${ guardada.motivo }` : undefined,
		}] : []),
		{ id: 'nueva', letra: 'n', texto: 'Nueva partida' },
		{ id: 'salir', letra: 's', texto: 'Salir' },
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
				setError(`No se pudo cargar la partida: ${ motivo.message }`);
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
			<ListaDeOpciones etiqueta="Menú principal" opciones={ opciones } alElegir={ elegir } />
			{ error && <div role="alert" className="menu-error">{ error }</div> }
			{ paso === 'confirmarReemplazo' && (
				<DialogoDeConfirmacion pregunta={ PREGUNTA_REEMPLAZAR } alResponder={ (si) => setPaso(si ? 'elegirModo' : 'menu') } />
			) }
			{ paso === 'elegirModo' && (
				<Ventana titulo="Nueva partida" alCerrar={ () => setPaso('menu') }>
					<ListaDeOpciones
						etiqueta="Modo"
						opciones={ OPCIONES_DE_MODO }
						alElegir={ (opcion) => hacer(() => Partida.empezarNueva(opcion.id as ModoDePartida)) }
					/>
				</Ventana>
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

import React from 'react';
import { Link } from 'react-router-dom';
import ConsolaVC from './ConsolaVC';
import { PosicionLocal } from '../../../mapa/Posicion';
import { AccionPendiente, Mirada, SaludJugador, StatMostrado, useStore } from '../../../store/store';
import { marcaDeCambio } from '../utils/describirStat';
import { TECLA_SALIR, mostrarTecla, teclaVisible } from '../controllers/teclas';

const ESC = mostrarTecla(TECLA_SALIR);

/**
 * Todo sale del store y no de las entidades o de `Tiempo`: cambian fuera de React y no provocarían un re-render.
 * El game loop los copia con `sincronizarSidebar`.
 */
export default function SideBarVC(): React.JSX.Element {

	const centroPantalla: PosicionLocal = useStore((state) => state.centroPantalla);
	const salud: SaludJugador = useStore((state) => state.saludJugador);
	const stats: StatMostrado[] = useStore((state) => state.statsJugador);
	const hora: string = useStore((state) => state.hora);
	const partidaTerminada: boolean = useStore((state) => state.partidaTerminada);
	const mirada: Mirada | null = useStore((state) => state.mirada);
	const accionPendiente: AccionPendiente | null = useStore((state) => state.accionPendiente);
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
					<Link to="/" className="volver-al-menu">Volver al menú ({ ESC })</Link>
				</div>
			) }
			{ posicion() }
			<br />
			<div title={ salud.explicacion }>Vida { salud.actual } / { salud.max }</div>
			{ stats.length > 0 && (
				<div className="stats-jugador">
					{ stats.map((stat) => <Atributo key={ stat.stat } stat={ stat } />) }
				</div>
			) }
			{ hora }
			<br />
			{ itemsAqui.length > 0 && <div className="items-aqui">Aquí hay: { itemsAqui.join(', ') }</div> }
			{ mirada && (
				<div className="mirada">
					<div className="mirada-titulo">Mirando</div>
					{ mirada.descripcion.map((linea, i) => <div key={ i }>{ linea }</div>) }
					<div className="mirada-ayuda">direcciones: mover · { teclaVisible('mirar') } / { ESC }: salir</div>
				</div>
			) }
			{ accionPendiente && (
				<div className="pregunta">
					{ accionPendiente.pregunta }
					<div className="mirada-ayuda">una dirección: elegir · { ESC }: cancelar</div>
				</div>
			) }
			<ConsolaVC></ConsolaVC>
		</div>
	);
}

/** Un atributo con su sigla y su valor; si está modificado, una marca (`▲`/`▼`) además del color. */
function Atributo({ stat }: { stat: StatMostrado }): React.JSX.Element {
	const marca = marcaDeCambio(stat);
	const clase = { '▲': 'stat stat-mayor', '▼': 'stat stat-menor', '': 'stat' }[marca];
	return (
		<span className={ clase } title={ stat.explicacion }>
			{ `${ stat.stat } ${ stat.valor }${ marca ? ` ${ marca }` : '' }` }
		</span>
	);
}

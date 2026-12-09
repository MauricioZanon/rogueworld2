import React from 'react';
import { Link } from 'react-router-dom';
import ConsolaVC from './ConsolaVC';
import PanelDeActividad from './PanelDeActividad';
import { PosicionLocal } from '../../../mapa/Posicion';
import { AccionPendiente, Apuntado, CombateMostrado, EfectoMostrado, Mirada, SaludJugador, StatMostrado, useStore } from '../../../store/store';
import { textoDelEfecto } from '../utils/describirEfecto';
import { marcaDeCambio } from '../utils/describirStat';
import { TECLA_SALIR, mostrarTecla, teclaVisible } from '../controllers/teclas';
import { MensajeConsola } from '../utils/MensajeConsola';
import { ModoDePartida } from '../../../utils/partida/modo';
import { Partida } from '../../../utils/partida/Partida';

const ESC = mostrarTecla(TECLA_SALIR);

/**
 * Todo sale del store y no de las entidades o de `Tiempo`: cambian fuera de React y no provocarían un re-render.
 * El game loop los copia con `sincronizarSidebar`.
 */
export default function SideBarVC(): React.JSX.Element {

	const centroPantalla: PosicionLocal = useStore((state) => state.centroPantalla);
	const salud: SaludJugador = useStore((state) => state.saludJugador);
	const stats: StatMostrado[] = useStore((state) => state.statsJugador);
	const efectos: EfectoMostrado[] = useStore((state) => state.efectosJugador);
	const combate: CombateMostrado | null = useStore((state) => state.combateJugador);
	const hora: string = useStore((state) => state.hora);
	const partidaTerminada: boolean = useStore((state) => state.partidaTerminada);
	const mirada: Mirada | null = useStore((state) => state.mirada);
	const apuntado: Apuntado | null = useStore((state) => state.apuntado);
	const accionPendiente: AccionPendiente | null = useStore((state) => state.accionPendiente);
	const itemsAqui: string[] = useStore((state) => state.itemsAqui);
	const modo: ModoDePartida = useStore((state) => state.modoDePartida);

	/** En el modo explorador, después de morir (PART-6). Si no se puede, la consola dice por qué. */
	function cargarUltimoGuardado(): void {
		Partida.continuar().catch((error: Error) => useStore.getState().agregarMensajeALaConsola(
			MensajeConsola.aviso(`Couldn't load the last save: ${ error.message }`)
		));
	}

	function posicion(): string {
		const {cx, cy, cz, tx, ty} = centroPantalla;
		return 'CX:' + cx + ' CY:' + cy + ' CZ:' + cz + ' | TX:' + tx + ' TY:' + ty;
	}

	return (
		<div className="side-bar">
			{ partidaTerminada && (
				<div className="partida-terminada">
					You died
					{ modo === 'normal' && <div className="partida-borrada">The saved game was deleted.</div> }
					{ modo === 'explorador' && (
						<button className="cargar-ultimo-guardado" onClick={ cargarUltimoGuardado }>Load the last save</button>
					) }
					<Link to="/" className="volver-al-menu">Back to the menu ({ ESC })</Link>
				</div>
			) }
			{ modo === 'explorador' && <div className="modo-de-partida" title="If you die, you can go back to the last save.">Explorer mode</div> }
			{ posicion() }
			<br />
			<div title={ salud.explicacion }>Health { salud.actual } / { salud.max }</div>
			{ stats.length > 0 && (
				<div className="stats-jugador">
					{ stats.map((stat) => <Atributo key={ stat.stat } stat={ stat } />) }
				</div>
			) }
			{ combate && (
				<div className="combate-jugador">
					<span>{ combate.ataque }</span> · <span title={ combate.explicacionArmadura }>{ combate.armadura }</span>
					{ combate.distancia && <div>{ combate.distancia }</div> }
				</div>
			) }
			{ efectos.length > 0 && (
				<div className="efectos-jugador">
					{ efectos.map((efecto) => (
						<span key={ efecto.id } className={ efecto.perjudicial ? 'efecto efecto-perjudicial' : 'efecto efecto-beneficioso' } title={ efecto.descripcion }>
							{ textoDelEfecto(efecto) }
						</span>
					)) }
				</div>
			) }
			{ hora }
			<br />
			<PanelDeActividad />
			{ itemsAqui.length > 0 && <div className="items-aqui">Here: { itemsAqui.join(', ') }</div> }
			{ mirada && (
				<div className="mirada">
					<div className="mirada-titulo">Looking</div>
					{ mirada.descripcion.map((linea, i) => <div key={ i }>{ linea }</div>) }
					<div className="mirada-ayuda">directions: move · { teclaVisible('mirar') } / { ESC }: exit</div>
				</div>
			) }
			{ apuntado && <PanelDeApuntado apuntado={ apuntado } /> }
			{ accionPendiente && (
				<div className="pregunta">
					{ accionPendiente.pregunta }
					<div className="mirada-ayuda">a direction: choose · { ESC }: cancel</div>
				</div>
			) }
			<ConsolaVC></ConsolaVC>
		</div>
	);
}

/**
 * El modo apuntar (DII-2 de `specs/archivo/ataques-a-distancia.md`): qué se dispara o se arroja, lo que hay en el tile del
 * cursor, la chance de acertar o por qué no se puede, el alcance y las teclas del modo.
 */
function PanelDeApuntado({ apuntado }: { apuntado: Apuntado }): React.JSX.Element {
	const verbo = apuntado.tipo === 'disparar' ? 'shoot' : 'throw';
	return (
		<div className="mirada apuntado">
			<div className="mirada-titulo">{ apuntado.titulo }</div>
			{ apuntado.descripcion.map((linea, i) => <div key={ i }>{ linea }</div>) }
			{ apuntado.motivo
				? <div className="apuntado-motivo">{ apuntado.motivo }</div>
				: apuntado.chance && <div className="apuntado-chance">{ apuntado.chance }</div> }
			<div>Range { apuntado.alcance }</div>
			<div className="mirada-ayuda">
				directions: move · Tab: next target · Enter / { teclaVisible(apuntado.tipo) }: { verbo } · { ESC }: cancel
			</div>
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

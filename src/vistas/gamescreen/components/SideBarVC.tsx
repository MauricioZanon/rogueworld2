import React from 'react';
import { Link } from 'react-router-dom';
import ConsolaVC from './ConsolaVC';
import PanelDeActividad from './PanelDeActividad';
import { PosicionLocal } from '../../../mapa/Posicion';
import {
	AccionPendiente, Apuntado, ClimaMostrado, CombateMostrado, Construccion, CursorDebug, EfectoMostrado, LuzMostrada, ManaMostrado, Mirada, NecesidadMostrada, SaludJugador, StatMostrado, ZonaMostrada,
	useStore
} from '../../../store/store';
import { textoDelEfecto } from '../utils/describirEfecto';
import { textoDeNecesidad } from '../utils/describirNecesidades';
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
	const mana: ManaMostrado | null = useStore((state) => state.manaJugador);
	const stats: StatMostrado[] = useStore((state) => state.statsJugador);
	const efectos: EfectoMostrado[] = useStore((state) => state.efectosJugador);
	const necesidades: NecesidadMostrada[] = useStore((state) => state.necesidadesJugador);
	const combate: CombateMostrado | null = useStore((state) => state.combateJugador);
	const hora: string = useStore((state) => state.hora);
	const luz: LuzMostrada | null = useStore((state) => state.luzJugador);
	const partidaTerminada: boolean = useStore((state) => state.partidaTerminada);
	const mirada: Mirada | null = useStore((state) => state.mirada);
	const apuntado: Apuntado | null = useStore((state) => state.apuntado);
	const construccion: Construccion | null = useStore((state) => state.construccion);
	const cursorDebug: CursorDebug | null = useStore((state) => state.cursorDebug);
	const accionPendiente: AccionPendiente | null = useStore((state) => state.accionPendiente);
	const itemsAqui: string[] = useStore((state) => state.itemsAqui);
	const modo: ModoDePartida = useStore((state) => state.modoDePartida);
	const nombre: string | null = useStore((state) => state.nombreJugador);
	const zona: ZonaMostrada | null = useStore((state) => state.zonaJugador);
	const clima: ClimaMostrado | null = useStore((state) => state.climaJugador);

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
			{ nombre && <div className="nombre-jugador">{ nombre }</div> }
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
			{ zona && <div className="zona-jugador" title={ zona.descripcion }>{ zona.nombre }</div> }
			{ zona?.lugar && <div className="zona-jugador lugar-jugador" title={ zona.lugar.descripcion }>{ zona.lugar.nombre }</div> }
			<br />
			<div title={ salud.explicacion }>Health { salud.actual } / { salud.max }</div>
			{ mana && <div className="mana-jugador" title={ mana.explicacion }>Mana { mana.actual } / { mana.max }</div> }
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
			{ clima?.abrigo && (
				<div className={ `abrigo-jugador necesidad necesidad-nivel-${ clima.nivel ?? 0 }` } title={ clima.tituloAbrigo }>{ clima.abrigo }</div>
			) }
			{ necesidades.length > 0 && (
				<div className="necesidades-jugador">
					{ necesidades.map((necesidad) => (
						<div key={ necesidad.id } className={ `necesidad necesidad-nivel-${ necesidad.nivel }` } title={ necesidad.titulo }>
							{ textoDeNecesidad(necesidad) }
						</div>
					)) }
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
			{ clima && <div className="fecha-jugador">{ clima.fecha }</div> }
			{ hora }
			<br />
			{ clima && <div className="tiempo-jugador" title={ clima.tituloTiempo }>{ clima.tiempo }</div> }
			{ luz && <div className="luz-jugador" title={ luz.titulo }>{ luz.texto }</div> }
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
			{ construccion && <PanelDeConstruccion construccion={ construccion } /> }
			{ cursorDebug && (
				// El cursor del menú de debug (DBGM-1 de `specs/archivo/menu-de-debug.md`): qué se elige y qué hay en el tile.
				<div className="mirada apuntado">
					<div className="mirada-titulo">{ cursorDebug.titulo }</div>
					{ cursorDebug.descripcion.map((linea, i) => <div key={ i }>{ linea }</div>) }
					{ cursorDebug.motivo && <div className="apuntado-motivo">{ cursorDebug.motivo }</div> }
					<div className="mirada-ayuda">directions / mouse: move · Enter / click: choose · { ESC } / right click: back</div>
				</div>
			) }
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
 * El modo apuntar (DII-2 de `specs/archivo/ataques-a-distancia.md`, HEZI-4 de `specs/archivo/mana-y-hechizos.md`): qué se dispara, se arroja o se lanza, lo que hay en el tile del
 * cursor, la chance de acertar o por qué no se puede, el alcance y las teclas del modo.
 */
function PanelDeApuntado({ apuntado }: { apuntado: Apuntado }): React.JSX.Element {
	const verbo = { disparar: 'shoot', arrojar: 'throw', hechizo: 'cast' }[apuntado.tipo];
	const comando = apuntado.tipo === 'hechizo' ? 'lanzar' : apuntado.tipo;
	return (
		<div className="mirada apuntado">
			<div className="mirada-titulo">{ apuntado.titulo }</div>
			{ apuntado.descripcion.map((linea, i) => <div key={ i }>{ linea }</div>) }
			{ apuntado.motivo
				? <div className="apuntado-motivo">{ apuntado.motivo }</div>
				: apuntado.chance && <div className="apuntado-chance">{ apuntado.chance }</div> }
			<div>Range { apuntado.alcance }</div>
			<div className="mirada-ayuda">
				directions: move · Tab: next target · Enter / { teclaVisible(comando) }: { verbo } · { ESC }: cancel
			</div>
		</div>
	);
}

/**
 * El modo construir (CONI-3 de `specs/archivo/construccion-y-muebles.md`): qué se construye, lo que hay en el tile del
 * cursor, por qué no se puede construir ahí y las teclas del modo.
 */
function PanelDeConstruccion({ construccion }: { construccion: Construccion }): React.JSX.Element {
	return (
		<div className="mirada construccion">
			<div className="mirada-titulo">{ construccion.titulo }</div>
			{ construccion.descripcion.map((linea, i) => <div key={ i }>{ linea }</div>) }
			{ construccion.motivo && <div className="apuntado-motivo">{ construccion.motivo }</div> }
			<div className="mirada-ayuda">
				directions / click: choose · Tab: next place · Enter / { teclaVisible('construir') }: build · { ESC }: cancel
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

import React from 'react';
import { Link } from 'react-router-dom';
import ConsolaVC from './ConsolaVC';
import {
	AccionPendiente, Apuntado, ClimaMostrado, Construccion, CursorDebug, EfectoMostrado, LuzMostrada, ManaMostrado, Mirada, NecesidadMostrada, SaludJugador, SeguidorMostrado, SigiloMostrado, StaminaMostrada, StatMostrado, TextoConTitulo, ZonaMostrada,
	useStore
} from '../../../store/store';
import type { CuerpoMostrado } from '../utils/describirCuerpo';
import { textoDelEfecto } from '../utils/describirEfecto';
import { textoDeNecesidad } from '../utils/describirNecesidades';
import { marcaDeCambio } from '../utils/describirStat';
import { abrirEnciclopedia } from '../controllers/controlEnciclopedia';
import { TECLA_SALIR, mostrarTecla, teclaVisible } from '../controllers/teclas';
import BotonDeCorrer from './BotonDeCorrer';
import { MensajeConsola } from '../utils/MensajeConsola';
import { ModoDePartida } from '../../../utils/partida/modo';
import { Partida } from '../../../utils/partida/Partida';

const ESC = mostrarTecla(TECLA_SALIR);

/**
 * Todo sale del store y no de las entidades o de `Tiempo`: cambian fuera de React y no provocarían un re-render.
 * El game loop los copia con `sincronizarSidebar`. Compacto: arriba el estado del jugador, en pocas líneas, y la consola
 * ocupa el resto. Ni la posición, ni el ataque y la armadura (están en la ventana de equipo), ni la hora exacta (solo el
 * momento del día), ni las acciones largas.
 */
export default function SideBarVC(): React.JSX.Element {

	const salud: SaludJugador = useStore((state) => state.saludJugador);
	const mana: ManaMostrado | null = useStore((state) => state.manaJugador);
	const stamina: StaminaMostrada | null = useStore((state) => state.staminaJugador);
	const carga: TextoConTitulo | null = useStore((state) => state.cargaJugador);
	const stats: StatMostrado[] = useStore((state) => state.statsJugador);
	const cuerpo: CuerpoMostrado | null = useStore((state) => state.cuerpoJugador);
	const efectos: EfectoMostrado[] = useStore((state) => state.efectosJugador);
	const necesidades: NecesidadMostrada[] = useStore((state) => state.necesidadesJugador);
	const momento: string = useStore((state) => state.momentoDelDia);
	const luz: LuzMostrada | null = useStore((state) => state.luzJugador);
	const sigilo: SigiloMostrado | null = useStore((state) => state.sigiloJugador);
	const montura: string | null = useStore((state) => state.monturaJugador);
	const seguidores: SeguidorMostrado[] = useStore((state) => state.seguidoresJugador);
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

	return (
		<div className="side-bar">
			<div className="estado-jugador">
				{ (nombre || modo === 'explorador') && (
					<div className="linea-del-sidebar">
						{ nombre && <span className="nombre-jugador">{ nombre }</span> }
						{ modo === 'explorador' && <span className="modo-de-partida" title="If you die, you can go back to the last save.">Explorer mode</span> }
					</div>
				) }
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
				{ zona && (
					<div className="linea-del-sidebar zona-jugador">
						<span title={ zona.descripcion }>{ zona.nombre }</span>
						{ zona.lugar && <span className="lugar-jugador" title={ zona.lugar.descripcion }>{ zona.lugar.nombre }</span> }
					</div>
				) }
				{ zona && (
					<div className="linea-del-sidebar peligro-de-la-zona">
						<span title={ zona.peligro.titulo }>{ zona.peligro.texto }</span>
					</div>
				) }
				<div className="linea-del-sidebar">
					<span title={ salud.explicacion }>Health { salud.actual } / { salud.max }</span>
					{ mana && <span className="mana-jugador" title={ mana.explicacion }>Mana { mana.actual } / { mana.max }</span> }
				</div>
				{ stamina && (
					<div className="linea-del-sidebar">
						<span className="stamina-jugador" title={ stamina.explicacion }>
							Stamina { stamina.actual } / { stamina.max }
							{ stamina.estado && <> <span className="estado-de-la-stamina" title={ stamina.estado.titulo }>{ stamina.estado.texto }</span></> }
						</span>
						{ carga && <span className="carga-jugador" title={ carga.titulo }>{ carga.texto }</span> }
					</div>
				) }
				{ stats.length > 0 && (
					<div className="linea-del-sidebar stats-jugador">
						{ stats.map((stat) => <Atributo key={ stat.stat } stat={ stat } />) }
					</div>
				) }
				{ (clima?.abrigo || necesidades.length > 0) && (
					<div className="linea-del-sidebar necesidades-jugador">
						{ clima?.abrigo && (
							<span className={ `abrigo-jugador necesidad necesidad-nivel-${ clima.nivel ?? 0 }` } title={ clima.tituloAbrigo }>{ clima.abrigo }</span>
						) }
						{ necesidades.map((necesidad) => (
							<span key={ necesidad.id } className={ `necesidad necesidad-nivel-${ necesidad.nivel }` } title={ necesidad.titulo }>
								{ textoDeNecesidad(necesidad) }
							</span>
						)) }
					</div>
				) }
				{ cuerpo && <CuerpoDelJugador cuerpo={ cuerpo } /> }
				{ efectos.length > 0 && (
					<div className="linea-del-sidebar efectos-jugador">
						{ efectos.map((efecto) => (
							// Un clic abre su entrada en la enciclopedia (ENCV-5 de `specs/archivo/25-ayuda-en-el-juego.md`).
							<span
								key={ efecto.id }
								role="button"
								className={ efecto.perjudicial ? 'efecto efecto-perjudicial' : 'efecto efecto-beneficioso' }
								title={ efecto.descripcion }
								onClick={ () => abrirEnciclopedia({ categoria: 'efectos', id: efecto.id }) }
							>
								{ textoDelEfecto(efecto) }
							</span>
						)) }
					</div>
				) }
				<div className="linea-del-sidebar">
					{ clima && <span className="fecha-jugador">{ clima.fecha }</span> }
					<span className="momento-del-dia">{ momento }</span>
				</div>
				{ (clima || luz) && (
					<div className="linea-del-sidebar">
						{ clima && <span className="tiempo-jugador" title={ clima.tituloTiempo }>{ clima.tiempo }</span> }
						{ clima?.habitacion && <span className="habitacion-jugador" title={ clima.tituloHabitacion }>{ clima.habitacion }</span> }
						{ luz && <span className="luz-jugador" title={ luz.titulo }>{ luz.texto }</span> }
					</div>
				) }
				{ sigilo && (
					<div className="linea-del-sidebar sigilo-jugador">
						<span title={ sigilo.titulo }>{ sigilo.texto }</span>
						<BotonDeCorrer />
					</div>
				) }
				{ montura && <div className="linea-del-sidebar montura-jugador"><span>{ montura }</span></div> }
				{ seguidores.length > 0 && (
					<div className="seguidores-jugador">
						<div>Companions</div>
						{ seguidores.map(({ id, texto, titulo, nivel }) => <div key={ id } className={ `necesidad-nivel-${ nivel }` } title={ titulo }>{ texto }</div>) }
					</div>
				) }
				{ itemsAqui.length > 0 && <div className="items-aqui">Here: { itemsAqui.join(', ') }</div> }
			</div>
			{ mirada && (
				<div className="mirada">
					<div className="mirada-titulo">Looking</div>
					{ mirada.descripcion.map((linea, i) => <div key={ i }>{ linea }</div>) }
					<div className="mirada-ayuda">directions: move · { teclaVisible('enciclopedia') }: look it up · { teclaVisible('mirar') } / { ESC }: exit</div>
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
 * El modo apuntar (DII-2 de `specs/archivo/13-ataques-a-distancia.md`, HEZI-4 de `specs/archivo/34-mana-y-hechizos.md`): qué se dispara, se arroja o se lanza, lo que hay en el tile del
 * cursor, la chance de acertar o por qué no se puede, el alcance y las teclas del modo.
 */
function PanelDeApuntado({ apuntado }: { apuntado: Apuntado }): React.JSX.Element {
	const verbo = { disparar: 'shoot', arrojar: 'throw', hechizo: 'cast', orden: 'send them' }[apuntado.tipo];
	const comando = ({ hechizo: 'lanzar', orden: 'ordenes' } as const)[apuntado.tipo as 'hechizo' | 'orden'] ?? (apuntado.tipo as 'disparar' | 'arrojar');
	return (
		<div className="mirada apuntado">
			<div className="mirada-titulo">{ apuntado.titulo }</div>
			{ apuntado.descripcion.map((linea, i) => <div key={ i }>{ linea }</div>) }
			{ apuntado.motivo
				? <div className="apuntado-motivo">{ apuntado.motivo }</div>
				: apuntado.chance && <div className="apuntado-chance">{ apuntado.chance }</div> }
			{ apuntado.alcance !== undefined && <div>Range { apuntado.alcance }</div> }
			<div className="mirada-ayuda">
				directions: move · Tab: next target · Enter / { teclaVisible(comando) }: { verbo } · { ESC }: cancel
			</div>
		</div>
	);
}

/**
 * El modo construir (CONI-3 de `specs/archivo/23-construccion-y-muebles.md`): qué se construye, lo que hay en el tile del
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

/**
 * El cuerpo (PCI-1 de `specs/archivo/50-partes-del-cuerpo.md`): una línea por parte que no está sana (`L. arm: hurt, bleeding`) y el dolor, si
 * molesta. Todo sano, `Body: unhurt`. Un clic en un efecto abre su entrada en la enciclopedia, como en la línea de los demás efectos.
 */
function CuerpoDelJugador({ cuerpo }: { cuerpo: CuerpoMostrado }): React.JSX.Element {
	return (
		<div className="cuerpo-jugador">
			{ cuerpo.partes.length === 0 && <div>Body: unhurt</div> }
			{ cuerpo.partes.map(({ id, nombre, estado, nivel, titulo, efectos }) => (
				<div key={ id } className={ `parte-del-cuerpo necesidad-nivel-${ nivel }` } title={ titulo }>
					{ `${ nombre }: ${ estado }` }
					{ efectos.map((efecto, i) => (
						<React.Fragment key={ efecto.id }>
							{ estado || i > 0 ? ', ' : '' }
							<span role="button" className="efecto" title={ efecto.descripcion } onClick={ () => abrirEnciclopedia({ categoria: 'efectos', id: efecto.id }) }>
								{ efecto.texto }
							</span>
						</React.Fragment>
					)) }
				</div>
			)) }
			{ cuerpo.dolor && <div className={ `dolor-jugador necesidad-nivel-${ cuerpo.dolor.nivel }` } title={ cuerpo.dolor.titulo }>{ cuerpo.dolor.texto }</div> }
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

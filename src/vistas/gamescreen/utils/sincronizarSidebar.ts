import { Stats } from '../../../entidades/stats/stats';
import Mapa from '../../../mapa/Mapa';
import { sonIguales } from '../../../mapa/Posicion';
import { EfectoMostrado, StatMostrado, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Tiempo } from '../../../utils/tiempo/Tiempo';
import { motivosDeLaBarra, sonLosMismosMotivos } from '../controllers/barraDeAcciones';
import { actividadParaElSidebar, sonLaMismaActividad } from './describirActividad';
import { efectosParaElSidebar } from './describirEfecto';
import { necesidadesParaElSidebar, sonLasMismasNecesidades } from './describirNecesidades';
import { combateParaElSidebar } from './describirEquipo';
import { describirStat, statsParaElSidebar } from './describirStat';
import { luzParaElSidebar } from './describirLuz';
import { describirParaElJugador } from './describirTile';

/**
 * Copia al store lo que muestra el sidebar y cambia fuera de React: la posición, la vida, los atributos, los efectos y
 * la actividad y la luz del jugador, la hora del juego, si la partida terminó, los items del tile del jugador, lo que hay en el tile que se mira y qué
 * botones de la barra de acciones se pueden usar. Lo llama el game loop en cada frame.
 * Solo actualiza lo que cambió: así React no re-renderiza el sidebar en cada frame.
 */
export function sincronizarSidebar(): void {
	const estado = useStore.getState();
	const { player } = estado;
	if (player?.posicion && !sonIguales(player.posicion, estado.centroPantalla)) {
		estado.setCentroPantalla({ ...player.posicion });
	}
	const salud = player?.statsComp?.salud;
	// Hacia arriba: con la regeneración la salud tiene decimales, y un jugador vivo nunca muestra 0.
	const saludVisible = salud ? Math.ceil(salud.actual) : 0;
	if (salud) {
		const maxima = Stats.valor(player, 'saludMaxima');
		const explicacion = describirStat(player, 'saludMaxima');
		const { saludJugador } = estado;
		if (saludVisible !== saludJugador.actual || maxima !== saludJugador.max || explicacion !== saludJugador.explicacion) {
			estado.setSaludJugador({ actual: saludVisible, max: maxima, explicacion });
		}
	}
	sincronizarStats();
	sincronizarCombate();
	sincronizarEfectos();
	sincronizarNecesidades();
	sincronizarActividad();
	sincronizarLuz();
	const horaActual = Tiempo.obtenerHora();
	if (horaActual !== estado.hora) {
		estado.setHora(horaActual);
	}
	if (EventManager.partidaTerminada() !== estado.partidaTerminada) {
		estado.setPartidaTerminada(EventManager.partidaTerminada());
	}
	sincronizarItemsAqui();
	sincronizarMirada();
	sincronizarApuntado();
	sincronizarConstruccion();
	sincronizarBarra();
}

/** Con qué ve el jugador (LUZI-6 de `specs/archivo/luz-y-fuego.md`): cambia con su luz, la hora y las fuentes cercanas. */
function sincronizarLuz(): void {
	const { player, luzJugador, setLuzJugador } = useStore.getState();
	if (!player?.posicion) return;
	const luz = luzParaElSidebar(player);
	if (luz.texto !== luzJugador?.texto || luz.titulo !== luzJugador?.titulo) {
		setLuzJugador(luz);
	}
}

/** Los atributos del jugador, con su explicación: cambian con los modificadores. */
function sincronizarStats(): void {
	const { player, statsJugador, setStatsJugador } = useStore.getState();
	if (!player?.statsComp) return;
	const stats = statsParaElSidebar(player);
	if (!sonLosMismosStats(stats, statsJugador)) {
		setStatsJugador(stats);
	}
}

function sonLosMismosStats(a: StatMostrado[], b: StatMostrado[]): boolean {
	return a.length === b.length && a.every((stat, i) => stat.stat === b[i].stat && stat.valor === b[i].valor
		&& stat.base === b[i].base && stat.explicacion === b[i].explicacion);
}

/** El ataque y la armadura del jugador: cambian con el equipo y los modificadores (EQI-6). */
function sincronizarCombate(): void {
	const { player, combateJugador, setCombateJugador } = useStore.getState();
	if (!player?.statsComp) return;
	const combate = combateParaElSidebar(player);
	if (combate.ataque !== combateJugador?.ataque || combate.armadura !== combateJugador?.armadura
		|| combate.explicacionArmadura !== combateJugador?.explicacionArmadura || combate.distancia !== combateJugador?.distancia) {
		setCombateJugador(combate);
	}
}

/** Los efectos del jugador con el tiempo que les queda: cambian con cada acción. */
function sincronizarEfectos(): void {
	const { player, efectosJugador, setEfectosJugador } = useStore.getState();
	if (!player) return;
	const efectos = efectosParaElSidebar(player);
	if (!sonLosMismosEfectos(efectos, efectosJugador)) {
		setEfectosJugador(efectos);
	}
}

function sonLosMismosEfectos(a: EfectoMostrado[], b: EfectoMostrado[]): boolean {
	return a.length === b.length && a.every((efecto, i) => efecto.id === b[i].id && efecto.nombre === b[i].nombre
		&& efecto.descripcion === b[i].descripcion && efecto.perjudicial === b[i].perjudicial && efecto.restante === b[i].restante);
}

/** Las necesidades del jugador: cambian con el reloj, pero el texto solo cada tanto. */
function sincronizarNecesidades(): void {
	const { player, necesidadesJugador, setNecesidadesJugador } = useStore.getState();
	if (!player) return;
	const necesidades = necesidadesParaElSidebar(player);
	if (!sonLasMismasNecesidades(necesidades, necesidadesJugador)) {
		setNecesidadesJugador(necesidades);
	}
}

/** La actividad del jugador, con su progreso: cambia con cada paso, pero el porcentaje solo cada tanto. */
function sincronizarActividad(): void {
	const { player, actividadJugador, setActividadJugador } = useStore.getState();
	if (!player) return;
	const actividad = actividadParaElSidebar(player);
	if (!sonLaMismaActividad(actividad, actividadJugador)) {
		setActividadJugador(actividad);
	}
}

/** Por qué no se puede usar cada botón de la barra: cambia con lo que hay en el tile del jugador y a su lado. */
function sincronizarBarra(): void {
	const estado = useStore.getState();
	const motivos = motivosDeLaBarra();
	if (!sonLosMismosMotivos(motivos, estado.motivosDeLaBarra)) {
		estado.setMotivosDeLaBarra(motivos);
	}
}

/** Los nombres de los items del tile del jugador, el de arriba primero: el jugador se dibuja encima y los tapa. */
function sincronizarItemsAqui(): void {
	const { player, itemsAqui, setItemsAqui } = useStore.getState();
	if (!player?.posicion) return;
	const nombres = [...Mapa.obtenerTile(player.posicion).itemsVisibles].reverse().map((item) => item.nombreConCantidad());
	if (nombres.join('\n') !== itemsAqui.join('\n')) {
		setItemsAqui(nombres);
	}
}

/** Si muere el jugador, sale del modo apuntar. */
function sincronizarApuntado(): void {
	const { apuntado, setApuntado } = useStore.getState();
	if (apuntado && EventManager.partidaTerminada()) setApuntado(null);
}

/** Si muere el jugador, sale del modo construir. */
function sincronizarConstruccion(): void {
	const { construccion, setConstruccion } = useStore.getState();
	if (construccion && EventManager.partidaTerminada()) setConstruccion(null);
}

/**
 * Lo que hay en el tile que se está mirando puede cambiar sin mover el cursor (por ejemplo, si el jugador sigue
 * un camino y cambia lo que ve). Si el jugador murió, sale del modo mirar.
 */
function sincronizarMirada(): void {
	const { mirada, player, setMirada } = useStore.getState();
	if (!mirada) return;
	if (EventManager.partidaTerminada()) {
		setMirada(null);
		return;
	}
	const descripcion = describirParaElJugador(mirada.posicion, player);
	if (descripcion.join('\n') !== mirada.descripcion.join('\n')) {
		setMirada({ ...mirada, descripcion });
	}
}

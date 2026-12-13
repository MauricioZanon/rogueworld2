import { Stats } from '../../../entidades/stats/stats';
import Mapa from '../../../mapa/Mapa';
import { sonIguales } from '../../../mapa/Posicion';
import { ClimaMostrado, EfectoMostrado, StatMostrado, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Tiempo } from '../../../utils/tiempo/Tiempo';
import { Mana } from '../../../entidades/magia/mana';
import { motivosDeLaBarra, sonLosMismosMotivos } from '../controllers/barraDeAcciones';
import { hechizosParaLaBarra, sonLosMismosHechizos } from '../controllers/lanzar';
import { actividadParaElSidebar, sonLaMismaActividad } from './describirActividad';
import { climaParaElSidebar } from './describirClima';
import { efectosParaElSidebar } from './describirEfecto';
import { necesidadesParaElSidebar, sonLasMismasNecesidades } from './describirNecesidades';
import { combateParaElSidebar } from './describirEquipo';
import { describirStat, statsParaElSidebar } from './describirStat';
import { luzParaElSidebar } from './describirLuz';
import { describirParaElJugador } from './describirTile';
import { zonaParaElSidebar } from './describirZona';

/**
 * El bioma de la zona del jugador (BIOI-1 de `specs/archivo/biomas.md`) y la locación en la que está (LOCI-2 de
 * `specs/archivo/locaciones-procedurales.md`); solo escribe si cambió. Se calcula en cada frame: son tres valores de ruido y, con la caché de
 * las regiones, nueve búsquedas en un mapa; depende también de la semilla (otra partida en la misma posición).
 */
function sincronizarZona(): void {
	const estado = useStore.getState();
	const zona = zonaParaElSidebar(estado.player?.posicion);
	const actual = estado.zonaJugador;
	if (zona?.nombre !== actual?.nombre || zona?.descripcion !== actual?.descripcion
		|| zona?.lugar?.nombre !== actual?.lugar?.nombre || zona?.lugar?.descripcion !== actual?.lugar?.descripcion) {
		estado.setZonaJugador(zona);
	}
}

/**
 * Copia al store lo que muestra el sidebar y cambia fuera de React: la posición, la zona, la vida, los atributos, los efectos y
 * la actividad, la luz, el maná y los hechizos del jugador, la hora del juego, si la partida terminó, los items del tile del jugador, lo que hay en el tile que se mira y qué
 * botones de la barra de acciones se pueden usar. Lo llama el game loop en cada frame.
 * Solo actualiza lo que cambió: así React no re-renderiza el sidebar en cada frame.
 */
export function sincronizarSidebar(): void {
	const estado = useStore.getState();
	const { player } = estado;
	const nombre = player?.nombrePropio ?? null;
	if (nombre !== estado.nombreJugador) {
		estado.setNombreJugador(nombre);
	}
	if (player?.posicion && !sonIguales(player.posicion, estado.centroPantalla)) {
		estado.setCentroPantalla({ ...player.posicion });
	}
	sincronizarZona();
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
	sincronizarMana();
	sincronizarStats();
	sincronizarCombate();
	sincronizarEfectos();
	sincronizarNecesidades();
	sincronizarActividad();
	sincronizarLuz();
	sincronizarClima();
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
	sincronizarHechizos();
}

/**
 * El maná del jugador (HEZI-1 de `specs/archivo/mana-y-hechizos.md`), hacia abajo (se recupera con decimales), con el máximo y la recuperación
 * en la explicación.
 */
function sincronizarMana(): void {
	const { player, manaJugador, setManaJugador } = useStore.getState();
	if (!player?.statsComp) return;
	const mana = {
		actual: Math.floor(Mana.actual(player)),
		max: Mana.maximo(player),
		explicacion: `${ describirStat(player, 'manaMaximo') }. Recovers ${ Stats.valor(player, 'regeneracionDeMana') } per minute.`,
	};
	if (mana.actual !== manaJugador?.actual || mana.max !== manaJugador?.max || mana.explicacion !== manaJugador?.explicacion) {
		setManaJugador(mana);
	}
}

/** Los botones de la barra de hechizos (HEZI-2): cambian con los pergaminos, el maná y la luz. */
function sincronizarHechizos(): void {
	const { player, hechizosDeLaBarra, setHechizosDeLaBarra } = useStore.getState();
	const hechizos = hechizosParaLaBarra(player);
	if (!sonLosMismosHechizos(hechizos, hechizosDeLaBarra)) {
		setHechizosDeLaBarra(hechizos);
	}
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

/**
 * La fecha, el tiempo y el abrigo del jugador (CLII-1 de `specs/archivo/clima-y-temperatura.md`): cambian con el reloj, el lugar, la ropa y
 * el fuego, pero el texto (con las temperaturas enteras) solo cada tanto.
 */
function sincronizarClima(): void {
	const { player, climaJugador, setClimaJugador } = useStore.getState();
	if (!player?.posicion) return;
	const clima = climaParaElSidebar(player);
	if (!sonElMismoClima(clima, climaJugador)) {
		setClimaJugador(clima);
	}
}

function sonElMismoClima(a: ClimaMostrado | null, b: ClimaMostrado | null): boolean {
	if (!a || !b) return a === b;
	return a.fecha === b.fecha && a.tiempo === b.tiempo && a.tituloTiempo === b.tituloTiempo && a.abrigo === b.abrigo
		&& a.tituloAbrigo === b.tituloAbrigo && a.nivel === b.nivel && a.grave === b.grave;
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

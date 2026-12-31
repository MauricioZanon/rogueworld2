import { Stats } from '../../../entidades/stats/stats';
import Mapa from '../../../mapa/Mapa';
import { ClimaMostrado, EfectoMostrado, StatMostrado, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { momentoDelDia } from '../../../utils/tiempo/calendario';
import { corre } from '../../../entidades/correr';
import { Mana } from '../../../entidades/magia/mana';
import { hechizosParaLaBarra, sonLosMismosHechizos } from '../controllers/lanzar';
import { cargaParaElSidebar } from './describirCarga';
import { climaParaElSidebar } from './describirClima';
import { cuerpoParaElSidebar, esElMismoCuerpo } from './describirCuerpo';
import { efectosParaElSidebar } from './describirEfecto';
import { necesidadesParaElSidebar, sonLasMismasNecesidades } from './describirNecesidades';
import { describirStat, statsParaElSidebar } from './describirStat';
import { luzParaElSidebar } from './describirLuz';
import { monturaParaElSidebar } from './describirMontura';
import { seguidoresParaElSidebar } from './describirSeguidor';
import { sigiloParaElSidebar } from './describirSigilo';
import { staminaParaElSidebar } from './describirStamina';
import { describirParaElJugador } from './describirTile';
import { zonaParaElSidebar } from './describirZona';
import { Consejos } from './consejos';

/**
 * El bioma de la zona del jugador (BIOI-1 de `specs/archivo/29-biomas.md`) y la locación en la que está (LOCI-2 de
 * `specs/archivo/30-locaciones-procedurales.md`), con su peligro; solo escribe si cambió. Se calcula en cada frame: son tres valores de ruido y, con la caché de
 * las regiones, nueve búsquedas en un mapa; depende también de la semilla (otra partida en la misma posición).
 */
function sincronizarZona(): void {
	const estado = useStore.getState();
	const zona = zonaParaElSidebar(estado.player?.posicion, estado.player);
	const actual = estado.zonaJugador;
	if (zona?.nombre !== actual?.nombre || zona?.descripcion !== actual?.descripcion
		|| zona?.peligro.texto !== actual?.peligro.texto
		|| zona?.lugar?.nombre !== actual?.lugar?.nombre || zona?.lugar?.descripcion !== actual?.lugar?.descripcion) {
		estado.setZonaJugador(zona);
	}
}

/**
 * Copia al store lo que muestra el sidebar y cambia fuera de React: la zona, la vida, los atributos, los efectos, la luz, el sigilo, el
 * maná y los hechizos del jugador, el momento del día, si la partida terminó, los items del tile del jugador y lo que hay en el tile que se mira.
 * Lo llama el game loop en cada frame.
 * Solo actualiza lo que cambió: así React no re-renderiza el sidebar en cada frame.
 */
export function sincronizarSidebar(): void {
	const estado = useStore.getState();
	const { player } = estado;
	const nombre = player?.nombrePropio ?? null;
	if (nombre !== estado.nombreJugador) {
		estado.setNombreJugador(nombre);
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
	sincronizarStamina();
	sincronizarStats();
	sincronizarCuerpo();
	sincronizarEfectos();
	sincronizarNecesidades();
	sincronizarLuz();
	sincronizarSigilo();
	sincronizarMontura();
	sincronizarSeguidores();
	sincronizarClima();
	const momento = momentoDelDia();
	if (momento !== estado.momentoDelDia) {
		estado.setMomentoDelDia(momento);
	}
	// Al empezar cada turno del jugador, un consejo de primera vez, si hay (CONS-3 de `specs/archivo/25-ayuda-en-el-juego.md`).
	Consejos.revisar(player);
	if (EventManager.partidaTerminada() !== estado.partidaTerminada) {
		estado.setPartidaTerminada(EventManager.partidaTerminada());
	}
	sincronizarItemsAqui();
	sincronizarMirada();
	sincronizarApuntado();
	sincronizarConstruccion();
	sincronizarHechizos();
}

/**
 * El maná del jugador (HEZI-1 de `specs/archivo/34-mana-y-hechizos.md`), hacia abajo (se recupera con decimales), con el máximo y la recuperación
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

/** La stamina, la carga y si corre (STMI-1 y STMI-2 de `specs/archivo/49-stamina-encumbrance-y-velocidad.md`). */
function sincronizarStamina(): void {
	const { player, staminaJugador, setStaminaJugador, cargaJugador, setCargaJugador, correJugador, setCorreJugador } = useStore.getState();
	if (!player?.statsComp) return;
	const stamina = staminaParaElSidebar(player);
	if (stamina.actual !== staminaJugador?.actual || stamina.max !== staminaJugador?.max || stamina.explicacion !== staminaJugador?.explicacion
		|| stamina.estado?.texto !== staminaJugador?.estado?.texto) {
		setStaminaJugador(stamina);
	}
	const carga = cargaParaElSidebar(player);
	if (carga.texto !== cargaJugador?.texto || carga.titulo !== cargaJugador?.titulo) {
		setCargaJugador(carga);
	}
	if (corre(player) !== correJugador) {
		setCorreJugador(corre(player));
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

/** Con qué ve el jugador (LUZI-6 de `specs/archivo/16-luz-y-fuego.md`): cambia con su luz, la hora y las fuentes cercanas. */
function sincronizarLuz(): void {
	const { player, luzJugador, setLuzJugador } = useStore.getState();
	if (!player?.posicion) return;
	const luz = luzParaElSidebar(player);
	if (luz.texto !== luzJugador?.texto || luz.titulo !== luzJugador?.titulo) {
		setLuzJugador(luz);
	}
}

/** El modo sigiloso y si está a la vista (SIGI-2 de `specs/archivo/39-sigilo.md`): cambian con el comando, la luz y el stat. */
function sincronizarSigilo(): void {
	const { player, sigiloJugador, setSigiloJugador } = useStore.getState();
	if (!player?.posicion || !player.statsComp) return;
	const sigilo = sigiloParaElSidebar(player);
	if (sigilo.texto !== sigiloJugador?.texto || sigilo.titulo !== sigiloJugador?.titulo) {
		setSigiloJugador(sigilo);
	}
}

/** Lo que monta y el carro que arrastra (MONI-4 de `specs/archivo/43-monturas-y-carros.md`): cambian al montar, al enganchar y al llenar el carro. */
function sincronizarMontura(): void {
	const { player, monturaJugador, setMonturaJugador } = useStore.getState();
	if (!player?.posicion) return;
	const montura = monturaParaElSidebar(player);
	if (montura !== monturaJugador) {
		setMonturaJugador(montura);
	}
}

/** Los que siguen al jugador (SEI-3 de `specs/archivo/66-seguidores.md`): cambian con cada golpe, cada orden y cada día. */
function sincronizarSeguidores(): void {
	const { player, seguidoresJugador, setSeguidoresJugador } = useStore.getState();
	if (!player?.posicion) return;
	const seguidores = seguidoresParaElSidebar(player);
	const iguales = seguidores.length === seguidoresJugador.length
		&& seguidores.every(({ id, texto, titulo }, i) => id === seguidoresJugador[i].id && texto === seguidoresJugador[i].texto && titulo === seguidoresJugador[i].titulo);
	if (!iguales) setSeguidoresJugador(seguidores);
}

/**
 * La fecha, el tiempo y el abrigo del jugador (CLII-1 de `specs/archivo/31-clima-y-temperatura.md`): cambian con el reloj, el lugar, la ropa y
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

/** Las partes del cuerpo que no están sanas y el dolor (PCI-1 de `specs/archivo/50-partes-del-cuerpo.md`). */
function sincronizarCuerpo(): void {
	const { player, cuerpoJugador, setCuerpoJugador } = useStore.getState();
	if (!player?.statsComp) return;
	const cuerpo = cuerpoParaElSidebar(player);
	if (!esElMismoCuerpo(cuerpo, cuerpoJugador)) {
		setCuerpoJugador(cuerpo);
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

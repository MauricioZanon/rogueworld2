import Acciones from '../../../entidades/acciones/Acciones';
import { IdAccion, accionesPosibles } from '../../../entidades/acciones/accionesPosibles';
import { cantidadQuePuedeCargar } from '../../../entidades/inventario';
import type Entidad from '../../../entidades/Entidad';
import type Item from '../../../entidades/Item';
import { SIN_CAÑA } from '../../../entidades/pesca';
import Mapa from '../../../mapa/Mapa';
import { PosicionLocal } from '../../../mapa/Posicion';
import Tile from '../../../mapa/Tile';
import { PuntoEnElMapa, useStore } from '../../../store/store';
import { EventManager } from '../../../utils/event-manager/eventManager';
import { Opcion } from '../../componentes/ListaDeOpciones';
import { describirParaElJugador } from '../utils/describirTile';
import { PARTIDA_TERMINADA, alternarSigilo, avisar, caminarHasta, intentar, mirar } from './accionesDelJugador';
import { abrirContenedores } from './controlContenedores';
import { IdBuscar, abrirEnciclopedia, esOpcionParaBuscar, objetivoDeLaOpcion, opcionesParaBuscar } from './controlEnciclopedia';
import { abrirInventario } from './controlInventario';
import { IdComando, teclaVisible, teclasDe } from './teclas';

/**
 * El menú del clic derecho (MOUSE-2): todas las acciones posibles sobre un tile, con la tecla de su comando y las
 * bloqueadas con su motivo. Es una ventana: mientras está abierto, el juego está en pausa.
 */

/**
 * Lo que se puede elegir en el menú: una acción de la lógica o `recogerParte`, que no es una acción: abre el selector
 * de cantidad para recoger parte de una pila (PILI-4 de `specs/archivo/05-pilas-de-items.md`); o buscar algo del tile en la
 * enciclopedia (`buscar:<categoria>:<id>`, ENCV-5 de `specs/archivo/25-ayuda-en-el-juego.md`).
 */
export type IdOpcionDelMenu = IdAccion | 'recogerParte' | 'elegirQueRecoger' | IdBuscar;

/**
 * El comando que hace lo mismo que cada acción, para mostrar su tecla en el menú. Atacar, abrir y caminar no tienen:
 * con el teclado se hacen moviéndose hacia el tile.
 */
const COMANDO_DE_ACCION: Partial<Record<IdAccion, IdComando>> = {
	disparar: 'disparar',
	arrojar: 'arrojar',
	recoger: 'recoger',
	cerrar: 'cerrar',
	incendiar: 'incendiar',
	recolectar: 'recolectar',
	desarmar: 'desarmar',
	subir: 'subir',
	bajar: 'bajar',
	esperar: 'esperar',
	sigilo: 'sigilo',
	mirar: 'mirar',
};

/**
 * Abre el menú contextual del tile junto al cursor o, sin `punto` (el comando interactuar), centrado. Se puede abrir
 * siempre, también con la partida terminada.
 */
export function abrirMenuContextual(tile: Tile, punto?: PuntoEnElMapa): void {
	useStore.getState().setVentana({ tipo: 'menuContextual', posicion: { ...tile.posicion }, ...(punto ? { punto: { ...punto } } : {}) });
}

/**
 * Las acciones por las que un tile cuenta para el comando interactuar: lo que se hace con puertas, mecanismos, santuarios (APHI-5
 * de `specs/archivo/35-aprender-hechizos.md`) y barreras que abre un hechizo (BMI-2 de `specs/archivo/37-barreras-magicas.md`).
 */
const ACCIONES_DE_INTERACCION: ReadonlySet<IdAccion> = new Set<IdAccion>([
	'abrir', 'cerrar', 'abrirConLlave', 'cerrarConLlave', 'destrabar', 'forzarCerradura', 'forzarConPalanca', 'romper', 'accionar', 'meditar',
	'lanzarSobre',
	// Montar, desmontar y el carro (MONI-1 de `specs/archivo/43-monturas-y-carros.md`).
	'montar', 'desmontar', 'engancharCarro', 'soltarCarro',
	// Trabar una puerta y rearmar un lazo (REFI-2 de `specs/archivo/56-refugio-y-base.md`).
	'trabar', 'rearmar',
	// Un seguidor, un cautivo o un sabueso (SEI-2 de `specs/archivo/66-seguidores.md`).
	'intercambiar', 'liberar', 'alimentar',
	// El ganado (GNI-1 de `specs/archivo/68-domar-y-criar.md`).
	'llevar', 'dejarAqui', 'sacar', 'faenar',
	// Subir a un bote, bajar de él y pescar (PEI-3 de `specs/archivo/67-pesca-y-botes.md`).
	'embarcar', 'desembarcar', 'pescar',
]);

/**
 * Los tiles que el jugador ve, el suyo y los de al lado, con algo para hacer con el comando interactuar (BARI-2 de
 * `specs/archivo/20-cerraduras-y-barreras.md`): abrir, cerrar, abrir o cerrar con llave, destrabar, forzar, romper, accionar. Cuentan
 * también los que solo tienen acciones bloqueadas: el menú dice por qué. El agua, solo si lleva una caña.
 */
export function tilesParaInteractuar(jugador: Entidad): Tile[] {
	const visibles = jugador.visionComp?.tilesVisibles;
	return [Mapa.obtenerTile(jugador.posicion), ...Mapa.obtenerTilesAdyacentes(jugador.posicion)]
		.filter((tile) => visibles?.has(tile) && accionesPosibles(jugador, tile).some(({ id, motivo }) => (
			ACCIONES_DE_INTERACCION.has(id) && !(id === 'pescar' && motivo === SIN_CAÑA)
		)));
}

/**
 * El comando interactuar (BARI-2): con un solo tile cerca con algo para hacer, abre su menú contextual, centrado; con
 * varios, pide la dirección (la tecla de esperar elige el propio tile); sin ninguno, lo dice. Así todo lo del menú
 * contextual se hace también con el teclado.
 */
export function interactuarCerca(): void {
	if (!EventManager.esTurnoDelJugador()) return;
	const { player, setAccionPendiente } = useStore.getState();
	const tiles = tilesParaInteractuar(player);
	if (tiles.length === 0) {
		avisar('There\'s nothing to interact with nearby.');
	} else if (tiles.length === 1) {
		abrirMenuContextual(tiles[0]);
	} else {
		setAccionPendiente({ accion: 'interactuar', pregunta: `Interact in which direction? (${ teclaVisible('esperar') }: here)` });
	}
}

export function cerrarMenuContextual(): void {
	useStore.getState().setVentana(null);
}

/** El título del menú: la primera línea de lo que el jugador sabe del tile ("Goblin (herido)"). */
export function tituloDelMenu(posicion: PosicionLocal): string {
	return describirParaElJugador(posicion, useStore.getState().player)[0] ?? '';
}

/**
 * Las opciones del menú, en el orden de `accionesPosibles`. Con la partida terminada, todas deshabilitadas (MOUSE-4).
 * El id de cada opción es el de su acción. Si se puede recoger una pila de la que le entra más de una unidad, después
 * de recoger va `recogerParte`. Al final, sin tecla propia y también con la partida terminada, `Look up …` por cada cosa
 * del tile, si lo ve (ENCV-5 de `specs/archivo/25-ayuda-en-el-juego.md`).
 */
export function opcionesDelMenu(posicion: PosicionLocal): Opcion[] {
	const tile = Mapa.obtenerTile(posicion);
	return [...opcionesDeAcciones(tile), ...opcionesParaBuscar(tile)];
}

function opcionesDeAcciones(tile: Tile): Opcion[] {
	const { player } = useStore.getState();
	const terminada = EventManager.partidaTerminada();
	const posicion = tile.posicion;
	return accionesPosibles(player, tile).flatMap((accion) => {
		const comando = COMANDO_DE_ACCION[accion.id];
		const opcion: Opcion = {
			id: accion.id,
			texto: accion.texto,
			teclas: comando ? teclasDe(comando) : undefined,
			motivo: terminada ? PARTIDA_TERMINADA : accion.motivo,
			// Lo que pasa si se hace (atacar a un neutral, ALDI-5 de `specs/archivo/32-aldeas-npc-y-comercio.md`): pide confirmación.
			...(accion.aviso && !terminada ? { detalle: [accion.aviso] } : {}),
		};
		if (accion.id !== 'recoger' || accion.motivo) return [opcion];
		const opciones = [opcion];
		if (pilaParaRecogerParte(posicion)) {
			opciones.push({ id: 'recogerParte', texto: 'Pick up some…', motivo: terminada ? PARTIDA_TERMINADA : undefined });
		}
		// Con varios items, elegir cuál en la pantalla de los contenedores (CTI-1 de `specs/archivo/24-contenedores.md`).
		if (tile.itemsVisibles.length > 1) {
			opciones.push({ id: 'elegirQueRecoger', texto: 'Choose what to pick up…', teclas: teclasDe('transferir'), motivo: terminada ? PARTIDA_TERMINADA : undefined });
		}
		return opciones;
	});
}

/**
 * Cierra el menú y hace la acción elegida: mirar entra en el modo mirar con el cursor en ese tile; recoger una parte
 * abre el selector de cantidad; arrojar abre el inventario para elegir qué; el resto pasa por `intentar`, como las teclas (fuera del turno del jugador no hace
 * nada).
 */
export function elegirDelMenu(posicion: PosicionLocal, id: IdOpcionDelMenu): void {
	cerrarMenuContextual();
	if (esOpcionParaBuscar(id)) {
		abrirEnciclopedia(objetivoDeLaOpcion(id));
		return;
	}
	if (id === 'mirar') {
		if (!EventManager.partidaTerminada()) mirar(posicion);
		return;
	}
	// Un modo, no una acción: no corta el camino ni la actividad (SIGI-1 de `specs/archivo/39-sigilo.md`).
	if (id === 'sigilo') {
		alternarSigilo();
		return;
	}
	if (id === 'arrojar') {
		// Qué arrojar se elige en el inventario, que lo arroja a este tile (APU-6).
		abrirInventario('arrojar', posicion);
		return;
	}
	if (id === 'elegirQueRecoger') {
		abrirContenedores(posicion);
		return;
	}
	if (id === 'recogerParte') {
		useStore.getState().setVentana({ tipo: 'recogerParte', posicion: { ...posicion } });
		return;
	}
	if (id === 'caminar') {
		caminarHasta(Mapa.obtenerTile(posicion));
		return;
	}
	intentar(Mapa.obtenerTile(posicion), id);
}

/**
 * La pila de arriba del tile del jugador en esa posición y cuántas unidades le entran, si puede recoger más de una de
 * ella (para elegir cuántas); si no, `null`.
 */
export function pilaParaRecogerParte(posicion: PosicionLocal): { item: Item; maximo: number } | null {
	const { player } = useStore.getState();
	const tile = Mapa.obtenerTile(posicion);
	const item = tile.itemVisible;
	if (!item || item.cantidad < 2 || tile.actor !== player) return null;
	const maximo = cantidadQuePuedeCargar(player, item);
	return maximo > 1 ? { item, maximo } : null;
}

export function cerrarRecogerParte(): void {
	useStore.getState().setVentana(null);
}

/** Cierra la ventana y recoge esa cantidad de la pila de arriba del tile, si es el turno del jugador. */
export function recogerParte(posicion: PosicionLocal, cantidad: number): void {
	cerrarRecogerParte();
	const item = Mapa.obtenerTile(posicion).itemVisible;
	if (!item || !EventManager.esTurnoDelJugador()) return;
	EventManager.accionDelJugador((jugador) => Acciones.recoger(jugador, item, cantidad));
}

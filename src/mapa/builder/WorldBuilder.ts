import Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import { IdEntidad } from '../../types/types';
import Tile from '../Tile';
import { construirLasDelInicio, poblarMundo } from '../locaciones/locaciones';
import Mapa from '../Mapa';
import { PosicionLocal } from '../Posicion';
import { calcularFOV } from '../../utils/FOV/FOV';
import { EventManager } from '../../utils/event-manager/eventManager';
import { resumirMemoria } from '../../entidades/mapaDelMundo/conocimiento';

/** Las de antes, para las pruebas: construyen con el `RNG` en curso (LOCF-2 de `specs/archivo/30-locaciones-procedurales.md`). */
export { crearCementerio, crearCueva, crearDungeon } from '../locaciones/fabricas';

/** Donde empieza el jugador: el centro del chunk 0,0 de la superficie. */
const POSICION_INICIAL_JUGADOR: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };
/**
 * Un claro alrededor del inicio (columnas y filas del chunk 0,0, incluidas): así nada tapa el muestrario y el jugador
 * empieza siempre en POSICION_INICIAL_JUGADOR. Conserva el terreno natural: solo convierte en piso lo intransitable
 * (si no, sobre la tierra se vería un rectángulo de pasto alrededor del jugador).
 */
const ZONA_INICIAL = { tx0: 5, ty0: 8, tx1: 24, ty1: 15 };
/**
 * Un tile de cada terreno, al norte del jugador: cada piso en la fila MUESTRARIO_TY y su pared justo detrás,
 * en la misma columna, para comparar los dos. El pasto y la ceniza no tienen pared, la reja (que no tiene piso) va detrás
 * del barro, la puerta cerrada detrás de la abierta, el agua profunda detrás de la poco profunda, el árbol detrás
 * del pasto y la veta de hierro detrás de un piso de piedra (es una pared de piedra con mineral). Las puertas con llave y
 * trabadas, el derrumbe y el rastrillo cerrado (`specs/archivo/20-cerraduras-y-barreras.md`) van detrás de lo que se abre, se rompe
 * o se despeja de ellos; las trabadas, detrás de un piso. La empalizada (`specs/archivo/23-construccion-y-muebles.md`), detrás de la arena.
 * Los terrenos de los biomas (`specs/archivo/29-biomas.md`, BION-3): el pino detrás de la nieve y el árbol viejo detrás de la hojarasca.
 */
const MUESTRARIO: [IdEntidad, IdEntidad | null][] = [
	['sand' as IdEntidad, 'palisade' as IdEntidad],
	['grass_floor', 'tree'],
	['dirt_floor', 'dirt_wall'],
	['stone_floor', 'stone_wall'],
	['wooden_floor', 'wooden_wall'],
	['brick_floor', 'brick_wall'],
	['mud' as IdEntidad, 'iron_fence'],
	['open_door', 'closed_door'],
	['shallow_water', 'deep_water'],
	['ash_floor', 'barred_door_north'],
	['stone_floor', 'iron_vein'],
	['open_mausoleum_door', 'closed_mausoleum_door'],
	['broken_door', 'locked_mausoleum_door'],
	['brambles', 'rubble'],
	['raised_portcullis', 'portcullis'],
	['dirt_floor', 'barred_door_south'],
	['dirt_floor', 'barred_door_east'],
	['dirt_floor', 'barred_door_west'],
	['snow' as IdEntidad, 'pine_tree' as IdEntidad],
	['forest_floor' as IdEntidad, 'old_tree' as IdEntidad],
];
const MUESTRARIO_TX = 5;
const MUESTRARIO_TY = 9;
/**
 * La segunda fila del muestrario, al sur del jugador (la primera no tiene más lugar): las barreras mágicas (`specs/archivo/37-barreras-magicas.md`,
 * BML-5), cada una detrás de lo que queda al abrirla o de lo que se le parece, en la fila `MUESTRARIO_SUR_TY` y su pared en la
 * de abajo. El barro maldito no tiene pared.
 */
const MUESTRARIO_SUR: [IdEntidad, IdEntidad | null][] = [
	['brick_floor', 'sealed_door'],
	['raised_portcullis', 'sealed_portcullis'],
	['stone_floor', 'living_rock'],
	['shallow_water', 'flooded_passage'],
	['cursed_mire', null],
	// El sauce y lo que queda al descortezarlo (DLR-4 de `specs/archivo/50-partes-del-cuerpo.md`).
	['stripped_willow' as IdEntidad, 'willow' as IdEntidad],
	// El hielo del agua helada (RNI-1 de `specs/archivo/53-renovacion-del-mundo.md`): en el juego solo aparece en invierno.
	['ice' as IdEntidad, null],
	// La tierra labrada y el agua de la costa (spec `specs/archivo/55-agricultura-y-conservacion.md`): la primera solo la hace el jugador.
	['tilled_soil', 'salt_water' as IdEntidad],
	// El piso de madera sin techo con el muro de mampostería, y la tierra techada (spec `specs/archivo/56-refugio-y-base.md`): los construye el jugador.
	['plank_floor' as IdEntidad, 'masonry_wall' as IdEntidad],
	['roofed_dirt_floor' as IdEntidad, null],
	// Las vetas de los metales comunes (MTL-1 de `specs/archivo/60-materiales-y-equipo.md`). Las de los mágicos no: se buscan en lo profundo.
	['stone_floor', 'copper_vein'],
	['stone_floor', 'tin_vein'],
	['stone_floor', 'silver_vein'],
	// Las de las locaciones por nivel (`specs/archivo/62-locaciones-por-nivel.md`): el camino, la cumbre, los pasos y los portones.
	['dirt_road', 'collapsed_passage'],
	['steep_slope', 'barred_gate_north'],
	['windswept_snow', 'barred_gate_south'],
	['narrow_vent', null],
	['open_gate_north', null],
	['open_gate_south', null],
];
const MUESTRARIO_SUR_TY = 14;
/** Un montón de piedras dos tiles al este del jugador: una pila para probar recoger y soltar cantidades. */
const PIEDRAS_INICIALES = { tx: 14, ty: 12, cantidad: 5 };
/** Unas ramas en la fila de los recursos: como las que hay en el bosque, son un item. */
const RAMAS_INICIALES = { tx: 15, ty: 13, cantidad: 2 };
/**
 * Para probar la recolección (RECG-4 de `specs/archivo/17-herramientas-y-recoleccion.md`): un hacha y un pico en el suelo, al oeste del
 * jugador, y un recurso suelto de cada tipo en la fila de abajo (las features no bloquean el paso).
 */
const HERRAMIENTAS_INICIALES: { tx: number; ty: number; id: IdEntidad }[] = [
	{ tx: 10, ty: 12, id: 'axe' },
	{ tx: 10, ty: 13, id: 'pickaxe' },
];
/** Un pergamino de luz y uno de dardo de fuego en el suelo, al lado del jugador (PERG-4 de `specs/archivo/34-mana-y-hechizos.md`). */
export const PERGAMINOS_INICIALES: { tx: number; ty: number; id: IdEntidad }[] = [
	{ tx: 11, ty: 11, id: 'scroll_of_light' as IdEntidad },
	{ tx: 13, ty: 11, id: 'scroll_of_fire_dart' as IdEntidad },
];
/** Un cofre con fibra adentro, al noreste del jugador, para probar los contenedores (CTX-7 de `specs/archivo/24-contenedores.md`). */
export const COFRE_INICIAL = { tx: 15, ty: 11, contenido: { id: 'plant_fiber' as IdEntidad, cantidad: 8 } };
const RECURSOS_INICIALES: { tx: number; ty: number; id: IdEntidad }[] = [
	{ tx: 14, ty: 13, id: 'berry_bush' },
	{ tx: 16, ty: 13, id: 'loose_stones' },
	{ tx: 17, ty: 13, id: 'yarrow_plant' },
	// Las hierbas de la alquimia (MAGA-3 de `specs/archivo/38-contenido-magico.md`).
	{ tx: 18, ty: 13, id: 'glowcap_cluster' },
	{ tx: 19, ty: 13, id: 'bitterroot_plant' },
	{ tx: 20, ty: 13, id: 'waterweed' },
	{ tx: 21, ty: 13, id: 'frostbloom_plant' },
	{ tx: 13, ty: 13, id: 'poppy_plant' as IdEntidad },
];

/**
 * Arma el mundo inicial: las locaciones del inicio (spec `specs/archivo/30-locaciones-procedurales.md`, LOCG-3: la cueva con los goblins, 4
 * chunks al norte; el dungeon, 4 chunks al sur del jugador, y el cementerio con su cripta, 4 chunks al oeste) y la zona
 * inicial con un tile de cada terreno. Si se recibe un jugador, lo ubica en el centro del chunk 0,0, construye las locaciones
 * cercanas y puebla la fauna, calcula su FOV y duerme a los actores lejanos (`EventManager.actualizarCercania`). No lee el
 * store: la lógica de juego no depende de la vista.
 */
export function crearMundoInicial(jugador?: Entidad): void {
	construirLasDelInicio();
	crearZonaInicial();

	if (jugador) {
		// La zona inicial deja libre esa posición; se busca igual por si cambia.
		const tile = Mapa.buscarTileLibreCercano(POSICION_INICIAL_JUGADOR);
		if (!tile) {
			throw new Error('No hay un tile libre cerca de la posición inicial del jugador');
		}
		tile.actor = jugador;
		// Las locaciones se construyen al acercarse el jugador (LOCG-3) y la fauna aparece en los chunks de la superficie a
		// medida que entran en la zona activa (FAUM-3).
		EventManager.usarPoblador(poblarMundo);
		EventManager.usarAlCambiarDeZona(resumirMemoria);
		// Los actores lejanos del jugador (los del nivel 1) se duermen hasta que se acerque; los chunks cercanos se pueblan.
		EventManager.actualizarCercania();
		// Después de poblar: los chunks que genera cambian la luz, y el FOV se volvería a calcular en el primer turno.
		calcularFOV(jugador);
	}
}

function crearZonaInicial(): void {
	const { tx0, ty0, tx1, ty1 } = ZONA_INICIAL;
	const tile = (tx: number, ty: number): Tile => Mapa.obtenerTile({ ...POSICION_INICIAL_JUGADOR, tx, ty });
	for (let tx = tx0; tx <= tx1; tx++) {
		for (let ty = ty0; ty <= ty1; ty++) {
			const { terreno } = tile(tx, ty);
			// Las ramas que generó el bioma taparían el muestrario.
			tile(tx, ty).quitarItemsNaturales();
			if (terreno.flags.has('INTRANSITABLE')) {
				// La referencia de pisoEquivalente ya se validó al cargar los datos.
				tile(tx, ty).terreno = EntidadFactory.obtenerDefinicion((terreno.pisoEquivalente ?? 'grass_floor') as IdEntidad);
			}
		}
	}
	MUESTRARIO.forEach(([piso, pared], i) => {
		tile(MUESTRARIO_TX + i, MUESTRARIO_TY).terreno = EntidadFactory.obtenerDefinicion(piso);
		if (pared) {
			tile(MUESTRARIO_TX + i, MUESTRARIO_TY - 1).terreno = EntidadFactory.obtenerDefinicion(pared);
		}
	});
	MUESTRARIO_SUR.forEach(([piso, pared], i) => {
		tile(MUESTRARIO_TX + i, MUESTRARIO_SUR_TY).terreno = EntidadFactory.obtenerDefinicion(piso);
		if (pared) {
			tile(MUESTRARIO_TX + i, MUESTRARIO_SUR_TY + 1).terreno = EntidadFactory.obtenerDefinicion(pared);
		}
	});
	tile(PIEDRAS_INICIALES.tx, PIEDRAS_INICIALES.ty).agregarItem(EntidadFactory.crearItem('stone', PIEDRAS_INICIALES.cantidad));
	tile(RAMAS_INICIALES.tx, RAMAS_INICIALES.ty).agregarItem(EntidadFactory.crearItem('branch', RAMAS_INICIALES.cantidad));
	HERRAMIENTAS_INICIALES.forEach((herramienta) => tile(herramienta.tx, herramienta.ty).agregarItem(EntidadFactory.crearItem(herramienta.id)));
	PERGAMINOS_INICIALES.forEach((pergamino) => tile(pergamino.tx, pergamino.ty).agregarItem(EntidadFactory.crearItem(pergamino.id)));
	RECURSOS_INICIALES.forEach((recurso) => {
		tile(recurso.tx, recurso.ty).feature = EntidadFactory.obtenerDefinicion(recurso.id);
	});
	const cofre = tile(COFRE_INICIAL.tx, COFRE_INICIAL.ty);
	cofre.feature = EntidadFactory.obtenerDefinicion('wooden_chest');
	cofre.agregarItem(EntidadFactory.crearItem(COFRE_INICIAL.contenido.id, COFRE_INICIAL.contenido.cantidad));
}

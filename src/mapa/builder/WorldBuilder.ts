import Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import { IdEntidad } from '../../types/types';
import Tile from '../Tile';
import CuevaFactory, { PreferenciasCuevaConPasillos } from '../cueva/CuevaFactory';
import { TamañoCueva } from '../cueva/TamañoCueva';
import DungeonFactory from '../dungeon/DungeonFactory';
import CementerioFactory from '../cementerio/CementerioFactory';
import Mapa from '../Mapa';
import { PosicionLocal } from '../Posicion';
import { calcularFOV } from '../../utils/FOV/FOV';
import { EventManager } from '../../utils/event-manager/eventManager';
import { poblar } from '../fauna/Fauna';

/** Donde empieza el jugador: el centro del chunk 0,0 de la superficie. */
const POSICION_INICIAL_JUGADOR: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };
/** Las entradas se ponen en el tile libre más cercano a estas posiciones: la superficie es aleatoria. */
const ENTRADA_CUEVA: PosicionLocal = { cx: 0, cy: -4, cz: 0, tx: 0, ty: 0 };
/** 4 chunks al sur del jugador. */
const ENTRADA_DUNGEON: PosicionLocal = { cx: 0, cy: 4, cz: 0, tx: 12, ty: 12 };
/**
 * 4 chunks al oeste del jugador. El cementerio pisa el terreno de la superficie, así que la escalera va justo acá,
 * sin buscar un tile libre.
 */
const ENTRADA_CEMENTERIO: PosicionLocal = { cx: -4, cy: 0, cz: 0, tx: 12, ty: 12 };

/**
 * Un claro alrededor del inicio (columnas y filas del chunk 0,0, incluidas): así nada tapa el muestrario y el jugador
 * empieza siempre en POSICION_INICIAL_JUGADOR. Conserva el terreno natural: solo convierte en piso lo intransitable
 * (si no, sobre la tierra se vería un rectángulo de pasto alrededor del jugador).
 */
const ZONA_INICIAL = { tx0: 8, ty0: 8, tx1: 24, ty1: 13 };
/**
 * Un tile de cada terreno, al norte del jugador: cada piso en la fila MUESTRARIO_TY y su pared justo detrás,
 * en la misma columna, para comparar los dos. El pasto y la ceniza no tienen pared, la reja (que no tiene piso) va detrás
 * de un piso de tierra, la puerta cerrada detrás de la abierta, el agua profunda detrás de la poco profunda, el árbol detrás
 * del pasto y la veta de hierro detrás de un piso de piedra (es una pared de piedra con mineral). Las puertas con llave y
 * trabadas, el derrumbe y el rastrillo cerrado (`specs/archivo/cerraduras-y-barreras.md`) van detrás de lo que se abre, se rompe
 * o se despeja de ellos; las trabadas, detrás de un piso. La empalizada (`specs/archivo/construccion-y-muebles.md`), detrás de la tierra
 * en que queda al desarmarla.
 */
const MUESTRARIO: [IdEntidad, IdEntidad | null][] = [
	['piso_tierra', 'empalizada' as IdEntidad],
	['piso_pasto', 'arbol'],
	['piso_tierra', 'pared_tierra'],
	['piso_piedra', 'pared_piedra'],
	['piso_madera', 'pared_madera'],
	['piso_ladrillo', 'pared_ladrillo'],
	['piso_tierra', 'reja_hierro'],
	['puerta_abierta', 'puerta_cerrada'],
	['agua_poco_profunda', 'agua_profunda'],
	['piso_ceniza', 'puerta_trabada_norte'],
	['piso_piedra', 'veta_hierro'],
	['puerta_mausoleo_abierta', 'puerta_mausoleo_cerrada'],
	['puerta_rota', 'puerta_mausoleo_con_llave'],
	['zarzal', 'derrumbe'],
	['rastrillo_abierto', 'rastrillo_cerrado'],
	['piso_tierra', 'puerta_trabada_sur'],
	['piso_tierra', 'puerta_trabada_este'],
	['piso_tierra', 'puerta_trabada_oeste'],
];
const MUESTRARIO_TX = 7;
const MUESTRARIO_TY = 9;
/** Un montón de piedras dos tiles al este del jugador: una pila para probar recoger y soltar cantidades. */
const PIEDRAS_INICIALES = { tx: 14, ty: 12, cantidad: 5 };
/**
 * Para probar la recolección (RECG-4 de `specs/archivo/herramientas-y-recoleccion.md`): un hacha y un pico en el suelo, al oeste del
 * jugador, y un recurso suelto de cada tipo en la fila de abajo (las features no bloquean el paso).
 */
const HERRAMIENTAS_INICIALES: { tx: number; ty: number; id: IdEntidad }[] = [
	{ tx: 10, ty: 12, id: 'hacha' },
	{ tx: 10, ty: 13, id: 'pico' },
];
/** Un cofre con fibra adentro, al noreste del jugador, para probar los contenedores (CTX-7 de `specs/archivo/contenedores.md`). */
export const COFRE_INICIAL = { tx: 15, ty: 11, contenido: { id: 'fibra' as IdEntidad, cantidad: 8 } };
const RECURSOS_INICIALES: { tx: number; ty: number; id: IdEntidad }[] = [
	{ tx: 14, ty: 13, id: 'arbusto_bayas' },
	{ tx: 15, ty: 13, id: 'ramas_caidas' },
	{ tx: 16, ty: 13, id: 'piedras_sueltas' },
	{ tx: 17, ty: 13, id: 'planta_milenrama' },
];

/**
 * Arma el mundo inicial: la cueva con los goblins (4 chunks al norte), el dungeon (4 chunks al sur del jugador),
 * el cementerio con su cripta (4 chunks al oeste del jugador) y la zona inicial con un tile de cada terreno. Si se
 * recibe un jugador, lo ubica en el centro del chunk 0,0, calcula su FOV y duerme a los actores lejanos
 * (`EventManager.actualizarCercania`). No lee el store: la lógica de juego no depende de la vista.
 */
export function crearMundoInicial(jugador?: Entidad): void {
	crearCueva(entradaLibreCerca(ENTRADA_CUEVA));
	crearDungeon(entradaLibreCerca(ENTRADA_DUNGEON));
	crearCementerio({ ...ENTRADA_CEMENTERIO });
	crearZonaInicial();

	if (jugador) {
		// La zona inicial deja libre esa posición; se busca igual por si cambia.
		const tile = Mapa.buscarTileLibreCercano(POSICION_INICIAL_JUGADOR);
		if (!tile) {
			throw new Error('No hay un tile libre cerca de la posición inicial del jugador');
		}
		tile.actor = jugador;
		// La fauna aparece en los chunks de la superficie a medida que entran en la zona activa (FAUM-3).
		EventManager.usarPoblador(poblar);
		// Los actores lejanos del jugador (los del nivel 1) se duermen hasta que se acerque; los chunks cercanos se pueblan.
		EventManager.actualizarCercania();
		// Después de poblar: los chunks que genera cambian la luz, y el FOV se volvería a calcular en el primer turno.
		calcularFOV(jugador);
	}
}

/** La posición del tile libre más cercano, como copia: las fábricas modifican la posición que reciben. */
function entradaLibreCerca(posicion: PosicionLocal): PosicionLocal {
	const tile = Mapa.buscarTileLibreCercano(posicion);
	if (!tile) {
		throw new Error(`No hay un tile libre cerca de ${ JSON.stringify(posicion) } para la entrada`);
	}
	return { ...tile.posicion };
}

function crearZonaInicial(): void {
	const { tx0, ty0, tx1, ty1 } = ZONA_INICIAL;
	const tile = (tx: number, ty: number): Tile => Mapa.obtenerTile({ ...POSICION_INICIAL_JUGADOR, tx, ty });
	for (let tx = tx0; tx <= tx1; tx++) {
		for (let ty = ty0; ty <= ty1; ty++) {
			const { terreno } = tile(tx, ty);
			if (terreno.flags.has('INTRANSITABLE')) {
				// La referencia de pisoEquivalente ya se validó al cargar los datos.
				tile(tx, ty).terreno = EntidadFactory.obtenerDefinicion((terreno.pisoEquivalente ?? 'piso_pasto') as IdEntidad);
			}
		}
	}
	MUESTRARIO.forEach(([piso, pared], i) => {
		tile(MUESTRARIO_TX + i, MUESTRARIO_TY).terreno = EntidadFactory.obtenerDefinicion(piso);
		if (pared) {
			tile(MUESTRARIO_TX + i, MUESTRARIO_TY - 1).terreno = EntidadFactory.obtenerDefinicion(pared);
		}
	});
	const { tx, ty, cantidad } = PIEDRAS_INICIALES;
	tile(tx, ty).agregarItem(EntidadFactory.crearItem('piedra', cantidad));
	HERRAMIENTAS_INICIALES.forEach((herramienta) => tile(herramienta.tx, herramienta.ty).agregarItem(EntidadFactory.crearItem(herramienta.id)));
	RECURSOS_INICIALES.forEach((recurso) => {
		tile(recurso.tx, recurso.ty).feature = EntidadFactory.obtenerDefinicion(recurso.id);
	});
	const cofre = tile(COFRE_INICIAL.tx, COFRE_INICIAL.ty);
	cofre.feature = EntidadFactory.obtenerDefinicion('cofre');
	cofre.agregarItem(EntidadFactory.crearItem(COFRE_INICIAL.contenido.id, COFRE_INICIAL.contenido.cantidad));
}

export function crearCueva(positionEntrada: PosicionLocal): CuevaFactory {
	const preferenciasCueva: PreferenciasCuevaConPasillos = {
		tamaño: TamañoCueva.GRANDE,
		posicionInicial: positionEntrada,
		largoMaximo: 15,
		largoMinimo: 5,
		chanceDeRotar: 0.15,
	};
	const cueva = new CuevaFactory();
	cueva.crearCueva(preferenciasCueva);
	return cueva;
}

export function crearDungeon(posicionEntrada: PosicionLocal): void {
	new DungeonFactory({
		posicionEntrada: posicionEntrada,
		preferenciasHabitacion: {
			maximo: 20,
			minimo: 12,
			tamañoMaximo: 10,
			tamañoMinimo: 5,
		},
	}).crearDungeon();
}

export function crearCementerio(posicionEntrada: PosicionLocal): CementerioFactory {
	const cementerio = new CementerioFactory({
		posicionEntrada,
		celdasCripta: { minimo: 16, maximo: 24 },
		cantidadZombis: 6,
		chanceEsqueletoEnNicho: 0.3,
	});
	cementerio.crearCementerio();
	return cementerio;
}

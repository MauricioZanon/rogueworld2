import Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import { IdEntidad } from '../../types/types';
import Tile from '../Tile';
import CuevaFactory, { PreferenciasCuevaConPasillos } from '../cueva/CuevaFactory';
import { TamañoCueva } from '../cueva/TamañoCueva';
import DungeonFactory from '../dungeon/DungeonFactory';
import Mapa from '../Mapa';
import { PosicionLocal } from '../Posicion';
import { calcularFOV } from '../../utils/FOV/FOV';

/** Donde empieza el jugador: el centro del chunk 0,0 de la superficie. */
const POSICION_INICIAL_JUGADOR: PosicionLocal = { cx: 0, cy: 0, cz: 0, tx: 12, ty: 12 };
/** Las entradas se ponen en el tile libre más cercano a estas posiciones: la superficie es aleatoria. */
const ENTRADA_CUEVA: PosicionLocal = { cx: 0, cy: -4, cz: 0, tx: 0, ty: 0 };
/** 4 chunks al sur del jugador. */
const ENTRADA_DUNGEON: PosicionLocal = { cx: 0, cy: 4, cz: 0, tx: 12, ty: 12 };

/**
 * Un claro de pasto alrededor del inicio (columnas y filas del chunk 0,0, incluidas): así nada tapa el muestrario
 * y el jugador empieza siempre en POSICION_INICIAL_JUGADOR.
 */
const ZONA_INICIAL = { tx0: 9, ty0: 8, tx1: 15, ty1: 13 };
/**
 * Un tile de cada terreno, al norte del jugador: cada piso en la fila MUESTRARIO_TY y su pared justo detrás,
 * en la misma columna, para comparar los dos. El pasto no tiene pared.
 */
const MUESTRARIO: [IdEntidad, IdEntidad | null][] = [
	['piso_pasto', null],
	['piso_tierra', 'pared_tierra'],
	['piso_piedra', 'pared_piedra'],
	['piso_madera', 'pared_madera'],
	['piso_ladrillo', 'pared_ladrillo'],
];
const MUESTRARIO_TX = 10;
const MUESTRARIO_TY = 9;

/**
 * Arma el mundo inicial: la cueva con los goblins (4 chunks al norte), el dungeon (4 chunks al sur del jugador)
 * y la zona inicial con un tile de cada terreno. Si se recibe un jugador, lo ubica en el centro del chunk 0,0
 * y calcula su FOV. No lee el store: la lógica de juego no depende de la vista.
 */
export function crearMundoInicial(jugador?: Entidad): void {
	crearCueva(entradaLibreCerca(ENTRADA_CUEVA));
	crearDungeon(entradaLibreCerca(ENTRADA_DUNGEON));
	crearZonaInicial();

	if (jugador) {
		// La zona inicial deja libre esa posición; se busca igual por si cambia.
		const tile = Mapa.buscarTileLibreCercano(POSICION_INICIAL_JUGADOR);
		if (!tile) {
			throw new Error('No hay un tile libre cerca de la posición inicial del jugador');
		}
		tile.actor = jugador;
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
			tile(tx, ty).terreno = EntidadFactory.obtenerDefinicion('piso_pasto');
		}
	}
	MUESTRARIO.forEach(([piso, pared], i) => {
		tile(MUESTRARIO_TX + i, MUESTRARIO_TY).terreno = EntidadFactory.obtenerDefinicion(piso);
		if (pared) {
			tile(MUESTRARIO_TX + i, MUESTRARIO_TY - 1).terreno = EntidadFactory.obtenerDefinicion(pared);
		}
	});
}

export function crearCueva(positionEntrada: PosicionLocal): void {
	const preferenciasCueva: PreferenciasCuevaConPasillos = {
		tamaño: TamañoCueva.GRANDE,
		posicionInicial: positionEntrada,
		largoMaximo: 15,
		largoMinimo: 5,
		chanceDeRotar: 0.15,
	};
	new CuevaFactory().crearCueva(preferenciasCueva);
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

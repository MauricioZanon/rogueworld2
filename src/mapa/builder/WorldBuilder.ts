import Entidad from '../../entidades/Entidad';
import EntidadFactory from '../../entidades/EntidadFactory';
import { IdEntidad } from '../../types/types';
import Tile from '../Tile';
import { construirLasDelInicio, poblarMundo } from '../locaciones/locaciones';
import { pasarLaHoraEnLasAldeas } from '../locaciones/llegadas';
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
 * Un claro alrededor del inicio (columnas y filas del chunk 0,0, incluidas), para que el jugador empiece siempre en
 * POSICION_INICIAL_JUGADOR. No tiene nada más (BSI-1 de `specs/archivo/65-balance-de-supervivencia.md`): conserva el terreno natural y solo convierte
 * en piso lo intransitable (si no, sobre la tierra se vería un rectángulo de pasto alrededor del jugador).
 */
const ZONA_INICIAL = { tx0: 5, ty0: 8, tx1: 24, ty1: 15 };

/**
 * Arma el mundo inicial: las locaciones del inicio (spec `specs/archivo/30-locaciones-procedurales.md`, LOCG-3: la cueva con los goblins, 4
 * chunks al norte; el dungeon, 4 chunks al sur del jugador, y el cementerio con su cripta, 4 chunks al oeste) y el claro
 * del inicio. Si se recibe un jugador, lo ubica en el centro del chunk 0,0, construye las locaciones
 * cercanas y puebla la fauna, calcula su FOV y duerme a los actores lejanos (`EventManager.actualizarCercania`). No lee el
 * store: la lógica de juego no depende de la vista.
 */
export function crearMundoInicial(jugador?: Entidad): void {
	construirLasDelInicio();
	crearZonaInicial();

	if (jugador) {
		// El claro deja libre esa posición; se busca igual por si cambia.
		const tile = Mapa.buscarTileLibreCercano(POSICION_INICIAL_JUGADOR);
		if (!tile) {
			throw new Error('No hay un tile libre cerca de la posición inicial del jugador');
		}
		tile.actor = jugador;
		// Las locaciones se construyen al acercarse el jugador (LOCG-3) y la fauna aparece en los chunks de la superficie a
		// medida que entran en la zona activa (FAUM-3).
		EventManager.usarPoblador(poblarMundo);
		EventManager.usarAlCambiarDeZona(resumirMemoria);
		EventManager.usarAlPasarLaHora(pasarLaHoraEnLasAldeas);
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
			if (terreno.flags.has('INTRANSITABLE')) {
				// La referencia de pisoEquivalente ya se validó al cargar los datos.
				tile(tx, ty).terreno = EntidadFactory.obtenerDefinicion((terreno.pisoEquivalente ?? 'grass_floor') as IdEntidad);
			}
		}
	}
}

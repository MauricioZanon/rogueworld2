import { DatosContenido, DatosHabitantes } from '../../datos/esquemas/locaciones';
import EntidadFactory from '../../entidades/EntidadFactory';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import Tile from '../Tile';
import { cortar } from './cambios/cortar';
import { esparcir } from './cambios/esparcir';
import { inundar } from './cambios/inundar';
import { alcanzablesDesde, DISTANCIA_LIBRE, distanciaALaSubida, Estructura, porCercania } from './estructura';

/**
 * Aplica a una locación ya construida lo de su variante o, sin ella, lo de su tipo (VARE-3 de `specs/archivo/47-variantes-de-locaciones.md`): los
 * cambios, en orden, y los habitantes extra. Con el `RNG` en curso: la secuencia de su región.
 */
export function aplicarContenido(estructura: Estructura, { cambios = [], habitantes }: DatosContenido, nivel: number): void {
	// Lo que tapó la fábrica (el derrumbe de la pata de cabra) queda como estaba: nadie nace encerrado ahí.
	const accesibles = alcanzablesDesde(estructura);
	cambios.forEach((cambio) => {
		if (cambio.tipo === 'inundar') inundar(estructura, cambio);
		if (cambio.tipo === 'cortar') cortar(estructura, cambio);
		if (cambio.tipo === 'esparcir') esparcir(estructura, cambio, accesibles);
	});
	(habitantes?.extra ?? []).forEach((extra) => poblar(estructura, extra, nivel, accesibles));
}

/**
 * Los actores de un `extra`, en tiles libres sin feature, fuera del agua profunda y lejos de la subida: al azar o, en el fondo, lo más
 * cerca posible de él. Cada uno se crea recién cuando tiene tile: `crearEntidad` lo agrega a la cola de turnos.
 */
function poblar(
	estructura: Estructura, { id, cantidad, porNivel = 0, donde = 'cualquiera' }: DatosHabitantes['extra'][number], nivel: number, accesibles: ReadonlySet<Tile>
): void {
	const pisos = donde === 'fondo' ? porCercania(estructura, estructura.fondo) : estructura.pisos;
	const libres = pisos.filter((tile) => (
		accesibles.has(tile) && tile.estaLibre() && !tile.feature && distanciaALaSubida(estructura, tile) > DISTANCIA_LIBRE
	));
	for (let i = 0; i < cantidad + (porNivel * (nivel - 1)) && libres.length; i++) {
		const [tile] = libres.splice(donde === 'fondo' ? 0 : RNG.getRandomHasta(libres.length), 1);
		// La referencia ya se validó al cargar los datos.
		tile.actor = EntidadFactory.crearEntidad(id as IdEntidad);
	}
}

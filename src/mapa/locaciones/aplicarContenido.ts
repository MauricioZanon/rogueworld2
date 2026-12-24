import { DatosContenido, DatosHabitantes } from '../../datos/esquemas/locaciones';
import { IdEntidad } from '../../types/types';
import RNG from '../../utils/RNG/RNG';
import { bajarAlProfundo } from '../subsuelo/entradas';
import Tile from '../Tile';
import { cortar } from './cambios/cortar';
import { esparcir } from './cambios/esparcir';
import { inundar } from './cambios/inundar';
import { encuentro } from './encuentros';
import { alcanzablesDesde, DISTANCIA_LIBRE, distanciaALaSubida, Estructura, porCercania } from './estructura';
import { crearHabitante } from './habitantes';

/**
 * Aplica a una locación ya construida lo de su variante o, sin ella, lo de su tipo (VARE-3 de `specs/archivo/47-variantes-de-locaciones.md`): los
 * cambios, en orden, y los habitantes extra. Con el `RNG` en curso: la secuencia de su región.
 */
export function aplicarContenido(estructura: Estructura, { cambios = [], habitantes }: DatosContenido, nivel: number): void {
	// Lo que tapó la fábrica (el derrumbe de la pata de cabra) queda como estaba: nadie nace encerrado ahí.
	const accesibles = alcanzablesDesde(estructura);
	cambios.forEach((cambio) => {
		if (cambio.tipo === 'bajar') {
			// Lo más al fondo posible y lejos de la subida, donde se llega (SUD-2 de `specs/archivo/63-subsuelo-profundo.md`).
			bajarAlProfundo(porCercania(estructura, estructura.fondo).filter((tile) => (
				accesibles.has(tile) && distanciaALaSubida(estructura, tile) > DISTANCIA_LIBRE
			)));
		}
		if (cambio.tipo === 'inundar') inundar(estructura, cambio);
		if (cambio.tipo === 'cortar') cortar(estructura, cambio);
		if (cambio.tipo === 'esparcir') esparcir(estructura, cambio, accesibles);
	});
	(habitantes?.extra ?? []).forEach((extra) => poblar(estructura, extra, nivel, accesibles));
}

/**
 * Los actores de un `extra` (los de un id o los de sus grupos de `encuentros.json`, NVF-3 de `specs/archivo/57-niveles-del-mundo.md`), en tiles libres sin feature, fuera del agua profunda y lejos de la subida: al azar o, en el fondo, lo más
 * cerca posible de él. Los de un grupo también se reparten por toda la locación. Cada uno se crea recién cuando tiene tile: `crearEntidad` lo agrega a la cola de turnos.
 */
function poblar(
	estructura: Estructura, extra: DatosHabitantes['extra'][number], nivel: number, accesibles: ReadonlySet<Tile>
): void {
	const { id, encuentro: faccion, cantidad, porNivel = 0, donde = 'cualquiera' } = extra;
	const veces = Array.from({ length: cantidad + (porNivel * (nivel - 1)) });
	// Las referencias ya se validaron al cargar los datos.
	const ids = faccion === undefined ? veces.map(() => id as IdEntidad) : veces.flatMap(() => encuentro(faccion, nivel));
	const pisos = donde === 'fondo' ? porCercania(estructura, estructura.fondo) : estructura.pisos;
	const libres = pisos.filter((tile) => (
		accesibles.has(tile) && tile.estaLibre() && !tile.feature && distanciaALaSubida(estructura, tile) > DISTANCIA_LIBRE
	));
	for (let i = 0; i < ids.length && libres.length; i++) {
		const [tile] = libres.splice(donde === 'fondo' ? 0 : RNG.getRandomHasta(libres.length), 1);
		tile.actor = crearHabitante(ids[i], nivel);
	}
}

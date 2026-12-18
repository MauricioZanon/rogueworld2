import EntidadFactory from '../../../entidades/EntidadFactory';
import { IdEntidad } from '../../../types/types';
import RNG from '../../../utils/RNG/RNG';
import Tile from '../../Tile';
import { alcanzablesDesde, distanciaALaSubida, Estructura } from '../estructura';
import { DatosCambio } from '../../../datos/esquemas/locaciones';

/** Nada se esparce a estos tiles o menos de la subida. */
const DISTANCIA_DE_LA_SUBIDA = 2;

/**
 * Pone la feature en `cantidad` tiles al azar de los `accesibles`, libres y sin nada: pisos secos o, con `en: agua`, agua poco profunda
 * (VARE-8 de `specs/archivo/47-variantes-de-locaciones.md`). Una que quema no tapa el paso. Con `items`, cada una los tiene adentro.
 */
export function esparcir(
	estructura: Estructura, { feature: id, cantidad, en = 'piso', items = [] }: Omit<Extract<DatosCambio, { tipo: 'esparcir' }>, 'tipo'>, accesibles: ReadonlySet<Tile>
): void {
	// Las referencias ya se validaron al cargar los datos.
	const feature = EntidadFactory.obtenerDefinicion(id as IdEntidad);
	const sirve = ({ terreno }: Tile): boolean => (en === 'agua' ? terreno.id === 'shallow_water' : terreno.flags.has('PISO'));
	const candidatos = estructura.pisos.filter((tile) => (
		accesibles.has(tile) && sirve(tile) && tile.estaLibre() && !tile.feature && !tile.items.length
		&& distanciaALaSubida(estructura, tile) > DISTANCIA_DE_LA_SUBIDA
	));
	for (let puestas = 0; puestas < cantidad && candidatos.length;) {
		const [tile] = candidatos.splice(RNG.getRandomHasta(candidatos.length), 1);
		if (feature.flags.has('QUEMA') && taparia(estructura, tile)) continue;
		tile.feature = feature;
		items.forEach((item) => tile.agregarItem(EntidadFactory.crearItem(item.id as IdEntidad, item.cantidad ?? 1)));
		puestas++;
	}
}

/** Si un fuego ahí, con los que ya hay, deja algún lugar sin un camino que no queme. */
function taparia(estructura: Estructura, tile: Tile): boolean {
	const queman = new Set(estructura.pisos.filter((piso) => piso.quema()));
	const antes = alcanzablesDesde(estructura, queman);
	const despues = alcanzablesDesde(estructura, new Set([...queman, tile]));
	return despues.size < antes.size - (antes.has(tile) ? 1 : 0);
}

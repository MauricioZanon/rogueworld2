import { gruposDePisos, LADOS, plantaDe } from '../mapa/dungeon/planta';
import { cargarLista } from './cargarLista';
import { rutaDelId } from './cargarTraits';
import { DatosHabitacion, esquemaHabitacion } from './esquemas/habitaciones';
import type { ArchivoDeDatos } from './index';

/** El nombre de los archivos de formas de habitación: `habitaciones.json` o los de la carpeta `habitaciones/`. */
export const TIPO_HABITACIONES = 'habitaciones';

export type HabitacionesCargadas = {
	/** En el orden de los archivos. */
	habitaciones: DatosHabitacion[],
	/** Los problemas encontrados, con el archivo, el id y el campo, como los de `cargarDefiniciones`. */
	errores: string[],
};

/**
 * Valida las formas de las habitaciones del dungeon (`esquemaHabitacion`, spec `specs/archivo/47-variantes-de-locaciones.md`, FOR-1b): cada una
 * con su esquema, que los ids no se repitan y que las plantas sirvan de habitación (`problemasDeLaPlanta`). No lanza errores:
 * los devuelve para que `cargarDefiniciones` los informe junto a los de las definiciones.
 */
export function cargarHabitaciones(archivos: ArchivoDeDatos[]): HabitacionesCargadas {
	const { elementos, errores } = cargarLista(archivos, esquemaHabitacion, 'formas de habitación');
	elementos.forEach(({ id, planta }) => {
		if (!planta) return;
		problemasDeLaPlanta(planta).forEach((problema) => {
			errores.push(`${ rutaDelId(archivos, id, TIPO_HABITACIONES) }: ${ id }: planta: ${ problema }`);
		});
	});
	return { habitaciones: elementos, errores };
}

/** Una planta tiene pisos, todos conectados en 4 direcciones, y lugar para una puerta en cada lado. */
function problemasDeLaPlanta(dibujo: string[]): string[] {
	const planta = plantaDe(dibujo);
	if (!planta.pisos.length) return ['no tiene ningún piso'];
	const grupos = gruposDePisos(planta);
	if (grupos > 1) return [`los pisos no están conectados: hay ${ grupos } grupos separados`];
	return LADOS
		// Una puerta en la pared del norte da a un piso que está al sur de ella.
		.filter((lado) => !planta.puertas.some(({ haciaElPiso }) => haciaElPiso.x === -lado.x && haciaElPiso.y === -lado.y))
		.map((lado) => `no hay lugar para una puerta del lado ${ lado.nombre }`);
}

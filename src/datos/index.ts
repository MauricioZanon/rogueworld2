import actores from './actores.json';
import efectos from './efectos.json';
import facciones from './facciones.json';
import features from './features.json';
import items from './items.json';
import skills from './skills.json';
import terrenos from './terrenos.json';

/** Un archivo de datos: su ruta (relativa a `src/datos/`, para los mensajes de error) y su contenido. */
export type ArchivoDeDatos = {
	ruta: string,
	datos: unknown[],
};

/**
 * Todos los archivos de datos del juego. Hay un archivo por tipo de definición (`terrenos.json`, `features.json`,
 * `actores.json`, `items.json`), con un array de definiciones de ese tipo, más las facciones (`facciones.json`), los
 * efectos (`efectos.json`) y las skills (`skills.json`). Si uno crece demasiado, se puede partir en archivos de una
 * carpeta con el mismo nombre (`actores/goblins.json`), que conviven con él (ver `TIPOS_DE_DATOS`).
 *
 * Al agregar un archivo hay que importarlo y registrarlo acá, con su ruta: los imports explícitos funcionan igual en
 * webpack y en jest, sin `fs` (el renderer no tiene acceso a Node) ni `require.context` (jest no lo soporta).
 * Un test falla si hay un `.json` en `src/datos/` que no está registrado.
 */
export const ARCHIVOS_DE_DATOS: ArchivoDeDatos[] = [
	{ ruta: 'terrenos.json', datos: terrenos },
	{ ruta: 'features.json', datos: features },
	{ ruta: 'actores.json', datos: actores },
	{ ruta: 'items.json', datos: items },
	// No son definiciones: las valida `cargarFacciones`.
	{ ruta: 'facciones.json', datos: facciones },
	// Tampoco: los valida `cargarEfectos`.
	{ ruta: 'efectos.json', datos: efectos },
	// Ni las skills: las valida `cargarSkills`.
	{ ruta: 'skills.json', datos: skills },
];

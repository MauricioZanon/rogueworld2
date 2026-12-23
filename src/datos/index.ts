import actores from './actores.json';
import biomas from './biomas.json';
import botin from './botin.json';
import cuerpos from './cuerpos.json';
import efectos from './efectos.json';
import encargos from './encargos.json';
import encuentros from './encuentros.json';
import facciones from './facciones.json';
import hechizos from './hechizos.json';
import habitaciones from './habitaciones.json';
import features from './features.json';
import items from './items.json';
import locaciones from './locaciones.json';
import necesidades from './necesidades.json';
import razas from './razas.json';
import recetas from './recetas.json';
import skills from './skills.json';
import terrenos from './terrenos.json';
import personajes from './personajes.json';
import traits from './traits.json';
import trasfondos from './trasfondos.json';

/** Un archivo de datos: su ruta (relativa a `src/datos/`, para los mensajes de error) y su contenido. */
export type ArchivoDeDatos = {
	ruta: string,
	datos: unknown[],
};

/**
 * Todos los archivos de datos del juego. Hay un archivo por tipo de definición (`terrenos.json`, `features.json`,
 * `actores.json`, `items.json`), con un array de definiciones de ese tipo, más las facciones (`facciones.json`), los
 * efectos (`efectos.json`), las skills (`skills.json`), las necesidades (`necesidades.json`) las recetas (`recetas.json`), las razas (`razas.json`), los traits (`traits.json`), los trasfondos (`trasfondos.json`), los personajes armados (`personajes.json`) los biomas (`biomas.json`) los tipos de locación (`locaciones.json`), los hechizos (`hechizos.json`), los cuerpos (`cuerpos.json`) , las formas de las habitaciones del dungeon (`habitaciones.json`), los grupos de enemigos (`encuentros.json`), las tablas de botín (`botin.json`) y los encargos (`encargos.json`). Si uno crece demasiado, se puede partir en archivos de una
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
	// Ni las necesidades: las valida `cargarNecesidades`.
	{ ruta: 'necesidades.json', datos: necesidades },
	// Ni las recetas: las valida `cargarRecetas`.
	{ ruta: 'recetas.json', datos: recetas },
	// Ni las razas: las valida `cargarRazas`.
	{ ruta: 'razas.json', datos: razas },
	// Ni los traits: los valida `cargarTraits`.
	{ ruta: 'traits.json', datos: traits },
	// Ni los trasfondos: los valida `cargarTrasfondos`.
	{ ruta: 'trasfondos.json', datos: trasfondos },
	// Ni los personajes armados: los valida `cargarPersonajes`.
	{ ruta: 'personajes.json', datos: personajes },
	// Ni los biomas: los valida `cargarBiomas`.
	{ ruta: 'biomas.json', datos: biomas },
	// Ni las locaciones: las valida `cargarLocaciones`.
	{ ruta: 'locaciones.json', datos: locaciones },
	// Ni los hechizos: los valida `cargarHechizos`.
	{ ruta: 'hechizos.json', datos: hechizos },
	// Ni las formas de las habitaciones: las valida `cargarHabitaciones`.
	{ ruta: 'habitaciones.json', datos: habitaciones },
	// Ni los cuerpos: los valida `cargarCuerpos`.
	{ ruta: 'cuerpos.json', datos: cuerpos },
	// Ni los grupos de enemigos: los valida `cargarEncuentros`.
	{ ruta: 'encuentros.json', datos: encuentros },
	// Ni las tablas de botín: las valida `cargarBotin`.
	{ ruta: 'botin.json', datos: botin },
	// Ni los encargos: los valida `cargarEncargos`.
	{ ruta: 'encargos.json', datos: encargos },
];

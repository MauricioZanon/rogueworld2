import { ARCHIVOS_DE_DATOS } from '../../src/datos';

/**
 * Los ids de los datos están en inglés y son el nombre que ve el jugador, en `snake_case` (`rusty dagger` es
 * `rusty_dagger`). Ver `src/datos/CLAUDE.md`.
 */

type Dato = {
	id: string,
	nombre?: string,
	nombreComp?: { nombre: string, plural?: string },
	resultado?: { id: string },
	/** Las de una locación (VARD-4 de `specs/archivo/47-variantes-de-locaciones.md`). */
	variantes?: Dato[],
};

/** Los que no pueden ser su nombre: abstractos sin nombre propio, y los que comparten el nombre visible con otro. */
const EXCEPCIONES = new Set([
	'floor', 'wall', 'door', 'humanoid', 'undead', 'animal', 'villager_base',
	'closed_door', 'locked_mausoleum_door', 'closed_mausoleum_door', 'open_mausoleum_door',
	'barred_door_north', 'barred_door_south', 'barred_door_east', 'barred_door_west',
	// Los portones de un pueblo (spec `specs/archivo/62-locaciones-por-nivel.md`).
	'barred_gate_north', 'barred_gate_south', 'open_gate_north', 'open_gate_south',
	'lever_up', 'lever_down', 'locked_wooden_chest', 'frost_chilled',
]);

/** Las formas de las habitaciones del dungeon no tienen nombre visible; el de un encargo tiene huecos (`Bring {cantidad} {item}`). */
const SIN_NOMBRE = ['habitaciones.json', 'encuentros.json', 'botin.json', 'encargos.json'];

const DATOS = ARCHIVOS_DE_DATOS.filter(({ ruta }) => !SIN_NOMBRE.includes(ruta))
	.flatMap(({ ruta, datos }) => (datos as Dato[]).flatMap((dato) => [dato, ...(dato.variantes ?? [])]).map((dato) => ({ ruta, dato })));

function enSnakeCase(nombre: string): string {
	return nombre.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '_');
}

test('todo id | es el nombre visible en snake_case', () => {
	const distintos = DATOS
		.filter(({ ruta, dato }) => ruta !== 'recetas.json' && !EXCEPCIONES.has(dato.id))
		.filter(({ dato }) => dato.id !== enSnakeCase(dato.nombreComp?.nombre ?? dato.nombre ?? ''))
		.map(({ ruta, dato }) => `${ ruta }: ${ dato.id }`);

	expect(distintos).toEqual([]);
});

// Hervir el agua da el mismo frasco que se compra: el nombre de la receta dice qué se hace (AGU-2 de `specs/archivo/55-agricultura-y-conservacion.md`).
// Techar da el piso techado, y se llama como lo que se construye (TCH-3 de `specs/archivo/56-refugio-y-base.md`).
// Terminar la forja de la aldea saqueada da una forja (LPB-2 de `specs/archivo/62-locaciones-por-nivel.md`).
// Las tandas del ahumadero y del secadero dan lo mismo que la de a uno (BSN-1 de `specs/archivo/65-balance-de-supervivencia.md`).
const RECETAS_CON_NOMBRE_PROPIO = ['boil_water', 'batch_of_smoked_meat', 'batch_of_smoked_fish', 'batch_of_dried_meat', 'batch_of_dried_berries', 'roof', 'finish_forge'];

test('el id de una receta | es el de lo que da, o su plural', () => {
	const distintos = DATOS
		.filter(({ ruta }) => ruta === 'recetas.json')
		.filter(({ dato }) => {
			const resultado = DATOS.find((otro) => otro.ruta !== 'recetas.json' && otro.dato.id === dato.resultado.id).dato;
			return dato.id !== resultado.id && dato.id !== enSnakeCase(resultado.nombreComp?.plural ?? '');
		})
		.map(({ dato }) => dato.id);

	expect(distintos).toEqual(RECETAS_CON_NOMBRE_PROPIO);
});

import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import '../../src/entidades/Definiciones';
import { FABRICAS_CON_VARIANTES } from '../../src/mapa/locaciones/nombresDeFabricas';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';

/** Los datos de las variantes de las locaciones (spec `specs/archivo/47-variantes-de-locaciones.md`, punto 3). */

const INUNDADA = {
	id: 'flooded_cave',
	nombre: 'flooded cave',
	descripcion: 'Water.',
	peso: 2,
	cambios: [{ tipo: 'inundar', parte: 0.4 }, { tipo: 'esparcir', feature: 'waterweed', cantidad: 8, en: 'agua' }],
	habitantes: { factor: 0.5, extra: [{ id: 'zombie', cantidad: 2, porNivel: 1 }] },
};

const CUEVA = {
	id: 'cave', nombre: 'cave', descripcion: 'A cave.', fabrica: 'cueva', peso: 3, radio: 30, mapa: { simbolo: 'C', color: '#e05a4f' },
	variantes: [INUNDADA],
};

const MINA = {
	id: 'abandoned_mine', nombre: 'abandoned mine', descripcion: 'A mine.', fabrica: 'mina', peso: 1, radio: 25, mapa: { simbolo: 'M', color: '#d08a40' },
};

const GRANJA = {
	id: 'abandoned_farm', nombre: 'abandoned farm', descripcion: 'A farm.', fabrica: 'granja', peso: 3, radio: 15, mapa: { simbolo: 'F', color: '#c8a060' },
};

function cargar(locaciones: unknown[]): ReturnType<typeof cargarDefiniciones> {
	return cargarDefiniciones([
		...ARCHIVOS_DE_DATOS.filter(({ ruta }) => ruta !== 'locaciones.json'),
		{ ruta: 'locaciones.json', datos: locaciones },
	]);
}

function conCambio(cambio: unknown): unknown {
	return { ...CUEVA, variantes: [{ ...INUNDADA, cambios: [cambio] }] };
}

describe('las variantes de un tipo (VARD-1, VARD-2)', () => {

	test('con variantes, con contenido propio y sin nada | cargan como están', () => {
		const conContenido = { ...MINA, cambios: [{ tipo: 'cortar', terreno: 'rubble', cortes: 2 }], habitantes: { extra: [{ id: 'giant_rat', cantidad: 2 }] } };

		expect(cargar([CUEVA, conContenido, GRANJA]).locaciones).toEqual([CUEVA, conContenido, GRANJA]);
	});

	test('los datos del juego | las cuatro subterráneas tienen variantes; las demás, no', () => {
		const conVariantes = RegistroDeLocaciones.todos().filter(({ variantes }) => variantes).map(({ id, fabrica }) => [id, fabrica]);

		expect(conVariantes).toEqual([['cave', 'cueva'], ['old_dungeon', 'dungeon'], ['graveyard', 'cementerio'], ['abandoned_mine', 'mina']]);
		expect([...FABRICAS_CON_VARIANTES].sort()).toEqual(conVariantes.map(([, fabrica]) => fabrica).sort());
	});

	test.each([
		['una parte de 0', { tipo: 'inundar', parte: 0 }, /cambios\.0\.parte/],
		['una parte de 0,7', { tipo: 'inundar', parte: 0.7 }, /cambios\.0\.parte/],
		['un cambio desconocido', { tipo: 'incendiar' }, /cambios\.0\.tipo/],
		['un terreno de cortar transitable', { tipo: 'cortar', terreno: 'dirt_floor', cortes: 1 }, /cambios\.0\.terreno: dirt_floor/],
		['un terreno de cortar que no se puede despejar', { tipo: 'cortar', terreno: 'brick_wall', cortes: 1 }, /cambios\.0\.terreno: brick_wall/],
		['un terreno de cortar que no existe', { tipo: 'cortar', terreno: 'lava', cortes: 1 }, /cambios\.0\.terreno: .*lava/],
		['cortar 0 veces', { tipo: 'cortar', terreno: 'rubble', cortes: 0 }, /cambios\.0\.cortes/],
		['una feature que no existe', { tipo: 'esparcir', feature: 'statue', cantidad: 1 }, /cambios\.0\.feature: .*statue/],
		['un lugar desconocido', { tipo: 'esparcir', feature: 'campfire', cantidad: 1, en: 'techo' }, /cambios\.0\.en/],
		['items en una feature que no es un contenedor', { tipo: 'esparcir', feature: 'campfire', cantidad: 1, items: [{ id: 'bread' }] }, /cambios\.0\.items: campfire/],
		['un item que no existe', { tipo: 'esparcir', feature: 'barrel', cantidad: 1, items: [{ id: 'cheese' }] }, /cambios\.0\.items\.0\.id: .*cheese/],
		['varios de un item que no se apila', { tipo: 'esparcir', feature: 'barrel', cantidad: 1, items: [{ id: 'axe', cantidad: 2 }] }, /cambios\.0\.items\.0\.cantidad: axe/],
	])('%s | error con el archivo, el tipo, la variante y el campo', (_caso, cambio, campo) => {
		expect(() => cargar([conCambio(cambio)])).toThrow(/locaciones\.json: cave: flooded_cave: /);
		expect(() => cargar([conCambio(cambio)])).toThrow(campo);
	});

	test.each([
		['un actor que no existe', { extra: [{ id: 'dragon', cantidad: 1 }] }, /habitantes\.extra\.0\.id: .*dragon/],
		['un item como actor', { extra: [{ id: 'bread', cantidad: 1 }] }, /habitantes\.extra\.0\.id: .*bread/],
		['un factor negativo', { factor: -1 }, /habitantes\.factor/],
	])('%s | error con el campo', (_caso, habitantes, campo) => {
		expect(() => cargar([{ ...CUEVA, variantes: [{ ...INUNDADA, habitantes }] }])).toThrow(/locaciones\.json: cave: flooded_cave: /);
		expect(() => cargar([{ ...CUEVA, variantes: [{ ...INUNDADA, habitantes }] }])).toThrow(campo);
	});

	test('el contenido del tipo | se valida igual, con el id del tipo', () => {
		expect(() => cargar([{ ...MINA, habitantes: { extra: [{ id: 'dragon', cantidad: 1 }] } }])).toThrow(/locaciones\.json: abandoned_mine: habitantes\.extra\.0\.id/);
	});

	test('una lista de variantes vacía | error', () => {
		expect(() => cargar([{ ...CUEVA, variantes: [] }])).toThrow(/locaciones\.json: cave: variantes: /);
	});

	test.each([
		['en el mismo tipo', [{ ...CUEVA, variantes: [INUNDADA, INUNDADA] }]],
		['en otro tipo', [CUEVA, { ...MINA, variantes: [INUNDADA] }]],
		['igual al de un tipo', [{ ...CUEVA, variantes: [{ ...INUNDADA, id: 'abandoned_mine' }] }, MINA]],
	])('un id repetido %s | error que lo nombra', (_caso, locaciones) => {
		expect(() => cargar(locaciones)).toThrow(/(flooded_cave|abandoned_mine): id repetido/);
	});

	test.each([
		['variantes', [INUNDADA]],
		['habitantes', { factor: 1 }],
		['cambios', [{ tipo: 'inundar', parte: 0.3 }]],
	])('%s en una fábrica que no las admite | error que la nombra', (campo, valor) => {
		expect(() => cargar([{ ...GRANJA, [campo]: valor }])).toThrow(new RegExp(`abandoned_farm: ${ campo }: la fábrica granja`));
	});

});

describe('RegistroDeLocaciones.nombreDe (VARD-3)', () => {

	test('un tipo, una variante y uno que no existe', () => {
		expect(RegistroDeLocaciones.nombreDe('cave')).toBe('cave');
		expect(RegistroDeLocaciones.nombreDe('flooded_cave')).toBe('flooded cave');
		expect(() => RegistroDeLocaciones.nombreDe('castillo')).toThrow('Locación desconocida: castillo');
	});

});

import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos';
import { generarEsquemasJson } from '../../src/datos/esquemas/generarEsquemasJson';
import { Efectos } from '../../src/entidades/efectos/Efectos';

/** Carga solo efectos: no hacen falta definiciones de entidades. */
function cargarEfectos(datos: unknown[], ruta = 'efectos.json'): ReturnType<typeof cargarDefiniciones> {
	return cargarDefiniciones([{ ruta, datos }]);
}

const VENENO = {
	id: 'poisoned',
	nombre: 'poisoned',
	descripcion: 'Pierdes vida poco a poco.',
	perjudicial: true,
	duracion: 20,
	periodico: { cada: 2, daño: 1 },
};

describe('datos de los efectos (EFD)', () => {

	test('efectos.json carga y tiene el contenido mínimo (EFD-5)', () => {
		const { efectos } = cargarDefiniciones(JSON.parse(JSON.stringify(ARCHIVOS_DE_DATOS)));

		expect(efectos.map((efecto) => efecto.id)).toEqual(expect.arrayContaining(['poisoned', 'regenerating', 'giant_strength']));
		expect(efectos.find((efecto) => efecto.id === 'poisoned').periodico).toHaveProperty('daño');
		expect(efectos.find((efecto) => efecto.id === 'regenerating').periodico).toHaveProperty('curacion');
		expect(efectos.find((efecto) => efecto.id === 'giant_strength').modificadores[0].stat).toBe('STR');
	});

	test('un efecto válido | lo devuelve en efectos (EFD-3)', () => {
		expect(cargarEfectos([VENENO]).efectos).toEqual([VENENO]);
	});

	test('un efecto sin duración ni periódico | es válido (permanente)', () => {
		const permanente = { id: 'maldito', nombre: 'maldito', descripcion: 'Una maldición.', modificadores: [{ stat: 'CON', tipo: 'suma', valor: -1 }] };

		expect(cargarEfectos([permanente]).efectos).toEqual([permanente]);
	});

	test('en la carpeta efectos/ | también carga', () => {
		expect(cargarEfectos([VENENO], 'efectos/venenos.json').efectos).toHaveLength(1);
	});

	test.each([
		['un campo desconocido', { ...VENENO, color: '#00ff00' }, /efectos.json: poisoned: .*color/],
		['sin descripción', { ...VENENO, descripcion: undefined }, /efectos.json: poisoned: descripcion: /],
		['con duración 0', { ...VENENO, duracion: 0 }, /efectos.json: poisoned: duracion: /],
		['con un stat que no existe', { ...VENENO, modificadores: [{ stat: 'SUERTE', tipo: 'suma', valor: 1 }] }, /efectos.json: poisoned: modificadores.0.stat: /],
		['con un multiplicador negativo', { ...VENENO, modificadores: [{ stat: 'STR', tipo: 'multiplicador', valor: -1 }] }, /efectos.json: poisoned: modificadores.0.valor: /],
		['con daño y curación a la vez', { ...VENENO, periodico: { cada: 2, daño: 1, curacion: 1 } }, /efectos.json: poisoned: periodico: /],
		['con un periódico sin cantidad', { ...VENENO, periodico: { cada: 2 } }, /efectos.json: poisoned: periodico: /],
		['con un periódico cada 0 segundos', { ...VENENO, periodico: { cada: 0, daño: 1 } }, /efectos.json: poisoned: periodico.cada: /],
		['con un nombre vacío', { ...VENENO, nombre: ' ' }, /efectos.json: poisoned: nombre: /],
	])('%s | no se carga y el error nombra el archivo, el id y el campo (EFD-1, EFD-2)', (_caso, efecto, error) => {
		expect(() => cargarEfectos([efecto])).toThrow(error);
	});

	test('dos efectos con el mismo id | no se cargan, y el error nombra los archivos', () => {
		expect(() => cargarDefiniciones([
			{ ruta: 'efectos.json', datos: [VENENO] },
			{ ruta: 'efectos/otros.json', datos: [VENENO] },
		])).toThrow(/poisoned: id repetido \(en efectos.json, efectos\/otros.json\)/);
	});

	test('un archivo de efectos que no es un array | es un error', () => {
		expect(() => cargarDefiniciones([{ ruta: 'efectos.json', datos: {} as unknown[] }])).toThrow(/efectos.json: se esperaba un array de efectos/);
	});

	test('Efectos.obtener con un id inexistente | lanza "Efecto desconocido" (EFD-3)', () => {
		expect(() => Efectos.obtener('no_existe')).toThrow('Efecto desconocido: no_existe');
		expect(Efectos.obtener('poisoned').nombre).toBe('poisoned');
	});

	test('el JSON Schema de los efectos | existe y rechaza campos desconocidos (EFD-4)', () => {
		const texto = JSON.stringify(generarEsquemasJson().efectos);

		expect(texto).toContain('"additionalProperties":false');
	});

});

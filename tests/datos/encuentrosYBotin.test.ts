import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { aceptaNivel } from '../../src/datos/esquemas/niveles';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import '../../src/entidades/Definiciones';
import { NIVEL_MAXIMO } from '../../src/mapa/nivelDelMundo';
import { RegistroDeBotin } from '../../src/mapa/locaciones/RegistroDeBotin';

/** Los datos de los encuentros y del botín (spec `specs/archivo/57-niveles-del-mundo.md`, puntos 2 y 3). */

type Dato = Record<string, unknown> & { id: string };

const DATOS = (ruta: string): Dato[] => JSON.parse(JSON.stringify(ARCHIVOS_DE_DATOS.find((archivo) => archivo.ruta === ruta).datos)) as Dato[];

function cargarCon(cambios: Record<string, unknown[]>): ReturnType<typeof cargarDefiniciones> {
	return cargarDefiniciones(ARCHIVOS_DE_DATOS.map(({ ruta, datos }) => ({ ruta, datos: cambios[ruta] ?? datos })));
}

function errorCon(cambios: Record<string, unknown[]>): string {
	try {
		cargarCon(cambios);
	} catch (error) {
		return (error as Error).message;
	}
	throw new Error('se esperaba un error al cargar');
}

const BANDA = { id: 'test_band', faccion: 'goblins', niveles: { min: 2, max: 5 }, peso: 3, miembros: [{ id: 'goblin', cantidad: { min: 2, max: 4 }, porNivel: 0.5 }], jefe: 'goblin_shaman' };
const conGrupo = (cambio: object): Record<string, unknown[]> => ({ 'encuentros.json': [...DATOS('encuentros.json'), { ...BANDA, ...cambio }] });
const conTabla = (...tablas: object[]): Record<string, unknown[]> => ({ 'botin.json': [...DATOS('botin.json'), ...tablas] });

describe('encuentros.json (ENU-1)', () => {

	test('los del juego | cargan, con los grupos iniciales (ENU-3)', () => {
		expect(cargarCon({}).encuentros.map(({ id }) => id)).toEqual(expect.arrayContaining(['goblin_band', 'bandit_gang', 'undead_rabble', 'necromancer_coven', 'cave_vermin']));
		expect(cargarCon(conGrupo({})).encuentros).toContainEqual(BANDA);
	});

	test.each([
		['un actor que no existe', { miembros: [{ id: 'dragon', cantidad: 1 }] }, 'encuentros.json: test_band: miembros.0.id: no existe el actor: dragon'],
		['un miembro que es un item', { miembros: [{ id: 'torch', cantidad: 1 }] }, 'encuentros.json: test_band: miembros.0.id: no existe el actor: torch'],
		['un jefe que no existe', { jefe: 'dragon' }, 'encuentros.json: test_band: jefe: no existe el actor: dragon'],
		['una facción que no existe', { faccion: 'dragons' }, 'encuentros.json: test_band: faccion: no existe la facción: dragons'],
		['sin miembros', { miembros: [] }, 'encuentros.json: test_band: miembros: tiene que haber al menos un miembro'],
		['los niveles al revés', { niveles: { min: 5, max: 2 } }, 'encuentros.json: test_band: niveles.min'],
		['un nivel de más', { niveles: { min: 1, max: 9 } }, 'encuentros.json: test_band: niveles.max'],
		['un id repetido', { id: 'goblin_band' }, 'goblin_band'],
	])('%s | no carga, y el error dice dónde', (_, cambio, mensaje) => {
		expect(errorCon(conGrupo(cambio))).toContain(mensaje);
	});

	test('una facción sin un grupo en un nivel en el que hay una locación suya | no carga, y el error la nombra con el nivel', () => {
		const sinElTres = DATOS('encuentros.json').flatMap((grupo) => (grupo.id === 'goblin_band'
			? [{ ...grupo, niveles: { max: 2 } }, { ...grupo, id: 'big_band', niveles: { min: 4 } }] : [grupo]));

		const error = errorCon({ 'encuentros.json': sinElTres });

		expect(error).toContain('encuentros.json: goblins: no hay ningún grupo de nivel 3 (lo pide la locación cave)');
		expect(error).not.toContain('nivel 2 (');
		expect(error).not.toContain('nivel 4 (');
	});

	test('los niveles a los que no llega ninguna locación suya | no hacen falta', () => {
		// Los campamentos de bandidos están a 8 chunks o más: nivel 2.
		const desdeElDos = DATOS('encuentros.json').map((grupo) => (grupo.id === 'bandit_gang' ? { ...grupo, niveles: { min: 2 } } : grupo));

		expect(() => cargarCon({ 'encuentros.json': desdeElDos })).not.toThrow();
	});

});

describe('botin.json (BTN-1, BTN-3)', () => {

	test('las tablas del juego | cargan, con las base', () => {
		expect(cargarCon({}).botin.map(({ id }) => id)).toEqual(expect.arrayContaining([
			'weapons', 'armor', 'tools', 'food', 'medicine', 'ammunition', 'scrolls', 'books', 'magic', 'coins', 'materials', 'general',
		]));
	});

	test.each([
		['un item que no existe', [{ id: 'prueba', entradas: [{ id: 'excalibur', peso: 1 }] }], 'botin.json: prueba: entradas.0.id: no existe el item: excalibur'],
		['una tabla que no existe', [{ id: 'prueba', entradas: [{ tabla: 'tesoros', peso: 1 }] }], 'botin.json: prueba: entradas.0.tabla: no existe la tabla: tesoros'],
		['un id y una tabla', [{ id: 'prueba', entradas: [{ id: 'torch', tabla: 'weapons', peso: 1 }] }], 'botin.json: prueba: entradas.0: tiene que tener un id o una tabla, uno solo'],
		['ni un id ni una tabla', [{ id: 'prueba', entradas: [{ peso: 1 }] }], 'botin.json: prueba: entradas.0: tiene que tener un id o una tabla, uno solo'],
		['varias de algo que no se apila', [{ id: 'prueba', entradas: [{ id: 'chain_mail', peso: 1, cantidad: 2 }] }], 'botin.json: prueba: entradas.0.cantidad'],
		['una que se nombra a sí misma', [{ id: 'prueba', entradas: [{ id: 'torch', peso: 1 }, { tabla: 'prueba', peso: 1 }] }], 'botin.json: prueba: se nombra a sí misma'],
		[
			'dos que se nombran entre sí',
			[{ id: 'una', entradas: [{ tabla: 'otra', peso: 1 }] }, { id: 'otra', entradas: [{ tabla: 'una', peso: 1 }] }],
			'botin.json: una: se nombra a sí misma',
		],
		[
			'una sin nada en el nivel 5',
			[{ id: 'prueba', entradas: [{ id: 'torch', peso: 1, niveles: { max: 4 } }, { id: 'lantern', peso: 1, niveles: { min: 6 } }] }],
			'botin.json: prueba: no tiene nada en el nivel 5',
		],
	])('%s | no carga, y el error dice dónde', (_, tablas, mensaje) => {
		expect(errorCon(conTabla(...tablas))).toContain(mensaje);
	});

	test('el botin de un actor (BTN-4) | su tabla tiene que existir y él, tener inventario', () => {
		const conBotin = (id: string, tabla: string): Record<string, unknown[]> => ({
			'actores.json': DATOS('actores.json').map((actor) => (actor.id === id ? { ...actor, botin: { tabla, cuantos: 2 } } : actor)),
		});

		expect(() => cargarCon(conBotin('bandit', 'coins'))).not.toThrow();
		expect(errorCon(conBotin('bandit', 'tesoros'))).toContain('actores.json: bandit: botin.tabla: no existe la tabla: tesoros');
		expect(errorCon(conBotin('rabbit', 'coins'))).toContain('rabbit: botin: falta inventarioComp');
	});

	/** Qué parte del botín general es de cada tabla, en % (`specs/archivo/60-materiales-y-equipo.md`, TALL-1: con más equipo, libros y materiales que antes). */
	const REPARTO: Record<string, number[]> = {
		scrolls: [25, 32, 30, 28, 28, 28, 28, 28],
		medicine: [25, 23, 13, 11, 11, 11, 11, 11],
		magic: [0, 0, 9, 18, 18, 18, 18, 18],
		weapons: [8, 10, 9, 8, 8, 8, 8, 8],
		armor: [8, 10, 9, 8, 8, 8, 8, 8],
		books: [8, 6, 15, 13, 13, 13, 13, 13],
		tools: [8, 10, 7, 7, 7, 7, 7, 7],
		materials: [8, 6, 4, 3, 3, 3, 3, 3],
		ammunition: [8, 3, 4, 3, 3, 3, 3, 3],
	};

	/** La chance exacta de cada item en un sorteo de la tabla. */
	function chances(tabla: string, nivel: number): Map<string, number> {
		const suma = new Map<string, number>();
		const entradas = RegistroDeBotin.obtener(tabla).entradas.filter(({ niveles }) => aceptaNivel(niveles, nivel));
		const total = entradas.reduce((acumulado, { peso }) => acumulado + peso, 0);
		entradas.forEach(({ id, tabla: otra, peso }) => {
			const suyas = otra === undefined ? new Map([[id, 1]]) : chances(otra, nivel);
			suyas.forEach((chance, item) => suma.set(item, (suma.get(item) ?? 0) + ((chance * peso) / total)));
		});
		return suma;
	}

	test.each(Array.from({ length: NIVEL_MAXIMO }, (_, i) => i + 1))('general, nivel %i | reparte entre las tablas lo que dice el diseño', (nivel) => {
		const entradas = RegistroDeBotin.obtener('general').entradas.filter(({ niveles }) => aceptaNivel(niveles, nivel));
		const total = entradas.reduce((acumulado, { peso }) => acumulado + peso, 0);

		Object.entries(REPARTO).forEach(([tabla, porNivel]) => {
			const suyo = entradas.filter((entrada) => entrada.tabla === tabla).reduce((acumulado, { peso }) => acumulado + peso, 0);
			expect([tabla, Math.round(100 * suyo / total)]).toEqual([tabla, porNivel[nivel - 1]]);
		});
	});

	test('general | ningún item se lleva más de la décima parte de los sorteos, y las chances suman 1', () => {
		for (let nivel = 1; nivel <= NIVEL_MAXIMO; nivel++) {
			const todas = [...chances('general', nivel).values()];

			expect(todas.reduce((total, chance) => total + chance, 0)).toBeCloseTo(1);
			expect(Math.max(...todas)).toBeLessThanOrEqual(0.1);
		}
	});

});

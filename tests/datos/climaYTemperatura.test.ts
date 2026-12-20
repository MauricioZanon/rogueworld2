import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS, ArchivoDeDatos } from '../../src/datos/index';
import { armaduraEn } from '../../src/entidades/cuerpo';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo, sacarEquipo } from '../../src/entidades/equipo';
import { describirStat } from '../../src/vistas/gamescreen/utils/describirStat';
import { Stats } from '../../src/entidades/stats/stats';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';

/** Los datos del clima y la temperatura (spec `specs/archivo/31-clima-y-temperatura.md`, punto 2). */

/** Todos los datos del juego, con un cambio en los de un archivo. */
function cargarCon(ruta: string, cambiar: (datos: Record<string, unknown>[]) => void): ReturnType<typeof cargarDefiniciones> {
	const archivos = ARCHIVOS_DE_DATOS.map((archivo) => JSON.parse(JSON.stringify(archivo)) as ArchivoDeDatos);
	cambiar(archivos.find((archivo) => archivo.ruta === ruta).datos as Record<string, unknown>[]);
	return cargarDefiniciones(archivos);
}

function cambiarUno(ruta: string, id: string, cambio: Record<string, unknown>): () => ReturnType<typeof cargarDefiniciones> {
	return () => cargarCon(ruta, (datos) => {
		const dato = datos.find((otro) => otro.id === id);
		Object.entries(cambio).forEach(([campo, valor]) => {
			if (valor === undefined) delete dato[campo];
			else dato[campo] = valor;
		});
	});
}

describe('los datos (CLID-1 a CLID-5)', () => {

	test('los del juego | cargan', () => {
		expect(() => cargarDefiniciones(ARCHIVOS_DE_DATOS)).not.toThrow();
	});

	test.each([
		['una feature con calor de radio 0', 'features.json', 'campfire', { calor: { grados: 10, radio: 0 } }, /features\.json: campfire: calor\.radio/],
		['una feature con calor de radio 5', 'features.json', 'campfire', { calor: { grados: 10, radio: 5 } }, /features\.json: campfire: calor\.radio/],
		['una feature con calor de 0 grados', 'features.json', 'campfire', { calor: { grados: 0, radio: 2 } }, /features\.json: campfire: calor\.grados/],
		['una necesidad con porMinuto y temperatura', 'necesidades.json', 'cold', { porMinuto: 1 }, /necesidades\.json: cold: temperatura/],
		['una necesidad sin ritmo ni temperatura', 'necesidades.json', 'cold', { temperatura: undefined }, /necesidades\.json: cold: porMinuto/],
		['un sentido desconocido', 'necesidades.json', 'cold', { temperatura: { sentido: 'humedad', limite: 5, porGrado: 0.1, recuperacion: 1 } }, /necesidades\.json: cold: temperatura\.sentido/],
		['una recuperación de 0', 'necesidades.json', 'heat', { temperatura: { sentido: 'calor', limite: 30, porGrado: 0.1, recuperacion: 0 } }, /necesidades\.json: heat: temperatura\.recuperacion/],
		['un bioma sin tiempo', 'biomas.json', 'lake', { tiempo: undefined }, /biomas\.json: lake: tiempo/],
	])('%s | no carga, y el error nombra el archivo, el id y el campo', (_caso, ruta, id, cambio, error) => {
		expect(cambiarUno(ruta, id, cambio)).toThrow(error);
	});

	test('una armadura con abrigo | carga', () => {
		const cargar = (): ReturnType<typeof cargarDefiniciones> => cargarCon('items.json', (datos) => {
			(datos.find(({ id }) => id === 'chain_mail').armaduraComp as Record<string, unknown>).abrigo = -1;
		});
		expect(cargar).not.toThrow();
	});

});

describe('el abrigo (CLID-3, CLID-4)', () => {

	beforeEach(() => {
		EventManager.reiniciar();
	});

	test('un jugador sin ropa | abrigo 0', () => {
		expect(Stats.valor(EntidadFactory.crearEntidad('player'), 'abrigo')).toBe(0);
	});

	test('con el gorro de cuero puesto | abrigo 3, y la explicación nombra el item; al quitárselo, 0', () => {
		const jugador = EntidadFactory.crearEntidad('player');

		ponerEquipo(jugador, EntidadFactory.crearItem('leather_cap' as IdEntidad));
		expect(Stats.valor(jugador, 'abrigo')).toBe(3);
		expect(describirStat(jugador, 'abrigo')).toBe('Warmth 3: base 0, +3 (leather cap)');

		sacarEquipo(jugador, 'cabeza');
		expect(Stats.valor(jugador, 'abrigo')).toBe(0);
	});

	test('con toda la ropa de abrigo | abrigo 19 (CLIN-5)', () => {
		const jugador = EntidadFactory.crearEntidad('player');

		['leather_cap', 'leather_boots', 'leather_trousers', 'hide_coat'].forEach((id) => ponerEquipo(jugador, EntidadFactory.crearItem(id as IdEntidad)));

		expect(Stats.valor(jugador, 'abrigo')).toBe(19);
		expect(armaduraEn(jugador, 'torso')).toBe(1);
	});

});

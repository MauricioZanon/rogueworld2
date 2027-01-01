import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import { encargosDeLaAldea, ENCARGOS_POR_SEMANA, esAldea, MS_POR_SEMANA, semanaDe } from '../../src/entidades/encargos/generacion';
import { RegistroDeEncargos } from '../../src/entidades/encargos/RegistroDeEncargos';
import type { Encargo } from '../../src/entidades/encargos/tipos';
import type Entidad from '../../src/entidades/Entidad';
import { grupoDelChunk } from '../../src/mapa/fauna/Fauna';
import { construirRegion, locacionDeLaRegion, usarVariantes } from '../../src/mapa/locaciones/locaciones';
import { regionDe } from '../../src/mapa/locaciones/regiones';
import Mapa from '../../src/mapa/Mapa';
import { RegionesConstruidas } from '../../src/mapa/regionesConstruidas';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { ALDEA_DEL_ESTE, elJugador } from './encargosDePrueba';

/** Los datos y la generación de los encargos (spec `specs/archivo/59-encargos.md`, punto 1). */

type Dato = Record<string, unknown> & { id: string };

function errorCon(cambio: Record<string, unknown>, id = 'bring_supplies'): string {
	const datos = JSON.parse(JSON.stringify(ARCHIVOS_DE_DATOS)) as { ruta: string, datos: Dato[] }[];
	Object.assign(datos.find(({ ruta }) => ruta === 'encargos.json').datos.find((dato) => dato.id === id), cambio);
	try {
		cargarDefiniciones(datos);
	} catch (error) {
		return (error as Error).message;
	}
	throw new Error('se esperaba un error al cargar');
}

describe('encargos.json (ENG-1)', () => {

	test('los del juego | hay uno de cada tipo', () => {
		expect(RegistroDeEncargos.todos().map(({ tipo }) => tipo)).toEqual(['traer', 'cazar', 'despejar', 'llevar']);
	});

	test.each([
		['un item que no existe', { items: [{ id: 'gold_bar', cantidad: 1 }] }, 'encargos.json: bring_supplies: items.0.id: no existe el item: gold_bar'],
		['un item que no se apila', { items: [{ id: 'axe', cantidad: 1 }] }, 'items.0.id: axe no es apilable'],
		['sin items', { items: [] }, 'encargos.json: bring_supplies: items: tiene que haber al menos un item'],
		['un hueco que no tiene', { nombre: 'Bring {presa}' }, 'encargos.json: bring_supplies: nombre: un encargo de traer no tiene el hueco {presa}'],
		['una tabla que no existe', { recompensa: { monedas: 1, reputacion: 10, botin: 'treasure' } }, 'recompensa.botin: no existe la tabla: treasure'],
		['sin reputación', { recompensa: { monedas: 1, reputacion: 0 } }, 'encargos.json: bring_supplies: recompensa.reputacion'],
		['un tipo que no existe', { tipo: 'escoltar' }, 'encargos.json: bring_supplies: tipo'],
	])('%s | no carga, y el error dice dónde', (_, cambio, mensaje) => {
		expect(errorCon(cambio)).toContain(mensaje);
	});

	test('una facción que no existe | no carga', () => {
		expect(errorCon({ faccionObjetivo: 'dragons' }, 'hunt_predators')).toContain('encargos.json: hunt_predators: faccionObjetivo: no existe la facción: dragons');
	});

});

describe('encargosDeLaAldea (ENG-2)', () => {

	beforeEach(() => {
		RNG.setSemilla('encargos');
		comenzarNuevaPartida();
	});

	test('la aldea del este en la semana 0 | ofrece los mismos 3 con la misma semilla, sin consumir el RNG', () => {
		const estado = RNG.obtenerEstado();
		const encargos = encargosDeLaAldea(ALDEA_DEL_ESTE, 0);

		expect(encargos).toHaveLength(ENCARGOS_POR_SEMANA);
		expect(new Set(encargos.map(({ id }) => id)).size).toBe(ENCARGOS_POR_SEMANA);
		expect(encargosDeLaAldea(ALDEA_DEL_ESTE, 0)).toEqual(encargos);
		expect(RNG.obtenerEstado()).toEqual(estado);

		RNG.setSemilla('encargos');
		comenzarNuevaPartida();
		expect(encargosDeLaAldea(ALDEA_DEL_ESTE, 0)).toEqual(encargos);
	});

	test('después de guardar y cargar | los mismos', () => {
		const encargos = encargosDeLaAldea(ALDEA_DEL_ESTE, 0);
		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(encargosDeLaAldea(ALDEA_DEL_ESTE, 0)).toEqual(encargos);
	});

	test('no genera chunks', () => {
		const antes = Mapa.obtenerChunksGenerados().length;
		encargosDeLaAldea(ALDEA_DEL_ESTE, 0);

		expect(Mapa.obtenerChunksGenerados().length).toBe(antes);
	});

	test('cada semana, otros; en una región sin aldea, ninguno', () => {
		const semanas = Array.from({ length: 6 }, (_, semana) => encargosDeLaAldea(ALDEA_DEL_ESTE, semana).map(({ modelo, objetivo }) => JSON.stringify([modelo, objetivo])).join());

		expect(new Set(semanas).size).toBeGreaterThan(1);
		expect(encargosDeLaAldea({ rx: 0, ry: 0 }, 0)).toEqual([]);
		expect(encargosDeLaAldea({ rx: 0, ry: 1 }, 0)).toEqual([]);
	});

	test('los objetivos | son lo que hay cerca, con su nivel', () => {
		const todos: Encargo[] = Array.from({ length: 12 }, (_, semana) => encargosDeLaAldea(ALDEA_DEL_ESTE, semana)).flat();

		todos.forEach((encargo) => {
			expect(encargo.nivel).toBeGreaterThanOrEqual(1);
			if (encargo.tipo === 'traer') {
				const { apilable, perecedero } = Definiciones.obtener(encargo.objetivo.item);
				expect(apilable || perecedero !== undefined).toBe(true);
				expect(encargo.objetivo.cantidad).toBeGreaterThan(0);
			} else if (encargo.tipo === 'cazar') {
				const { chunk, especie } = encargo.objetivo;
				const region = regionDe(chunk);
				expect(Math.max(Math.abs(region.rx - 1), Math.abs(region.ry))).toBeLessThanOrEqual(3);
				expect(Definiciones.obtener(especie).faccion).toBe('predators');
				expect(grupoDelChunk(chunk)?.id).toBe(especie);
			} else if (encargo.tipo === 'despejar') {
				expect(locacionDeLaRegion(encargo.objetivo.region).tipo.faccion).toBeDefined();
			} else {
				expect(esAldea(locacionDeLaRegion(encargo.objetivo.region))).toBe(true);
				expect(encargo.objetivo.region).not.toEqual(ALDEA_DEL_ESTE);
			}
		});
		expect(new Set(todos.map(({ tipo }) => tipo)).has('despejar')).toBe(true);
	});

	test('sin locaciones hostiles sin despejar a 3 regiones | no se ofrece despejar, y siguen siendo 3', () => {
		for (let rx = -2; rx <= 4; rx++) {
			for (let ry = -3; ry <= 3; ry++) {
				if (!RegionesConstruidas.estaConstruida({ rx, ry })) RegionesConstruidas.marcar({ rx, ry }, null);
			}
		}
		EventManager.obtenerActores().filter(({ locacion }) => locacion).forEach((actor) => EventManager.quitar(actor));

		for (let semana = 0; semana < 12; semana++) {
			const encargos = encargosDeLaAldea(ALDEA_DEL_ESTE, semana);
			expect(encargos).toHaveLength(ENCARGOS_POR_SEMANA);
			expect(encargos.some(({ tipo }) => tipo === 'despejar')).toBe(false);
		}
	});

	test('los que ya tomó esa semana | no se ofrecen, ni se reemplazan por otros', () => {
		const jugador: Entidad = elJugador();
		const [primero, ...resto] = encargosDeLaAldea(ALDEA_DEL_ESTE, 0);
		jugador.encargosTomados = { '1,0': { semana: 0, ids: [primero.id] } };

		expect(encargosDeLaAldea(ALDEA_DEL_ESTE, 0, jugador)).toEqual(resto);
		expect(encargosDeLaAldea(ALDEA_DEL_ESTE, 1, jugador)).toHaveLength(ENCARGOS_POR_SEMANA);
	});

	test('la semana | cambia cada 7 días de juego', () => {
		expect([0, MS_POR_SEMANA - 1, MS_POR_SEMANA].map(semanaDe)).toEqual([0, 0, 1]);
	});

});

describe('actor.locacion (ENG-3)', () => {

	beforeEach(() => {
		RNG.setSemilla('locacion');
		usarVariantes({ cave: 'goblin_cave' });
		comenzarNuevaPartida();
	});

	afterEach(() => usarVariantes(null));

	test('los enemigos de las fábricas | tienen la región; los aldeanos, no', () => {
		const actores = EventManager.obtenerActores();
		const goblins = actores.filter(({ faccion }) => faccion === 'goblins');

		expect(goblins.length).toBeGreaterThan(0);
		goblins.forEach(({ locacion }) => expect(locacion).toEqual({ rx: 0, ry: -1 }));
		expect(actores.filter(({ faccion }) => faccion === 'undead').every(({ locacion }) => locacion)).toBe(true);
		expect(actores.filter(({ faccion }) => faccion === 'villagers').some(({ locacion }) => locacion)).toBe(false);
	});

	test('se guarda; la fauna no la tiene', () => {
		construirRegion({ rx: 1, ry: 1 });
		const contar = (): string[] => EventManager.obtenerActores().map(({ id, locacion, origen }) => `${ id } ${ JSON.stringify(locacion) } ${ origen }`).sort();
		const antes = contar();
		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(contar()).toEqual(antes);
		expect(EventManager.obtenerActores().filter(({ origen }) => origen).some(({ locacion }) => locacion)).toBe(false);
	});

});

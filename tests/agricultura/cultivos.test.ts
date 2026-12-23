import Acciones from '../../src/entidades/acciones/Acciones';
import { accionesPosibles, accionPorDefecto, buscarAccion, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import { motivoParaNoSembrar } from '../../src/entidades/acciones/Sembrar';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { completarRecoleccion } from '../../src/entidades/recoleccion';
import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos';
import { usarMediaDePrueba } from '../../src/mapa/invierno';
import Mapa from '../../src/mapa/Mapa';
import { msHastaMadurar, rebrotar, rebrotarCargados } from '../../src/mapa/rebrotes';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import RNG from '../../src/utils/RNG/RNG';
import { Estacion, fechaDelJuego } from '../../src/utils/tiempo/calendario';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { tilesParaRecolectar } from '../../src/vistas/gamescreen/controllers/accionesDelJugador';
import { actorEn, excavarArea, tile as tileEn } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

/** La agricultura (spec `specs/archivo/55-agricultura-y-conservacion.md`, punto 3). En la superficie, a 20 °C salvo que el test diga otra cosa. */

const HORA = 3_600_000;
const DIA = 24 * HORA;

let jugador: Actor;

conTodoIluminado();

const tile = (x: number, y: number): Tile => tileEn(x, y, 0);

function poner(x: number, y: number, terreno: string, feature: string | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = Definiciones.obtener(terreno);
	elTile.feature = feature ? Definiciones.obtener(feature) : null;
	return elTile;
}

function darle(id: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function cuantos(id: string): number {
	return jugador.inventarioComp.items.filter((item) => item.id === id).reduce((total, { cantidad }) => total + cantidad, 0);
}

/** Avanza el reloj a mediodía de ese día de esa estación. */
function irA(estacion: Estacion, dia: number): void {
	for (let i = 0; i < 400 && !(fechaDelJuego().estacion === estacion && fechaDelJuego().dia === dia); i++) Tiempo.avanzar(DIA);
	expect(fechaDelJuego()).toMatchObject({ estacion, dia });
}

/** Siembra la semilla en el tile de al lado, en tierra labrada. */
function sembrar(semilla: string, x = 3, y = 2): Tile {
	const surco = poner(x, y, 'tilled_soil');
	expect(Acciones.sembrar(jugador, darle(semilla), surco)).toBe(true);
	return surco;
}

beforeEach(() => {
	RNG.setSemilla('cultivos');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	usarMediaDePrueba(20);
	excavarArea(0, 0, 6, 6, 0);
	for (let x = 0; x <= 6; x++) {
		for (let y = 0; y <= 6; y++) tile(x, y).feature = null;
	}
	jugador = actorEn('player', 2, 2, 0);
	jugador.inventarioComp.items = [];
	useStore.setState({ player: jugador });
	calcularFOV(jugador);
});

afterAll(() => usarMediaDePrueba(null));

describe('arar (AGR-1)', () => {

	test('el pasto | se corta y se ara: dos acciones, y la primera es cortarlo', () => {
		const pasto = poner(3, 2, 'grass_floor');
		darle('shovel');
		const acciones = accionesPosibles(jugador, pasto).filter(({ id }) => id.startsWith('recolectar'));

		expect(acciones.map(({ id, texto }) => [id, texto])).toEqual([['recolectar', 'Cut the grass'], ['recolectar:1', 'Till the soil']]);
		expect(acciones[0].motivo).toMatch(/^You need something to cut with/);
		expect(acciones[1].motivo).toBeUndefined();
		expect(accionPorDefecto(accionesPosibles(jugador, pasto)).id).toBe('caminar');
	});

	test('con la pala | 5 minutos (la mitad con una mejor) y queda la tierra labrada, sin dar nada', () => {
		const pasto = poner(3, 2, 'grass_floor');
		const pala = darle('shovel');

		expect(ejecutarAccion(jugador, pasto, 'recolectar:1')).toBe(true);
		expect(jugador.actividad).toMatchObject({ id: 'recolectar', recurso: 'grass_floor', cual: 1, duracion: 300_000 / pala.cualidades.CAVAR });
		expect(Actividades.nombres(jugador.actividad)).toEqual({ verbo: 'Till the soil', gerundio: 'Tilling the soil' });
		Actividades.avanzar(jugador, 300_000);

		expect(pasto.terreno.id).toBe('tilled_soil');
		expect(pasto.terreno.costoMovimiento).toBe(1.2);
		expect(jugador.inventarioComp.items).toEqual([pala]);
	});

	test.each(['dirt_floor', 'forest_floor'])('%s | también se ara', (terreno) => {
		darle('shovel');
		expect(buscarAccion(jugador, poner(3, 2, terreno), 'recolectar')).toMatchObject({ texto: 'Till the soil' });
	});

	test('sin pala, bajo tierra, con una feature o bajo la nieve | no se ara', () => {
		expect(buscarAccion(jugador, tile(3, 2), 'recolectar').motivo).toMatch(/^You need something to dig with/);
		darle('shovel');
		tile(3, 2).feature = Definiciones.obtener('barrel');
		expect(buscarAccion(jugador, tile(3, 2), 'recolectar').motivo).toBe('There\'s nothing to gather there.');
		usarMediaDePrueba(-2);
		expect(buscarAccion(jugador, tile(1, 2), 'recolectar').motivo).toBe('There\'s nothing to gather there.');
		excavarArea(0, 0, 6, 6, 1);
		const minero = actorEn('player', 2, 2, 1);
		expect(accionesPosibles(minero, tileEn(2, 2, 1)).map(({ id }) => id)).not.toContain('recolectar');
	});

	test('a medio arar, guardar y cargar | sigue siendo arar', () => {
		darle('shovel');
		ejecutarAccion(jugador, poner(3, 2, 'grass_floor'), 'recolectar:1');
		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(useStore.getState().player.actividad).toMatchObject({ recurso: 'grass_floor', cual: 1 });
	});

	test('la tecla de recolectar | junta lo que hay antes que arar', () => {
		darle('shovel');
		expect(tilesParaRecolectar(jugador).tiles.length).toBeGreaterThan(1);
		const piedras = poner(3, 3, 'dirt_floor', 'loose_stones');
		expect(tilesParaRecolectar(jugador).tiles).toEqual([piedras]);
	});

});

describe('sembrar (AGR-3)', () => {

	test('trigo en la tierra labrada | gasta una semilla y pone el brote, que crece desde ahora', () => {
		const surco = poner(3, 2, 'tilled_soil');
		darle('wheat_seed', 3);
		darle('onion_seed');

		expect(accionesPosibles(jugador, surco).filter(({ id }) => id.startsWith('sembrar')).map(({ id, texto }) => [id, texto]))
			.toEqual([['sembrar:wheat_seed', 'Sow wheat seeds'], ['sembrar:onion_seed', 'Sow onion seeds']]);
		expect(ejecutarAccion(jugador, surco, 'sembrar:wheat_seed')).toBe(true);

		expect(surco.feature.id).toBe('wheat_sprouts');
		expect(surco.terreno.id).toBe('tilled_soil');
		expect(surco.cambioEn).toBe(Tiempo.obtenerTranscurrido());
		expect(cuantos('wheat_seed')).toBe(2);
	});

	test('en otro terreno, donde ya hay algo, lejos o sin semillas | dice por qué', () => {
		const semilla = darle('wheat_seed', 5);

		expect(motivoParaNoSembrar(jugador, semilla, tile(3, 2))).toBe('You can only sow on tilled soil.');
		expect(motivoParaNoSembrar(jugador, semilla, poner(5, 5, 'tilled_soil'))).toBe('It\'s too far away.');
		expect(motivoParaNoSembrar(jugador, semilla, poner(3, 2, 'tilled_soil', 'wheat_sprouts'))).toBe('There\'s already something there.');
		expect(Acciones.sembrar(jugador, semilla, tile(3, 2))).toBe(false);
		jugador.inventarioComp.items = [];
		expect(buscarAccion(jugador, poner(3, 3, 'tilled_soil'), 'sembrar').motivo).toBe('You have no seeds.');
	});

});

describe('crecer (AGR-2, AGR-4)', () => {

	test.each([
		['wheat_seed', 'ripe_wheat', 30, 4],
		['turnip_seed', 'ripe_turnips', 20, 3],
		['onion_seed', 'ripe_onions', 25, 3],
	])('%s | %s a los %i días, en %i etapas', (semilla, madura, dias, etapas) => {
		irA('primavera', 20);
		const surco = sembrar(semilla);
		const vistas = new Set([surco.feature.id]);

		for (let hora = 0; hora < (dias * 24) - 1; hora++) {
			Tiempo.avanzar(HORA);
			rebrotarCargados();
			vistas.add(surco.feature.id);
		}
		expect(surco.feature.crece).toBeDefined();
		Tiempo.avanzar(HORA);
		rebrotarCargados();

		expect(surco.feature.id).toBe(madura);
		expect(vistas.size + 1).toBe(etapas);
		expect(surco.cambioEn).toBeUndefined();
	});

	test('de una vez, sin que nadie lo mire | madura en la misma fecha', () => {
		irA('primavera', 20);
		const surco = sembrar('wheat_seed');
		expect(msHastaMadurar(surco)).toBeCloseTo(30 * DIA, -3);

		Tiempo.avanzar(25 * DIA);
		rebrotar(surco);
		expect(surco.feature.id).toBe('tall_wheat');
		expect(msHastaMadurar(surco)).toBeCloseTo(5 * DIA, -3);
		Tiempo.avanzar(5 * DIA);
		rebrotar(surco);
		expect(surco.feature.id).toBe('ripe_wheat');
	});

	test('el trigo sembrado en otoño | no crece hasta la primavera', () => {
		irA('otono', 5);
		const surco = sembrar('wheat_seed');
		Tiempo.avanzar(25 * DIA);
		rebrotar(surco);

		expect(surco.feature.id).toBe('wheat_sprouts');
	});

	test('una helada a mitad del crecimiento | lo mata; al nabo, solo una de menos de −3 °C', () => {
		irA('primavera', 20);
		const trigo = sembrar('wheat_seed');
		const nabo = sembrar('turnip_seed', 3, 3);
		const noche = Tiempo.obtenerTranscurrido() + (6 * DIA);
		let frio = -3;
		usarMediaDePrueba((_posicion, momento) => (momento >= noche && momento < noche + DIA ? frio : 20));
		Tiempo.avanzar(5 * DIA);
		rebrotarCargados();
		expect(trigo.feature.id).toBe('wheat_sprouts');

		Tiempo.avanzar(9 * DIA);
		rebrotarCargados();
		expect(trigo.feature.id).toBe('dead_crop');
		expect(nabo.feature.id).toBe('young_turnips');

		frio = -4;
		const otro = sembrar('turnip_seed', 1, 1);
		otro.cambioEn = noche - DIA;
		rebrotar(otro);
		expect(otro.feature.id).toBe('dead_crop');
	});

	test('maduro | la helada ya no lo mata, y se cosecha: el fruto, semillas y la tierra sigue labrada', () => {
		const surco = poner(3, 2, 'tilled_soil', 'ripe_wheat');
		usarMediaDePrueba(-10);
		Tiempo.avanzar(3 * DIA);
		rebrotarCargados();
		expect(surco.feature.id).toBe('ripe_wheat');

		completarRecoleccion(jugador, surco, 'feature');

		expect(cuantos('wheat')).toBeGreaterThanOrEqual(4);
		expect(cuantos('wheat')).toBeLessThanOrEqual(8);
		expect(cuantos('wheat_seed')).toBeGreaterThanOrEqual(1);
		expect(surco.feature).toBeNull();
		expect(surco.terreno.id).toBe('tilled_soil');
	});

	test('el cultivo muerto | se limpia con las manos en 30 segundos, sin dar nada', () => {
		const surco = poner(3, 2, 'tilled_soil', 'dead_crop');
		expect(ejecutarAccion(jugador, surco, 'recolectar')).toBe(true);
		expect(jugador.actividad.duracion).toBe(30_000);
		Actividades.avanzar(jugador, 30_000);

		expect(surco.feature).toBeNull();
		expect(jugador.inventarioComp.items).toEqual([]);
	});

	test('guardar y cargar con el cultivo creciendo | sigue en su etapa y madura en la misma fecha', () => {
		irA('primavera', 20);
		const surco = sembrar('onion_seed');
		Tiempo.avanzar(15 * DIA);
		rebrotar(surco);
		expect(surco.feature.id).toBe('young_onions');
		const { cambioEn } = surco;

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		const cargado = tile(3, 2);
		expect(cargado).not.toBe(surco);
		expect([cargado.feature.id, cargado.cambioEn]).toEqual(['young_onions', cambioEn]);
		Tiempo.avanzar((10 * DIA) - HORA);
		rebrotar(cargado);
		expect(cargado.feature.id).toBe('young_onions');
		Tiempo.avanzar(HORA);
		rebrotar(cargado);
		expect(cargado.feature.id).toBe('ripe_onions');
	});

});

describe('los datos (AGR-3, AGR-5)', () => {

	test('la cebolla silvestre | da cebollas y semillas, y vuelve', () => {
		const { recoleccion } = Definiciones.obtener('wild_onion');
		expect(recoleccion.da.map(({ id }) => id)).toEqual(['onion', 'onion_seed']);
		expect(Definiciones.obtener(recoleccion.queda).rebrota.a).toBe('wild_onion');
	});

	/** Los datos de verdad con ese cambio en un archivo. */
	function conCambio(ruta: string, id: string, cambio: object): () => unknown {
		return () => cargarDefiniciones(ARCHIVOS_DE_DATOS.map((archivo) => (archivo.ruta === ruta
			? { ...archivo, datos: (archivo.datos as { id: string }[]).map((dato) => (dato.id === id ? { ...dato, ...cambio } : dato)) }
			: archivo)));
	}

	test.each([
		['items.json', 'wheat_seed', { semillaComp: { cultivo: 'nada' } }, /wheat_seed: semillaComp\.cultivo: no es una entidad existente: nada/],
		['items.json', 'wheat_seed', { semillaComp: { cultivo: 'barrel' } }, /wheat_seed: semillaComp\.cultivo: barrel no es un cultivo/],
		['items.json', 'flask_of_water', { usoComp: { verbo: 'beber', alivia: { thirst: 1 }, deja: 'nada' } }, /flask_of_water: usoComp\.deja: no es una entidad existente/],
		['features.json', 'wheat_sprouts', { crece: { a: 'nada', dias: 1 } }, /wheat_sprouts: crece\.a: no es una entidad existente/],
		['features.json', 'picked_yarrow', { crece: { a: 'yarrow_plant', dias: 1 } }, /picked_yarrow: crece: una feature rebrota o crece/],
		['terrenos.json', 'salt_water', { aguaSucia: 0.1 }, /salt_water: aguaSucia: el agua salada no se bebe/],
		['terrenos.json', 'grass_floor', { recoleccion: [{ accion: 'a', gerundio: 'b', tiempo: 1, da: [], queda: 'nada' }] }, /grass_floor: recoleccion\.0\.queda: no es una entidad existente/],
		['efectos.json', 'stomach_sick', { necesidades: { nada: 2 } }, /stomach_sick: necesidades\.nada: no existe la necesidad: nada/],
		['recetas.json', 'bread', { devuelve: [{ id: 'barrel' }] }, /bread: devuelve\.0\.id: barrel no es un item/],
	])('%s: %s con %j | no carga', (ruta, id, cambio, error) => {
		expect(conCambio(ruta, id, cambio)).toThrow(error);
	});

});

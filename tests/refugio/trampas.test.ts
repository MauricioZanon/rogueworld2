import Acciones from '../../src/entidades/acciones/Acciones';
import { buscarAccion, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import Actor from '../../src/entidades/Actor';
import { completarCrafteo, motivoParaConstruirEn } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { esPeligroso } from '../../src/entidades/transitabilidad';
import { evitaLaTrampa } from '../../src/entidades/trampas';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, toString } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { avisarDeLosLazos, revisarLazo, revisarLazosCargados, tiradaDelLazo } from '../../src/mapa/trampas';
import { useStore } from '../../src/store/store';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { actorEn, excavarArea, tile, turno } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';

conTodoIluminado();

/**
 * Los lazos y el pozo con estacas (spec `specs/archivo/56-refugio-y-base.md`, punto 4). En `z = 1`, un piso de 0 a 24 × 0 a 20 con el jugador en
 * (2, 2).
 */

const HORA = 3_600_000;

function poner(x: number, y: number, terreno: string, feature: string | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = Definiciones.obtener(terreno);
	elTile.feature = feature ? Definiciones.obtener(feature) : null;
	return elTile;
}

/** Un animal que es de la zona del chunk (0, 0). */
function animal(id: IdEntidad, x: number, y: number): Actor {
	const actor = actorEn(id, x, y);
	actor.origen = toString(tile(0, 0).posicion);
	return actor;
}

function vivos(id: string): number {
	return EventManager.obtenerActores().filter((actor) => actor.id === id).length;
}

/** Fija el número de las tiradas de los lazos. */
function conTirada(numero: number): void {
	jest.spyOn(RNG, 'getAleatorioDePosicion').mockReturnValue(numero);
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('trampas');
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	excavarArea(0, 0, 24, 20);
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	conociendoTodasLasRecetas(jugador);
	tile(2, 2).actor = jugador;
	calcularFOV(jugador);
	useStore.getState().usarComoPlayer(jugador);
});

afterEach(() => {
	jest.restoreAllMocks();
});

describe('el lazo (TRP-1, TRP-2)', () => {

	test('con 3 conejos y el número a favor | deja un cadáver, quita un conejo y queda disparado', () => {
		const lazo = poner(20, 15, 'grass_floor', 'snare');
		const cercano = animal('rabbit', 18, 15);
		animal('rabbit', 12, 15);
		animal('rabbit', 5, 18);
		conTirada(0);

		expect(revisarLazo(lazo, Tiempo.obtenerTranscurrido() + 12 * HORA)).toBe(true);

		expect(lazo.feature.id).toBe('sprung_snare');
		expect(lazo.items.map(({ id }) => id)).toEqual(['rabbit_corpse']);
		expect(vivos('rabbit')).toBe(2);
		expect(cercano.aiComp.estaActivo).toBe(false);
		expect(tile(18, 15).actor).toBeNull();
		// Un lazo atrapa uno: disparado, no sigue.
		expect(revisarLazo(lazo, Tiempo.obtenerTranscurrido() + 48 * HORA)).toBe(false);
	});

	test('sin conejos, o con los de otra zona | no atrapa nunca', () => {
		const lazo = poner(20, 15, 'grass_floor', 'snare');
		animal('deer', 18, 15);
		animal('rabbit', 12, 15).origen = '9,9,1';
		conTirada(0);

		expect(revisarLazo(lazo, Tiempo.obtenerTranscurrido() + 1000 * HORA)).toBe(false);
		expect(lazo.feature.id).toBe('snare');
		expect(vivos('rabbit')).toBe(1);
	});

	test('antes de las 12 horas, o con el número en contra | nada', () => {
		const lazo = poner(20, 15, 'grass_floor', 'snare');
		animal('rabbit', 18, 15);
		conTirada(0);
		expect(revisarLazo(lazo, 12 * HORA - 1)).toBe(false);
		conTirada(0.3);
		expect(revisarLazo(lazo, 48 * HORA)).toBe(false);
	});

	test('revisado de a una hora o de una vez | atrapa en el mismo momento, sin gastar la secuencia del azar', () => {
		const lazo = poner(20, 15, 'grass_floor', 'snare');
		const desde = lazo.cambioEn;
		animal('rabbit', 18, 15);
		const antes = RNG.obtenerEstado();
		let esperado = desde + 12 * HORA;
		while (tiradaDelLazo(lazo, esperado) >= lazo.feature.lazo.chance) esperado += 12 * HORA;

		for (let hora = 1; lazo.feature.id === 'snare' && hora < 5000; hora++) revisarLazosCargados(desde + hora * HORA);

		expect(lazo.cambioEn).toBe(esperado);
		expect(RNG.obtenerEstado()).toEqual(antes);

		lazo.feature = Definiciones.obtener('snare');
		lazo.cambioEn = desde;
		animal('rabbit', 17, 15);
		revisarLazo(lazo, desde + 5000 * HORA);
		expect(lazo.cambioEn).toBe(esperado);
	});

	test('no desaparece un conejo a la vista si hay otro', () => {
		const lazo = poner(20, 15, 'grass_floor', 'snare');
		const aLaVista = animal('rabbit', 18, 15);
		const oculto = animal('rabbit', 5, 5);
		jugador.visionComp.tilesVisibles = new Set([tile(18, 15)]);
		conTirada(0);

		revisarLazo(lazo, 12 * HORA);
		expect(aLaVista.aiComp.estaActivo).toBe(true);
		expect(oculto.aiComp.estaActivo).toBe(false);
	});

	test('rearmarlo | un turno, al lado; vuelve a contar desde ahora', () => {
		const lazo = poner(3, 2, 'grass_floor', 'sprung_snare');
		expect(buscarAccion(jugador, poner(4, 4, 'grass_floor', 'sprung_snare'), 'rearmar').motivo).toBe('It\'s too far away.');
		expect(buscarAccion(jugador, tile(2, 3), 'rearmar').motivo).toBe('There\'s no sprung snare there.');
		Tiempo.avanzar(5 * HORA);

		expect(buscarAccion(jugador, lazo, 'rearmar')).toMatchObject({ texto: 'Reset the snare' });
		expect(ejecutarAccion(jugador, lazo, 'rearmar')).toBe(true);
		expect(lazo.feature.id).toBe('snare');
		expect(lazo.cambioEn).toBe(Tiempo.obtenerTranscurrido());
	});

	test('la receta | en el pasto o el bosque, no en la tierra', () => {
		agregarAlInventario(jugador, EntidadFactory.crearItem('plant_fiber', 2));
		agregarAlInventario(jugador, EntidadFactory.crearItem('branch'));
		const receta = RegistroDeRecetas.obtener('snare');
		expect(motivoParaConstruirEn(jugador, tile(3, 2), receta)).toBeDefined();
		const pasto = poner(3, 2, 'grass_floor');
		expect(motivoParaConstruirEn(jugador, pasto, receta)).toBeUndefined();
		completarCrafteo(jugador, receta, pasto.posicion);
		expect(pasto.feature.id).toBe('snare');
	});

	test('el aviso | una vez, a menos de 10 tiles o a la vista', () => {
		const avisos: EventosDeJuego['lazoAtrapo'][] = [];
		Eventos.suscribir('lazoAtrapo', (datos) => avisos.push(datos));
		const lazo = poner(20, 15, 'grass_floor', 'snare');
		animal('rabbit', 18, 15);
		conTirada(0);
		revisarLazo(lazo, 12 * HORA);
		jugador.visionComp.tilesVisibles = new Set();

		avisarDeLosLazos(jugador);
		expect(avisos).toEqual([]);

		tile(2, 2).actor = null;
		tile(11, 15).actor = jugador;
		avisarDeLosLazos(jugador);
		avisarDeLosLazos(jugador);
		expect(avisos).toEqual([{ tile: lazo, presa: Definiciones.obtener('rabbit') }]);
	});

	test('guardar y cargar | conserva desde cuándo está, y si el jugador ya se enteró', () => {
		const armado = poner(20, 15, 'grass_floor', 'snare');
		const enterado = poner(21, 15, 'grass_floor', 'sprung_snare');
		const sinSaber = poner(22, 15, 'grass_floor', 'sprung_snare');
		enterado.olvidarElCambio();
		sinSaber.cambioEn = 5;
		armado.cambioEn = 7;
		Tiempo.avanzar(3 * HORA);
		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect([20, 21, 22].map((x) => [tile(x, 15).feature.id, tile(x, 15).cambioEn]))
			.toEqual([['snare', 7], ['sprung_snare', undefined], ['sprung_snare', 5]]);
	});

	test('con el chunk descargado | se revisa al volver a cargarlo', () => {
		// En la superficie: el lazo queda en un chunk lejano.
		const { cx, cy } = tile(200, 5, 0).posicion;
		const lejos = { cx, cy, cz: 0, tx: 5, ty: 5 };
		Mapa.obtenerTile(lejos).terreno = Definiciones.obtener('grass_floor');
		Mapa.obtenerTile(lejos).feature = Definiciones.obtener('snare');
		Mapa.obtenerTile({ ...lejos, tx: 8 }).terreno = Definiciones.obtener('grass_floor');
		const conejo = EntidadFactory.crearEntidad('rabbit');
		conejo.origen = toString(lejos);
		Mapa.obtenerTile({ ...lejos, tx: 8 }).actor = conejo;
		Mapa.descargarLejanos(jugador.posicion);
		expect(Mapa.existeChunk(lejos)).toBe(false);

		Tiempo.avanzar(24 * HORA);
		conTirada(0);
		const lazo = Mapa.obtenerTile(lejos);

		expect(lazo.feature.id).toBe('sprung_snare');
		expect(Mapa.obtenerTile({ ...lejos, tx: 8 }).actor).toBeNull();
		expect(vivos('rabbit')).toBe(0);
	});

});

describe('el pozo con estacas (TRP-3, TRP-4)', () => {

	test('un zombi que lo pisa | recibe daño en una pierna, sangra o no según su cuerpo, y pierde 3 turnos', () => {
		const pozo = poner(10, 10, 'dirt_floor', 'spiked_pit');
		const zombi = actorEn('zombie', 9, 10);
		const vida = zombi.statsComp.salud.actual;
		const caidas: EventosDeJuego['caerEnTrampa'][] = [];
		Eventos.suscribir('caerEnTrampa', (datos) => caidas.push(datos));

		zombi.aiComp.multiplicadorDeCosto = 1;
		expect(Acciones.avanzar(zombi, tile(9, 10), pozo)).toBe(true);

		expect(caidas).toHaveLength(1);
		const [{ daño, parte }] = caidas;
		expect(daño).toBeGreaterThanOrEqual(2);
		expect(daño).toBeLessThanOrEqual(8);
		expect(parte).toMatch(/leg$/);
		expect(pozo.actor).toBe(zombi);
		expect(zombi.statsComp.salud.actual).toBe(vida - daño);
		expect(zombi.aiComp.multiplicadorDeCosto).toBe(4);
	});

	test('al jugador | lo deja sangrando', () => {
		Acciones.avanzar(jugador, tile(2, 2), poner(3, 2, 'dirt_floor', 'spiked_pit'));
		expect(Efectos.tiene(jugador, 'bleeding')).toBe(true);
	});

	test('quién la ve | el jugador y los NPC con INT 5 o más', () => {
		const pozo = poner(10, 10, 'dirt_floor', 'spiked_pit');
		const ve = (['goblin', 'zombie', 'skeleton', 'wolf', 'rabbit'] as const).map((id, i) => evitaLaTrampa(actorEn(id, 5 + i, 18), pozo));

		expect(ve).toEqual([true, false, false, false, false]);
		expect(esPeligroso(jugador, pozo)).toBe(true);
	});

	test.each([['zombie', true], ['goblin', false]] as const)('en un campo con un pozo en el medio, %s | cae: %s', (id, cae) => {
		tile(2, 2).actor = null;
		tile(13, 10).actor = jugador;
		calcularFOV(jugador);
		poner(10, 10, 'dirt_floor', 'spiked_pit');
		const caidas: EventosDeJuego['caerEnTrampa'][] = [];
		Eventos.suscribir('caerEnTrampa', (datos) => caidas.push(datos));
		const actor = yaLoDescubrio(actorEn(id, 7, 10));
		actor.aiComp.estadoActual = 'combat';
		for (let i = 0; i < 30 && obtenerGlobal(actor.posicion).x < 12; i++) turno(actor);

		expect(obtenerGlobal(actor.posicion).x).toBeGreaterThanOrEqual(12);
		expect(caidas.length > 0).toBe(cae);
	});

	test('si lo mata | muere, con la causa', () => {
		const pozo = poner(10, 10, 'dirt_floor', 'spiked_pit');
		const rata = actorEn('giant_rat', 9, 10);
		rata.statsComp.salud.actual = 1;
		const muertes: EventosDeJuego['muerte'][] = [];
		Eventos.suscribir('muerte', (datos) => muertes.push(datos));

		Acciones.avanzar(rata, tile(9, 10), pozo);
		expect(muertes).toMatchObject([{ objetivo: rata, causa: 'a spiked pit' }]);
		expect(pozo.actor).toBeNull();
	});

});

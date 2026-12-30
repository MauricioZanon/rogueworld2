import AIState from '../../../src/entidades/AI-states/AIState';
import Acciones from '../../../src/entidades/acciones/Acciones';
import Actor from '../../../src/entidades/Actor';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Stats } from '../../../src/entidades/stats/stats';
import { crearMundoInicial } from '../../../src/mapa/builder/WorldBuilder';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal } from '../../../src/mapa/Posicion';
import { useStore } from '../../../src/store/store';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import RNG from '../../../src/utils/RNG/RNG';

const MINUTO = 60_000;

/** Un tile en el chunk (cx, cy, cz), en el centro salvo que se diga otra cosa. */
function en(cx: number, cy: number, cz = 0, tx = 12, ty = 12): PosicionLocal {
	return { cx, cy, cz, tx, ty };
}

function colocar(entidad: Entidad, posicion: PosicionLocal): void {
	const tile = Mapa.obtenerTile(posicion);
	tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
	tile.feature = null;
	tile.actor = null;
	tile.actor = entidad;
}

/** Un goblin en esa posición que no se mueve: cuenta sus acciones y hace `alActuar` si se le pasa. */
function crearGoblin(posicion: PosicionLocal | null, alActuar?: (goblin: Entidad) => void): { goblin: Actor; acciones: () => number } {
	const goblin = EntidadFactory.crearEntidad('goblin');
	let acciones = 0;
	const estado: AIState = {
		actuar: (entidad) => {
			acciones++;
			alActuar?.(entidad);
			return true;
		},
	};
	goblin.aiComp.estados.idle = estado;
	if (posicion) colocar(goblin, posicion);
	return { goblin, acciones: () => acciones };
}

/** Una acción del jugador que lo lleva a esa posición (termina su turno ahí). */
function llevarJugador(jugador: Entidad, posicion: PosicionLocal): void {
	EventManager.avanzar();
	const hecha = EventManager.accionDelJugador(() => {
		Mapa.obtenerTile(jugador.posicion).actor = null;
		colocar(jugador, posicion);
		return true;
	});
	expect(hecha).toBe(true);
}

function turnosDelJugador(cantidad: number): void {
	for (let i = 0; i < cantidad; i++) {
		EventManager.avanzar();
		EventManager.accionDelJugador((j) => Acciones.esperar(j));
	}
}

/** Distancia de Chebyshev en chunks, o `Infinity` en otro nivel. */
function distanciaEnChunks(a: PosicionLocal, b: PosicionLocal): number {
	if (a.cz !== b.cz) return Infinity;
	return Math.max(Math.abs(a.cx - b.cx), Math.abs(a.cy - b.cy));
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('cercania');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	colocar(jugador, en(0, 0));
});

describe('actores activos y dormidos (SIM-1, SIM-7)', () => {

	test('un goblin a 2 chunks | está activo', () => {
		const { goblin } = crearGoblin(en(2, -2));

		EventManager.actualizarCercania();

		expect(EventManager.obtenerCola()).toContain(goblin);
		expect(EventManager.estaDormido(goblin)).toBe(false);
	});

	test('un goblin a 3 chunks | está dormido y no actúa en 10 turnos del jugador', () => {
		const { goblin, acciones } = crearGoblin(en(3, 0));

		EventManager.actualizarCercania();
		turnosDelJugador(10);

		expect(EventManager.obtenerCola()).not.toContain(goblin);
		expect(EventManager.obtenerActores()).toContain(goblin);
		expect(EventManager.estaDormido(goblin)).toBe(true);
		expect(acciones()).toBe(0);
	});

	test('un goblin debajo del jugador, en el nivel 1 | está dormido', () => {
		const { goblin } = crearGoblin(en(0, 0, 1));

		EventManager.actualizarCercania();

		expect(EventManager.estaDormido(goblin)).toBe(true);
	});

	test('un goblin sin posición | sigue en la cola', () => {
		const { goblin } = crearGoblin(null);

		EventManager.actualizarCercania();

		expect(EventManager.obtenerCola()).toContain(goblin);
	});

	test('sin jugador en la cola | un goblin lejano está activo', () => {
		EventManager.quitar(jugador);
		const { goblin, acciones } = crearGoblin(en(10, 10));

		EventManager.actualizarCercania();
		EventManager.avanzar();

		expect(EventManager.obtenerCola()).toContain(goblin);
		expect(acciones()).toBeGreaterThan(0);
	});

	test('sin revisar a mano | el primer avanzar duerme al lejano', () => {
		const { goblin, acciones } = crearGoblin(en(5, 0));

		EventManager.avanzar();

		expect(EventManager.estaDormido(goblin)).toBe(true);
		expect(acciones()).toBe(0);
	});

});

describe('el jugador cambia de chunk o de nivel (SIM-2, SIM-3)', () => {

	test('se acerca a un goblin dormido | despierta y actúa antes del siguiente turno del jugador; al alejarse, se duerme', () => {
		const { goblin, acciones } = crearGoblin(en(3, 0));
		EventManager.actualizarCercania();

		llevarJugador(jugador, en(1, 0));
		expect(EventManager.estaDormido(goblin)).toBe(false);
		EventManager.avanzar();
		expect(acciones()).toBe(1);
		expect(EventManager.esTurnoDelJugador()).toBe(true);

		llevarJugador(jugador, en(0, 0));
		expect(EventManager.estaDormido(goblin)).toBe(true);
	});

	test('baja de nivel | los de la superficie se duermen y los de abajo despiertan', () => {
		const { goblin: arriba } = crearGoblin(en(1, 1));
		const { goblin: abajo } = crearGoblin(en(1, 1, 1));
		EventManager.actualizarCercania();
		expect(EventManager.estaDormido(arriba)).toBe(false);
		expect(EventManager.estaDormido(abajo)).toBe(true);

		llevarJugador(jugador, en(0, 0, 1));

		expect(EventManager.estaDormido(arriba)).toBe(true);
		expect(EventManager.estaDormido(abajo)).toBe(false);
	});

	test('un goblin activo camina fuera del radio | se duerme al terminar ese turno', () => {
		const destino = Mapa.obtenerTile(en(3, 0, 0, 0, 12));
		destino.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		destino.actor = null;
		const { goblin } = crearGoblin(en(2, 0, 0, 24, 12), (entidad) => {
			Acciones.avanzar(entidad, Mapa.obtenerTile(entidad.posicion), destino);
		});
		EventManager.actualizarCercania();
		expect(EventManager.estaDormido(goblin)).toBe(false);

		turnosDelJugador(1);
		EventManager.avanzar();

		expect(goblin.posicion.cx).toBe(3);
		expect(EventManager.estaDormido(goblin)).toBe(true);
		expect(EventManager.obtenerCola()).not.toContain(goblin);
	});

	test('un goblin que despierta | vuelve con el turno actual y en su estado de IA', () => {
		const { goblin } = crearGoblin(en(3, 0));
		goblin.aiComp.estadoActual = 'searching';
		goblin.aiComp.estados.searching = goblin.aiComp.estados.idle;
		EventManager.actualizarCercania();
		turnosDelJugador(5);

		llevarJugador(jugador, en(1, 0));

		expect(goblin.aiComp.proximoTurno).toBe(EventManager.obtenerTurnoActual());
		expect(goblin.aiComp.estadoActual).toBe('searching');
	});

});

describe('quitar, agregar y reiniciar con dormidos (SIM-6)', () => {

	test('quitar un dormido | sale de obtenerActores', () => {
		const { goblin } = crearGoblin(en(4, 0));
		EventManager.actualizarCercania();

		EventManager.quitar(goblin);

		expect(EventManager.obtenerActores()).not.toContain(goblin);
	});

	test('morir dormido | sale de obtenerActores y del mapa', () => {
		const { goblin } = crearGoblin(en(4, 0));
		EventManager.actualizarCercania();
		const tile = Mapa.obtenerTile(goblin.posicion);

		Acciones.morir(goblin);

		expect(EventManager.obtenerActores()).not.toContain(goblin);
		expect(tile.actor).toBeNull();
	});

	test('agregar un dormido | no lo pone en la cola', () => {
		const { goblin } = crearGoblin(en(4, 0));
		EventManager.actualizarCercania();

		EventManager.agregar(goblin);

		expect(EventManager.obtenerCola()).not.toContain(goblin);
		expect(EventManager.obtenerActores().filter((actor) => actor === goblin)).toHaveLength(1);
	});

	test('reiniciar | no quedan dormidos', () => {
		crearGoblin(en(4, 0));
		EventManager.actualizarCercania();

		EventManager.reiniciar();

		expect(EventManager.obtenerActores()).toHaveLength(0);
	});

});

describe('el mundo inicial (SIM-1, SIM-4)', () => {

	test('con el jugador en la superficie la cola tiene al jugador, la fauna y los aldeanos cercanos; en la cueva, cada activo está cerca y cada dormido lejos', () => {
		EventManager.reiniciar();
		Mapa.reiniciar();
		const nuevo = EntidadFactory.crearEntidad('player');
		useStore.getState().usarComoPlayer(nuevo);
		crearMundoInicial(nuevo);

		// Los ids y no los actores: si falla, jest no intenta mostrar actores con el mapa adentro.
		// El ermitaño de una ermita cercana (spec `specs/archivo/35-aprender-hechizos.md`, CNH-5) es de los aldeanos.
		const deLaCola = EventManager.obtenerCola().filter((actor) => !actor.flags.has('ANIMAL') && actor.faccion !== 'villagers').map((actor) => actor.id);
		expect(deLaCola).toEqual(['player']);
		expect(EventManager.obtenerActores().length).toBeGreaterThan(20);

		const enLaCueva = Mapa.buscarTileLibreCercano(en(0, -4, 1, 0, 0));
		EventManager.avanzar();
		EventManager.accionDelJugador(() => {
			Mapa.obtenerTile(nuevo.posicion).actor = null;
			enLaCueva.actor = nuevo;
			return true;
		});

		const activos = EventManager.obtenerCola().filter((actor) => actor !== nuevo);
		const dormidos = EventManager.obtenerActores().filter((actor) => EventManager.estaDormido(actor));
		expect(activos.length).toBeGreaterThan(0);
		expect(dormidos.length).toBeGreaterThan(0);
		activos.forEach((actor) => expect(distanciaEnChunks(actor.posicion, nuevo.posicion)).toBeLessThanOrEqual(EventManager.RADIO_DE_SIMULACION));
		dormidos.forEach((actor) => expect(distanciaEnChunks(actor.posicion, nuevo.posicion)).toBeGreaterThan(EventManager.RADIO_DE_SIMULACION));
	});

});

describe('ponerse al día al despertar (DIA-1 a DIA-3)', () => {

	test('dormido 3 minutos con 2 de vida | vuelve con la vida de 3 minutos de regeneración', () => {
		const { goblin } = crearGoblin(en(3, 0));
		goblin.statsComp.salud.actual = 2;
		EventManager.actualizarCercania();
		const dormidoDesde = goblin.aiComp.proximoTurno;
		turnosDelJugador(180);
		expect(goblin.statsComp.salud.actual).toBe(2);
		EventManager.avanzar();
		const despierta = EventManager.obtenerTurnoActual();

		llevarJugador(jugador, en(1, 0));

		const esperada = Math.min(Stats.valor(goblin, 'saludMaxima'), 2 + ((despierta - dormidoDesde) / MINUTO));
		expect(despierta - dormidoDesde).toBeGreaterThan(2.5 * MINUTO);
		expect(goblin.statsComp.salud.actual).toBeCloseTo(esperada);
	});

	test('envenenado y dormido unos 10 segundos | recibe los pulsos de esos segundos', () => {
		const { goblin } = crearGoblin(en(3, 0));
		Efectos.aplicar(goblin, 'poisoned');
		EventManager.actualizarCercania();
		const dormidoDesde = goblin.aiComp.proximoTurno;
		turnosDelJugador(10);
		EventManager.avanzar();
		const transcurrido = EventManager.obtenerTurnoActual() - dormidoDesde;

		llevarJugador(jugador, en(1, 0));

		expect(goblin.statsComp.salud.actual).toBe(Stats.valor(goblin, 'saludMaxima') - Math.floor(transcurrido / 2000));
		expect(Efectos.activos(goblin)[0].restante).toBe(20_000 - transcurrido);
	});

	test('el veneno lo mata mientras despierta | no vuelve a la cola, su tile queda vacío y se emite muerte', () => {
		const { goblin } = crearGoblin(en(3, 0));
		goblin.statsComp.salud.actual = 2;
		Efectos.aplicar(goblin, 'poisoned');
		EventManager.actualizarCercania();
		const tile = Mapa.obtenerTile(goblin.posicion);
		const muertes: unknown[] = [];
		Eventos.suscribir('muerte', (datos) => muertes.push(datos));
		turnosDelJugador(10);

		llevarJugador(jugador, en(1, 0));

		expect(EventManager.obtenerActores()).not.toContain(goblin);
		expect(tile.actor).toBeNull();
		expect(muertes).toEqual([expect.objectContaining({ objetivo: goblin, causa: 'poisoned' })]);
	});

	test('despierta en el mismo turno en que se durmió | la vida no cambia', () => {
		const { goblin } = crearGoblin(en(3, 0));
		goblin.statsComp.salud.actual = 2;
		EventManager.actualizarCercania();

		EventManager.actualizarCercania();
		Mapa.obtenerTile(jugador.posicion).actor = null;
		colocar(jugador, en(1, 0));
		EventManager.actualizarCercania();

		expect(EventManager.estaDormido(goblin)).toBe(false);
		expect(goblin.statsComp.salud.actual).toBe(2);
	});

	test('ponerse al día | no consume números aleatorios', () => {
		const { goblin } = crearGoblin(en(3, 0));
		goblin.statsComp.salud.actual = 2;
		Efectos.aplicar(goblin, 'poisoned');
		EventManager.actualizarCercania();
		turnosDelJugador(10);
		EventManager.avanzar();
		Mapa.obtenerTile(jugador.posicion).actor = null;
		colocar(jugador, en(1, 0));
		const espia = jest.spyOn(RNG, 'getRandom');

		EventManager.actualizarCercania();

		expect(EventManager.estaDormido(goblin)).toBe(false);
		expect(espia).not.toHaveBeenCalled();
		espia.mockRestore();
	});

});

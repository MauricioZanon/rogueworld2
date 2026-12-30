import AIState from '../../../src/entidades/AI-states/AIState';
import { Actividades } from '../../../src/entidades/actividades/Actividades';
import { ACELERACION_AL_DORMIR } from '../../../src/entidades/actividades/dormir';
import Actor from '../../../src/entidades/Actor';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Fuego } from '../../../src/entidades/fuego/Fuego';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import { Necesidades } from '../../../src/entidades/necesidades/Necesidades';
import { Skills } from '../../../src/entidades/skills/Skills';
import { Stats } from '../../../src/entidades/stats/stats';
import { RADIO_DE_TRANQUILIDAD } from '../../../src/entidades/vigilancia';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal, distanciaEntre } from '../../../src/mapa/Posicion';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import RNG from '../../../src/utils/RNG/RNG';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { IdEntidad } from '../../../src/types/types';
import { conociendoTodasLasRecetas } from '../../recetasDePrueba';

/** Spec `specs/archivo/52-partidas-largas.md`, punto 4: los pasos grandes. Bajo tierra (`cz = 1`): sin el tiempo que hace. */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;

/** Un tile de la fila `ty` del nivel 1, a `x` tiles del borde oeste del chunk 0,0 (pasado el 24, en los chunks del este). */
function en(x: number, ty = 12, cx = 0, cy = 0): PosicionLocal {
	return { cx: cx + Math.floor(x / 25), cy, cz: 1, tx: x % 25, ty };
}

/** Un solo paso de una actividad por llamada a `avanzar`, también al dormir (que da `ACELERACION_AL_DORMIR` veces más). */
const UN_PASO_DURMIENDO = 1 / ACELERACION_AL_DORMIR;

function colocar(entidad: Entidad, posicion: PosicionLocal): void {
	const tile = Mapa.obtenerTile(posicion);
	tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
	tile.feature = null;
	tile.actor = null;
	tile.actor = entidad;
}

/** Un piso de tierra en la fila 12 de esos tiles (globales en x, en el chunk 0,0 o los del este). */
function pasillo(desde: number, hasta: number): void {
	for (let x = desde; x <= hasta; x++) {
		Mapa.obtenerTile(en(x)).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
	}
}

/** Un actor que hace `alActuar` en cada turno y los cuenta. */
function conIA(entidad: Actor, alActuar: (actor: Entidad) => void = () => undefined): () => number {
	let turnos = 0;
	const estado: AIState = { actuar: (actor) => {
		turnos++;
		alActuar(actor);
		return true;
	} };
	entidad.aiComp.estados.idle = estado;
	entidad.aiComp.estadoActual = 'idle';
	return () => turnos;
}

/** Avanza hasta que el jugador no tenga una actividad en curso (o `maximo` llamadas), con esos pasos por llamada. */
function hastaTerminar(jugador: Entidad, pasosDeActividad = EventManager.PASOS_DE_ACTIVIDAD_POR_DEFECTO, maximo = 100_000): number {
	let llamadas = 0;
	while (Actividades.enCurso(jugador) && llamadas < maximo) {
		EventManager.avanzar({ pasosDeActividad });
		llamadas++;
	}
	return llamadas;
}

let jugador: Actor;

function partidaNueva(): void {
	RNG.setSemilla('pasos grandes');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	// Que no muera ni se canse de otra cosa en las horas del test.
	Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'CON', tipo: 'suma', valor: 100 });
	colocar(jugador, en(12));
	EventManager.actualizarCercania();
}

beforeEach(partidaNueva);

afterAll(() => {
	Tiempo.reiniciar();
	EventManager.reiniciar();
});

/** El jugador se duerme con cansancio para dormir 8 horas (se recupera de a 3 minutos por minuto dormido). */
function dormir(): void {
	// Sin hambre ni sed: si no, cruzarían un umbral antes de despertarse.
	Necesidades.fijar(jugador, 'hunger', 0);
	Necesidades.fijar(jugador, 'thirst', 0);
	Necesidades.fijar(jugador, 'fatigue', 24 * 60);
	expect(Actividades.empezar(jugador, 'dormir')).toBe(true);
}

describe('cuándo hay pasos grandes (PLT-1)', () => {

	test('durmiendo sin nadie cerca | sí', () => {
		dormir();

		expect(EventManager.puedeDarPasoGrande(jugador)).toBe(true);
	});

	test('sin actividad, o en una que no es larga | no', () => {
		expect(EventManager.puedeDarPasoGrande(jugador)).toBe(false);
		const pan = agregarAlInventario(jugador, EntidadFactory.crearItem('bread'));
		Necesidades.fijar(jugador, 'hunger', 600);
		Actividades.empezar(jugador, 'comer', { item: pan.idInstancia });

		expect(Actividades.enCurso(jugador)).toBe(true);
		expect(EventManager.puedeDarPasoGrande(jugador)).toBe(false);
	});

	test(`un goblin activo a ${ RADIO_DE_TRANQUILIDAD } tiles | no; a uno más, que no lo ve, sí`, () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		conIA(goblin);
		colocar(goblin, en(12 + RADIO_DE_TRANQUILIDAD + 1));
		EventManager.actualizarCercania();
		dormir();
		expect(EventManager.puedeDarPasoGrande(jugador)).toBe(true);

		Mapa.obtenerTile(goblin.posicion).actor = null;
		colocar(goblin, en(12 + RADIO_DE_TRANQUILIDAD));

		expect(EventManager.puedeDarPasoGrande(jugador)).toBe(false);
	});

	test('un animal neutral al lado | no impide los pasos grandes', () => {
		const conejo = EntidadFactory.crearEntidad('rabbit');
		conIA(conejo);
		colocar(conejo, en(14));
		EventManager.actualizarCercania();
		dormir();

		expect(EventManager.puedeDarPasoGrande(jugador)).toBe(true);
	});

	test('un fuego que arde en la zona activa | no (PLT-4)', () => {
		const tile = Mapa.obtenerTile(en(3, 3));
		tile.terreno = EntidadFactory.obtenerDefinicion('grass_floor');
		Fuego.prender(tile);
		dormir();

		expect(EventManager.puedeDarPasoGrande(jugador)).toBe(false);
	});

	test('apagados (usarPasosGrandes) | no', () => {
		EventManager.usarPasosGrandes(false);
		dormir();

		expect(EventManager.puedeDarPasoGrande(jugador)).toBe(false);
	});

	test('recolectar | larga solo si dura más de 10 minutos', () => {
		jugador.actividad = { id: 'recolectar', transcurrido: 0, duracion: 10 * MINUTO };
		expect(Actividades.esLarga(jugador)).toBe(false);

		jugador.actividad.duracion = 11 * MINUTO;
		expect(Actividades.esLarga(jugador)).toBe(true);
	});

});

describe('un paso grande (PLT-2)', () => {

	test('durmiendo | el reloj avanza un minuto por paso, sin consumir números del RNG', () => {
		dormir();
		EventManager.avanzar({ pasosDeActividad: UN_PASO_DURMIENDO });
		const antes = Tiempo.obtenerTranscurrido();
		const rng = RNG.obtenerEstado();

		EventManager.avanzar({ pasosDeActividad: UN_PASO_DURMIENDO });

		expect(Tiempo.obtenerTranscurrido() - antes).toBe(EventManager.PASO_GRANDE);
		expect(RNG.obtenerEstado()).toEqual(rng);
	});

	test('una actividad con duración | el último paso es lo que le falta, y termina justo', () => {
		const inicio = Tiempo.obtenerTranscurrido();
		expect(Actividades.empezar(jugador, 'descansar', { duracion: (2 * MINUTO) + 30_000 })).toBe(true);

		hastaTerminar(jugador, 1);

		// El primer paso solo mira; los demás, de a un minuto, y el último, de 30 segundos.
		expect(jugador.actividad).toBeUndefined();
		const pasado = Tiempo.obtenerTranscurrido() - inicio;
		expect(pasado).toBeGreaterThanOrEqual((2 * MINUTO) + 30_000);
		expect(pasado).toBeLessThan((3 * MINUTO) + 30_000);
	});

	test('un conejo que deambula | da TURNOS_DE_UN_ANIMAL_TRANQUILO turnos por paso, y se pone al día', () => {
		const conejo = EntidadFactory.crearEntidad('rabbit');
		const turnos = conIA(conejo);
		colocar(conejo, en(14));
		EventManager.actualizarCercania();
		dormir();
		EventManager.avanzar({ pasosDeActividad: UN_PASO_DURMIENDO });
		const antes = turnos();
		Necesidades.fijar(conejo, 'hunger', 0);

		for (let i = 0; i < 5; i++) EventManager.avanzar({ pasosDeActividad: UN_PASO_DURMIENDO });

		expect(turnos() - antes).toBeLessThanOrEqual(5 * EventManager.TURNOS_DE_UN_ANIMAL_TRANQUILO);
		expect(turnos() - antes).toBeGreaterThanOrEqual(4 * EventManager.TURNOS_DE_UN_ANIMAL_TRANQUILO);
		expect(conejo.aiComp.proximoTurno).toBeGreaterThanOrEqual(EventManager.obtenerTurnoActual());
		// Tuvo hambre por los 5 minutos, no por los 50 segundos que actuó.
		if (conejo.carencias?.hunger !== undefined) expect(Necesidades.carencia(conejo, 'hunger')).toBeGreaterThan(4);
	});

	test('dormir 8 horas sin nadie cerca | menos de 1 s de cálculo y las necesidades como turno a turno (1 %)', () => {
		const inicio = Tiempo.obtenerTranscurrido();
		dormir();
		const desde = performance.now();
		hastaTerminar(jugador);
		const ms = performance.now() - desde;
		// Se despertó descansado: no lo interrumpió nada.
		expect(jugador.actividad).toBeUndefined();
		const conPasosGrandes = { ...jugador.carencias };
		const duracionGrande = Tiempo.obtenerTranscurrido() - inicio;
		const saludGrande = jugador.statsComp.salud.actual;

		partidaNueva();
		EventManager.usarPasosGrandes(false);
		dormir();
		hastaTerminar(jugador, 1000);
		const duracionDeAUno = Tiempo.obtenerTranscurrido() - inicio;

		expect(ms).toBeLessThan(1000);
		expect(duracionGrande).toBeGreaterThanOrEqual(8 * HORA);
		expect(Math.abs(duracionGrande - duracionDeAUno)).toBeLessThan(duracionDeAUno * 0.01);
		for (const id of Object.keys(conPasosGrandes)) {
			const deAUno = jugador.carencias[id];
			expect(Math.abs(conPasosGrandes[id] - deAUno)).toBeLessThanOrEqual(Math.max(1, deAUno * 0.01));
		}
		expect(saludGrande).toBeCloseTo(jugador.statsComp.salud.actual, 2);
	});

	test('craftear la armadura de cuero sin nadie cerca | termina en pocos frames', () => {
		conociendoTodasLasRecetas(jugador);
		Skills.fijarNivel(jugador, 'tailoring', 1);
		agregarAlInventario(jugador, EntidadFactory.crearItem('hide' as IdEntidad, 3));
		agregarAlInventario(jugador, EntidadFactory.crearItem('plant_fiber' as IdEntidad, 4));
		agregarAlInventario(jugador, EntidadFactory.crearItem('bone_needle' as IdEntidad));
		expect(Actividades.motivoParaEmpezar(jugador, 'craftear', { receta: 'leather_armor' })).toBeUndefined();
		Actividades.empezar(jugador, 'craftear', { receta: 'leather_armor' });

		const frames = hastaTerminar(jugador);

		expect(frames).toBeLessThanOrEqual(5);
		expect(jugador.inventarioComp.items.some((item) => item.id === 'leather_armor')).toBe(true);
	});

});

describe('el paso grande se corta (PLT-3)', () => {

	test('la sed cruza un umbral descansando | se interrumpe con su motivo, en el mismo minuto que turno a turno', () => {
		const descansarConSed = (): { motivo: string, cuando: number } => {
			const umbral = Necesidades.obtener('thirst');
			const primero = [...umbral.umbrales].sort((a, b) => a.desde - b.desde).find(({ desde }) => desde > 0);
			Necesidades.fijar(jugador, 'thirst', primero.desde - 30);
			Actividades.empezar(jugador, 'descansar', { duracion: 2 * HORA });
			hastaTerminar(jugador);
			return { motivo: jugador.actividad?.pausa, cuando: Tiempo.obtenerTranscurrido() };
		};
		const grande = descansarConSed();
		partidaNueva();
		EventManager.usarPasosGrandes(false);

		const deAUno = descansarConSed();

		expect(grande.motivo).toMatch(/^you are /);
		expect(grande.motivo).toBe(deAUno.motivo);
		expect(Math.abs(grande.cuando - deAUno.cuando)).toBeLessThanOrEqual(2 * MINUTO);
	});

	test('un goblin se acerca durante la noche | los pasos grandes paran a 15 tiles, y lo despierta como hoy', () => {
		pasillo(0, 74);
		Necesidades.fijar(jugador, 'fatigue', 24 * 60);
		const goblin = EntidadFactory.crearEntidad('goblin');
		// Camina hacia el jugador un tile por turno, sin atacar.
		conIA(goblin, (actor) => {
			if (distanciaEntre(actor.posicion, jugador.posicion) <= 1) return;
			const { tx, cx } = actor.posicion;
			const destino = Mapa.obtenerTile({ ...actor.posicion, tx: tx === 0 ? 24 : tx - 1, cx: tx === 0 ? cx - 1 : cx });
			if (!destino.estaLibre()) return;
			Mapa.obtenerTile(actor.posicion).actor = null;
			destino.actor = actor;
		});
		colocar(goblin, en(62));
		EventManager.actualizarCercania();
		expect(Actividades.empezar(jugador, 'dormir')).toBe(true);

		const pasos: { distancia: number, pasado: number }[] = [];
		for (let i = 0; i < 20_000 && Actividades.enCurso(jugador); i++) {
			const distancia = distanciaEntre(goblin.posicion, jugador.posicion);
			const antes = Tiempo.obtenerTranscurrido();
			EventManager.avanzar({ pasosDeActividad: UN_PASO_DURMIENDO });
			pasos.push({ distancia, pasado: Tiempo.obtenerTranscurrido() - antes });
		}

		expect(pasos.some(({ distancia, pasado }) => distancia > RADIO_DE_TRANQUILIDAD && pasado === EventManager.PASO_GRANDE)).toBe(true);
		expect(pasos.filter(({ distancia }) => distancia <= RADIO_DE_TRANQUILIDAD).every(({ pasado }) => pasado < 5000)).toBe(true);
		expect(jugador.actividad?.pausa).toBe('something woke you up');
	});

});

import Acciones from '../../../src/entidades/acciones/Acciones';
import Actor from '../../../src/entidades/Actor';
import Definiciones from '../../../src/entidades/Definiciones';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { obtenerLocal } from '../../../src/mapa/Posicion';
import Tile from '../../../src/mapa/Tile';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';

const SEGUNDO = 1000;

/** En `z = 1` todo es pared salvo lo que se excava. */
function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

let jugador: Actor;
let aplicados: EventosDeJuego['efectoAplicado'][];
let terminados: EventosDeJuego['efectoTerminado'][];
let muertes: EventosDeJuego['muerte'][];

beforeEach(() => {
	RNG.setSemilla('efectos');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	aplicados = [];
	terminados = [];
	muertes = [];
	Eventos.suscribir('efectoAplicado', (datos) => aplicados.push(datos));
	Eventos.suscribir('efectoTerminado', (datos) => terminados.push(datos));
	Eventos.suscribir('muerte', (datos) => muertes.push(datos));
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 4; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('jugador');
	tile(1, 1).actor = jugador;
});

afterEach(() => {
	// Algunos tests cargan efectos de prueba.
	Definiciones.recargar();
});

const duracionDe = (id: string): number => Efectos.obtener(id).duracion * SEGUNDO;
const ids = (entidad: Entidad): string[] => Efectos.activos(entidad).map((efecto) => efecto.id);

describe('aplicar y quitar (EFA-1 a EFA-3)', () => {

	test('fuerza de gigante | está activo, sube STR y la explicación lo nombra', () => {
		const base = Stats.valor(jugador, 'STR');
		const { valor } = Efectos.obtener('fuerza_de_gigante').modificadores[0];

		Efectos.aplicar(jugador, 'fuerza_de_gigante');

		expect(ids(jugador)).toEqual(['fuerza_de_gigante']);
		expect(Stats.valor(jugador, 'STR')).toBe(base + valor);
		expect(Stats.explicar(jugador, 'STR').partes[1]).toMatchObject({ nombre: 'fuerza de gigante', fuente: 'efecto:fuerza_de_gigante' });
		expect(aplicados).toEqual([{ actor: jugador, efecto: Efectos.obtener('fuerza_de_gigante') }]);
	});

	test('aplicarlo otra vez | no duplica el modificador ni el efecto', () => {
		const base = Stats.valor(jugador, 'STR');
		Efectos.aplicar(jugador, 'fuerza_de_gigante');
		const conUno = Stats.valor(jugador, 'STR');

		Efectos.aplicar(jugador, 'fuerza_de_gigante');

		expect(Stats.valor(jugador, 'STR')).toBe(conUno);
		expect(conUno).toBeGreaterThan(base);
		expect(ids(jugador)).toEqual(['fuerza_de_gigante']);
	});

	test('aplicarlo con 10 segundos restantes | renueva la duración completa', () => {
		Efectos.aplicar(jugador, 'fuerza_de_gigante');
		Efectos.avanzar(jugador, duracionDe('fuerza_de_gigante') - (10 * SEGUNDO));

		Efectos.aplicar(jugador, 'fuerza_de_gigante');

		expect(Efectos.activos(jugador)[0].restante).toBe(duracionDe('fuerza_de_gigante'));
	});

	test('con más tiempo restante que la duración | se queda con el mayor', () => {
		Efectos.aplicar(jugador, 'fuerza_de_gigante');
		jugador.efectos[0].restante = 10 * duracionDe('fuerza_de_gigante');

		Efectos.aplicar(jugador, 'fuerza_de_gigante');

		expect(Efectos.activos(jugador)[0].restante).toBe(10 * duracionDe('fuerza_de_gigante'));
	});

	test('quitar | quita el efecto y sus modificadores, y emite efectoTerminado', () => {
		const base = Stats.valor(jugador, 'STR');
		Efectos.aplicar(jugador, 'fuerza_de_gigante');

		expect(Efectos.quitar(jugador, 'fuerza_de_gigante')).toBe(true);

		expect(ids(jugador)).toEqual([]);
		expect(Stats.valor(jugador, 'STR')).toBe(base);
		expect(jugador.modificadores).toEqual([]);
		expect(terminados).toEqual([{ actor: jugador, efecto: Efectos.obtener('fuerza_de_gigante') }]);
	});

	test('quitar un efecto que no tiene | devuelve false y no emite nada', () => {
		expect(Efectos.quitar(jugador, 'veneno')).toBe(false);
		expect(terminados).toEqual([]);
	});

	test('aplicar un efecto que no existe | lanza "Efecto desconocido"', () => {
		expect(() => Efectos.aplicar(jugador, 'no_existe')).toThrow('Efecto desconocido: no_existe');
	});

	test('a otro actor de la misma definición | no le cambia nada', () => {
		const otro = EntidadFactory.crearEntidad('jugador');

		Efectos.aplicar(jugador, 'fuerza_de_gigante');

		expect(ids(otro)).toEqual([]);
		expect(Stats.valor(otro, 'STR')).toBe(Stats.explicar(otro, 'STR').base);
	});

});

describe('avanzar (EFA-4, EFA-6)', () => {

	test('la duración completa de fuerza de gigante | termina, STR vuelve a la base y se emite efectoTerminado', () => {
		const base = Stats.valor(jugador, 'STR');
		Efectos.aplicar(jugador, 'fuerza_de_gigante');

		Efectos.avanzar(jugador, duracionDe('fuerza_de_gigante'));

		expect(ids(jugador)).toEqual([]);
		expect(Stats.valor(jugador, 'STR')).toBe(base);
		expect(terminados.map(({ efecto }) => efecto.id)).toEqual(['fuerza_de_gigante']);
	});

	test('un poco menos que la duración | sigue activo', () => {
		Efectos.aplicar(jugador, 'fuerza_de_gigante');

		Efectos.avanzar(jugador, duracionDe('fuerza_de_gigante') - 1);

		expect(ids(jugador)).toEqual(['fuerza_de_gigante']);
	});

	test('veneno (1 cada 2 segundos), 5 segundos | quita 2 de vida', () => {
		const { cada, daño } = Efectos.obtener('veneno').periodico as { cada: number, daño: number };
		Efectos.aplicar(jugador, 'veneno');
		const antes = jugador.statsComp.salud.actual;

		Efectos.avanzar(jugador, (2.5 * cada) * SEGUNDO);

		expect(antes - jugador.statsComp.salud.actual).toBe(2 * daño);
	});

	test('veneno, la mitad del intervalo dos veces | los restos se acumulan', () => {
		const { cada, daño } = Efectos.obtener('veneno').periodico as { cada: number, daño: number };
		Efectos.aplicar(jugador, 'veneno');
		const antes = jugador.statsComp.salud.actual;

		Efectos.avanzar(jugador, (cada / 2) * SEGUNDO);
		expect(jugador.statsComp.salud.actual).toBe(antes);
		Efectos.avanzar(jugador, (cada / 2) * SEGUNDO);

		expect(antes - jugador.statsComp.salud.actual).toBe(daño);
	});

	test('mucho más que la duración del veneno | solo hace el daño de su duración', () => {
		const { duracion, periodico } = Efectos.obtener('veneno');
		const { cada, daño } = periodico as { cada: number, daño: number };
		Efectos.aplicar(jugador, 'veneno');
		const antes = jugador.statsComp.salud.actual;

		Efectos.avanzar(jugador, 100 * duracion * SEGUNDO);

		expect(antes - jugador.statsComp.salud.actual).toBe(Math.floor(duracion / cada) * daño);
		expect(ids(jugador)).toEqual([]);
	});

	test('regeneración | cura, sin pasar de la salud máxima', () => {
		const maxima = Stats.valor(jugador, 'saludMaxima');
		jugador.statsComp.salud.actual = maxima - 1;
		Efectos.aplicar(jugador, 'regeneracion');

		Efectos.avanzar(jugador, duracionDe('regeneracion'));

		expect(jugador.statsComp.salud.actual).toBe(maxima);
	});

	test('regeneración, un intervalo | cura su cantidad', () => {
		const { cada, curacion } = Efectos.obtener('regeneracion').periodico as { cada: number, curacion: number };
		jugador.statsComp.salud.actual = 10;
		Efectos.aplicar(jugador, 'regeneracion');

		Efectos.avanzar(jugador, cada * SEGUNDO);

		expect(jugador.statsComp.salud.actual).toBe(10 + curacion);
	});

	test('un goblin con poca vida envenenado | muere: sale del mapa y de la cola, y se emite muerte con causa', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(4, 2).actor = goblin;
		goblin.statsComp.salud.actual = 1;
		Efectos.aplicar(goblin, 'veneno');

		Efectos.avanzar(goblin, duracionDe('veneno'));

		expect(tile(4, 2).actor).toBeNull();
		expect(EventManager.obtenerCola()).not.toContain(goblin);
		expect(muertes).toEqual([{ objetivo: goblin, tile: tile(4, 2), causa: 'envenenado' }]);
	});

	test('un actor sin salud | recibe los modificadores pero no el daño', () => {
		const sinSalud = new Entidad('sin_salud');
		sinSalud.statsComp = { base: { STR: 5 } } as Entidad['statsComp'];

		Efectos.aplicar(sinSalud, 'veneno');
		Efectos.aplicar(sinSalud, 'fuerza_de_gigante');
		Efectos.avanzar(sinSalud, 3 * SEGUNDO);

		expect(Stats.valor(sinSalud, 'STR')).toBeGreaterThan(5);
		expect(ids(sinSalud)).toEqual(['veneno', 'fuerza_de_gigante']);
	});

	test('un efecto permanente | no vence nunca', () => {
		Efectos.cargar([{ id: 'maldito', nombre: 'maldito', descripcion: 'Una maldición.', modificadores: [{ stat: 'CON', tipo: 'suma', valor: -1 }] }]);

		Efectos.aplicar(jugador, 'maldito');
		Efectos.avanzar(jugador, 1_000_000 * SEGUNDO);

		expect(ids(jugador)).toEqual(['maldito']);
		expect(Efectos.activos(jugador)[0].restante).toBeUndefined();
	});

});

describe('en la cola de turnos (EFA-5, EFA-7)', () => {

	beforeEach(() => {
		EventManager.agregar(jugador);
	});

	test('el jugador envenenado espera | pierde vida según el tiempo que pasó', () => {
		const { cada, daño } = Efectos.obtener('veneno').periodico as { cada: number, daño: number };
		Efectos.aplicar(jugador, 'veneno');
		const antes = jugador.statsComp.salud.actual;
		const desde = jugador.aiComp.proximoTurno;

		for (let i = 0; i < 6; i++) {
			EventManager.accionDelJugador(Acciones.esperar);
		}

		const transcurrido = jugador.aiComp.proximoTurno - desde;
		const esperado = Math.floor(transcurrido / (cada * SEGUNDO)) * daño;
		// La regeneración natural del jugador recupera un poco mientras tanto.
		const regeneradoComoMucho = jugador.statsComp.salud.regeneracion * transcurrido / 60_000;
		const perdido = antes - jugador.statsComp.salud.actual;
		expect(esperado).toBeGreaterThan(0);
		expect(perdido).toBeLessThanOrEqual(esperado);
		expect(perdido).toBeGreaterThanOrEqual(esperado - regeneradoComoMucho);
	});

	test('un goblin que muere por el veneno | no vuelve a actuar', () => {
		const goblin = EntidadFactory.crearEntidad('goblin');
		tile(7, 3).actor = goblin;
		goblin.statsComp.salud.actual = 1;
		Efectos.aplicar(goblin, 'veneno');

		for (let i = 0; i < 10; i++) {
			EventManager.accionDelJugador(Acciones.esperar);
			EventManager.avanzar();
		}

		expect(EventManager.obtenerCola()).toEqual([jugador]);
		expect(goblin.aiComp.estaActivo).toBe(false);
		expect(muertes.map(({ objetivo }) => objetivo)).toEqual([goblin]);
	});

	test('el jugador que muere envenenado | termina la partida', () => {
		jugador.statsComp.salud.actual = 1;
		Efectos.aplicar(jugador, 'veneno');

		for (let i = 0; i < 10; i++) {
			EventManager.accionDelJugador(Acciones.esperar);
		}

		expect(EventManager.partidaTerminada()).toBe(true);
		expect(EventManager.obtenerCola()).not.toContain(jugador);
	});

	test('el jugador siguiendo un camino envenenado | lo interrumpe al recibir el daño', () => {
		const interrupciones: EventosDeJuego['caminoInterrumpido'][] = [];
		Eventos.suscribir('caminoInterrumpido', (datos) => interrupciones.push(datos));
		calcularFOV(jugador);
		jugador.movimientoComp.path = [2, 3, 4, 5, 6, 7, 8].map((x) => tile(x, 1));
		Efectos.aplicar(jugador, 'veneno');

		for (let i = 0; i < 7; i++) {
			EventManager.avanzar();
		}

		expect(interrupciones).toEqual([{ actor: jugador }]);
		expect(jugador.movimientoComp.path).toEqual([]);
		expect(jugador.posicion.tx).toBeLessThan(8);
	});

});

describe('guardar y cargar (EFA-8)', () => {

	test('serializar y deserializar | conserva los efectos y los modificadores, sin duplicarlos', () => {
		Efectos.aplicar(jugador, 'fuerza_de_gigante');
		Efectos.aplicar(jugador, 'veneno');
		Efectos.avanzar(jugador, 3 * SEGUNDO);

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(jugador))));

		expect(copia.efectos).toEqual(jugador.efectos);
		expect(copia.modificadores).toEqual(jugador.modificadores);
		expect(Stats.valor(copia, 'STR')).toBe(Stats.valor(jugador, 'STR'));
	});

	test('un actor sin efectos | no guarda el campo', () => {
		expect(serializar(jugador)).not.toHaveProperty('efectos');
	});

	test('un efecto que ya no existe | el error nombra el efecto', () => {
		const datos = serializar(jugador);
		datos.efectos = [{ id: 'no_existe', desdeElPulso: 0 }];

		expect(() => deserializar(datos)).toThrow(/no_existe/);
	});

});

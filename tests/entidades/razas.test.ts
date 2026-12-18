import { yaLoDescubrio } from '../sigiloDePrueba';
import { motivoParaNoAtacar } from '../../src/entidades/acciones/motivoParaNoAtacar';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { enemigoALaVista } from '../../src/entidades/AI-states/percepcion';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Facciones, sonEnemigos } from '../../src/entidades/Facciones';
import { Necesidades } from '../../src/entidades/necesidades/Necesidades';
import { modificadoresDeRaza, razaDe } from '../../src/entidades/razas/razas';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { Skills } from '../../src/entidades/skills/Skills';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { describirStat, marcaDeCambio } from '../../src/vistas/gamescreen/utils/describirStat';
import { necesidadesParaElSidebar } from '../../src/vistas/gamescreen/utils/describirNecesidades';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from './AI-states/mapaDePrueba';

conTodoIluminado();

/** La raza de un actor, sus necesidades y cómo lo tratan las facciones (spec `specs/archivo/26-razas.md`, puntos 2 y 3). */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;

function jugadorDe(raza?: string): Actor {
	return EntidadFactory.crearEntidad('player', raza ? { raza } : {});
}

beforeEach(() => {
	RNG.setSemilla('razas');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
});

describe('dar la raza al crear (RAZ-1)', () => {

	test('con la opción | el actor tiene esa raza', () => {
		const enano = jugadorDe('dwarf');

		expect(enano.raza).toBe('dwarf');
		expect(razaDe(enano).nombre).toBe('dwarf');
	});

	test('sin la opción | no tiene raza', () => {
		const jugador = jugadorDe();

		expect(jugador.raza).toBeUndefined();
		expect(razaDe(jugador)).toBeUndefined();
		expect(modificadoresDeRaza(jugador)).toEqual([]);
	});

	test('una raza que no existe | crearEntidad lanza un error que la nombra', () => {
		expect(() => jugadorDe('dragon')).toThrow('Raza desconocida: dragon');
	});

});

describe('los stats de la raza (RAZ-2)', () => {

	test('un enano | CON 12, explicado con la raza y sin marca de cambio', () => {
		const enano = jugadorDe('dwarf');

		expect(Stats.valor(enano, 'CON')).toBe(12);
		expect(describirStat(enano, 'CON')).toBe('Constitution 12: base 10, +2 (dwarf)');
		expect(marcaDeCambio(Stats.explicar(enano, 'CON'))).toBe('');
	});

	test('un enano | ve 5 tiles en la oscuridad y 14 a la luz', () => {
		const enano = jugadorDe('dwarf');

		expect(Stats.valor(enano, 'visionEnLaOscuridad')).toBe(5);
		expect(Stats.valor(enano, 'rangoVision')).toBe(14);
	});

	test('un enano con un efecto que le sube la CON | la marca de cambio es por el efecto', () => {
		const enano = jugadorDe('dwarf');

		Stats.agregarModificador(enano, { fuente: 'efecto:prueba', nombre: 'test', stat: 'CON', tipo: 'suma', valor: 1 });

		expect(Stats.valor(enano, 'CON')).toBe(13);
		expect(marcaDeCambio(Stats.explicar(enano, 'CON'))).toBe('▲');
	});

	test('sin raza | los valores de la definición', () => {
		const jugador = jugadorDe();

		expect(Stats.valor(jugador, 'CON')).toBe(10);
		expect(Stats.valor(jugador, 'rangoVision')).toBe(19);
		expect(Stats.valor(jugador, 'visionEnLaOscuridad')).toBe(1);
	});

	test('un humano | aprende más rápido', () => {
		expect(Stats.valor(jugadorDe('human'), 'aprendizaje')).toBe(120);
	});

});

describe('la vida y las skills iniciales (RAZ-3)', () => {

	test('un enano | empieza con 60 de vida, la máxima', () => {
		const enano = jugadorDe('dwarf');

		expect(Stats.valor(enano, 'saludMaxima')).toBe(60);
		expect(enano.statsComp.salud.actual).toBe(60);
	});

	test('un elfo | empieza con 40 de vida', () => {
		expect(jugadorDe('elf').statsComp.salud.actual).toBe(40);
	});

	test('un enano | empieza con herrería 1, y la práctica la sigue subiendo', () => {
		const enano = jugadorDe('dwarf');
		expect(Skills.nivel(enano, 'smithing')).toBe(1);
		const antes = Skills.experiencia(enano, 'smithing');

		Skills.practicar(enano, 'smithing', 5);

		expect(Skills.experiencia(enano, 'smithing')).toBeGreaterThan(antes);
	});

});

describe('guardar y cargar la raza (RAZ-4)', () => {

	test('un enano | conserva la raza y sus stats', () => {
		const enano = jugadorDe('dwarf');

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(enano))));

		expect(copia.raza).toBe('dwarf');
		expect(Stats.valor(copia, 'CON')).toBe(12);
		expect(Skills.nivel(copia, 'smithing')).toBe(1);
	});

	test('sin raza | no guarda el campo y queda sin raza', () => {
		const datos = serializar(jugadorDe());

		expect(datos).not.toHaveProperty('raza');
		expect(deserializar(datos).raza).toBeUndefined();
	});

	test('una raza que ya no existe | error que nombra al actor y la raza', () => {
		const datos = { ...serializar(jugadorDe('dwarf')), raza: 'dragon' };

		expect(() => deserializar(datos)).toThrow(/actor \d+.*dragon/);
	});

});

describe('las necesidades de la raza (RAN-1)', () => {

	test('un semielfo | no tiene cansancio, sí hambre y sed', () => {
		const semielfo = jugadorDe('half_elf');

		expect(Necesidades.de(semielfo).map(({ id }) => id)).toEqual(['hunger', 'thirst', 'cold', 'heat']);
		expect(semielfo.carencias).toEqual({ hunger: 180, thirst: 120, cold: 0, heat: 0 });
		expect(Necesidades.ritmo(semielfo, 'fatigue')).toBe(0);
	});

	test('un semielfo | no se cansa, no puede dormir y el sidebar no muestra el cansancio', () => {
		const semielfo = jugadorDe('half_elf');

		Necesidades.avanzar(semielfo, 4 * HORA);

		expect(Necesidades.carencia(semielfo, 'fatigue')).toBeUndefined();
		expect(Actividades.motivoParaEmpezar(semielfo, 'dormir')).toBe('You don\'t need to sleep.');
		// El frío y el calor se muestran aparte (CLII-1 de `specs/archivo/31-clima-y-temperatura.md`).
		expect(necesidadesParaElSidebar(semielfo).map(({ id }) => id)).toEqual(['hunger', 'thirst']);
	});

	test('un elfo | tiene hambre al 75 % del ritmo de un humano', () => {
		const humano = jugadorDe('human');
		const elfo = jugadorDe('elf');

		Necesidades.avanzar(humano, 4 * HORA);
		Necesidades.avanzar(elfo, 4 * HORA);

		expect(Necesidades.ritmo(elfo, 'hunger')).toBe(0.75);
		expect(humano.carencias.hunger - 180).toBeCloseTo(240);
		expect(elfo.carencias.hunger - 180).toBeCloseTo(180);
		// La sed no cambia.
		expect(elfo.carencias.thirst).toBeCloseTo(humano.carencias.thirst);
	});

	test('un elfo | tarda más en morir de hambre, y el sidebar lo cuenta con su ritmo', () => {
		const elfo = jugadorDe('elf');

		expect(Necesidades.minutosParaMorir(elfo, 'hunger')).toBeCloseTo((4320 - 180) / 0.75);
		// Del primer umbral (360) le faltan 180 minutos de carencia: 4 horas a su ritmo.
		expect(necesidadesParaElSidebar(elfo)[0].titulo).toContain('in about 4 h');
	});

});

describe('las facciones y la raza (RAF-1)', () => {

	beforeEach(() => {
		excavarArea(0, 0, 20, 10);
	});

	function elfoEn(x: number, y: number): Actor {
		const elfo = jugadorDe('elf');
		tile(x, y).actor = elfo;
		return elfo;
	}

	test('un lobo y un elfo | neutrales: no son enemigos y el lobo no lo ve como enemigo', () => {
		const elfo = elfoEn(5, 5);
		const lobo = actorEn('wolf', 8, 5);

		expect(Facciones.entre(lobo, elfo)).toBe('neutral');
		expect(sonEnemigos(lobo, elfo)).toBe(false);
		expect(enemigoALaVista(lobo)).toBeNull();
	});

	test('un lobo y un humano | siguen siendo enemigos', () => {
		const humano = jugadorDe('human');
		tile(5, 5).actor = humano;
		const lobo = yaLoDescubrio(actorEn('wolf', 8, 5));

		expect(Facciones.entre(lobo, humano)).toBe('hostil');
		expect(enemigoALaVista(lobo)).toBe(humano);
	});

	test('un elfo que provoca a un lobo | pasan a ser enemigos', () => {
		const elfo = elfoEn(5, 5);
		const lobo = actorEn('wolf', 6, 5);
		expect(motivoParaNoAtacar(elfo, lobo)).toBeUndefined();

		lobo.aiComp.agresores = [elfo.idInstancia];

		expect(sonEnemigos(lobo, elfo)).toBe(true);
	});

	test('un goblin y un elfo | siguen siendo enemigos', () => {
		const elfo = elfoEn(5, 5);
		const goblin = actorEn('goblin', 8, 5);

		expect(Facciones.entre(goblin, elfo)).toBe('hostil');
		expect(sonEnemigos(elfo, goblin)).toBe(true);
	});

	test('dos de la misma facción | aliados, tengan la raza que tengan', () => {
		expect(Facciones.entre(jugadorDe('elf'), jugadorDe('dwarf'))).toBe('aliado');
	});

});

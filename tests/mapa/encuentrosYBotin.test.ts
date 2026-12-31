import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { DatosEncuentro } from '../../src/datos/esquemas/encuentros';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import Definiciones from '../../src/entidades/Definiciones';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import EntidadRepository from '../../src/entidades/EntidadRepository';
import { aplicarContenido } from '../../src/mapa/locaciones/aplicarContenido';
import { botin } from '../../src/mapa/locaciones/botin';
import { ContextoDeFabrica } from '../../src/mapa/locaciones/contexto';
import { encuentro } from '../../src/mapa/locaciones/encuentros';
import { Estructura } from '../../src/mapa/locaciones/estructura';
import { FABRICAS } from '../../src/mapa/locaciones/fabricas';
import { crearHabitante } from '../../src/mapa/locaciones/habitantes';
import { Plano } from '../../src/mapa/locaciones/plano';
import { RegistroDeEncuentros } from '../../src/mapa/locaciones/RegistroDeEncuentros';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';
import Mapa from '../../src/mapa/Mapa';
import MinaFactory from '../../src/mapa/mina/MinaFactory';
import { PosicionLocal } from '../../src/mapa/Posicion';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { idsDeLaTabla } from '../botinDePrueba';

/** Los encuentros, el botín y las fábricas que los usan (spec `specs/archivo/57-niveles-del-mundo.md`, puntos 2 a 4). */

const CENTRO: PosicionLocal = { cx: 60, cy: 60, cz: 0, tx: 12, ty: 12 };

function mundo(semilla: string): void {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
}

/** Cuántos actores de cada id hay. */
/** Cuántos hay de cada uno; sin decir cuáles, los de la cola menos el cautivo (spec `specs/archivo/66-seguidores.md`), que no sale de los grupos. */
function conteo(actores: readonly { id: string }[] = EventManager.obtenerActores().filter(({ id }) => id !== 'captive')): Record<string, number> {
	const cuenta: Record<string, number> = {};
	actores.forEach(({ id }) => { cuenta[id] = (cuenta[id] ?? 0) + 1; });
	return cuenta;
}

const contar = (ids: string[]): Record<string, number> => conteo(ids.map((id) => ({ id })));

function sumarGrupos(...grupos: DatosEncuentro[]): void {
	RegistroDeEncuentros.cargar([...RegistroDeEncuentros.todos(), ...grupos]);
}

beforeEach(() => {
	Eventos.reiniciar();
	mundo('encuentros');
});
afterEach(() => {
	jest.restoreAllMocks();
	Definiciones.recargar();
});

describe('encuentro (ENU-2, ENU-3)', () => {

	test.each([
		['bandits', 1, { bandit: 2, bandit_archer: 1 }],
		['goblins', 1, { goblin: 3, goblin_scout: 1, goblin_archer: 1, goblin_shaman: 1 }],
		['goblins', 3, { goblin: 4, goblin_scout: 1, goblin_archer: 2, goblin_shaman: 1, hobgoblin: 2, war_wolf: 2 }],
		['predators', 1, { giant_bat: 4, giant_rat: 3, giant_spider: 1 }],
		['predators', 8, { giant_bat: 11, giant_rat: 10, giant_spider: 8 }],
	])('%s de nivel %i | los de hoy', (faccion, nivel, esperado) => {
		expect(contar(encuentro(faccion, nivel))).toEqual(esperado);
	});

	test('con el mismo azar | da lo mismo dos veces; un nivel de más cuenta como el máximo', () => {
		sumarGrupos({ id: 'other', faccion: 'bandits', niveles: {}, peso: 10, miembros: [{ id: 'bandit', cantidad: { min: 1, max: 9 } }] });
		const lista = (): string[][] => {
			RNG.setSemilla('dos veces');
			return Array.from({ length: 20 }, () => encuentro('bandits', 3));
		};

		expect(lista()).toEqual(lista());
		expect(new Set(lista().map((ids) => ids.length)).size).toBeGreaterThan(3);
		expect(encuentro('predators', 12)).toEqual(encuentro('predators', 8));
	});

	test('por peso y por nivel | solo los que lo aceptan', () => {
		sumarGrupos({ id: 'raiders', faccion: 'bandits', niveles: { min: 4 }, peso: 48, miembros: [{ id: 'wolf', cantidad: 1 }] });
		const lobos = (nivel: number): number => Array.from({ length: 1000 }, () => encuentro('bandits', nivel)).filter(([id]) => id === 'wolf').length;

		expect(lobos(3)).toBe(0);
		expect(lobos(4)).toBeGreaterThan(700);
		expect(lobos(4)).toBeLessThan(800);
	});

	test('el jefe | va primero y solo aparece donde se lo pide', () => {
		expect(encuentro('undead', 5, undefined, 'jefe')).toEqual(['necromancer', 'skeleton', 'skeleton', 'skeleton']);
		const sinRol = new Set(Array.from({ length: 100 }, () => encuentro('undead', 5)).flat());
		expect([...sinRol].sort()).toEqual(['ghoul', 'skeleton', 'skeleton_warrior', 'wraith', 'zombie']);
	});

	test('el rol | entre los suyos y los que no tienen; si no hay, cualquiera de la facción', () => {
		expect(encuentro('undead', 1, undefined, 'errantes')).toEqual(['zombie']);
		expect(encuentro('undead', 1, undefined, 'guardianes')).toEqual(['skeleton']);
		expect(encuentro('bandits', 1, undefined, 'guardianes')).toHaveLength(3);

		sumarGrupos({ id: 'pack', faccion: 'undead', niveles: {}, peso: 1000, miembros: [{ id: 'wolf', cantidad: 1 }] });
		expect(new Set(Array.from({ length: 50 }, () => encuentro('undead', 1, undefined, 'errantes')).flat())).toContain('wolf');
	});

	test('una facción sin grupos | lanza un error que la nombra con el nivel', () => {
		expect(() => encuentro('villagers', 2)).toThrow('La facción villagers no tiene ningún grupo de nivel 2');
	});

});

describe('botin (BTN-2)', () => {

	test('de magia | nada del nivel 3 en el 2; en el 4 puede salir la hoja de escarcha', () => {
		const ids = (nivel: number): Set<string> => new Set(Array.from({ length: 300 }, () => botin('magic', nivel, 1)).flat().map(({ id }) => id));

		['ring_of_protection', 'ring_of_strength', 'owl_amulet', 'amulet_of_warmth', 'venom_dagger', 'frost_blade'].forEach((id) => expect(ids(2).has(id as never)).toBe(false));
		expect(ids(3).has('frost_blade')).toBe(false);
		expect(ids(4).has('frost_blade')).toBe(true);
	});

	test('cuántos y con qué cantidades | los pedidos, en su rango; las monedas, más con el nivel', () => {
		expect(botin('general', 3, 7)).toHaveLength(7);
		Array.from({ length: 50 }, () => botin('ammunition', 1, 1)[0]).forEach(({ id, cantidad }) => {
			expect(id).toBe('arrow');
			expect(cantidad).toBeGreaterThanOrEqual(5);
			expect(cantidad).toBeLessThanOrEqual(10);
		});
		expect([1, 5, 8, 9].map((nivel) => botin('coins', nivel, 1))).toEqual([5, 20, 110, 110].map((cantidad) => [{ id: 'coin', cantidad }]));
	});

	test('una tabla que no existe | lanza un error', () => {
		expect(() => botin('tesoros', 1, 1)).toThrow('Tabla de botín desconocida: tesoros');
	});

	test('el botin de un actor (BTN-4) | lo lleva si lo crea una fábrica, del nivel de la locación; si no, no', () => {
		const conBotin = ARCHIVOS_DE_DATOS.map(({ ruta, datos }) => ({
			ruta,
			datos: ruta !== 'actores.json' ? datos
				: (datos as { id: string }[]).map((actor) => (actor.id === 'bandit' ? { ...actor, botin: { tabla: 'grimoires', cuantos: 2 } } : actor)),
		}));
		jest.spyOn(EntidadRepository, 'obtenerDefiniciones').mockReturnValue(cargarDefiniciones(JSON.parse(JSON.stringify(conBotin))));
		Definiciones.recargar();
		const grimorios = (actor: Entidad): number => actor.inventarioComp.items.filter(({ id }) => idsDeLaTabla('grimoires', 3).includes(id)).length;

		expect(grimorios(crearHabitante('bandit', 3))).toBe(2);
		expect(grimorios(crearHabitante('goblin', 3))).toBe(0);
		expect(grimorios(EntidadFactory.crearEntidad('bandit'))).toBe(0);
	});

});

describe('las fábricas (NVF)', () => {

	const contexto = (nivel: number, faccion?: string): ContextoDeFabrica => ({ centro: { ...CENTRO }, nivel, faccion });
	const cueva = (): Estructura => FABRICAS.cueva(contexto(1)) as Estructura;

	test('Plano.encuentro | cada uno en su puesto o cerca del punto, en el orden del grupo', () => {
		const plano = new Plano(CENTRO);
		plano.rectangulo(-6, -6, 6, 6, 'brick_floor', 'brick_floor');
		const actores = plano.encuentro(0, 0, 'bandits', 1, { puestos: [[-3, 0], [3, 0]] });

		expect(actores.map(({ id }) => id)).toEqual(['bandit', 'bandit', 'bandit_archer']);
		expect(actores.slice(0, 2).map(({ posicion }) => plano.relativa(Mapa.obtenerTile(posicion)))).toEqual([{ dx: -3, dy: 0, dz: 0 }, { dx: 3, dy: 0, dz: 0 }]);
	});

	test('una cueva y un campamento de nivel 1 | los mismos de antes', () => {
		aplicarContenido(cueva(), RegistroDeLocaciones.obtener('cave'), 1);
		expect(conteo()).toEqual({ giant_bat: 4, giant_rat: 3, giant_spider: 1 });

		mundo('campamento');
		FABRICAS.campamento(contexto(1, 'bandits'));
		expect(conteo()).toEqual({ bandit: 2, bandit_archer: 1 });
	});

	test('un campamento con grupos de nivel 4 en los datos | puede ser distinto del de nivel 1', () => {
		FABRICAS.campamento(contexto(4, 'bandits'));
		expect(conteo()).toEqual({ bandit_captain: 1, bandit_veteran: 2, bandit_archer: 2 });

		mundo('campamento');
		FABRICAS.campamento(contexto(1, 'bandits'));
		expect(conteo()).toEqual({ bandit: 2, bandit_archer: 1 });
	});

	test('con otra facción | la fábrica pone los de esa', () => {
		FABRICAS.campamento(contexto(1, 'goblins'));

		expect(conteo().goblin).toBeGreaterThan(0);
		expect(conteo().bandit).toBeUndefined();
	});

	test('un extra con un encuentro | esa cantidad de grupos de la facción, en vez de actores sueltos (NVF-3)', () => {
		aplicarContenido(cueva(), { habitantes: { extra: [{ encuentro: 'goblins', cantidad: 2 }] } }, 1);

		expect(conteo()).toEqual({ goblin: 6, goblin_scout: 2, goblin_archer: 2, goblin_shaman: 2 });
	});

	test('el factor | multiplica los grupos', () => {
		FABRICAS.mina({ ...contexto(1), factor: 2 });

		expect(conteo()).toEqual({ zombie: 4 });
	});

	test('la tabla de botín del tipo | es la de sus cofres', () => {
		const mina = new MinaFactory({ ...contexto(4), botin: 'grimoires' });
		mina.construir();

		expect(mina.camaraProfunda.items.filter(({ id }) => idsDeLaTabla('grimoires', 4).includes(id))).toHaveLength(2);
	});

	test.each(RegistroDeLocaciones.todos().flatMap(({ id, fabrica, faccion, botin: tabla }) => [6, 8].map((nivel) => [id, nivel, fabrica, faccion, tabla] as const)))(
		'%s de nivel %i | se construye', (id, nivel, fabrica, faccion, tabla) => {
			const estructura = FABRICAS[fabrica]({ centro: { ...CENTRO }, nivel, faccion, botin: tabla });
			if (estructura) aplicarContenido(estructura, RegistroDeLocaciones.obtener(id), nivel);

			if (faccion) expect(EventManager.obtenerActores().length).toBeGreaterThan(0);
		}
	);

});

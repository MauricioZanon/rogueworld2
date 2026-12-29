import { casiMuerto } from '../cuerpoDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { dadosFijos as dados } from '../dadosFijos';
import {
	Dados, PELIGROSIDADES, chanceDeAcertar, chanceDeCritico, dañoEsperado, peligrosidad, peligrosidadDeGrupo, rangoDeDaño, resolverAtaque
} from '../../src/entidades/combate';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Stats } from '../../src/entidades/stats/stats';
import { Modificador } from '../../src/entidades/stats/tipos';
import Tile from '../../src/mapa/Tile';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';

function mod(stat: Modificador['stat'], valor: number): Modificador {
	return { fuente: 'test', nombre: 'test', stat, tipo: 'suma', valor };
}

let jugador: Actor;
let goblin: Actor;

beforeEach(() => {
	RNG.setSemilla('combate');
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	// Ya descubrió al jugador: sus golpes no son a traición (spec `specs/archivo/39-sigilo.md`).
	goblin = yaLoDescubrio(EntidadFactory.crearEntidad('goblin'));
});

describe('los stats de combate (COM-2)', () => {

	test('punteria y esquiva salen de DEX; armadura, de la natural; critico, de CUN', () => {
		const esqueleto = EntidadFactory.crearEntidad('skeleton');

		expect(Stats.valor(jugador, 'punteria')).toBe(Stats.valor(jugador, 'DEX'));
		expect(Stats.valor(goblin, 'esquiva')).toBe(Stats.valor(goblin, 'DEX'));
		expect(Stats.valor(jugador, 'armadura')).toBe(0);
		expect(Stats.valor(esqueleto, 'armadura')).toBe(1);
		expect(Stats.valor(jugador, 'critico')).toBe(5);
	});

	test('un modificador +3 a critico | 8', () => {
		Stats.agregarModificador(jugador, mod('critico', 3));

		expect(Stats.valor(jugador, 'critico')).toBe(8);
	});

	test('CUN 40 | la chance de crítico queda en el tope, 25 %', () => {
		Stats.agregarModificador(jugador, mod('CUN', 30));

		expect(chanceDeCritico(jugador)).toBe(0.25);
	});

	test('la explicación de un stat de combate | dice de dónde sale', () => {
		expect(Stats.explicar(jugador, 'punteria').partes[0]).toEqual(expect.objectContaining({ tipo: 'base', descripcion: 'DEX 10' }));
	});

});

describe('resolverAtaque (COM-3)', () => {

	test('acierto con tirada 3, STR 10 y armadura 0 | 3 de daño', () => {
		expect(resolverAtaque(jugador, goblin, dados())).toEqual({ acerto: true, critico: false, tirada: 3, daño: 3, absorbido: 0, efectos: [], parte: 'torso' });
	});

	test('STR 14 | suma 2', () => {
		Stats.agregarModificador(jugador, mod('STR', 4));

		expect(resolverAtaque(jugador, goblin, dados()).daño).toBe(5);
	});

	test('STR 6 y tirada 1 | 1, el mínimo', () => {
		Stats.agregarModificador(jugador, mod('STR', -4));

		expect(resolverAtaque(jugador, goblin, dados({ tirada: 1 })).daño).toBe(1);
	});

	test('un crítico | duplica antes de la armadura', () => {
		Stats.agregarModificador(goblin, mod('armadura', 1));

		expect(resolverAtaque(jugador, goblin, dados({ critico: 0 }))).toEqual({ acerto: true, critico: true, tirada: 3, daño: 5, absorbido: 1, efectos: [], parte: 'torso' });
	});

	test('armadura 4 contra un golpe de 3 | 0 de daño y 3 absorbidos', () => {
		Stats.agregarModificador(goblin, mod('armadura', 4));

		expect(resolverAtaque(jugador, goblin, dados())).toEqual({ acerto: true, critico: false, tirada: 3, daño: 0, absorbido: 3, efectos: [], parte: 'torso' });
	});

	test('un fallo | sin daño ni crítico', () => {
		expect(resolverAtaque(jugador, goblin, dados({ acierto: 0.99 }))).toEqual({ acerto: false, critico: false, tirada: 0, daño: 0, absorbido: 0, efectos: [] });
	});

	test('la tirada | entre el mínimo y el máximo del ataque desarmado', () => {
		const tiradas = new Set<number>();
		const dadosQueAnotan: Dados = { acierto: () => 0, daño: (min, max) => {
			tiradas.add(min).add(max);
			return min;
		}, critico: () => 0.99 };

		resolverAtaque(jugador, goblin, dadosQueAnotan);

		expect([...tiradas]).toEqual([1, 4]);
	});

	test('sin dados | usa el RNG: con la misma semilla, el mismo resultado', () => {
		RNG.setSemilla('igual');
		const primero = Array.from({ length: 20 }, () => resolverAtaque(jugador, goblin));
		RNG.setSemilla('igual');
		const segundo = Array.from({ length: 20 }, () => resolverAtaque(jugador, goblin));

		expect(segundo).toEqual(primero);
		expect(primero.some((ataque) => !ataque.acerto)).toBe(true);
		expect(new Set(primero.map((ataque) => ataque.daño)).size).toBeGreaterThan(2);
	});

});

describe('chances y daño esperado (COM-5)', () => {

	test('chanceDeAcertar | 0,75 con lo mismo; 5 % por punto de diferencia, entre 0,05 y 0,95', () => {
		const igual = EntidadFactory.crearEntidad('player');

		expect(chanceDeAcertar(jugador, igual)).toBeCloseTo(0.75);
		Stats.agregarModificador(jugador, mod('punteria', 10));
		expect(chanceDeAcertar(jugador, igual)).toBeCloseTo(0.95);
		Stats.agregarModificador(jugador, mod('punteria', -20));
		expect(chanceDeAcertar(jugador, igual)).toBeCloseTo(0.25);
		Stats.agregarModificador(igual, mod('esquiva', 10));
		expect(chanceDeAcertar(jugador, igual)).toBeCloseTo(0.05);
	});

	test('rangoDeDaño | con la bonificación de fuerza y el mínimo de 1', () => {
		expect(rangoDeDaño(jugador)).toEqual({ min: 1, max: 4 });
		Stats.agregarModificador(jugador, mod('STR', -4));
		expect(rangoDeDaño(jugador)).toEqual({ min: 1, max: 2 });
	});

	test('dañoEsperado | coincide con el promedio de 20.000 ataques simulados', () => {
		const esqueleto = EntidadFactory.crearEntidad('skeleton');
		RNG.setSemilla('promedio');
		let total = 0;
		const n = 20_000;
		for (let i = 0; i < n; i++) total += resolverAtaque(jugador, esqueleto).daño;

		expect(total / n).toBeGreaterThan(dañoEsperado(jugador, esqueleto) * 0.95);
		expect(total / n).toBeLessThan(dañoEsperado(jugador, esqueleto) * 1.05);
	});

	test('un defensor con armadura más alta que cualquier golpe | 0 esperado', () => {
		Stats.agregarModificador(jugador, mod('armadura', 50));

		expect(dañoEsperado(goblin, jugador)).toBe(0);
	});

});

describe('peligrosidad (PEL-1)', () => {

	test('un goblin con la vida llena contra el jugador con la vida llena y sin nada puesto | parejo', () => {
		expect(peligrosidad(goblin, jugador)).toBe('parejo');
	});

	test('con el jugador a punto de morir | masFuerte o mortal', () => {
		casiMuerto(jugador);

		expect(['masFuerte', 'mortal']).toContain(peligrosidad(goblin, jugador));
	});

	test('un goblin a punto de morir | inofensivo', () => {
		casiMuerto(goblin);

		expect(peligrosidad(goblin, jugador)).toBe('inofensivo');
	});

	test('un actor que no le puede hacer daño al jugador (armadura alta) | inofensivo', () => {
		Stats.agregarModificador(jugador, mod('armadura', 50));

		expect(peligrosidad(goblin, jugador)).toBe('inofensivo');
	});

	test('un actor al que el jugador no le puede hacer daño | mortal', () => {
		Stats.agregarModificador(goblin, mod('armadura', 50));

		expect(peligrosidad(goblin, jugador)).toBe('mortal');
	});

	test('dos jugadores iguales | parejo', () => {
		expect(peligrosidad(EntidadFactory.crearEntidad('player'), jugador)).toBe('parejo');
	});

	test('no usa el RNG', () => {
		const antes = RNG.obtenerEstado();

		peligrosidad(goblin, jugador);

		expect(RNG.obtenerEstado()).toEqual(antes);
	});

});

describe('la peligrosidad de un grupo (HBB-3 de specs/archivo/48-herramientas-de-balance.md)', () => {

	const orden = (peligro: string): number => PELIGROSIDADES.indexOf(peligro as typeof PELIGROSIDADES[number]);

	test('un grupo de uno | es la peligrosidad de ese actor', () => {
		expect(peligrosidadDeGrupo([goblin], jugador)).toBe(peligrosidad(goblin, jugador));
	});

	test('más goblins a la vez | nunca son menos peligrosos, y con muchos el grupo es más peligroso que uno', () => {
		const goblins = [goblin, ...Array.from({ length: 5 }, () => EntidadFactory.crearEntidad('goblin'))];
		const peligros = [1, 2, 3, 6].map((cuantos) => orden(peligrosidadDeGrupo(goblins.slice(0, cuantos), jugador)));

		peligros.slice(1).forEach((peligro, indice) => expect(peligro).toBeGreaterThanOrEqual(peligros[indice]));
		expect(peligros[3]).toBeGreaterThan(peligros[0]);
	});

	test('nadie le puede hacer daño | inofensivo; uno al que no le puede hacer daño | mortal', () => {
		const otro = EntidadFactory.crearEntidad('goblin');
		Stats.agregarModificador(jugador, mod('armadura', 50));
		expect(peligrosidadDeGrupo([goblin, otro], jugador)).toBe('inofensivo');

		Stats.quitarModificadores(jugador, 'test');
		Stats.agregarModificador(otro, mod('armadura', 50));
		expect(peligrosidadDeGrupo([goblin, otro], jugador)).toBe('mortal');
	});

});

describe('Acciones.atacar (COM-4)', () => {

	let eventos: { tipo: string, datos: unknown }[];
	let tile: Tile;

	beforeEach(() => {
		eventos = [];
		Eventos.suscribir('ataque', (datos) => eventos.push({ tipo: 'ataque', datos }));
		Eventos.suscribir('muerte', (datos) => eventos.push({ tipo: 'muerte', datos }));
		new Tile({ cx: 0, cy: 0, cz: 0, tx: 1, ty: 1 }).actor = jugador;
		tile = new Tile({ cx: 0, cy: 0, cz: 0, tx: 2, ty: 1 });
		tile.actor = goblin;
	});

	test('un golpe que no mata | resta el daño, emite ataque y consume el turno', () => {
		const vida = goblin.statsComp.salud.actual;

		expect(Acciones.atacar(jugador, tile, dados())).toBe(true);

		expect(goblin.statsComp.salud.actual).toBe(vida - 3);
		expect(eventos).toEqual([{ tipo: 'ataque', datos: {
			atacante: jugador, objetivo: goblin, tile, acerto: true, critico: false, daño: 3, absorbido: 0, mata: false, tipo: 'cuerpoACuerpo', efectos: [], parte: 'torso',
		} }]);
	});

	test('un fallo | no cambia la vida, emite ataque sin acierto y consume el turno', () => {
		const vida = goblin.statsComp.salud.actual;

		expect(Acciones.atacar(jugador, tile, dados({ acierto: 0.99 }))).toBe(true);

		expect(goblin.statsComp.salud.actual).toBe(vida);
		expect(eventos).toEqual([{ tipo: 'ataque', datos: expect.objectContaining({ acerto: false, daño: 0, mata: false }) }]);
	});

	test('un golpe que mata | emite ataque (con mata) y después muerte', () => {
		casiMuerto(goblin);

		Acciones.atacar(jugador, tile, dados());

		expect(eventos.map(({ tipo }) => tipo)).toEqual(['ataque', 'muerte']);
		expect(eventos[0].datos).toEqual(expect.objectContaining({ mata: true }));
		expect(eventos[1].datos).toEqual({ atacante: jugador, objetivo: goblin, tile, causa: 'a caved-in chest' });
	});

	test('la lógica de juego no escribe en la consola (lo hace la vista, escuchando los eventos)', () => {
		useStore.setState({ mensajesConsola: [] });
		casiMuerto(goblin);

		Acciones.atacar(jugador, tile, dados());

		expect(useStore.getState().mensajesConsola).toEqual([]);
	});

});

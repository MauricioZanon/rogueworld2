import { yaLoDescubrio } from '../sigiloDePrueba';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { resolverAtaque } from '../../src/entidades/combate';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo, simularEquipo } from '../../src/entidades/equipo';
import Item from '../../src/entidades/Item';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { NIVEL_MAXIMO_DE_SKILL, Skills, experienciaParaNivel, skillDelAtaque } from '../../src/entidades/skills/Skills';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { dadosFijos } from '../dadosFijos';

/** Las skills y la práctica (spec `specs/archivo/skills-y-practica.md`, puntos 2 y 3). */

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

/** Crea el item y se lo pone al actor. */
function ponerle(actor: Actor, id: string): Item {
	const item = EntidadFactory.crearItem(id as IdEntidad);
	ponerEquipo(actor, item);
	return item;
}

function conINT(actor: Actor, int: number): void {
	Stats.agregarModificador(actor, { fuente: 'test', nombre: 'test', stat: 'INT', tipo: 'suma', valor: int - Stats.valor(actor, 'INT') });
}

function escucharSubidas(): EventosDeJuego['skillSubio'][] {
	const subidas: EventosDeJuego['skillSubio'][] = [];
	Eventos.suscribir('skillSubio', (datos) => subidas.push(datos));
	return subidas;
}

let jugador: Actor;
let goblin: Actor;

beforeEach(() => {
	RNG.setSemilla('skills');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	for (let x = 0; x <= 3; x++) {
		for (let y = 0; y <= 3; y++) {
			tile(x, y).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('jugador');
	goblin = yaLoDescubrio(EntidadFactory.crearEntidad('goblin'));
	tile(1, 1).actor = jugador;
	tile(2, 1).actor = goblin;
});

describe('nivel y experiencia (SKM-1)', () => {

	test('la experiencia de cada nivel | 10 × n × (n + 1)', () => {
		expect([0, 1, 2, 5, 10].map(experienciaParaNivel)).toEqual([0, 20, 60, 300, 1100]);
		expect(NIVEL_MAXIMO_DE_SKILL).toBe(10);
	});

	test.each([
		[0, 0], [19, 0], [20, 1], [59, 1], [60, 2], [1100, 10], [5000, 10],
	])('con %d de experiencia | nivel %d', (experiencia, nivel) => {
		jugador.skills = { armas_cortas: experiencia };

		expect(Skills.nivel(jugador, 'armas_cortas')).toBe(nivel);
		expect(Skills.experiencia(jugador, 'armas_cortas')).toBe(experiencia);
	});

	test('una skill sin practicar | nivel 0 y experiencia 0', () => {
		expect(Skills.nivel(jugador, 'hachas')).toBe(0);
		expect(Skills.experiencia(jugador, 'hachas')).toBe(0);
	});

	test('progreso con 40 | nivel 1, de 20 a 60, a mitad de camino', () => {
		jugador.skills = { armas_cortas: 40 };

		expect(Skills.progreso(jugador, 'armas_cortas')).toEqual({ nivel: 1, experiencia: 40, desde: 20, hasta: 60, fraccion: 0.5 });
	});

	test('progreso en el máximo | sin próximo nivel', () => {
		jugador.skills = { armas_cortas: 1100 };

		expect(Skills.progreso(jugador, 'armas_cortas')).toEqual({ nivel: 10, experiencia: 1100, desde: 1100, hasta: null, fraccion: 1 });
	});

});

describe('aprendizaje (SKM-2)', () => {

	test.each([
		[10, 100], [14, 120], [0, 50],
	])('con INT %d | %d', (int, aprendizaje) => {
		conINT(jugador, int);

		expect(Stats.valor(jugador, 'aprendizaje')).toBe(aprendizaje);
	});

	test('nunca baja de 10', () => {
		Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'aprendizaje', tipo: 'suma', valor: -500 });

		expect(Stats.valor(jugador, 'aprendizaje')).toBe(10);
	});

});

describe('practicar (SKM-3)', () => {

	test.each([
		[10, 1], [14, 1.2], [0, 0.5],
	])('con INT %d | suma %d', (int, puntos) => {
		conINT(jugador, int);

		Skills.practicar(jugador, 'armas_cortas');

		expect(Skills.experiencia(jugador, 'armas_cortas')).toBeCloseTo(puntos);
	});

	test('con el aprendizaje en el mínimo | suma 0,1', () => {
		Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'aprendizaje', tipo: 'suma', valor: -500 });

		Skills.practicar(jugador, 'armas_cortas');

		expect(Skills.experiencia(jugador, 'armas_cortas')).toBeCloseTo(0.1);
	});

	test('20 prácticas desde 0 | sube a 1 una sola vez, en la vigésima', () => {
		const subidas = escucharSubidas();

		const resultados = Array.from({ length: 20 }, () => Skills.practicar(jugador, 'armas_cortas'));

		expect(resultados.slice(0, 19).every((resultado) => resultado === null)).toBe(true);
		expect(resultados[19]).toBe(1);
		expect(subidas).toHaveLength(1);
		expect(subidas[0].actor).toBe(jugador);
		expect(subidas[0].skill.id).toBe('armas_cortas');
		expect(subidas[0].nivel).toBe(1);
	});

	test('60 puntos de golpe | sube a 2 con un solo aviso', () => {
		const subidas = escucharSubidas();

		expect(Skills.practicar(jugador, 'armas_cortas', 60)).toBe(2);
		expect(subidas.map(({ nivel }) => nivel)).toEqual([2]);
	});

	test('en el nivel máximo | no cambia nada', () => {
		jugador.skills = { armas_cortas: 1100 };
		const subidas = escucharSubidas();

		expect(Skills.practicar(jugador, 'armas_cortas', 50)).toBeNull();
		expect(Skills.experiencia(jugador, 'armas_cortas')).toBe(1100);
		expect(subidas).toHaveLength(0);
	});

	test('no pasa de la experiencia del máximo', () => {
		jugador.skills = { armas_cortas: 1090 };

		Skills.practicar(jugador, 'armas_cortas', 50);

		expect(Skills.experiencia(jugador, 'armas_cortas')).toBe(1100);
	});

	test('una skill que no existe | error', () => {
		expect(() => Skills.practicar(jugador, 'volar')).toThrow('Skill desconocida: volar');
	});

	test('no usa el RNG', () => {
		const antes = RNG.obtenerEstado();

		Skills.practicar(jugador, 'armas_cortas', 100);

		expect(RNG.obtenerEstado()).toEqual(antes);
	});

});

describe('la skill del ataque (SKM-4)', () => {

	test('sin arma | desarmado; con la daga | armas cortas; el goblin | la de su daga', () => {
		expect(skillDelAtaque(jugador)).toBe('desarmado');

		ponerle(jugador, 'daga_oxidada');

		expect(skillDelAtaque(jugador)).toBe('armas_cortas');
		expect(skillDelAtaque(goblin)).toBe('armas_cortas');
	});

});

describe('las bonificaciones en los stats (SKM-5)', () => {

	test('armas cortas 3 con la daga | +3 a la puntería y al crítico, con su explicación', () => {
		jugador.skills = { armas_cortas: experienciaParaNivel(3) };
		ponerle(jugador, 'daga_oxidada');

		expect(Stats.valor(jugador, 'punteria')).toBe(Stats.valor(jugador, 'DEX') + 3);
		expect(Stats.valor(jugador, 'critico')).toBe(5 + 3);
		expect(Stats.explicar(jugador, 'punteria').partes).toContainEqual(
			{ tipo: 'suma', valor: 3, nombre: 'short blades 3', fuente: 'skill:armas_cortas' }
		);
	});

	test('armas cortas 3 con el garrote o sin arma | no suma', () => {
		jugador.skills = { armas_cortas: experienciaParaNivel(3) };

		expect(Stats.valor(jugador, 'punteria')).toBe(Stats.valor(jugador, 'DEX'));

		ponerle(jugador, 'garrote');

		expect(Stats.valor(jugador, 'punteria')).toBe(Stats.valor(jugador, 'DEX'));
	});

	test('desarmado 2 sin arma | +2 a la puntería; con un arma, no', () => {
		jugador.skills = { desarmado: experienciaParaNivel(2) };

		expect(Stats.valor(jugador, 'punteria')).toBe(Stats.valor(jugador, 'DEX') + 2);

		ponerle(jugador, 'daga_oxidada');

		expect(Stats.valor(jugador, 'punteria')).toBe(Stats.valor(jugador, 'DEX'));
	});

	test('esquiva 2 | siempre; escudos 2 | solo con el escudo puesto', () => {
		const dex = Stats.valor(jugador, 'DEX');
		jugador.skills = { esquiva: experienciaParaNivel(2), escudos: experienciaParaNivel(2) };

		expect(Stats.valor(jugador, 'esquiva')).toBe(dex + 2);

		ponerle(jugador, 'escudo_madera');

		// +2 del escudo, +2 de esquiva y +2 de escudos.
		expect(Stats.valor(jugador, 'esquiva')).toBe(dex + 6);
	});

	test('no se guardan como modificadores ni se pueden quitar', () => {
		jugador.skills = { esquiva: experienciaParaNivel(2) };

		expect(jugador.modificadores).toEqual([]);
		expect(Stats.quitarModificadores(jugador, 'skill:esquiva')).toBe(0);
		expect(Stats.valor(jugador, 'esquiva')).toBe(Stats.valor(jugador, 'DEX') + 2);
	});

	test('simularEquipo con otra arma | la puntería con la skill de esa arma', () => {
		jugador.skills = { armas_cortas: experienciaParaNivel(3) };
		const dex = Stats.valor(jugador, 'DEX');

		expect(Stats.valor(simularEquipo(jugador, EntidadFactory.crearItem('daga_oxidada')), 'punteria')).toBe(dex + 3);
		expect(Stats.valor(simularEquipo(jugador, EntidadFactory.crearItem('garrote' as IdEntidad)), 'punteria')).toBe(dex);
	});

});

describe('guardar y cargar (SKM-6)', () => {

	test('conserva la experiencia de cada skill y los stats dan lo mismo', () => {
		jugador.skills = { armas_cortas: 45.5, esquiva: 70 };
		ponerle(jugador, 'daga_oxidada');
		const datos = JSON.parse(JSON.stringify(serializar(jugador)));
		tile(1, 1).actor = null;

		const cargado = deserializar(datos);

		expect(cargado.skills).toEqual({ armas_cortas: 45.5, esquiva: 70 });
		expect(Stats.valor(cargado, 'punteria')).toBe(Stats.valor(jugador, 'punteria'));
		expect(Stats.valor(cargado, 'esquiva')).toBe(Stats.valor(jugador, 'esquiva'));
	});

	test('sin práctica | no guarda el campo', () => {
		expect(serializar(jugador).skills).toBeUndefined();
	});

	test('una skill que ya no existe | error que la nombra', () => {
		const datos = { ...serializar(jugador), skills: { volar: 3 } };

		expect(() => deserializar(datos)).toThrow(/volar/);
	});

});

describe('practicar en el combate (SKC-1)', () => {

	test('el jugador sin arma falla | 1 a desarmado; el goblin, 0,75 a esquiva', () => {
		Acciones.atacar(jugador, tile(2, 1), dadosFijos({ acierto: 0.99 }));

		expect(Skills.experiencia(jugador, 'desarmado')).toBe(1);
		expect(Skills.experiencia(goblin, 'esquiva')).toBeCloseTo(0.75);
	});

	test('acierta sin matarlo | 1 a desarmado y el goblin (INT 5) 0,75 a esquiva', () => {
		Acciones.atacar(jugador, tile(2, 1), dadosFijos({ tirada: 1 }));

		expect(goblin.statsComp.salud.actual).toBeGreaterThan(0);
		expect(Skills.experiencia(jugador, 'desarmado')).toBe(1);
		expect(Skills.experiencia(goblin, 'esquiva')).toBeCloseTo(0.75);
	});

	test('con la daga | practica armas cortas, no desarmado', () => {
		ponerle(jugador, 'daga_oxidada');

		Acciones.atacar(jugador, tile(2, 1), dadosFijos({ tirada: 1 }));

		expect(Skills.experiencia(jugador, 'armas_cortas')).toBe(1);
		expect(Skills.experiencia(jugador, 'desarmado')).toBe(0);
	});

	test('el goblin ataca al jugador con el escudo puesto | el jugador practica esquiva y escudos; el goblin, armas cortas', () => {
		ponerle(jugador, 'escudo_madera');

		Acciones.atacar(goblin, tile(1, 1), dadosFijos({ tirada: 1 }));

		expect(Skills.experiencia(jugador, 'esquiva')).toBe(1);
		expect(Skills.experiencia(jugador, 'escudos')).toBe(1);
		expect(Skills.experiencia(goblin, 'armas_cortas')).toBeCloseTo(0.75);
	});

	test('un golpe que mata | el muerto no practica', () => {
		goblin.statsComp.salud.actual = 1;

		Acciones.atacar(jugador, tile(2, 1), dadosFijos({ tirada: 5 }));

		expect(goblin.statsComp.salud.actual).toBeLessThanOrEqual(0);
		expect(goblin.skills).toEqual({});
		expect(Skills.experiencia(jugador, 'desarmado')).toBe(1);
	});

	test('practicar no tira dados | el RNG sigue igual que sin skills', () => {
		RNG.setSemilla('practica');
		Acciones.atacar(jugador, tile(2, 1));
		const conAtaque = RNG.getRandom();

		RNG.setSemilla('practica');
		resolverAtaque(jugador, goblin);
		const sinPractica = RNG.getRandom();

		expect(conAtaque).toBe(sinPractica);
	});

});

describe('el contenido (SKC-2, SKC-3)', () => {

	test.each([
		['daga_oxidada', 'armas_cortas'],
		['espada_corta', 'armas_cortas'],
		['espada_larga', 'armas_largas'],
		['garrote', 'contundentes'],
		['hacha', 'hachas'],
		['lanza', 'lanzas'],
	])('%s | %s', (id, skill) => {
		expect(EntidadFactory.crearItem(id as IdEntidad).armaComp.skill).toBe(skill);
	});

	test('el escudo de madera | escudos', () => {
		expect(EntidadFactory.crearItem('escudo_madera').armaduraComp.skill).toBe('escudos');
	});

	test('la espada larga | daño 3–8, 3 kg, a una mano', () => {
		const espada = EntidadFactory.crearItem('espada_larga' as IdEntidad);

		expect(espada.armaComp.daño).toEqual({ min: 3, max: 8 });
		expect(espada.armaComp.dosManos).toBeUndefined();
		expect(espada.peso).toBe(3);
	});

});

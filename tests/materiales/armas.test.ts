import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { ataqueADistancia, dañoEsperado, tipoDeDañoDe } from '../../src/entidades/combate';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import { municionPara } from '../../src/entidades/distancia';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { Skills } from '../../src/entidades/skills/Skills';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { dadosFijos } from '../dadosFijos';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Las armas y la munición (spec `specs/archivo/60-materiales-y-equipo.md`, punto 3). */

const definicion = (id: string): ReturnType<typeof EntidadFactory.obtenerDefinicion> => EntidadFactory.obtenerDefinicion(id as IdEntidad);
const crear = (id: string, cantidad = 1): Item => EntidadFactory.crearItem(id as IdEntidad, cantidad);

function empunar(id: string): Item {
	const item = crear(id);
	ponerEquipo(jugador, item);
	return item;
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('armas');
	Mapa.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 20, 20);
	jugador = actorEn('player', 5, 10);
});

describe('las armas cuerpo a cuerpo (ARMA-1)', () => {

	test.each([
		['bronze_dagger', 'short_blades', 2, 5, false], ['steel_dagger', 'short_blades', 3, 8, false], ['silver_dagger', 'short_blades', 3, 7, false], ['mithril_dagger', 'short_blades', 4, 10, false],
		['bronze_sword', 'long_blades', 3, 7, false], ['steel_longsword', 'long_blades', 4, 11, false], ['silver_sword', 'long_blades', 4, 10, false],
		['mithril_sword', 'long_blades', 5, 13, false], ['adamantine_greatsword', 'long_blades', 8, 18, true],
		['bronze_axe', 'axes', 3, 7, false], ['battle_axe', 'axes', 5, 14, true], ['adamantine_axe', 'axes', 6, 15, false],
		['bronze_mace', 'blunt_weapons', 3, 6, false], ['iron_mace', 'blunt_weapons', 3, 8, false], ['war_hammer', 'blunt_weapons', 5, 13, true], ['adamantine_maul', 'blunt_weapons', 8, 17, true],
		['bronze_spear', 'spears', 4, 9, true], ['iron_spear', 'spears', 5, 10, true], ['halberd', 'spears', 6, 14, true], ['mithril_spear', 'spears', 7, 16, true],
	] as [string, string, number, number, boolean][])('%s | %s, de %i a %i', (id, skill, min, max, dosManos) => {
		const { armaComp, durabilidad } = definicion(id);

		expect(armaComp).toMatchObject({ skill, daño: { min, max } });
		expect(!!armaComp.dosManos).toBe(dosManos);
		expect(durabilidad).toBeGreaterThan(0);
		expect(RegistroDeRecetas.existe(id)).toBe(true);
	});

	test('el martillo de guerra y el mazo de adamantino | aturden', () => {
		['war_hammer', 'adamantine_maul'].forEach((id) => {
			expect(definicion(id).armaComp.alGolpear.some(({ efectos }) => efectos.includes('dazed'))).toBe(true);
		});
	});

	test('la espada de acero | hace ≈ 30 % más de daño esperado que la espada larga', () => {
		const bandido = actorEn('bandit', 6, 10);
		Skills.subirHasta(jugador, 'long_blades', 5);
		empunar('long_sword');
		const conHierro = dañoEsperado(jugador, bandido);
		empunar('steel_longsword');
		const razon = dañoEsperado(jugador, bandido) / conHierro;

		expect(razon).toBeGreaterThan(1.2);
		expect(razon).toBeLessThan(1.5);
	});

});

describe('la ballesta (ARMA-2, ARMA-3)', () => {

	test('tarda 4 turnos por disparo; el arco, uno', () => {
		const goblin = actorEn('goblin', 9, 10);
		Stats.agregarModificador(goblin, { fuente: 'test', nombre: 'test', stat: 'CON', tipo: 'suma', valor: 50 });
		jugador.visionComp.tilesVisibles = new Set([tile(5, 10), tile(9, 10)]);
		agregarAlInventario(jugador, crear('bolt', 5));
		agregarAlInventario(jugador, crear('arrow', 5));

		empunar('crossbow');
		expect(definicion('crossbow').armaComp.recarga).toBe(3);
		expect(Acciones.disparar(jugador, tile(9, 10), dadosFijos({ acierto: 0.99 }))).toBe(true);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(4);

		jugador.aiComp.multiplicadorDeCosto = 1;
		empunar('short_bow');
		expect(Acciones.disparar(jugador, tile(9, 10), dadosFijos({ acierto: 0.99 }))).toBe(true);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(1);
	});

	test('con bows 0 | su puntería es casi la de un arco con bows 4, y suma la mitad de la skill', () => {
		empunar('crossbow');
		const sinPractica = Stats.valor(jugador, 'punteria');
		Skills.subirHasta(jugador, 'bows', 4);
		const conCuatro = Stats.valor(jugador, 'punteria');
		empunar('short_bow');
		const arcoConCuatro = Stats.valor(jugador, 'punteria');

		expect(arcoConCuatro - sinPractica).toBe(1);
		expect(conCuatro - sinPractica).toBe(2);
		// Un maestro del arco apunta mejor con el arco.
		Skills.subirHasta(jugador, 'bows', 10);
		const arcoConDiez = Stats.valor(jugador, 'punteria');
		empunar('crossbow');
		expect(Stats.valor(jugador, 'punteria')).toBeLessThan(arcoConDiez);
	});

});

describe('los arcos y la munición (ARMA-2)', () => {

	test.each([
		['longbow', 12, 'arrow'], ['composite_bow', 12, 'arrow'], ['mithril_longbow', 14, 'arrow'], ['crossbow', 10, 'bolt'], ['heavy_crossbow', 10, 'bolt'],
	])('%s | a dos manos, llega a %i y dispara %s', (id, alcance, municion) => {
		const { armaComp } = definicion(id);

		expect(armaComp).toMatchObject({ dosManos: true, skill: 'bows', disparo: { alcance } });
		expect(armaComp.disparo.municion[0]).toBe(municion);
	});

	test('cada arco | pega más que el del escalón anterior', () => {
		const medio = (id: string): number => {
			const { min, max } = definicion(id).armaComp.disparo.daño;
			return (min + max) / 2;
		};
		const arcos = ['short_bow', 'longbow', 'composite_bow', 'mithril_longbow'].map(medio);

		expect([...arcos].sort((a, b) => a - b)).toEqual(arcos);
		expect(new Set(arcos).size).toBe(arcos.length);
		expect(medio('heavy_crossbow')).toBeGreaterThan(medio('crossbow'));
	});

	test('la punta de hierro suma 1 al daño y la de acero, 2', () => {
		empunar('short_bow');
		const { min, max } = definicion('short_bow').armaComp.disparo.daño;
		const daño = (id: string): unknown => ataqueADistancia(jugador, crear(id)).daño;

		expect(daño('arrow')).toEqual({ min, max });
		expect(daño('iron_arrow')).toEqual({ min: min + 1, max: max + 1 });
		expect(daño('steel_arrow')).toEqual({ min: min + 2, max: max + 2 });
	});

	test('dispara la mejor que lleva | y las de plata solo contra los no muertos o si no hay otra', () => {
		empunar('short_bow');
		const bandido = actorEn('bandit', 9, 10);
		const zombi = actorEn('zombie', 9, 12);
		agregarAlInventario(jugador, crear('silver_arrow', 3));
		expect(municionPara(jugador).id).toBe('silver_arrow');

		agregarAlInventario(jugador, crear('arrow', 3));
		expect(municionPara(jugador).id).toBe('arrow');
		agregarAlInventario(jugador, crear('steel_arrow', 3));

		expect(municionPara(jugador, bandido).id).toBe('steel_arrow');
		expect(municionPara(jugador, zombi).id).toBe('silver_arrow');
	});

	test('la jabalina y el hacha arrojadiza | se apilan y vuelan', () => {
		expect(definicion('javelin')).toMatchObject({ apilable: true, arrojadizoComp: { daño: { min: 3, max: 8 }, tipoDeDaño: 'perforacion' } });
		expect(definicion('throwing_axe')).toMatchObject({ apilable: true, arrojadizoComp: { daño: { min: 3, max: 7 }, tipoDeDaño: 'corte' } });
	});

	test('el tipo de daño | sale de la skill', () => {
		empunar('crossbow');
		expect(tipoDeDañoDe(ataqueADistancia(jugador))).toBe('perforacion');
	});

	test('cada munición de los datos | la dispara algún arma, y las que suman daño se apilan', () => {
		const disparadas = new Set(Definiciones.todas().flatMap(({ armaComp }) => armaComp?.disparo?.municion ?? []));
		const municiones = Definiciones.todas().filter(({ municionComp }) => municionComp);

		expect(municiones.map(({ id }) => id).filter((id) => !disparadas.has(id))).toEqual([]);
		expect(municiones.every(({ apilable }) => apilable)).toBe(true);
	});

});

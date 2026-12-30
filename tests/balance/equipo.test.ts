import Actor from '../../src/entidades/Actor';
import { ataqueADistancia, ataqueDe, dañoEsperado } from '../../src/entidades/combate';
import { UMBRALES_DE_DESGASTE } from '../../src/entidades/durabilidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import Item from '../../src/entidades/Item';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';
import { GASTO_POR_ATAQUE, GASTO_POR_DISPARO, estaExhausto, gastarStamina, llenarStamina, staminaDe } from '../../src/entidades/stamina';
import { Stats } from '../../src/entidades/stats/stats';
import { Stat } from '../../src/entidades/stats/tipos';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Escalon } from '../materiales/escalones';
import { crearArena, simular } from './arena';
import { TABIQUE } from './curvas';
import { jugadorDePerfil, perfilDeNivel } from './perfiles';
import { ATAQUES_POR_DIA, FRACCION_DE_ACIERTOS } from './ritmo';

/**
 * El equipo en su escalón (BEQ de `specs/archivo/64-balance-del-combate.md`). Se mide siempre con la misma mano, la del perfil de nivel 1 con la skill del
 * nivel, para comparar las armas y no a quien las lleva.
 */

const ESCALONES: readonly Escalon[] = ['I', 'II', 'III', 'IV'];

/** Por escalón: el nivel de la skill, la armadura típica de sus enemigos y las flechas que se consiguen. La esquiva del defensor crece con el nivel. */
const DEL_ESCALON: Readonly<Record<Escalon, { nivel: number, armadura: number, flecha: string, virote: string }>> = {
	I: { nivel: 1, armadura: 0, flecha: 'arrow', virote: 'bolt' },
	II: { nivel: 3, armadura: 1, flecha: 'iron_arrow', virote: 'bolt' },
	III: { nivel: 5, armadura: 2, flecha: 'steel_arrow', virote: 'steel_bolt' },
	IV: { nivel: 7, armadura: 3, flecha: 'steel_arrow', virote: 'steel_bolt' },
};

/** La mejor arma de cada skill en cada escalón. */
const ARMAS: Readonly<Record<string, Readonly<Record<Escalon, string>>>> = {
	short_blades: { I: 'bronze_dagger', II: 'short_sword', III: 'steel_dagger', IV: 'mithril_dagger' },
	long_blades: { I: 'bronze_sword', II: 'long_sword', III: 'steel_longsword', IV: 'mithril_sword' },
	axes: { I: 'bronze_axe', II: 'axe', III: 'battle_axe', IV: 'adamantine_axe' },
	blunt_weapons: { I: 'bronze_mace', II: 'iron_mace', III: 'war_hammer', IV: 'adamantine_maul' },
	spears: { I: 'bronze_spear', II: 'iron_spear', III: 'halberd', IV: 'mithril_spear' },
	bows: { I: 'short_bow', II: 'longbow', III: 'composite_bow', IV: 'mithril_longbow' },
};

/** Desde dónde se compara un arco: el promedio de los tiros mientras el enemigo se acerca. */
const DISTANCIA_DE_TIRO = 4;
/** Los ataques de un duelo de su nivel: el daño por turno se mide con la stamina que gastan. */
const ATAQUES_DEL_DUELO = 12;

const crear = (id: string): Item => EntidadFactory.crearItem(id as IdEntidad);
const definicion = (id: string): ReturnType<typeof EntidadFactory.obtenerDefinicion> => EntidadFactory.obtenerDefinicion(id as IdEntidad);

beforeEach(() => {
	EventManager.reiniciar();
});

function sumarStat(actor: Actor, stat: Stat, valor: number): void {
	Stats.agregarModificador(actor, { fuente: `prueba ${ stat }`, nombre: 'test', stat, tipo: 'suma', valor });
}

/** El daño esperado de un ataque con el arma contra el defensor de ese escalón, y el de cada turno en un duelo (con lo que se cansa y lo que recarga). */
function medir(id: string, escalon: Escalon): { golpe: number, porTurno: number } {
	const { nivel, armadura, flecha, virote } = DEL_ESCALON[escalon];
	const jugador = jugadorDePerfil(1);
	const arma = crear(id);
	ponerEquipo(jugador, arma);
	jugador.skills[arma.armaComp.skill] = experienciaParaNivel(nivel);
	const defensor = EntidadFactory.crearEntidad('player');
	sumarStat(defensor, 'armadura', armadura);
	sumarStat(defensor, 'esquiva', nivel);
	const { disparo, recarga = 0 } = arma.armaComp;
	const esperado = (): number => {
		if (!disparo) return dañoEsperado(jugador, defensor, { ataque: ataqueDe(jugador) });
		const municion = crear(disparo.municion.includes('bolt') ? virote : flecha);
		return dañoEsperado(jugador, defensor, { ataque: ataqueADistancia(jugador, municion), distancia: DISTANCIA_DE_TIRO });
	};
	const golpe = esperado();
	let total = 0;
	for (let i = 0; i < ATAQUES_DEL_DUELO; i++) {
		total += esperado();
		gastarStamina(jugador, disparo ? GASTO_POR_DISPARO : GASTO_POR_ATAQUE + arma.pesoUnitario);
	}
	return { golpe, porTurno: total / (ATAQUES_DEL_DUELO * (1 + recarga)) };
}

describe('el daño de cada escalón (BEQ-1)', () => {

	describe.each(Object.keys(ARMAS))('%s', (skill) => {
		test.each([['I', 'II'], ['II', 'III'], ['III', 'IV']] as const)('la del escalón %s y la del %s | entre el 25 y el 35 %% más', (menor, mayor) => {
			// Las dos contra el enemigo del escalón mayor, con la misma skill: lo que se gana al cambiar de arma.
			const razon = medirContra(ARMAS[skill][mayor], mayor, mayor) / medirContra(ARMAS[skill][menor], mayor, menor);

			expect(razon).toBeGreaterThanOrEqual(1.25);
			expect(razon).toBeLessThanOrEqual(1.35);
		});
	});

	/** El golpe del arma contra el defensor de un escalón, con la munición de otro (un arco viejo va con sus flechas). */
	function medirContra(id: string, defensor: Escalon, municion: Escalon): number {
		const { disparo } = definicion(id).armaComp;
		if (!disparo) return medir(id, defensor).golpe;
		const { nivel, armadura } = DEL_ESCALON[defensor];
		const jugador = jugadorDePerfil(1);
		ponerEquipo(jugador, crear(id));
		jugador.skills.bows = experienciaParaNivel(nivel);
		const blanco = EntidadFactory.crearEntidad('player');
		sumarStat(blanco, 'armadura', armadura);
		sumarStat(blanco, 'esquiva', nivel);
		return dañoEsperado(jugador, blanco, { ataque: ataqueADistancia(jugador, crear(DEL_ESCALON[municion].flecha)), distancia: DISTANCIA_DE_TIRO });
	}

});

describe('ninguna skill queda atrás (BEQ-2)', () => {

	test.each(ESCALONES)('escalón %s | el daño por turno de las mejores armas de cada skill está dentro del 15 %%', (escalon) => {
		const daños = Object.values(ARMAS).map((armas) => medir(armas[escalon], escalon).porTurno);

		expect(Math.max(...daños) / Math.min(...daños)).toBeLessThanOrEqual(1.15);
	});

	test.each([['crossbow', 'longbow', 'II'], ['heavy_crossbow', 'composite_bow', 'III']] as const)('%s | pega más que %s en cada tiro, y menos por turno: recarga', (ballesta, arco, escalon) => {
		expect(medir(ballesta, escalon).golpe).toBeGreaterThan(medir(arco, escalon).golpe * 1.15);
		expect(medir(ballesta, escalon).porTurno).toBeLessThan(medir(arco, escalon).porTurno);
	});

	test('las armas a dos manos | pegan más que las de una de su escalón', () => {
		expect(medir('adamantine_greatsword', 'IV').golpe).toBeGreaterThan(medir('mithril_sword', 'IV').golpe);
		expect(medir('war_hammer', 'III').golpe).toBeGreaterThan(medir('steel_longsword', 'III').golpe);
	});

});

describe('el estorbo tiene un costo (BEQ-3)', () => {

	/** El perfil de nivel 5 con ese torso, o sin nada puesto más que el arma. */
	function conTorso(torso: string | null): Actor {
		const perfil = perfilDeNivel(5);
		return jugadorDePerfil({ ...perfil, equipo: torso ? { ...perfil.equipo, torso } : { manoPrincipal: perfil.equipo.manoPrincipal } });
	}

	/** Cuántos ataques seguidos da antes de quedar exhausto. */
	function ataquesHastaAgotarse(jugador: Actor): number {
		llenarStamina(jugador);
		const arma = jugador.inventarioComp.equipo.manoPrincipal;
		let ataques = 0;
		while (!estaExhausto(jugador) && staminaDe(jugador) > 0) {
			gastarStamina(jugador, GASTO_POR_ATAQUE + arma.pesoUnitario);
			ataques++;
		}
		return ataques;
	}

	test('una pelea de 20 ataques con las placas | agota la stamina; sin armadura, no', () => {
		// Sin contar lo que se recupera entre golpe y golpe, que es igual con las dos.
		const conPlacas = ataquesHastaAgotarse(conTorso('plate_armor'));
		const conBrigandina = ataquesHastaAgotarse(conTorso('brigandine'));
		const sinArmadura = ataquesHastaAgotarse(conTorso(null));

		expect(conPlacas).toBeLessThan(sinArmadura);
		expect(conPlacas).toBeLessThanOrEqual(conBrigandina);
		expect(conPlacas).toBeLessThan(20);
	});

	test('contra tres goblins de nivel 5 (hobgoblins), con el prudente | la brigandina y las placas dan parecido (±10 %)', () => {
		const contraTres = (torso: string): number => simular(() => crearArena({
			jugador: () => conTorso(torso), politica: 'prudente', enemigos: Array.from({ length: 3 }, () => 'hobgoblin' as IdEntidad), tabique: TABIQUE,
		}), 100, 'placas').victorias;

		expect(Math.abs(contraTres('plate_armor') - contraTres('brigandine'))).toBeLessThanOrEqual(0.1);
	});

});

describe('la durabilidad (BEQ-4)', () => {

	/** Los días de uso diario hasta que el arma queda gastada: pierde un punto por golpe que acierta. */
	function diasHastaGastada(id: string): number {
		const { durabilidad } = definicion(id);
		return durabilidad * (1 - UMBRALES_DE_DESGASTE.gastado) / (ATAQUES_POR_DIA * FRACCION_DE_ACIERTOS);
	}

	const DE_USO_DIARIO = Object.values(ARMAS).flatMap((armas) => [armas.I, armas.II, armas.III]);

	test.each(DE_USO_DIARIO)('%s | con uso diario, pide reparación cada una o dos semanas', (id) => {
		expect(diasHastaGastada(id)).toBeGreaterThanOrEqual(7);
		expect(diasHastaGastada(id)).toBeLessThanOrEqual(14);
	});

	test('los metales mágicos | aguantan más: es parte de lo que valen', () => {
		Object.values(ARMAS).forEach(({ III, IV }) => {
			expect(diasHastaGastada(IV)).toBeGreaterThan(diasHastaGastada(III));
		});
	});

});

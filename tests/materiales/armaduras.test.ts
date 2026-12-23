import Actor from '../../src/entidades/Actor';
import { resolverAtaque } from '../../src/entidades/combate';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import { armaduraEn, partesQueCubre } from '../../src/entidades/cuerpo';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { dadosFijos } from '../dadosFijos';
import { actorEn, excavarArea } from '../entidades/AI-states/mapaDePrueba';

/** Las armaduras y los escudos (spec `specs/archivo/60-materiales-y-equipo.md`, punto 4). */

const definicion = (id: string): ReturnType<typeof EntidadFactory.obtenerDefinicion> => EntidadFactory.obtenerDefinicion(id as IdEntidad);
const BRAZOS = ['left_arm', 'right_arm'];
const PIERNAS = ['left_leg', 'right_leg'];

function ponerle(id: string): void {
	ponerEquipo(jugador, EntidadFactory.crearItem(id as IdEntidad));
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('armaduras');
	Mapa.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 20, 20);
	jugador = actorEn('player', 10, 10);
});

test.each([
	['gambeson', 'torso', ['torso', ...BRAZOS], 1, 1, 6],
	['padded_hood', 'cabeza', ['head'], 1, 0, 4],
	['leather_bracers', 'brazos', BRAZOS, 1, 0, 1],
	['hardened_leather_cuirass', 'torso', ['torso'], 2, 2, 2],
	['bronze_helm', 'cabeza', ['head'], 2, 1, 1],
	['chain_coif', 'cabeza', ['head'], 2, 1, 1],
	['chain_leggings', 'piernas', PIERNAS, 2, 2, 1],
	['brigandine', 'torso', ['torso', ...BRAZOS], 4, 4, 3],
	['steel_helm', 'cabeza', ['head'], 3, 1, 1],
	['steel_gauntlets', 'brazos', BRAZOS, 3, 1, 1],
	['steel_greaves', 'piernas', PIERNAS, 3, 2, 1],
	['plate_armor', 'torso', ['torso', ...BRAZOS], 6, 6, 2],
	['mithril_shirt', 'torso', ['torso', ...BRAZOS], 5, 1, 1],
	['orichalcum_circlet', 'cabeza', ['head'], 1, 0, 0],
	['orichalcum_robe', 'torso', ['torso', ...BRAZOS, ...PIERNAS], 2, 0, 5],
	['adamantine_plate', 'torso', ['torso', ...BRAZOS], 8, 6, 2],
	['adamantine_helm', 'cabeza', ['head'], 5, 1, 1],
] as [string, string, string[], number, number, number][])('%s (ARMD-1) | va en %s y protege, estorba y abriga lo suyo', (id, ranura, cubre, armadura, estorbo, abrigo) => {
	const item = definicion(id);

	expect(item.armaduraComp).toMatchObject({ ranura, armadura });
	expect([item.armaduraComp.estorbo ?? 0, item.armaduraComp.abrigo ?? 0]).toEqual([estorbo, abrigo]);
	expect(partesQueCubre(item).map((parte) => parte.id).sort()).toEqual([...cubre].sort());
	expect(item.durabilidad).toBeGreaterThan(0);
	expect(RegistroDeRecetas.existe(id)).toBe(true);
});

test.each([
	['buckler', 1, 0], ['wooden_shield', 2, 1], ['kite_shield', 3, 2], ['pavise', 5, 4], ['adamantine_shield', 5, 2],
])('%s (ARMD-2) | da %i de esquiva y estorba %i', (id, esquiva, estorbo) => {
	const { armaduraComp } = definicion(id);

	expect(armaduraComp).toMatchObject({ ranura: 'manoSecundaria', skill: 'shields', modificadores: [{ stat: 'esquiva', tipo: 'suma', valor: esquiva }] });
	expect(armaduraComp.cubre).toBeUndefined();
	expect(armaduraComp.estorbo ?? 0).toBe(estorbo);
});

test('la cota de malla | cubre el torso y los brazos', () => {
	expect(partesQueCubre(definicion('chain_mail')).map(({ id }) => id).sort()).toEqual(['left_arm', 'right_arm', 'torso']);
});

test('con la armadura de placas | un golpe en el torso resta 6 y la esquiva baja 6 por el estorbo', () => {
	const esquiva = Stats.valor(jugador, 'esquiva');
	const bandido = actorEn('bandit', 11, 10);
	ponerle('plate_armor');

	expect(armaduraEn(jugador, 'torso')).toBe(6);
	expect(resolverAtaque(bandido, jugador, dadosFijos({ tirada: 10 })).absorbido).toBe(6);
	expect(Stats.valor(jugador, 'esquiva')).toBe(esquiva - 6);
});

test('la túnica de oricalco | no baja lanzarHechizos por el estorbo y suma 10; con la diadema, 15', () => {
	const antes = { lanzar: Stats.valor(jugador, 'lanzarHechizos'), mana: Stats.valor(jugador, 'manaMaximo') };

	ponerle('orichalcum_robe');
	expect(Stats.valor(jugador, 'estorbo')).toBe(0);
	expect(Stats.valor(jugador, 'lanzarHechizos')).toBe(antes.lanzar + 10);
	expect(Stats.valor(jugador, 'manaMaximo')).toBe(antes.mana + 10);

	ponerle('orichalcum_circlet');
	expect(Stats.valor(jugador, 'lanzarHechizos')).toBe(antes.lanzar + 15);
	expect(Stats.valor(jugador, 'manaMaximo')).toBe(antes.mana + 15);
});

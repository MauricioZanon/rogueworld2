import type Actor from '../../../src/entidades/Actor';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import { ponerEquipo } from '../../../src/entidades/equipo';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { Stats } from '../../../src/entidades/stats/stats';
import { ATRIBUTOS, STATS_DERIVADOS } from '../../../src/entidades/stats/tipos';
import { reiniciarEstadoDePartida } from '../../../src/utils/partida/reiniciarPartida';
import RNG from '../../../src/utils/RNG/RNG';
import { jugadorDePerfil } from '../../balance/perfiles';

/**
 * `Stats.valor` hace la cuenta sin armar la explicación (BSV-3 de `specs/archivo/65-balance-de-supervivencia.md`): tiene que dar siempre lo mismo
 * que `Stats.explicar`, que es lo que lee el jugador.
 */

const iguales = (actor: Actor): void => {
	[...ATRIBUTOS, ...STATS_DERIVADOS].forEach((stat) => expect({ stat, valor: Stats.valor(actor, stat) }).toEqual({ stat, valor: Stats.explicar(actor, stat).valor }));
};

beforeEach(() => {
	RNG.setSemilla('valor sin explicar');
	reiniciarEstadoDePartida();
});

test.each([1, 2, 3, 4, 5, 6, 7, 8])('el perfil de nivel %i, sano, cansado y herido | dan lo mismo', (nivel) => {
	const jugador = jugadorDePerfil(nivel);
	iguales(jugador);
	['bleeding', 'infected', 'poisoned', 'stomach_sick', 'very_hungry', 'fractured'].forEach((efecto) => Efectos.aplicar(jugador, efecto));
	iguales(jugador);
	jugador.statsComp.salud.actual = 3;
	jugador.stamina = 1;
	iguales(jugador);
});

test.each(['deer', 'wolf', 'guard', 'merchant', 'goblin', 'zombie'] as const)('%s | dan lo mismo', (id) => {
	iguales(EntidadFactory.crearEntidad(id));
});

test('con un escudo y un arma de dos manos | dan lo mismo', () => {
	const jugador = jugadorDePerfil(4);
	ponerEquipo(jugador, EntidadFactory.crearItem('short_bow'));
	iguales(jugador);
	Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'prueba', stat: 'esquiva', tipo: 'multiplicador', valor: 1.5 });
	iguales(jugador);
});

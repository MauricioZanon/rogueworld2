import Actor from '../../../src/entidades/Actor';
import Acciones from '../../../src/entidades/acciones/Acciones';
import { DISTANCIA_DE_ACECHO, acecha, debeAcechar, manadaDe } from '../../../src/entidades/AI-states/manada';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import RNG from '../../../src/utils/RNG/RNG';
import { dadosFijos } from '../../dadosFijos';
import { conTodoIluminado } from '../../luzDePrueba';
import { actorEn, conVida, distancia, excavarArea, tile, turno } from './mapaDePrueba';

conTodoIluminado();

/** Las manadas (spec `specs/archivo/51-ia-tactica.md`, punto 2). */

function escuchar<T extends keyof EventosDeJuego>(evento: T): EventosDeJuego[T][] {
	const recibidos: EventosDeJuego[T][] = [];
	Eventos.suscribir(evento, (datos) => recibidos.push(datos));
	return recibidos;
}

function lobo(x: number, y: number): Actor {
	const actor = actorEn('wolf', x, y);
	actor.aiComp.estadoActual = 'combat';
	actor.aiComp.ultimaPosicionVista = { ...jugador.posicion };
	return actor;
}

/** Con la mitad de la vida. */
function malherido(actor: Actor): Actor {
	return conVida(actor, Math.floor(Stats.valor(actor, 'saludMaxima') / 2));
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('manada');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 24, 14);
	jugador = actorEn('player', 4, 7);
});

describe('manadaDe (IAM-1)', () => {

	test('los de su misma definición a 8 tiles o menos que ve | sin él, ni los de otra definición, ni los que huyen', () => {
		const uno = lobo(8, 7);
		const cerca = lobo(16, 7);
		lobo(17, 7);
		actorEn('bear', 9, 9);
		lobo(9, 5).aiComp.estadoActual = 'flee';

		expect(manadaDe(uno)).toEqual([cerca]);
	});

	test('un oso | no tiene manada', () => {
		const oso = actorEn('bear', 8, 7);
		actorEn('bear', 9, 7);

		expect(manadaDe(oso)).toEqual([]);
	});

});

describe('acechar y atacar juntos (IAM-2)', () => {

	// Los suyos están a 10 tiles del jugador, y a menos de 8 de él: más lejos, no son su manada.
	test('un lobo solo frente al jugador, con su manada lejos | acecha; al llegar los otros, atacan juntos', () => {
		const ataques = escuchar('ataque');
		const cierran = escuchar('manadaAtaca');
		const primero = lobo(8, 7);
		const otros = [lobo(14, 6), lobo(14, 8)];

		for (let i = 0; i < 4; i++) {
			turno(primero);
			expect(distancia(primero, jugador)).toBe(DISTANCIA_DE_ACECHO);
			expect(acecha(primero)).toBe(true);
		}
		expect(ataques).toEqual([]);

		for (let i = 0; i < 12; i++) [primero, ...otros].forEach((actor) => turno(actor));
		expect(cierran).toHaveLength(1);
		expect([primero, ...otros].map(acecha)).toEqual([false, false, false]);
		expect(new Set(ataques.map(({ atacante }) => atacante))).toEqual(new Set([primero, ...otros]));
	});

	test('de los dos lados del jugador | se juntan dando la vuelta, sin acercarse', () => {
		Mapa.obtenerTile(jugador.posicion).actor = null;
		tile(12, 7).actor = jugador;
		const oeste = lobo(8, 7);
		const este = lobo(16, 7);
		const cierran = escuchar('manadaAtaca');

		for (let i = 0; i < 10 && !cierran.length; i++) {
			[oeste, este].forEach((actor) => turno(actor));
			if (!cierran.length) expect(Math.min(distancia(oeste, jugador), distancia(este, jugador))).toBe(DISTANCIA_DE_ACECHO);
		}

		expect(cierran).toHaveLength(1);
	});

	test('sin nadie de los suyos a la vista | ataca como siempre', () => {
		const solo = lobo(7, 7);

		turno(solo);

		expect(acecha(solo)).toBe(false);
		expect(distancia(solo, jugador)).toBe(2);
	});

	test('un acechador al que atacan | ataca', () => {
		const primero = lobo(8, 7);
		lobo(14, 6);
		turno(primero);
		expect(acecha(primero)).toBe(true);

		Acciones.atacar(jugador, Mapa.obtenerTile(primero.posicion), dadosFijos({ acierto: 0.999 }));
		expect(debeAcechar(primero, jugador)).toBe(false);
		turno(primero);
		expect(distancia(primero, jugador)).toBeLessThan(DISTANCIA_DE_ACECHO);
	});

});

describe('retirarse juntos (IAM-3)', () => {

	function manadaDeCuatro(): Actor[] {
		const manada = [lobo(5, 7), lobo(5, 6), lobo(5, 8), lobo(6, 7)];
		manada.forEach((actor) => debeAcechar(actor, jugador));
		return manada;
	}

	test('muertos dos lobos de cuatro | los otros dos huyen, y avisan', () => {
		const [a, b, c, d] = manadaDeCuatro();
		const avisos = escuchar('aviso');
		Acciones.morir(a);
		turno(c);
		expect(c.aiComp.estadoActual).toBe('combat');

		Acciones.morir(b);
		turno(c);

		expect([c, d].map((actor) => actor.aiComp.estadoActual)).toEqual(['flee', 'flee']);
		expect(avisos).toEqual([{ actor: c, avisados: [d], motivo: 'manada' }]);
		expect(distancia(c, jugador)).toBeGreaterThan(1);
	});

	test('uno muerto y uno malherido | también', () => {
		const [a, b, c, d] = manadaDeCuatro();
		Acciones.morir(a);
		malherido(b);

		turno(c);

		expect([b, c, d].map((actor) => actor.aiComp.estadoActual)).toEqual(['flee', 'flee', 'flee']);
	});

	test('el malherido que se retiró | se queda escondido hasta reponerse; el sano vuelve a andar tranquilo', () => {
		const herido = malherido(lobo(20, 2));
		const sano = lobo(20, 12);
		[herido, sano].forEach((actor) => {
			actor.aiComp.estadoActual = 'flee';
		});
		tile(4, 7).actor = null;
		EventManager.quitar(jugador);

		turno(herido);
		turno(sano);

		expect(herido.aiComp.estadoActual).toBe('flee');
		expect(sano.aiComp.estadoActual).toBe('idle');
	});

	test('guardar y cargar | sigue en combate, y la manada la deduce de nuevo', () => {
		const [a] = manadaDeCuatro();

		const copia = deserializar(JSON.parse(JSON.stringify(serializar(a))));

		expect(copia.aiComp.estadoActual).toBe('combat');
		expect(copia.aiComp.enManada).toBeUndefined();
	});

});

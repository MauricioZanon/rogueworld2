import Entidad from '../../src/entidades/Entidad';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import { Stats } from '../../src/entidades/stats/stats';
import { distanciaEntre } from '../../src/mapa/Posicion';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import RNG from '../../src/utils/RNG/RNG';
import { Arena, crearArena, pelear } from './arena';
import { frente } from './BotAI';

/** Los bots (HBB de `specs/archivo/48-herramientas-de-balance.md`). */

afterAll(() => {
	usarLuzNatural(null);
});

afterEach(() => {
	Eventos.reiniciar();
});

/** Un turno del jugador: los demás actúan hasta que le toca, y después actúa su bot. */
function turnoDelJugador(): void {
	EventManager.avanzar();
	EventManager.accionDelJugador((jugador) => jugador.aiComp.estados[jugador.aiComp.estadoActual].actuar(jugador));
}

/** A quién ataca el jugador, en orden. */
function anotarAtaquesDelJugador(arena: Arena): Entidad[] {
	const atacados: Entidad[] = [];
	Eventos.suscribir('ataque', ({ atacante, objetivo }) => {
		if (atacante === arena.jugador) atacados.push(objetivo);
	});
	return atacados;
}

describe('dos goblins y una venda (HBB-2, HBB-3)', () => {

	/** Uno cerca y otro lejos; el jugador sangra con un tercio de la vida y lleva tres vendas (el perfil de nivel 1). */
	function arenaConDosGoblins(politica: 'temerario' | 'prudente'): Arena {
		RNG.setSemilla('dos goblins');
		const arena = crearArena({ politica, enemigos: [{ id: 'goblin', x: 5, y: 7 }, { id: 'goblin', x: 13, y: 7 }] });
		arena.jugador.statsComp.salud.actual = Math.floor(Stats.valor(arena.jugador, 'saludMaxima') / 3);
		Efectos.aplicar(arena.jugador, 'bleeding');
		return arena;
	}

	test('el temerario | ataca primero al más cercano y nunca usa la venda', () => {
		const arena = arenaConDosGoblins('temerario');
		const [cercano] = arena.enemigos;
		const atacados = anotarAtaquesDelJugador(arena);

		const resultado = pelear(arena);

		expect(atacados[0]).toBe(cercano);
		expect(resultado.consumibles).toEqual({});
	});

	test('el prudente | con poca vida y sangrando, usa la venda', () => {
		const arena = arenaConDosGoblins('prudente');
		// Sin las hierbas, que curan más.
		const { inventarioComp } = arena.jugador;
		inventarioComp.items = inventarioComp.items.filter((item) => item.idDefinicion !== 'healing_herb');

		turnoDelJugador();

		expect(Efectos.tiene(arena.jugador, 'bleeding')).toBe(false);
		expect(arena.jugador.inventarioComp.items.find((item) => item.idDefinicion === 'bandage')?.cantidad).toBe(2);
	});

});

describe('un oso de las cavernas con el perfil de nivel 1 (HBB-3)', () => {

	function distanciaAlOsoDespuesDeUnTurno(politica: 'temerario' | 'prudente'): { antes: number, despues: number } {
		RNG.setSemilla('oso');
		const arena = crearArena({ politica, posicionDelJugador: { x: 4, y: 7 }, enemigos: [{ id: 'cave_bear', x: 13, y: 7 }], salidas: [{ x: -1, y: 7 }] });
		const [oso] = arena.enemigos;
		const antes = distanciaEntre(arena.jugador.posicion, oso.posicion);
		// Solo el jugador: el oso queda donde está.
		EventManager.accionDelJugador((jugador) => jugador.aiComp.estados[jugador.aiComp.estadoActual].actuar(jugador));
		return { antes, despues: distanciaEntre(arena.jugador.posicion, oso.posicion) };
	}

	test('el prudente, con una salida | se aleja', () => {
		const { antes, despues } = distanciaAlOsoDespuesDeUnTurno('prudente');

		expect(despues).toBeGreaterThan(antes);
	});

	test('el temerario | va hacia él', () => {
		const { antes, despues } = distanciaAlOsoDespuesDeUnTurno('temerario');

		expect(despues).toBeLessThan(antes);
	});

	test('el temerario | lo ataca', () => {
		RNG.setSemilla('oso');
		const arena = crearArena({ politica: 'temerario', enemigos: ['cave_bear'] });
		const atacados = anotarAtaquesDelJugador(arena);

		pelear(arena);

		expect(atacados).toContain(arena.enemigos[0]);
	});

});

describe('una puerta a 3 tiles y tres goblins (HBB-3)', () => {

	/** Una pared de norte a sur en x = 4 con una puerta abierta en el medio; el jugador del lado oeste, a 3 tiles de ella. */
	function arenaConPuerta(): { arena: Arena, puerta: { x: number, y: number } } {
		RNG.setSemilla('puerta');
		const arena = crearArena({
			politica: 'prudente',
			enemigos: [{ id: 'goblin', x: 12, y: 5 }, { id: 'goblin', x: 12, y: 7 }, { id: 'goblin', x: 12, y: 9 }],
		});
		for (let y = 0; y < arena.alto; y++) arena.terreno(4, y, y === 7 ? 'open_door' : 'dirt_wall');
		return { arena, puerta: { x: 4, y: 7 } };
	}

	test('el frente | detrás de la puerta le puede pegar uno solo; en la sala abierta, varios', () => {
		const { arena } = arenaConPuerta();

		expect(frente(arena.jugador, arena.tile(3, 7), arena.enemigos)).toBe(1);
		expect(frente(arena.jugador, arena.tile(4, 7), arena.enemigos)).toBe(3);
		expect(frente(arena.jugador, arena.tile(10, 7), arena.enemigos)).toBeGreaterThan(3);
	});

	test('el prudente | pelea desde la puerta: cada golpe que da, lo da en ella o al lado', () => {
		const { arena, puerta } = arenaConPuerta();
		const desde: number[] = [];
		Eventos.suscribir('ataque', ({ atacante, objetivo, tipo }) => {
			// Sin contar lo que arroja mientras se acercan ni a los que persigue porque huyen.
			if (atacante === arena.jugador && tipo === 'cuerpoACuerpo' && objetivo.aiComp.estadoActual !== 'flee') desde.push(distanciaEntre(atacante.posicion, arena.posicion(puerta.x, puerta.y)));
		});

		pelear(arena);

		expect(desde.length).toBeGreaterThan(0);
		desde.forEach((distancia) => expect(distancia).toBeLessThanOrEqual(1));
	});

});

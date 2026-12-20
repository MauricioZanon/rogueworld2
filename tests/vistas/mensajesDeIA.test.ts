import { yaLoDescubrio } from '../sigiloDePrueba';
import Acciones from '../../src/entidades/acciones/Acciones';
import { Rastro } from '../../src/entidades/AI-states/rastro';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { Stats } from '../../src/entidades/stats/stats';
import { fijarStamina } from '../../src/entidades/stamina';
import Mapa from '../../src/mapa/Mapa';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { IdEntidad } from '../../src/types/types';
import RNG from '../../src/utils/RNG/RNG';
import { describirTile } from '../../src/vistas/gamescreen/utils/describirTile';
import { escucharIA } from '../../src/vistas/gamescreen/utils/mensajesDeIA';
import { escucharItems } from '../../src/vistas/gamescreen/utils/mensajesDeItems';
import { actorEn, conVida, excavarArea, levantarPared, tile, turno } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Lo que la consola cuenta de la IA (spec `specs/archivo/14-ia-ampliada.md`, punto 5). */

function texto(): string[] {
	return useStore.getState().mensajesConsola.map((mensaje) => mensaje.getMensaje().map((parte) => parte.texto).join(''));
}

let jugador: Actor;
let dejarDeEscuchar: () => void;

beforeEach(() => {
	RNG.setSemilla('mensajes de la IA');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 30, 6);
	jugador = actorEn('player', 2, 3);
	useStore.getState().usarComoPlayer(jugador);
	useStore.setState({ mensajesConsola: [] });
	const dejarIA = escucharIA();
	const dejarItems = escucharItems();
	dejarDeEscuchar = () => {
		dejarIA();
		dejarItems();
	};
});

afterEach(() => dejarDeEscuchar());

function verDesdeElJugador(): void {
	calcularFOV(jugador);
}

describe('lo que usan los demás (IAI-1)', () => {

	test('un goblin visible bebe una poción | The goblin drinks a healing potion.', () => {
		const goblin = conVida(actorEn('goblin', 6, 3), 3);
		const pocion = agregarAlInventario(goblin, EntidadFactory.crearItem('healing_potion'));
		verDesdeElJugador();

		Acciones.usar(goblin, pocion);

		expect(texto()).toEqual(['The goblin drinks a healing potion.']);
	});

	test('un goblin visible come una baya | The goblin eats a berry.', () => {
		const goblin = conVida(actorEn('goblin', 6, 3), 3);
		const baya = agregarAlInventario(goblin, EntidadFactory.crearItem('berry' as IdEntidad, 2));
		verDesdeElJugador();

		Acciones.usar(goblin, baya);

		expect(texto()).toEqual(['The goblin eats a berry.']);
	});

	test('el chamán cura a un goblin | The goblin shaman uses a healing herb on the goblin.', () => {
		const chaman = actorEn('goblin_shaman', 6, 3);
		const goblin = conVida(actorEn('goblin', 7, 3), 3);
		const hierba = chaman.inventarioComp.items.find((item) => item.idDefinicion === 'healing_herb');
		verDesdeElJugador();

		Acciones.usar(chaman, hierba, goblin);

		expect(texto()).toEqual(['The goblin shaman uses a healing herb on the goblin.']);
	});

	test('un goblin que el jugador no ve | nada', () => {
		levantarPared(4, 0, 6);
		const goblin = conVida(actorEn('goblin', 6, 3), 3);
		const pocion = agregarAlInventario(goblin, EntidadFactory.crearItem('healing_potion'));
		verDesdeElJugador();

		Acciones.usar(goblin, pocion);

		expect(texto()).toEqual([]);
	});

});

describe('huir y avisar (IAI-2)', () => {

	test('un goblin visible empieza a huir | The goblin flees!', () => {
		const goblin = conVida(actorEn('goblin', 4, 3), 3);
		goblin.aiComp.estadoActual = 'combat';
		verDesdeElJugador();

		turno(goblin);

		expect(texto()).toEqual(['The goblin flees!']);
	});

	test('un goblin visible ve al jugador | The goblin shouts for help!', () => {
		const goblin = yaLoDescubrio(actorEn('goblin', 8, 3));
		verDesdeElJugador();

		turno(goblin);

		expect(texto()).toEqual(['The goblin shouts for help!']);
	});

	test('un goblin que no ve grita a 8 tiles o menos del jugador | You hear a shout.', () => {
		levantarPared(4, 0, 6);
		const goblin = yaLoDescubrio(actorEn('goblin', 9, 3));
		actorEn('zombie', 11, 3);
		verDesdeElJugador();

		turno(goblin);

		expect(goblin.aiComp.estadoActual).toBe('combat');
		expect(texto()).toEqual(['You hear a shout.']);
	});

	test('un grito lejos del jugador y que no ve | nada', () => {
		levantarPared(4, 0, 6);
		const goblin = yaLoDescubrio(actorEn('goblin', 20, 3));
		actorEn('zombie', 22, 3);
		verDesdeElJugador();

		turno(goblin);

		expect(goblin.aiComp.estadoActual).toBe('combat');
		expect(texto()).toEqual([]);
	});

});

describe('la táctica (IAU-2 de `specs/archivo/51-ia-tactica.md`)', () => {

	afterEach(() => jest.restoreAllMocks());

	function lobosEnCombate(...donde: [number, number][]): Actor[] {
		return donde.map(([x, y]) => {
			const lobo = actorEn('wolf', x, y);
			lobo.aiComp.estadoActual = 'combat';
			return lobo;
		});
	}

	test('la manada se junta y ataca | The wolves close in., una vez, con los lobos resaltados', () => {
		const lobos = lobosEnCombate([7, 2], [7, 3], [7, 4]);
		verDesdeElJugador();

		lobos.forEach((lobo) => turno(lobo));

		expect(texto().filter((linea) => linea.includes('wolves'))).toEqual(['The wolves close in.']);
		expect(useStore.getState().mensajesConsola[0].getMensaje().map((parte) => parte.texto)).toContain('wolves');
	});

	test('la manada se retira | The wolves break off and flee., sin gritos', () => {
		const [uno, dos] = lobosEnCombate([4, 3], [5, 3]);
		verDesdeElJugador();
		turno(uno);
		useStore.setState({ mensajesConsola: [] });
		conVida(dos, Math.floor(Stats.valor(dos, 'saludMaxima') / 2));

		turno(uno);

		expect(texto()).toEqual(['The wolves break off and flee.']);
	});

	test('descubre a una araña | You spot a giant spider lurking!', () => {
		actorEn('giant_spider', 4, 3);
		verDesdeElJugador();
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0);

		EventManager.avanzar();
		EventManager.accionDelJugador(Acciones.esperar);

		expect(texto()).toEqual(['You spot a giant spider lurking!']);
	});

	test('se choca con ella | You stumble into a giant spider!', () => {
		actorEn('giant_spider', 3, 3);
		verDesdeElJugador();

		Acciones.bump(jugador, { x: 1, y: 0 });

		expect(texto()).toEqual(['You stumble into a giant spider!']);
	});

	test('un rastreador que no ve encuentra el rastro | Something is following your trail., una sola vez', () => {
		const lobo = actorEn('wolf', 28, 3);
		lobo.aiComp.estadoActual = 'searching';
		levantarPared(20, 0, 6);
		verDesdeElJugador();
		[27, 26, 25].forEach((x, orden) => Rastro.dejarRastro(tile(x, 3).posicion, orden));

		turno(lobo);
		turno(lobo);

		expect(texto()).toEqual(['Something is following your trail.']);
	});

});

describe('describirTile (IAU-1 de `specs/archivo/51-ia-tactica.md`)', () => {

	function descripcion(actor: Actor): string {
		return describirTile(Mapa.obtenerTile(actor.posicion), jugador.visionComp, jugador)[0];
	}

	test('un lobo que acecha | stalking', () => {
		const lobo = actorEn('wolf', 6, 3);
		actorEn('wolf', 13, 3);
		lobo.aiComp.estadoActual = 'combat';
		verDesdeElJugador();
		turno(lobo);

		expect(descripcion(lobo)).toContain('stalking');
	});

	test('un lobo que busca | tracking you; un goblin, no', () => {
		const lobo = actorEn('wolf', 6, 3);
		const goblin = actorEn('goblin', 6, 5);
		[lobo, goblin].forEach((actor) => {
			actor.aiComp.estadoActual = 'searching';
		});
		verDesdeElJugador();

		expect(descripcion(lobo)).toContain('tracking you');
		expect(descripcion(goblin)).not.toContain('tracking you');
	});

	test('un goblin sin aliento | winded', () => {
		const goblin = actorEn('goblin', 6, 3);
		verDesdeElJugador();
		expect(descripcion(goblin)).not.toContain('winded');

		fijarStamina(goblin, 1);

		expect(descripcion(goblin)).toContain('winded');
	});

	test('un murciélago en su refugio, de día | hiding', () => {
		const murcielago = actorEn('giant_bat', 6, 3, 0);
		tile(6, 3, 0).terreno = EntidadFactory.obtenerDefinicion('wooden_floor');

		expect(describirTile(tile(6, 3, 0), { rango: 9, tilesVisibles: new Set([tile(6, 3, 0)]) }, jugador)[0]).toContain('hiding');
		expect(murcielago.aiComp.estadoActual).toBe('idle');
	});

});

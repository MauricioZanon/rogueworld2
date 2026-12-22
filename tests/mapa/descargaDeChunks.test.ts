import AIState from '../../src/entidades/AI-states/AIState';
import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import Entidad from '../../src/entidades/Entidad';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Fuego } from '../../src/entidades/fuego/Fuego';
import { contenidoNatural } from '../../src/mapa/builder/ChunkFactory';
import { ChunksDescargados } from '../../src/mapa/chunksDescargados';
import Mapa from '../../src/mapa/Mapa';
import { ChunkPos, PosicionLocal } from '../../src/mapa/Posicion';
import { serializarChunks } from '../../src/mapa/serializacionMapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import RNG from '../../src/utils/RNG/RNG';

/** Spec `specs/archivo/52-partidas-largas.md`, punto 1: descargar los chunks lejanos. */

function en(cx: number, cy: number, cz = 0, tx = 12, ty = 12): PosicionLocal {
	return { cx, cy, cz, tx, ty };
}

function colocar(entidad: Entidad, posicion: PosicionLocal): void {
	const tile = Mapa.obtenerTile(posicion);
	tile.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
	tile.feature = null;
	tile.actor = null;
	tile.actor = entidad;
}

/** Un turno del jugador que lo lleva a esa posición; después actúan los demás. */
function llevarJugador(jugador: Entidad, posicion: PosicionLocal): void {
	EventManager.avanzar();
	const hecha = EventManager.accionDelJugador(() => {
		Mapa.obtenerTile(jugador.posicion).actor = null;
		colocar(jugador, posicion);
		return true;
	});
	expect(hecha).toBe(true);
	EventManager.avanzar();
}

/** El jugador viaja chunk por chunk (un turno en cada uno) hasta `hasta` chunks al este, en su fila. */
function viajarAlEste(jugador: Entidad, desde: number, hasta: number): void {
	const paso = hasta > desde ? 1 : -1;
	for (let cx = desde + paso; cx !== hasta + paso; cx += paso) llevarJugador(jugador, en(cx, 0));
}

/** Un goblin quieto en esa posición, que cuenta sus acciones. */
function crearGoblin(posicion: PosicionLocal): { goblin: Actor; acciones: () => number } {
	const goblin = EntidadFactory.crearEntidad('goblin');
	let acciones = 0;
	const estado: AIState = { actuar: () => {
		acciones++;
		return true;
	} };
	goblin.aiComp.estados.idle = estado;
	colocar(goblin, posicion);
	return { goblin, acciones: () => acciones };
}

function cargados(): ChunkPos[] {
	return Mapa.obtenerChunksGenerados().map((chunk) => chunk.posicion);
}

const FOGATA = en(0, 0, 0, 15, 12);

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('descargar');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
	colocar(jugador, en(0, 0));
	EventManager.actualizarCercania();
});

describe('descargar los chunks lejanos (PLD-1, PLD-2)', () => {

	test('el jugador viaja 10 chunks al este | los del inicio ya no están cargados, y la fogata queda en ChunksDescargados', () => {
		Mapa.obtenerTile(FOGATA).feature = EntidadFactory.obtenerDefinicion('campfire');

		viajarAlEste(jugador, 0, 10);

		expect(Mapa.existeChunk(en(0, 0))).toBe(false);
		const diferencia = ChunksDescargados.obtener(en(0, 0));
		expect(diferencia?.tiles).toContainEqual(expect.objectContaining({ tx: 15, ty: 12, feature: 'campfire' }));
	});

	test('después de viajar | solo quedan cargados chunks a RADIO_DE_CARGA o menos del jugador', () => {
		// Varios chunks cargados alrededor del inicio, como los que deja el FOV.
		for (let cx = -3; cx <= 3; cx++) for (let cy = -3; cy <= 3; cy++) Mapa.obtenerChunk({ cx, cy, cz: 0 });

		viajarAlEste(jugador, 0, 25);

		const lejos = cargados().filter(({ cx, cy, cz }) => cz !== 0 || Math.max(Math.abs(cx - 25), Math.abs(cy)) > Mapa.RADIO_DE_CARGA);
		expect(lejos).toEqual([]);
	});

	test('una llamada | descarga como mucho CHUNKS_POR_DESCARGA, los más lejanos primero', () => {
		[1, 5, 6, 7, 8, 9, 10].forEach((cx) => Mapa.obtenerChunk({ cx, cy: 0, cz: 0 }));

		const descargados = Mapa.descargarLejanos({ cx: 0, cy: 0, cz: 0 });

		expect(descargados).toBe(Mapa.CHUNKS_POR_DESCARGA);
		const restantes = cargados().map(({ cx }) => cx).sort((a, b) => a - b);
		expect(restantes).toEqual([0, 1, 5, 6]);
	});

	test('un chunk de otro nivel | se descarga aunque esté debajo del jugador', () => {
		Mapa.obtenerChunk({ cx: 0, cy: 0, cz: 1 });

		Mapa.descargarLejanos({ cx: 0, cy: 0, cz: 0 });

		expect(Mapa.existeChunk({ cx: 0, cy: 0, cz: 1 })).toBe(false);
	});

	test('un chunk sin modificar | solo se borra: no queda en ChunksDescargados', () => {
		Mapa.obtenerChunk({ cx: 9, cy: 0, cz: 0 });

		Mapa.descargarLejanos({ cx: 0, cy: 0, cz: 0 });

		expect(Mapa.existeChunk({ cx: 9, cy: 0, cz: 0 })).toBe(false);
		expect(ChunksDescargados.obtener({ cx: 9, cy: 0, cz: 0 })).toBeUndefined();
	});

	test('un chunk con un fuego que se propaga | no se descarga', () => {
		const tile = Mapa.obtenerTile(en(9, 0));
		tile.terreno = EntidadFactory.obtenerDefinicion('grass_floor');
		tile.feature = null;
		expect(Fuego.prender(tile)).toBe(true);

		Mapa.descargarLejanos({ cx: 0, cy: 0, cz: 0 });

		expect(Mapa.existeChunk(en(9, 0))).toBe(true);
	});

	test('reiniciar | vacía ChunksDescargados', () => {
		Mapa.obtenerTile(en(9, 0)).feature = EntidadFactory.obtenerDefinicion('campfire');
		Mapa.descargarLejanos({ cx: 0, cy: 0, cz: 0 });
		expect(ChunksDescargados.cantidad()).toBe(1);

		Mapa.reiniciar();

		expect(ChunksDescargados.cantidad()).toBe(0);
	});

});

describe('volver a un chunk descargado (PLD-3)', () => {

	test('volver al inicio | la fogata está en su lugar, y la diferencia deja de estar en el almacén', () => {
		Mapa.obtenerTile(FOGATA).feature = EntidadFactory.obtenerDefinicion('campfire');
		viajarAlEste(jugador, 0, 10);

		viajarAlEste(jugador, 10, 0);

		expect(Mapa.obtenerTile(FOGATA).feature?.id).toBe('campfire');
		expect(ChunksDescargados.obtener(en(0, 0))).toBeUndefined();
	});

	test('un item que se soltó | vuelve con su idInstancia', () => {
		const pan = EntidadFactory.crearItem('bread');
		Mapa.obtenerTile(FOGATA).agregarItem(pan);
		Mapa.descargarLejanos({ cx: 9, cy: 0, cz: 0 });
		expect(Mapa.existeChunk(en(0, 0))).toBe(false);

		const items = Mapa.obtenerTile(FOGATA).items;

		expect(items.map((item) => [item.id, item.idInstancia])).toEqual([['bread', pan.idInstancia]]);
	});

	test('los actores dormidos de un chunk descargado | siguen en el EventManager y despiertan al volver', () => {
		const { goblin, acciones } = crearGoblin(en(1, 0, 0, 3, 3));
		EventManager.actualizarCercania();
		expect(EventManager.obtenerCola()).toContain(goblin);

		viajarAlEste(jugador, 0, 10);
		expect(Mapa.existeChunk(en(1, 0))).toBe(false);
		expect(EventManager.estaDormido(goblin)).toBe(true);
		const antes = acciones();

		viajarAlEste(jugador, 10, 1);

		expect(EventManager.obtenerCola()).toContain(goblin);
		expect(Mapa.obtenerTile(en(1, 0, 0, 3, 3)).actor).toBe(goblin);
		EventManager.avanzar();
		EventManager.accionDelJugador(Acciones.esperar);
		EventManager.avanzar();
		expect(acciones()).toBeGreaterThan(antes);
	});

});

describe('consultas sin cargar (PLD-4)', () => {

	test('un chunk que nunca se cargó | el terreno de la semilla, sin generarlo', () => {
		const posicion = en(40, 40, 0, 3, 4);

		expect(Mapa.terrenoSinCargar(posicion)).toBe(contenidoNatural(posicion).terreno);
		expect(Mapa.existeChunk(posicion)).toBe(false);
	});

	test('un chunk descargado | el terreno de su diferencia, sin generarlo', () => {
		const posicion = en(9, 0, 0, 3, 4);
		Mapa.obtenerTile(posicion).terreno = EntidadFactory.obtenerDefinicion('stone_wall');
		Mapa.descargarLejanos({ cx: 0, cy: 0, cz: 0 });

		expect(Mapa.terrenoSinCargar(posicion).id).toBe('stone_wall');
		expect(Mapa.esTransitableSinCargar(posicion)).toBe(false);
		expect(Mapa.esTransitableSinCargar(en(9, 0, 0, 3, 5))).toBe(!contenidoNatural(en(9, 0, 0, 3, 5)).terreno.flags.has('INTRANSITABLE'));
		expect(Mapa.existeChunk(posicion)).toBe(false);
	});

	test('un chunk cargado | el terreno de su tile', () => {
		const posicion = en(0, 0, 0, 3, 4);
		Mapa.obtenerTile(posicion).terreno = EntidadFactory.obtenerDefinicion('dirt_floor');

		expect(Mapa.terrenoSinCargar(posicion).id).toBe('dirt_floor');
		expect(Mapa.esTransitableSinCargar(posicion, jugador)).toBe(true);
	});

});

describe('guardar y cargar (PLD-5)', () => {

	test('con chunks descargados | el guardado tiene sus diferencias y las de los cargados', () => {
		Mapa.obtenerTile(FOGATA).feature = EntidadFactory.obtenerDefinicion('campfire');
		viajarAlEste(jugador, 0, 10);
		Mapa.obtenerTile(en(10, 0, 0, 3, 3)).feature = EntidadFactory.obtenerDefinicion('campfire');

		const chunks = capturarPartida().chunks;

		expect(chunks.find((chunk) => chunk.cx === 0 && chunk.cy === 0 && chunk.cz === 0)?.tiles)
			.toContainEqual(expect.objectContaining({ tx: 15, ty: 12, feature: 'campfire' }));
		expect(chunks.find((chunk) => chunk.cx === 10 && chunk.cy === 0 && chunk.cz === 0)?.tiles)
			.toContainEqual(expect.objectContaining({ tx: 3, ty: 3, feature: 'campfire' }));
	});

	test('guardar con chunks descargados y cargar | conserva todas las diferencias, sin generar los lejanos', () => {
		Mapa.obtenerTile(FOGATA).feature = EntidadFactory.obtenerDefinicion('campfire');
		const { goblin } = crearGoblin(en(1, 0, 0, 3, 3));
		viajarAlEste(jugador, 0, 10);
		const antes = serializarChunks();
		const texto = JSON.stringify(capturarPartida());

		restaurarPartida(JSON.parse(texto));

		expect(serializarChunks()).toEqual(antes);
		expect(Mapa.existeChunk(en(0, 0))).toBe(false);
		expect(Mapa.existeChunk(en(1, 0))).toBe(false);
		expect(Mapa.obtenerTile(FOGATA).feature?.id).toBe('campfire');
		// El goblin dormido vuelve a su tile cuando se genera su chunk.
		const cargado = Mapa.obtenerTile(en(1, 0, 0, 3, 3)).actor as Actor;
		expect(cargado?.idInstancia).toBe(goblin.idInstancia);
	});

});

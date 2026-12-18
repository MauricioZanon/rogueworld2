import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { aprenderLaVariante, conoceLaVariante, presentacionDe } from '../../src/entidades/mapaDelMundo/variantes';
import { CHANCE_DE_SABER_LA_VARIANTE, escucharRumor, locacionDelRumor, rumorPara, sabeLaVariante } from '../../src/entidades/rumores';
import { construirRegion, Locacion, locacionDeLaRegion, usarVariantes } from '../../src/mapa/locaciones/locaciones';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal, obtenerLocal } from '../../src/mapa/Posicion';
import { RegionesConstruidas } from '../../src/mapa/regionesConstruidas';
import { useStore } from '../../src/store/store';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { capturarPartida, PartidaGuardada, restaurarPartida } from '../../src/utils/partida/guardado';
import { comenzarNuevaPartida } from '../../src/utils/partida/nuevaPartida';
import RNG from '../../src/utils/RNG/RNG';
import { CeldaDelMapa, celdasDelMapa, conocimientoDelMapa, describirChunk, leyendaDelMapa } from '../../src/vistas/gamescreen/controllers/controlMapa';
import { describirActividad } from '../../src/vistas/gamescreen/utils/describirActividad';

/** Qué variantes conoce el jugador y dónde se ve (spec `specs/archivo/47-variantes-de-locaciones.md`, punto 7). */

let jugador: Actor;

function empezar(variantes: Record<string, string>): void {
	usarVariantes(variantes);
	RNG.setSemilla('variantes conocidas');
	comenzarNuevaPartida();
	jugador = useStore.getState().player as Actor;
}

function cueva(): Locacion {
	return locacionDeLaRegion({ rx: 0, ry: -1 });
}

/** Un NPC con esa instancia, apenas afuera de la locación (hacia el inicio): habla de ella, que es la más cercana. */
function vecinoDe(locacion: Locacion, idInstancia: number): Actor {
	const { x, y } = obtenerGlobal(locacion.centro);
	return { idInstancia, posicion: obtenerLocal({ x, y: y - (Math.sign(y) * (locacion.tipo.radio + 1)), z: 0 }) } as unknown as Actor;
}

/** El primero que sabe (o no) la variante de la locación. */
function vecinoQue(sabe: boolean, locacion: Locacion): Actor {
	const vecino = Array.from({ length: 100 }, (_, i) => vecinoDe(locacion, i)).find((npc) => sabeLaVariante(npc, locacion) === sabe);
	expect(locacionDelRumor(vecino)).toBe(locacion);
	return vecino;
}

/** Una cueva que no es la del inicio. */
function otraCueva(): Locacion {
	for (let rx = -8; rx <= 8; rx++) {
		for (let ry = -8; ry <= 8; ry++) {
			const locacion = locacionDeLaRegion({ rx, ry });
			if (locacion?.tipo.id === 'cave' && !RegionesConstruidas.estaConstruida(locacion.region)) return locacion;
		}
	}
	throw new Error('No hay otra cueva');
}

function llevarA(x: number, y: number, z: number): void {
	const destino = Mapa.buscarTileLibreCercano(obtenerLocal({ x, y, z }));
	Mapa.obtenerTile(jugador.posicion).actor = null;
	destino.actor = jugador;
}

function guardada(): PartidaGuardada {
	return JSON.parse(JSON.stringify(capturarPartida())) as PartidaGuardada;
}

/** Como si el jugador hubiera visto la entrada. */
function recordarLaEntrada(locacion: Locacion): void {
	const { x, y } = obtenerGlobal(locacion.centro);
	jugador.visionComp.memoria.set(Mapa.obtenerTile(obtenerLocal({ x, y, z: 0 })), '>');
}

afterEach(() => usarVariantes(null));

describe('conocer la variante (VARI-1, VARI-1d)', () => {

	beforeEach(() => empezar({ cave: 'flooded_cave' }));

	test('al empezar no conoce ninguna | la presentación es la del tipo', () => {
		expect(jugador.variantesConocidas).toEqual([]);
		expect(presentacionDe(cueva(), jugador)).toEqual({ id: 'cave', nombre: 'cave', descripcion: RegistroDeLocaciones.obtener('cave').descripcion });
		expect(presentacionDe(cueva(), null).nombre).toBe('cave');
	});

	test('aprenderla | una sola vez, y la presentación pasa a ser la de la variante', () => {
		expect(aprenderLaVariante(jugador, cueva().region)).toBe(true);
		expect(aprenderLaVariante(jugador, cueva().region)).toBe(false);

		expect(jugador.variantesConocidas).toEqual([{ rx: 0, ry: -1 }]);
		expect(presentacionDe(cueva(), jugador)).toMatchObject({ id: 'flooded_cave', nombre: 'flooded cave', descripcion: cueva().variante.descripcion });
	});

	test('ver la entrada | no alcanza; bajar, sí', () => {
		const { x, y } = obtenerGlobal(cueva().centro);

		llevarA(x, y, 0);
		EventManager.actualizarCercania();
		expect(conoceLaVariante(jugador, cueva())).toBe(false);

		llevarA(x, y, 1);
		EventManager.actualizarCercania();
		expect(conoceLaVariante(jugador, cueva())).toBe(true);
	});

	test('guardar y cargar | conserva las conocidas', () => {
		aprenderLaVariante(jugador, cueva().region);

		const cargado = restaurarPartida(guardada());

		expect(cargado.variantesConocidas).toEqual([{ rx: 0, ry: -1 }]);
		expect(presentacionDe(cueva(), cargado).nombre).toBe('flooded cave');
	});

	test('un guardado de antes, adentro de la cueva de los goblins | Goblin cave', () => {
		empezar({ cave: 'goblin_cave' });
		const { x, y } = obtenerGlobal(cueva().centro);
		llevarA(x, y, 1);
		const datos = guardada();
		datos.locaciones = datos.locaciones.map(({ rx, ry }) => ({ rx, ry }));
		expect(JSON.stringify(datos)).not.toContain('variantesConocidas');

		const cargado = restaurarPartida(datos);

		expect(presentacionDe(cueva(), cargado).nombre).toBe('goblin cave');
	});

});

describe('los rumores (VARI-1c)', () => {

	beforeEach(() => empezar({ cave: 'flooded_cave', old_dungeon: 'overrun_dungeon' }));

	test('de muchos NPC, cerca de la mitad la sabe; siempre lo mismo y sin consumir el RNG', () => {
		const antes = RNG.obtenerEstado();
		const npcs = Array.from({ length: 1000 }, (_, idInstancia) => ({ idInstancia }) as unknown as Actor);

		const saben = npcs.map((npc) => sabeLaVariante(npc, cueva()));

		const parte = saben.filter((sabe) => sabe).length / npcs.length;
		expect(Math.abs(parte - CHANCE_DE_SABER_LA_VARIANTE)).toBeLessThan(0.06);
		expect(npcs.map((npc) => sabeLaVariante(npc, cueva()))).toEqual(saben);
		expect(RNG.obtenerEstado()).toEqual(antes);
	});

	test('uno que no la sabe dice a cave y no la enseña; otro que sí, la completa', () => {
		const ignorante = vecinoQue(false, cueva());
		const primero = escucharRumor(jugador, ignorante);

		expect(primero.texto).toContain('there\'s a cave to the north');
		expect(primero.nueva).toBe(true);
		expect(jugador.rumores).toEqual([cueva().region]);
		expect(jugador.variantesConocidas).toEqual([]);

		const enterado = vecinoQue(true, cueva());
		const segundo = escucharRumor(jugador, enterado);

		expect(segundo.texto).toContain('there\'s a flooded cave to the north');
		expect(segundo.nueva).toBe(true);
		expect(jugador.variantesConocidas).toEqual([cueva().region]);
		expect(escucharRumor(jugador, enterado).nueva).toBe(false);
	});

	test('ya visitada, sin saber cuál es | enterarse es una novedad', () => {
		recordarLaEntrada(cueva());

		expect(escucharRumor(jugador, vecinoQue(false, cueva())).nueva).toBe(false);
		expect(escucharRumor(jugador, vecinoQue(true, cueva())).nueva).toBe(true);
	});

	test('el artículo | an overrun dungeon', () => {
		const dungeon = locacionDeLaRegion({ rx: 0, ry: 1 });

		expect(rumorPara(vecinoQue(true, dungeon))).toContain('there\'s an overrun dungeon to the south');
		expect(rumorPara(vecinoQue(false, dungeon))).toContain(` ${ dungeon.tipo.nombre } to the south`);
	});

	test('una cueva normal | a cave, la cuente quien la cuente', () => {
		empezar({});
		const dicen = new Set(Array.from({ length: 200 }, (_, i) => rumorPara(vecinoDe(cueva(), i))));

		expect([...dicen]).toEqual([expect.stringContaining('there\'s a cave to the north')]);
	});

});

describe('el mapa (VARI-2)', () => {

	beforeEach(() => empezar({ cave: 'flooded_cave' }));

	test('el panel | el tipo hasta que la conoce, también de oídas', () => {
		const punto = { cx: cueva().centro.cx, cy: cueva().centro.cy };
		jugador.rumores = [cueva().region];
		expect(describirChunk(jugador, conocimientoDelMapa(jugador), punto)).toContain('Cave (heard of)');

		aprenderLaVariante(jugador, cueva().region);
		expect(describirChunk(jugador, conocimientoDelMapa(jugador), punto)).toContain('Flooded cave (heard of)');

		recordarLaEntrada(cueva());
		const lineas = describirChunk(jugador, conocimientoDelMapa(jugador), punto);
		expect(lineas).toContain('Flooded cave');
		expect(lineas).toContain(cueva().variante.descripcion);
	});

	test('la leyenda | con una cueva normal y una inundada, ya conocida, una sola C con el nombre del tipo', () => {
		const otra = otraCueva();
		construirRegion(otra.region, null);
		aprenderLaVariante(jugador, cueva().region);
		[cueva(), otra].forEach(recordarLaEntrada);
		const conocimiento = conocimientoDelMapa(jugador);
		const celdas = [cueva(), otra].flatMap(({ centro }) => celdasDelMapa(jugador, conocimiento, { cx: centro.cx, cy: centro.cy }));
		const celdaDe = ({ centro }: Locacion): CeldaDelMapa => celdas.flat().find(({ cx, cy }) => cx === centro.cx && cy === centro.cy);

		expect(leyendaDelMapa(conocimiento, celdas).filter(({ simbolo }) => simbolo === 'C').map(({ texto }) => texto)).toEqual(['cave']);
		expect(celdaDe(cueva())).toMatchObject({ simbolo: 'C', color: celdaDe(otra).color });
		expect(describirChunk(jugador, conocimiento, cueva().centro)).toContain('Flooded cave');
		expect(describirChunk(jugador, conocimiento, otra.centro)).toContain('Cave');
	});

});

describe('viajar (VARI-1d)', () => {

	test.each([
		['cave', 'cave'],
		['flooded_cave', 'flooded cave'],
	])('el recurso %s | nombra %s, también al cargar a mitad del viaje', (recurso, nombre) => {
		empezar({ cave: 'flooded_cave' });
		EventManager.obtenerActores().filter((actor) => actor !== jugador).forEach((actor) => EventManager.quitar(actor));
		Actividades.empezar(jugador, 'viajar', { origen: { ...jugador.posicion, tx: jugador.posicion.tx + 1 }, recurso });
		expect(describirActividad(jugador).nombre).toBe(`Traveling to the ${ nombre }`);

		const cargado = restaurarPartida(guardada());

		expect(describirActividad(cargado).nombre).toBe(`Traveling to the ${ nombre }`);
	});

});

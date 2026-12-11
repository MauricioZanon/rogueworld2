import { ejecutarAccion } from '../../../src/entidades/acciones/accionesPosibles';
import { Actividades } from '../../../src/entidades/actividades/Actividades';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import Acciones from '../../../src/entidades/acciones/Acciones';
import Actor from '../../../src/entidades/Actor';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { ContadorDeInstancias } from '../../../src/entidades/contadorDeInstancias';
import { Fuego } from '../../../src/entidades/fuego/Fuego';
import { serializar } from '../../../src/entidades/serializacion';
import { Stats } from '../../../src/entidades/stats/stats';
import { Direccion, ESTE, NORESTE, NORTE, NOROESTE, OESTE, SUDESTE, SUDOESTE, SUR } from '../../../src/mapa/Direcciones';
import Mapa from '../../../src/mapa/Mapa';
import { PosicionLocal, obtenerGlobal, obtenerLocal, toString } from '../../../src/mapa/Posicion';
import { serializarChunks } from '../../../src/mapa/serializacionMapa';
import { useStore } from '../../../src/store/store';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { PartidaGuardada, VERSION_DEL_GUARDADO, capturarPartida, restaurarPartida } from '../../../src/utils/partida/guardado';
import { obtenerModo } from '../../../src/utils/partida/modo';
import { comenzarNuevaPartida } from '../../../src/utils/partida/nuevaPartida';
import RNG from '../../../src/utils/RNG/RNG';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';

const MINUTO = 60_000;

function en(cx: number, cy: number, cz = 0, tx = 12, ty = 12): PosicionLocal {
	return { cx, cy, cz, tx, ty };
}

function colocar(entidad: Entidad, posicion: PosicionLocal): void {
	const tile = Mapa.obtenerTile(posicion);
	tile.terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
	tile.feature = null;
	tile.actor = null;
	tile.actor = entidad;
}

/** Guarda como se guarda de verdad: pasando por texto. */
function guardarComoTexto(): string {
	return JSON.stringify(capturarPartida());
}

function cargarTexto(texto: string): Actor {
	return restaurarPartida(JSON.parse(texto));
}

/** Una partida nueva con el jugador en la cueva (nivel 1), con goblins activos cerca y actores dormidos lejos. */
function partidaEnLaCueva(): Entidad {
	RNG.setSemilla('guardar y cargar');
	comenzarNuevaPartida();
	const jugador = useStore.getState().player;
	// Que no muera en los turnos del test: los goblins lo atacan.
	Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'CON', tipo: 'suma', valor: 200 });
	jugador.statsComp.salud.actual = Stats.valor(jugador, 'saludMaxima');
	const enLaCueva = Mapa.buscarTileLibreCercano(en(0, -4, 1, 0, 0));
	EventManager.avanzar();
	EventManager.accionDelJugador(() => {
		Mapa.obtenerTile(jugador.posicion).actor = null;
		enLaCueva.actor = jugador;
		return true;
	});
	return jugador;
}

const DIRECCIONES: Direccion[] = [NORTE, ESTE, SUR, OESTE, NORESTE, SUDOESTE, NOROESTE, SUDESTE];

/** Turnos del jugador: espera o se mueve (contra lo que haya), siempre igual para el mismo índice. */
function jugarTurnos(desde: number, cantidad: number): void {
	for (let i = desde; i < desde + cantidad; i++) {
		EventManager.avanzar();
		EventManager.accionDelJugador((jugador) => (i % 3 === 0 ? Acciones.esperar(jugador) : Acciones.bump(jugador, DIRECCIONES[i % DIRECCIONES.length])));
	}
	EventManager.avanzar();
}

/** Todo lo que se puede comparar de la partida. Pide un número al RNG: va al final. */
function foto(): unknown {
	return {
		actores: EventManager.obtenerActores().map(serializar),
		cola: EventManager.obtenerCola().map((actor) => (actor as Actor).idInstancia),
		chunks: serializarChunks(),
		transcurrido: Tiempo.obtenerTranscurrido(),
		turno: EventManager.obtenerTurnoActual(),
		siguienteId: ContadorDeInstancias.obtenerSiguiente(),
		rng: RNG.getRandom(),
	};
}

beforeEach(() => {
	Eventos.reiniciar();
});

describe('cargar y seguir jugando (EST-6)', () => {

	test('jugar, guardar y seguir | da lo mismo que cargar lo guardado en una partida vacía y seguir', () => {
		partidaEnLaCueva();
		jugarTurnos(0, 30);
		expect(EventManager.obtenerCola().length).toBeGreaterThan(1);
		expect(EventManager.obtenerActores().some((actor) => EventManager.estaDormido(actor))).toBe(true);
		const guardado = guardarComoTexto();
		jugarTurnos(30, 30);
		const sinGuardar = foto();

		// Otra partida en el medio: la carga no puede depender de lo que había antes.
		RNG.setSemilla('otra');
		comenzarNuevaPartida();
		cargarTexto(guardado);
		jugarTurnos(30, 30);

		expect(foto()).toEqual(sinGuardar);
	});

	test('con fuegos | guardar, cargar y seguir da lo mismo que no haber guardado (FUE-5 de luz-y-fuego)', () => {
		const jugador = partidaEnLaCueva();
		// Un anillo de pasto alrededor del jugador, con un tile de tierra en el medio para que no se queme.
		const centro = obtenerGlobal(jugador.posicion);
		for (let dx = -5; dx <= 5; dx++) {
			for (let dy = -5; dy <= 5; dy++) {
				const elTile = Mapa.obtenerTile(obtenerLocal({ x: centro.x + dx, y: centro.y + dy, z: centro.z }));
				if (elTile.actor) continue;
				elTile.feature = null;
				const distancia = Math.max(Math.abs(dx), Math.abs(dy));
				elTile.terreno = EntidadFactory.obtenerDefinicion(distancia >= 2 ? 'piso_pasto' : 'piso_tierra');
			}
		}
		Fuego.prender(Mapa.obtenerTile(obtenerLocal({ x: centro.x + 3, y: centro.y, z: centro.z })));
		jugarTurnos(0, 5);
		const guardado = guardarComoTexto();
		expect(JSON.parse(guardado).fuego.fuegos.length).toBeGreaterThan(0);
		jugarTurnos(5, 30);
		const sinGuardar = { ...(foto() as object), fuego: Fuego.capturar() };

		RNG.setSemilla('otra');
		comenzarNuevaPartida();
		cargarTexto(guardado);
		jugarTurnos(5, 30);

		expect({ ...(foto() as object), fuego: Fuego.capturar() }).toEqual(sinGuardar);
	});

	test('sin fuegos | el guardado no los menciona; una partida nueva no tiene ninguno', () => {
		const deAntes = Mapa.obtenerTile(en(0, 0, 1));
		deAntes.terreno = EntidadFactory.obtenerDefinicion('piso_pasto');
		Fuego.prender(deAntes);
		partidaEnLaCueva();
		expect(Fuego.capturar().fuegos).toEqual([]);
		expect(capturarPartida()).not.toHaveProperty('fuego');
	});

	test('cargar | el jugador está en su tile, en la cola, con el FOV calculado', () => {
		const jugador = partidaEnLaCueva();
		const posicion = { ...jugador.posicion };
		const guardado = guardarComoTexto();

		const cargado = cargarTexto(guardado);

		expect(cargado).not.toBe(jugador);
		expect(cargado.idInstancia).toBe((jugador as Actor).idInstancia);
		expect(cargado.posicion).toEqual(posicion);
		expect(Mapa.obtenerTile(posicion).actor).toBe(cargado);
		expect(EventManager.obtenerJugador()).toBe(cargado);
		expect(cargado.visionComp.tilesVisibles.size).toBeGreaterThan(0);
		expect(EventManager.partidaTerminada()).toBe(false);
	});

	test('el modo | se guarda y se carga', () => {
		RNG.setSemilla('modo');
		comenzarNuevaPartida('explorador');
		const guardado = guardarComoTexto();
		comenzarNuevaPartida('normal');

		cargarTexto(guardado);

		expect(obtenerModo()).toBe('explorador');
	});

});

describe('el reloj, el turno y los ids (EST-1)', () => {

	test('se conservan | un item creado después de cargar no repite un id', () => {
		partidaEnLaCueva();
		jugarTurnos(0, 5);
		const transcurrido = Tiempo.obtenerTranscurrido();
		const hora = Tiempo.obtenerHora();
		const turno = EventManager.obtenerTurnoActual();
		// Un id que ya no está en ningún actor ni item (como el de un item que se juntó con otra pila).
		EntidadFactory.crearItem('piedra');
		const siguiente = ContadorDeInstancias.obtenerSiguiente();
		const guardado = guardarComoTexto();
		comenzarNuevaPartida();

		cargarTexto(guardado);

		expect(transcurrido).toBeGreaterThan(0);
		expect(Tiempo.obtenerTranscurrido()).toBe(transcurrido);
		expect(Tiempo.obtenerHora()).toBe(hora);
		expect(EventManager.obtenerTurnoActual()).toBe(turno);
		expect(EntidadFactory.crearItem('piedra').idInstancia).toBe(siguiente);
	});

});

describe('el RNG (EST-1)', () => {

	test('restaurar el estado | la secuencia sigue igual que si no se hubiera guardado', () => {
		RNG.setSemilla('secuencia');
		RNG.getRandom();
		RNG.getRandom();
		const estado = JSON.parse(JSON.stringify(RNG.obtenerEstado()));
		const esperados = [RNG.getRandom(), RNG.getRandom(), RNG.getRandom()];
		const ruido = RNG.getNoise(10, 20, 0);

		RNG.setSemilla('otra');
		RNG.restaurarEstado(estado);

		expect([RNG.getRandom(), RNG.getRandom(), RNG.getRandom()]).toEqual(esperados);
		expect(RNG.getNoise(10, 20, 0)).toBe(ruido);
		expect(RNG.obtenerSemilla()).toBe('secuencia');
	});

});

describe('los chunks modificados (EST-2, EST-3)', () => {

	beforeEach(() => {
		RNG.setSemilla('chunks');
		EventManager.reiniciar();
		Mapa.reiniciar();
	});

	test('generar un chunk no lo marca; cambiar el terreno, la feature o los items de un tile, sí; mover un actor, no', () => {
		const terreno = Mapa.obtenerChunk({ cx: 0, cy: 0, cz: 0 });
		const feature = Mapa.obtenerChunk({ cx: 1, cy: 0, cz: 0 });
		const items = Mapa.obtenerChunk({ cx: 2, cy: 0, cz: 0 });
		const actor = Mapa.obtenerChunk({ cx: 3, cy: 0, cz: 0 });
		[terreno, feature, items, actor].forEach((chunk) => expect(chunk.modificado).toBe(false));

		Mapa.obtenerTile(en(0, 0)).terreno = EntidadFactory.obtenerDefinicion('piso_madera');
		Mapa.obtenerTile(en(1, 0)).feature = EntidadFactory.obtenerDefinicion('tumba');
		Mapa.obtenerTile(en(2, 0)).agregarItem(EntidadFactory.crearItem('piedra'));
		const tileDelActor = Mapa.obtenerTile(en(3, 0));
		tileDelActor.actor = EntidadFactory.crearEntidad('goblin');
		tileDelActor.actor = null;

		expect(terreno.modificado).toBe(true);
		expect(feature.modificado).toBe(true);
		expect(items.modificado).toBe(true);
		expect(actor.modificado).toBe(false);
	});

	test('un tile excavado, una puerta abierta, una feature y una pila en el piso | se guardan y se cargan; los demás tiles no se guardan', () => {
		const jugador = EntidadFactory.crearEntidad('jugador');
		colocar(jugador, en(0, 0));
		const excavado = Mapa.obtenerTile(en(0, 0, 0, 3, 3));
		excavado.terreno = EntidadFactory.obtenerDefinicion('piso_piedra');
		const puerta = Mapa.obtenerTile(en(0, 0, 0, 4, 3));
		puerta.terreno = EntidadFactory.obtenerDefinicion('puerta_abierta');
		const conFeature = Mapa.obtenerTile(en(0, 0, 0, 5, 3));
		conFeature.feature = EntidadFactory.obtenerDefinicion('tumba');
		const conItems = Mapa.obtenerTile(en(0, 0, 0, 6, 3));
		conItems.agregarItem(EntidadFactory.crearItem('espada_corta'));
		conItems.agregarItem(EntidadFactory.crearItem('flecha', 12));
		const ids = conItems.items.map((item) => item.idInstancia);
		const guardado = guardarComoTexto();
		const datos: PartidaGuardada = JSON.parse(guardado);

		cargarTexto(guardado);

		expect(Mapa.obtenerTile(excavado.posicion).terreno.id).toBe('piso_piedra');
		expect(Mapa.obtenerTile(puerta.posicion).terreno.id).toBe('puerta_abierta');
		expect(Mapa.obtenerTile(conFeature.posicion).feature.id).toBe('tumba');
		const items = Mapa.obtenerTile(conItems.posicion).items;
		expect(items.map((item) => [item.idDefinicion, item.cantidad, item.idInstancia])).toEqual([
			['espada_corta', 1, ids[0]],
			['flecha', 12, ids[1]],
		]);
		// El tile del jugador se cambió a piso de tierra (`colocar`) si no lo era: puede estar o no.
		const posiciones = datos.chunks.flatMap((chunk) => chunk.tiles.map(({ tx, ty }) => `${ tx },${ ty }`));
		expect(posiciones).toEqual(expect.arrayContaining(['3,3', '4,3', '5,3', '6,3']));
		expect(posiciones.filter((p) => !['3,3', '4,3', '5,3', '6,3', '12,12'].includes(p))).toEqual([]);
		const tileConItems = datos.chunks[0].tiles.find(({ tx, ty }) => tx === 6 && ty === 3);
		expect(tileConItems).toEqual({ tx: 6, ty: 3, items: [
			{ definicion: 'espada_corta', idInstancia: ids[0] },
			{ definicion: 'flecha', idInstancia: ids[1], cantidad: 12 },
		] });
	});

	test('una baya en el piso y un pan en el inventario | conservan cuándo se pudren (POD-3 de heridas-y-enfermedades)', () => {
		Tiempo.reiniciar();
		const jugador = EntidadFactory.crearEntidad('jugador');
		colocar(jugador, en(0, 0));
		Tiempo.avanzar(3 * 60 * MINUTO);
		const piso = Mapa.obtenerTile(en(0, 0, 0, 6, 3));
		const baya = piso.agregarItem(EntidadFactory.crearItem('baya', 4));
		const pan = jugador.inventarioComp.items.find((item) => item.id === 'pan');
		const [vencePan, venceBaya] = [pan.vence, baya.vence];

		const cargado = cargarTexto(guardarComoTexto());

		expect(cargado.inventarioComp.items.find((item) => item.id === 'pan').vence).toBe(vencePan);
		expect(Mapa.obtenerTile(piso.posicion).items[0].vence).toBe(venceBaya);
		expect(Tiempo.obtenerTranscurrido()).toBe(3 * 60 * MINUTO);
	});

	test('un chunk solo generado, uno por el que pasó un actor y uno con un cambio deshecho | no se guardan', () => {
		Mapa.obtenerChunk({ cx: 5, cy: 5, cz: 0 });
		const tile = Mapa.obtenerTile(en(6, 5));
		const original = tile.terreno;
		tile.terreno = EntidadFactory.obtenerDefinicion('piso_madera');
		tile.terreno = original;
		const pila = Mapa.obtenerTile(en(7, 5));
		pila.agregarItem(EntidadFactory.crearItem('piedra'));
		pila.quitarItem(pila.items[0]);

		expect(serializarChunks()).toEqual([]);
	});

	test('una feature puesta | se guarda solo la feature', () => {
		Mapa.obtenerTile(en(0, 0, 0, 1, 1)).feature = EntidadFactory.obtenerDefinicion('tumba');

		expect(serializarChunks()).toEqual([{ cx: 0, cy: 0, cz: 0, tiles: [{ tx: 1, ty: 1, feature: 'tumba' }] }]);
	});

	test('los chunks guardados | en un orden que no depende del orden en que se generaron', () => {
		Mapa.obtenerTile(en(2, 0)).feature = EntidadFactory.obtenerDefinicion('tumba');
		Mapa.obtenerTile(en(-1, 0)).feature = EntidadFactory.obtenerDefinicion('tumba');
		Mapa.obtenerTile(en(0, 0, 1)).feature = EntidadFactory.obtenerDefinicion('tumba');
		const orden = serializarChunks().map(({ cx, cy, cz }) => toString({ cx, cy, cz }));

		Mapa.reiniciar();
		Mapa.obtenerTile(en(0, 0, 1)).feature = EntidadFactory.obtenerDefinicion('tumba');
		Mapa.obtenerTile(en(-1, 0)).feature = EntidadFactory.obtenerDefinicion('tumba');
		Mapa.obtenerTile(en(2, 0)).feature = EntidadFactory.obtenerDefinicion('tumba');

		expect(serializarChunks().map(({ cx, cy, cz }) => toString({ cx, cy, cz }))).toEqual(orden);
	});

});

describe('EventManager.restaurar (EST-5)', () => {

	beforeEach(() => {
		RNG.setSemilla('restaurar');
		EventManager.reiniciar();
		Mapa.reiniciar();
	});

	test('un goblin cerca y otro lejos | el cercano en la cola y el lejano dormido, con su turno; al acercarse, el dormido se pone al día', () => {
		const jugador = EntidadFactory.crearEntidad('jugador');
		const cerca = EntidadFactory.crearEntidad('goblin');
		const lejos = EntidadFactory.crearEntidad('goblin');
		colocar(jugador, en(0, 0));
		colocar(cerca, en(1, 0));
		colocar(lejos, en(3, 0));
		EventManager.reiniciar();
		jugador.aiComp.proximoTurno = 10 * MINUTO;
		cerca.aiComp.proximoTurno = (10 * MINUTO) + 500;
		lejos.aiComp.proximoTurno = 0;
		lejos.statsComp.salud.actual = 2;

		EventManager.restaurar([jugador, cerca, lejos], 10 * MINUTO);

		expect(EventManager.obtenerCola()).toEqual([jugador, cerca]);
		expect(EventManager.estaDormido(lejos)).toBe(true);
		expect(lejos.aiComp.proximoTurno).toBe(0);
		expect(EventManager.obtenerTurnoActual()).toBe(10 * MINUTO);

		EventManager.accionDelJugador(() => {
			Mapa.obtenerTile(jugador.posicion).actor = null;
			colocar(jugador, en(1, 0, 0, 0, 0));
			return true;
		});

		expect(EventManager.estaDormido(lejos)).toBe(false);
		expect(lejos.statsComp.salud.actual).toBeGreaterThan(2);
	});

});

describe('datos que no sirven (EST-7)', () => {

	let guardado: PartidaGuardada;

	beforeEach(() => {
		RNG.setSemilla('errores');
		comenzarNuevaPartida();
		guardado = JSON.parse(guardarComoTexto());
	});

	function esperarErrorYPartidaVacia(datos: unknown, mensaje: RegExp): void {
		expect(() => restaurarPartida(datos)).toThrow(mensaje);
		expect(EventManager.obtenerActores()).toEqual([]);
		expect(Mapa.obtenerChunksGenerados()).toEqual([]);
	}

	test('otra versión | error que lo dice', () => {
		esperarErrorYPartidaVacia({ ...guardado, version: VERSION_DEL_GUARDADO + 1 }, /version/);
	});

	test('sin actores o sin jugador | error', () => {
		esperarErrorYPartidaVacia({ ...guardado, actores: undefined }, /actores/);
		esperarErrorYPartidaVacia({ ...guardado, actores: guardado.actores.filter((actor) => actor.definicion !== 'jugador') }, /player/);
	});

	test('un actor de una definición que no existe | error que nombra el actor', () => {
		const actores = guardado.actores.map((actor, i) => (i === 1 ? { ...actor, definicion: 'dragon_inexistente' } : actor));

		esperarErrorYPartidaVacia({ ...guardado, actores }, new RegExp(`${ guardado.actores[1].idInstancia }.*dragon_inexistente`));
	});

	test('un tile con un terreno que no es un terreno | error que nombra el tile', () => {
		const [primero, ...resto] = guardado.chunks;
		const chunk = { ...primero, tiles: [{ ...primero.tiles[0], terreno: 'goblin' }, ...primero.tiles.slice(1)] };
		const { tx, ty } = primero.tiles[0];

		esperarErrorYPartidaVacia({ ...guardado, chunks: [chunk, ...resto] }, new RegExp(`${ toString(primero) }.*${ tx },${ ty }`));
	});

	test('no es un objeto | error', () => {
		esperarErrorYPartidaVacia('hola', /saved game/i);
	});

});

describe('recolectar (spec herramientas-y-recoleccion)', () => {

	/** Retoma la recolección pausada del jugador y avanza hasta terminarla, como el game loop. */
	function retomarYTerminar(jugador: Entidad): void {
		EventManager.avanzar();
		EventManager.accionDelJugador((actor) => {
			Actividades.retomar(actor);
			return false;
		});
		for (let i = 0; i < 5000 && Actividades.enCurso(jugador); i++) {
			EventManager.avanzar({ pasosDeActividad: 20 });
		}
		EventManager.avanzar();
	}

	test('con una recolección pausada | guardar, cargar, retomarla y terminarla da lo mismo; el árbol talado sigue talado', () => {
		RNG.setSemilla('recolectar y guardar');
		comenzarNuevaPartida();
		const jugador = useStore.getState().player;
		const arbol = Mapa.obtenerTile(en(0, 0, 0, 13, 12));
		arbol.feature = null;
		arbol.terreno = EntidadFactory.obtenerDefinicion('arbol');
		agregarAlInventario(jugador, EntidadFactory.crearItem('hacha'));
		EventManager.avanzar();
		EventManager.accionDelJugador((actor) => ejecutarAccion(actor, arbol, 'recolectar') && false);
		for (let i = 0; i < 3; i++) EventManager.avanzar({ pasosDeActividad: 20 });
		Actividades.detener(jugador);
		const guardado = guardarComoTexto();
		retomarYTerminar(jugador);
		expect(arbol.terreno.id).toBe('piso_pasto');
		const sinGuardar = foto();
		const despuesDeTalar = guardarComoTexto();

		RNG.setSemilla('otra');
		comenzarNuevaPartida();
		const cargado = cargarTexto(guardado);
		expect(cargado.actividad).toMatchObject({ id: 'recolectar', parte: 'terreno', recurso: 'arbol', pausa: 'you stopped' });
		retomarYTerminar(cargado);

		expect(foto()).toEqual(sinGuardar);

		comenzarNuevaPartida();
		cargarTexto(despuesDeTalar);
		expect(Mapa.obtenerTile(en(0, 0, 0, 13, 12)).terreno.id).toBe('piso_pasto');
	});

});

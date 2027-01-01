import Acciones from '../../src/entidades/acciones/Acciones';
import { accionesPosibles, accionPorDefecto, buscarAccion, caminoConocido, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { boteDe, motivoParaNoDesembarcar } from '../../src/entidades/botes';
import { motivoParaNoAlcanzar } from '../../src/entidades/contenedores';
import { motivoParaNoCorrer } from '../../src/entidades/correr';
import { motivoParaConstruirEn } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import { motivoParaNoDesarmar } from '../../src/entidades/construccion/desarmar';
import Definiciones from '../../src/entidades/Definiciones';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { chanceDePescar } from '../../src/entidades/pesca';
import { seguidoresDe, vincular } from '../../src/entidades/seguidores';
import { motivoParaNoAndarSigiloso } from '../../src/entidades/sigilo';
import { staminaDe } from '../../src/entidades/stamina';
import { ESTE, OESTE } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { usarTiempo } from '../../src/mapa/meteorologia/meteorologia';
import { ChunkPos } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';
import { chunkCon, irA, jugadorEn, pintarLago, reiniciar, tileDe } from './aguaDePrueba';

conTodoIluminado();

/** La balsa (spec `specs/archivo/67-pesca-y-botes.md`, punto 4). El lago: tierra hasta `x` = 4, poco profundo en 5 y 6, y profundo después. */

let lago: ChunkPos;
let jugador: Actor;
let balsa: Tile;

beforeEach(() => {
	reiniciar();
	lago = chunkCon('lake');
	pintarLago(lago);
	irA('verano');
	EventManager.reiniciar();
	jugador = jugadorEn(tileDe(lago, 4, 12));
	EventManager.agregar(jugador);
	balsa = tileDe(lago, 5, 12);
	balsa.feature = Definiciones.obtener('raft');
	calcularFOV(jugador);
});

afterEach(() => {
	usarTiempo(null);
	jest.restoreAllMocks();
});

/** Un turno del jugador, con lo que cuesta y lo que le pasa. Devuelve cuánto tardó. */
function turno(accion: (actor: Actor) => boolean): number {
	const antes = jugador.aiComp.proximoTurno;
	expect(EventManager.accionDelJugador((actor) => accion(actor as Actor))).toBeTruthy();
	EventManager.avanzar();
	return jugador.aiComp.proximoTurno - antes;
}

function embarcar(): void {
	expect(Acciones.embarcar(jugador, balsa)).toBe(true);
}

/** El `x` del jugador dentro del chunk. */
function x(): number {
	return jugador.posicion.tx;
}

describe('subir y bajar (BOT-1, BOT-2)', () => {

	test('se construye en el agua, desde la orilla | en la tierra no', () => {
		conociendoTodasLasRecetas(jugador);
		const receta = RegistroDeRecetas.obtener('raft');
		expect(motivoParaConstruirEn(jugador, tileDe(lago, 5, 13), receta)).toBeUndefined();
		expect(motivoParaConstruirEn(jugador, tileDe(lago, 3, 12), receta)).toBeDefined();
	});

	test('el clic sube, y navega | y el de la orilla baja', () => {
		const alEmbarcar = jest.fn();
		Eventos.suscribir('embarcar', alEmbarcar);
		expect(accionPorDefecto(accionesPosibles(jugador, balsa)).id).toBe('embarcar');
		expect(ejecutarAccion(jugador, balsa, 'embarcar')).toBe(true);
		expect(jugador.posicion).toEqual(balsa.posicion);
		expect(jugador.navegando).toEqual(balsa.posicion);
		expect(alEmbarcar).toHaveBeenCalledWith({ actor: jugador, tile: balsa });

		expect(accionPorDefecto(accionesPosibles(jugador, tileDe(lago, 6, 12))).id).toBe('caminar');
		expect(accionPorDefecto(accionesPosibles(jugador, tileDe(lago, 4, 12))).id).toBe('desembarcar');
		expect(buscarAccion(jugador, balsa, 'desembarcar').motivo).toBeUndefined();
		expect(ejecutarAccion(jugador, tileDe(lago, 4, 12), 'desembarcar')).toBe(true);
		expect(x()).toBe(4);
		expect(jugador.navegando).toBeUndefined();
		expect(balsa.feature.id).toBe('raft');
	});

	test('ir hacia ella y hacia la orilla | sube y baja', () => {
		expect(Acciones.bump(jugador, ESTE)).toBe(true);
		expect(boteDe(jugador)?.id).toBe('raft');
		expect(Acciones.bump(jugador, OESTE)).toBe(true);
		expect(boteDe(jugador)).toBeUndefined();
		expect(x()).toBe(4);
	});

	test('no se sube montado ni a una en tierra; no se baja en lo profundo', () => {
		jugador.montando = EntidadFactory.crearEntidad('horse' as IdEntidad);
		expect(buscarAccion(jugador, balsa, 'embarcar').motivo).toBe('Dismount first.');
		delete jugador.montando;
		tileDe(lago, 3, 12).feature = Definiciones.obtener('raft');
		expect(buscarAccion(jugador, tileDe(lago, 3, 12), 'embarcar').motivo).toBe('The raft has to be in the water.');
		embarcar();
		Acciones.bump(jugador, ESTE);
		expect(motivoParaNoDesembarcar(jugador, tileDe(lago, 7, 12))).toBe('You can\'t step off there.');
		expect(motivoParaNoDesembarcar(jugador, tileDe(lago, 5, 12))).toBeUndefined();
		expect(motivoParaNoDesarmar(jugador, tileDe(lago, 6, 12))).toBe('Step off the raft first.');
	});

});

describe('navegar (BOT-3, BOT-4, BOT-7)', () => {

	test('12 tiles de agua profunda | sin mojarse ni ahogarse, en la mitad del tiempo que nadando, y la carga llega', () => {
		balsa.agregarItem(EntidadFactory.crearItem('chunk_of_raw_meat' as IdEntidad, 80));
		const peso = balsa.items[0].peso;
		expect(peso).toBeGreaterThanOrEqual(40);
		embarcar();
		Acciones.bump(jugador, ESTE);
		let navegando = 0;
		for (let i = 0; i < 12; i++) navegando += turno((actor) => Acciones.bump(actor, ESTE));

		expect(x()).toBe(18);
		expect(Efectos.tiene(jugador, 'drowning')).toBe(false);
		expect(Efectos.tiene(jugador, 'wet')).toBe(false);
		const llego = tileDe(lago, 18, 12);
		expect(llego.feature.id).toBe('raft');
		expect(llego.items[0]).toMatchObject({ id: 'chunk_of_raw_meat', cantidad: 80 });
		expect(balsa.feature).toBeNull();

		// Lo mismo, nadando.
		delete jugador.navegando;
		llego.feature = null;
		let nadando = 0;
		jugador.statsComp.salud.actual = 1000;
		for (let i = 0; i < 6; i++) nadando += turno((actor) => Acciones.bump(actor, OESTE)) * 2;
		expect(navegando / nadando).toBeGreaterThan(0.4);
		expect(navegando / nadando).toBeLessThan(0.6);
	});

	test('cada paso gasta 1 de stamina', () => {
		embarcar();
		const antes = staminaDe(jugador);
		Acciones.bump(jugador, ESTE);
		expect(antes - staminaDe(jugador)).toBeCloseTo(1);
	});

	test('el hielo, un pasaje inundado y otra feature | no entra, y lo dice', () => {
		embarcar();
		const adelante = tileDe(lago, 6, 12);
		const noPuede = (): void => {
			calcularFOV(jugador);
			expect(buscarAccion(jugador, adelante, 'caminar').motivo).toBe('Your raft can\'t go there.');
		};
		adelante.terreno = Definiciones.obtener('flooded_passage');
		noPuede();
		expect(Acciones.bump(jugador, ESTE)).toBe(false);
		adelante.terreno = Definiciones.obtener('ice');
		noPuede();
		adelante.terreno = Definiciones.obtener('shallow_water');
		adelante.feature = Definiciones.obtener('fish_trap');
		noPuede();
		expect(Acciones.bump(jugador, ESTE)).toBe(false);
		expect(x()).toBe(5);
	});

	test('a bordo | pesca mejor y en lo profundo, y descansa; no corre, no duerme ni anda sigiloso', () => {
		agregarAlInventario(jugador, EntidadFactory.crearItem('fishing_rod' as IdEntidad));
		const agua = tileDe(lago, 6, 12);
		const enTierra = chanceDePescar(jugador, agua);
		embarcar();
		expect(chanceDePescar(jugador, agua)).toBe(enTierra + 10);
		expect(motivoParaNoCorrer(jugador)).toBe('You can\'t run on a raft.');
		expect(motivoParaNoAndarSigiloso(jugador)).toBe('You can\'t sneak on a raft.');
		jugador.carencias.fatigue = 1200;
		expect(Actividades.motivoParaEmpezar(jugador, 'dormir')).toBe('You can\'t sleep on a raft.');
		jugador.statsComp.salud.actual = 1;
		expect(Actividades.motivoParaEmpezar(jugador, 'descansar')).toBeUndefined();
	});

	test('un enemigo que nada | llega y pelea como en tierra', () => {
		embarcar();
		const lobo = EntidadFactory.crearEntidad('wolf' as IdEntidad);
		tileDe(lago, 6, 12).actor = lobo;
		expect(Acciones.atacar(lobo, balsa)).toBe(true);
		expect(Acciones.atacar(jugador, tileDe(lago, 6, 12))).toBe(true);
	});

	test('el camino del clic | va por el agua, y a la tierra no hay', () => {
		embarcar();
		// Una lengua de tierra: por el agua hay que rodearla.
		for (let y = 8; y <= 16; y++) tileDe(lago, 9, y).terreno = Definiciones.obtener('dirt_floor');
		calcularFOV(jugador);
		const camino = caminoConocido(jugador, tileDe(lago, 8, 14));
		expect(camino.every(({ terreno }) => terreno.flags.has('AGUA'))).toBe(true);
		expect(caminoConocido(jugador, tileDe(lago, 2, 12))).toBeNull();
	});

	test('el lago se hiela con ella en el medio | se baja caminando y la balsa queda', () => {
		embarcar();
		for (let i = 0; i < 6; i++) Acciones.bump(jugador, ESTE);
		const enElMedio = Mapa.obtenerTile(jugador.posicion);
		irA('invierno');
		expect(Acciones.bump(jugador, ESTE)).toBe(true);
		expect(jugador.navegando).toBeUndefined();
		expect(enElMedio.feature.id).toBe('raft');
		calcularFOV(jugador);
		expect(buscarAccion(jugador, enElMedio, 'embarcar').motivo).toBe('The raft is stuck in the ice.');
		expect(Acciones.bump(jugador, ESTE)).toBe(true);
	});

});

describe('el pasajero (BOT-5)', () => {

	function sabueso(x0 = 4, y0 = 13): Actor {
		const perro = EntidadFactory.crearEntidad('hound' as IdEntidad);
		tileDe(lago, x0, y0).actor = perro;
		vincular(perro, jugador);
		return perro;
	}

	test('al lado y con la orden seguir | sube, no está en el mapa ni en la cola, y baja al desembarcar', () => {
		const perro = sabueso();
		embarcar();
		expect(jugador.pasajero).toBe(perro);
		expect(tileDe(lago, 4, 13).actor).toBeNull();
		expect(EventManager.obtenerActores()).not.toContain(perro);
		expect(seguidoresDe(jugador)).toContain(perro);

		expect(Acciones.desembarcar(jugador, tileDe(lago, 4, 12))).toBe(true);
		expect(jugador.pasajero).toBeUndefined();
		expect(EventManager.obtenerActores()).toContain(perro);
		expect(Mapa.obtenerTile(perro.posicion).actor).toBe(perro);
		expect(Mapa.obtenerTile(perro.posicion).terreno.flags.has('INTRANSITABLE')).toBe(false);
	});

	test('el que espera, o el segundo | no sube', () => {
		const espera = sabueso();
		espera.seguidor.orden = 'esperar';
		embarcar();
		expect(jugador.pasajero).toBeUndefined();
	});

});

describe('por tierra (BOT-6)', () => {

	test('se arrastra como un carro lento, y vuelve al agua', () => {
		expect(buscarAccion(jugador, balsa, 'engancharCarro')).toMatchObject({ texto: 'Drag the raft', motivo: undefined });
		expect(Acciones.engancharCarro(jugador, balsa)).toBe(true);
		const paso = turno((actor) => Acciones.bump(actor, OESTE));
		expect(paso).toBeGreaterThan(1700);
		expect(tileDe(lago, 4, 12).feature.id).toBe('raft');
		expect(balsa.feature).toBeNull();
		Acciones.soltarCarro(jugador);

		// Del otro lado: la arrastra hacia el agua poco profunda y sube.
		tileDe(lago, 3, 12).actor = null;
		tileDe(lago, 5, 12).actor = jugador;
		expect(Acciones.engancharCarro(jugador, tileDe(lago, 4, 12))).toBe(true);
		expect(Acciones.bump(jugador, ESTE)).toBe(true);
		expect(tileDe(lago, 5, 12).feature.id).toBe('raft');
		expect(Acciones.bump(jugador, OESTE)).toBe(true);
		expect(boteDe(jugador)?.id).toBe('raft');
		expect(jugador.arrastrando).toBeUndefined();
	});

});

describe('guardar y cargar', () => {

	test('en el medio del lago | sigue en la balsa, con la carga y el pasajero', () => {
		const perro = EntidadFactory.crearEntidad('hound' as IdEntidad);
		tileDe(lago, 4, 13).actor = perro;
		vincular(perro, jugador);
		balsa.agregarItem(EntidadFactory.crearItem('log' as IdEntidad, 3));
		embarcar();
		for (let i = 0; i < 6; i++) Acciones.bump(jugador, ESTE);
		Tiempo.avanzar(1000);

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		const cargado = EventManager.obtenerJugador() as Actor;
		expect(boteDe(cargado)?.id).toBe('raft');
		expect(cargado.pasajero).toMatchObject({ id: 'hound', idInstancia: perro.idInstancia });
		expect(seguidoresDe(cargado).map(({ id }) => id)).toEqual(['hound']);
		expect(Mapa.obtenerTile(cargado.posicion).items[0]).toMatchObject({ id: 'log', cantidad: 3 });
		expect(motivoParaNoAlcanzar(cargado, Mapa.obtenerTile(cargado.posicion))).toBeUndefined();
		expect(Acciones.bump(cargado, OESTE)).toBe(true);
	});

});

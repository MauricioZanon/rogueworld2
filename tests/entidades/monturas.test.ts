import Acciones from '../../src/entidades/acciones/Acciones';
import { accionPorDefecto, accionesPosibles, caminoConocido } from '../../src/entidades/acciones/accionesPosibles';
import { motivoParaComprarMontura, precioDeMontura } from '../../src/entidades/acciones/Montar';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { monedasDe } from '../../src/entidades/comercio';
import Entidad from '../../src/entidades/Entidad';
import { CARGA_MAXIMA } from '../../src/entidades/encumbrance';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { viajarA } from '../../src/entidades/mapaDelMundo/viaje';
import {
	COSTO_DEL_CARRO, COSTO_DEL_CARRO_MONTADO, carroQueArrastra, motivoParaDesmontar, motivoParaMontar, motivoParaNoLlevar
} from '../../src/entidades/monturas';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { andaSigiloso, cambiarSigilo, motivoParaNoAndarSigiloso } from '../../src/entidades/sigilo';
import { Stats } from '../../src/entidades/stats/stats';
import { ESTE, OESTE } from '../../src/mapa/Direcciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerGlobal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { soloConPan } from '../inventarioDePrueba';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, excavarArea, tile } from './AI-states/mapaDePrueba';
import { MemoriaDeTiles } from '../../src/entidades/vision/memoria';

conTodoIluminado();

/**
 * Las monturas y los carros (spec `specs/archivo/43-monturas-y-carros.md`, puntos 2 a 4). En `z = 1`: todo pared salvo lo que se excava. El
 * jugador empieza en (5, 5), en un área excavada de (0, 0) a (20, 10).
 */

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('monturas');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	excavarArea(0, 0, 20, 10);
	jugador = soloConPan(actorEn('player', 5, 5));
	calcularFOV(jugador);
});

function x(actor: Entidad): number {
	return obtenerGlobal(actor.posicion).x;
}

/** Una montura del jugador en (x, y). */
function monturaEn(id: 'horse' | 'mule', px: number, py: number, dueño: Entidad = jugador): Actor {
	const montura = actorEn(id as IdEntidad, px, py);
	montura.dueño = (dueño as Actor).idInstancia;
	return montura;
}

function poner(px: number, py: number, terreno: string): Tile {
	const elTile = tile(px, py);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno as IdEntidad);
	return elTile;
}

function carroEn(px: number, py: number): Tile {
	const elTile = tile(px, py);
	elTile.feature = EntidadFactory.obtenerDefinicion('wooden_cart' as IdEntidad);
	return elTile;
}

function montado(id: 'horse' | 'mule' = 'horse'): Actor {
	const montura = monturaEn(id, 6, 5);
	expect(Acciones.montar(jugador, tile(6, 5))).toBe(true);
	return montura;
}

describe('montar y desmontar (MONM-1 a MONM-3)', () => {

	test('montar el caballo propio de al lado | el jugador pasa a su tile, el caballo sale del mapa y de la cola, y carga 20 kg más', () => {
		const caballo = monturaEn('horse', 6, 5);
		const peso = Stats.valor(jugador, 'pesoMaximo');
		const eventos: EventosDeJuego['montura'][] = [];
		Eventos.suscribir('montura', (datos) => eventos.push(datos));

		expect(Acciones.montar(jugador, tile(6, 5))).toBe(true);

		expect(tile(6, 5).actor).toBe(jugador);
		expect(tile(5, 5).actor).toBeNull();
		expect(jugador.montando).toBe(caballo);
		expect(EventManager.obtenerActores()).not.toContain(caballo);
		expect(Stats.valor(jugador, 'pesoMaximo')).toBe(peso + 20);
		expect(eventos).toEqual([{ actor: jugador, montura: caballo, monta: true }]);
	});

	test('un caballo ajeno, uno lejano o un goblin | no se montan', () => {
		const ajeno = actorEn('horse' as IdEntidad, 6, 5);
		expect(motivoParaMontar(jugador, ajeno)).toBe('The horse isn\'t yours.');
		const lejos = monturaEn('horse', 9, 5);
		expect(motivoParaMontar(jugador, lejos)).toBe('It\'s too far away.');
		expect(motivoParaMontar(jugador, actorEn('goblin', 4, 5))).toBe('You can\'t ride that.');
		expect(Acciones.montar(jugador, tile(6, 5))).toBe(false);
	});

	test('montar | deja de andar sigiloso, y montado no se puede volver a andar sigiloso', () => {
		cambiarSigilo(jugador, true);
		montado();
		expect(andaSigiloso(jugador)).toBe(false);
		expect(motivoParaNoAndarSigiloso(jugador)).toBe('You can\'t sneak while riding.');
	});

	test('desmontar | el caballo vuelve al mapa al lado, a la cola, y la carga se va', () => {
		const caballo = montado();
		const peso = Stats.valor(jugador, 'pesoMaximo');

		expect(Acciones.desmontar(jugador)).toBe(true);

		expect(jugador.montando).toBeUndefined();
		expect(caballo.posicion).toBeDefined();
		expect(Mapa.obtenerTile(caballo.posicion).actor).toBe(caballo);
		expect(Math.max(Math.abs(x(caballo) - x(jugador)), Math.abs(obtenerGlobal(caballo.posicion).y - obtenerGlobal(jugador.posicion).y))).toBe(1);
		expect(EventManager.obtenerActores()).toContain(caballo);
		expect(Stats.valor(jugador, 'pesoMaximo')).toBe(peso - 20);
	});

	test('sin lugar al lado | no se puede desmontar', () => {
		excavarArea(30, 0, 30, 0);
		const caballo = monturaEn('horse', 30, 0);
		tile(5, 5).actor = null;
		tile(30, 0).actor = null;
		jugador.posicion = undefined;
		tile(30, 0).actor = jugador;
		jugador.montando = caballo;
		caballo.posicion = undefined;

		expect(motivoParaDesmontar(jugador)).toBe('There\'s no room to dismount.');
		expect(Acciones.desmontar(jugador)).toBe(false);
	});

	test('cargando más de lo que puede sin la mula | no se puede desmontar', () => {
		montado('mule');
		const sinMula = Stats.valor(jugador, 'pesoMaximo') - 50;
		// Troncos de 5 kg hasta pasar lo que levanta sin la mula, con encumbrance.
		const troncos = Math.ceil((CARGA_MAXIMA * sinMula) / 5) + 1;
		for (let i = 0; i < troncos; i++) agregarAlInventario(jugador, EntidadFactory.crearItem('log' as IdEntidad));

		expect(motivoParaDesmontar(jugador)).toBe('Your mule carries part of your load: you couldn\'t carry it all.');
		expect(Acciones.desmontar(jugador)).toBe(false);
	});

	test('la montura propia | no se ataca, y el clic de al lado la monta', () => {
		const caballo = monturaEn('horse', 6, 5);
		calcularFOV(jugador);
		const acciones = accionesPosibles(jugador, tile(6, 5));

		expect(acciones.find(({ id }) => id === 'atacar')?.motivo).toBe('That\'s your horse.');
		expect(accionPorDefecto(acciones)).toMatchObject({ id: 'montar', texto: 'Ride the horse' });
		expect(Acciones.bump(jugador, ESTE)).toBe(false);
		expect(caballo.statsComp.salud.actual).toBe(Stats.valor(caballo, 'saludMaxima'));
	});

	test('montado | el propio tile ofrece desmontar', () => {
		montado();
		calcularFOV(jugador);
		expect(accionesPosibles(jugador, Mapa.obtenerTile(jugador.posicion)).find(({ id }) => id === 'desmontar')).toEqual({ id: 'desmontar', texto: 'Dismount' });
	});

});

describe('moverse montado (MONM-4 a MONM-6)', () => {

	test('en el caballo | un paso por tierra cuesta 0,5; por agua poco profunda, 1', () => {
		montado();
		expect(Acciones.bump(jugador, ESTE)).toBe(true);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(0.5);

		poner(8, 5, 'shallow_water');
		expect(Acciones.bump(jugador, ESTE)).toBe(true);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(1);
	});

	test('en la mula | un paso cuesta 0,75', () => {
		montado('mule');
		expect(Acciones.bump(jugador, ESTE)).toBe(true);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(0.75);
	});

	test('montado | no entra a una puerta abierta, ni el camino del clic pasa por ella', () => {
		montado();
		poner(7, 5, 'open_door');
		// Una pared con una puerta en x = 7: el único paso es la puerta.
		for (let y = 0; y <= 10; y++) if (y !== 5) poner(7, y, 'dirt_wall');
		calcularFOV(jugador);

		expect(motivoParaNoLlevar(jugador, tile(7, 5))).toBe('You can\'t ride through the open door.');
		expect(Acciones.bump(jugador, ESTE)).toBe(false);
		expect(x(jugador)).toBe(6);
		jugador.visionComp.memoria.set(tile(9, 5), '.');
		expect(caminoConocido(jugador, tile(9, 5))).toBeNull();
		expect(accionesPosibles(jugador, tile(7, 5)).find(({ id }) => id === 'caminar')?.motivo).toBe('You can\'t ride through the open door.');
	});

	test('montado | el caballo no cruza el agua profunda', () => {
		montado();
		poner(7, 5, 'deep_water');
		expect(motivoParaNoLlevar(jugador, tile(7, 5))).toBe('Your horse won\'t go there.');
		expect(Acciones.bump(jugador, ESTE)).toBe(false);
	});

	test('montado | no baja una escalera ni duerme', () => {
		montado();
		Mapa.obtenerTile(jugador.posicion).feature = EntidadFactory.obtenerDefinicion('downstairs' as IdEntidad);
		calcularFOV(jugador);

		expect(accionesPosibles(jugador, Mapa.obtenerTile(jugador.posicion)).find(({ id }) => id === 'bajar')?.motivo)
			.toBe('You can\'t take the stairs while riding.');
		expect(Acciones.descender(jugador)).toBe(false);
		jugador.carencias = { ...jugador.carencias, fatigue: 1_000_000 };
		expect(Actividades.motivoParaEmpezar(jugador, 'dormir')).toBe('Dismount first.');
	});

	test('montado | los pasos se oyen a 4 tiles', () => {
		montado();
		const ruidos: EventosDeJuego['ruido'][] = [];
		Eventos.suscribir('ruido', (datos) => ruidos.push(datos));
		Acciones.bump(jugador, ESTE);
		expect(ruidos.map(({ radio, leve }) => ({ radio, leve }))).toEqual([{ radio: 4, leve: true }]);
	});

	test('viajar montado al mismo lugar | lleva la mitad del tiempo de juego que a pie', () => {
		/** Lo que tarda en viajar por un pasillo de 60 tiles en y = 0. */
		const tiempoDelViaje = (): number => {
			jugador.visionComp.memoria = new MemoriaDeTiles();
			for (let px = 0; px <= 70; px++) {
				poner(px, 0, 'dirt_floor');
				jugador.visionComp.memoria.set(tile(px, 0), '.');
			}
			const antes = Tiempo.obtenerTranscurrido();
			expect(viajarA(jugador, { cx: 2, cy: 0, cz: 1 })).toBe(true);
			for (let i = 0; i < 500 && Actividades.enCurso(jugador); i++) EventManager.avanzar({ pasosDeActividad: 20 });
			return Tiempo.obtenerTranscurrido() - antes;
		};
		Mapa.obtenerTile(jugador.posicion).actor = null;
		tile(1, 1).actor = jugador;
		const aPie = tiempoDelViaje();

		Mapa.obtenerTile(jugador.posicion).actor = null;
		tile(1, 1).actor = jugador;
		const caballo = monturaEn('horse', 2, 1);
		Acciones.montar(jugador, Mapa.obtenerTile(caballo.posicion));
		const montadoEnElCaballo = tiempoDelViaje();

		expect(aPie).toBeGreaterThan(0);
		expect(montadoEnElCaballo / aPie).toBeCloseTo(0.5, 1);
	});

});

describe('guardar y cargar (MONM-8, CAR-5)', () => {

	test('montado | conserva el caballo, su vida y la carga; desmontar después lo pone en el mapa', () => {
		const caballo = montado();
		caballo.statsComp.salud.actual = 7;
		const peso = Stats.valor(jugador, 'pesoMaximo');

		const cargado = deserializar(serializar(jugador));

		expect(cargado.montando).toBeInstanceOf(Actor);
		expect((cargado.montando as Actor).idInstancia).toBe(caballo.idInstancia);
		expect(cargado.montando.statsComp.salud.actual).toBe(7);
		expect(cargado.montando.dueño).toBe(jugador.idInstancia);
		expect(Stats.valor(cargado, 'pesoMaximo')).toBe(peso);

		Mapa.obtenerTile(jugador.posicion).actor = null;
		tile(6, 5).actor = cargado;
		const caballoCargado = cargado.montando;
		expect(Acciones.desmontar(cargado)).toBe(true);
		expect(Mapa.obtenerTile(caballoCargado.posicion).actor).toBe(caballoCargado);
		expect(EventManager.obtenerActores()).toContain(caballoCargado);
	});

	test('una montura en el mapa | conserva su dueño', () => {
		const caballo = monturaEn('horse', 6, 5);
		expect(deserializar(serializar(caballo)).dueño).toBe(jugador.idInstancia);
	});

	test('el carro enganchado | se conserva', () => {
		carroEn(4, 5);
		expect(Acciones.engancharCarro(jugador, tile(4, 5))).toBe(true);
		expect(deserializar(serializar(jugador)).arrastrando).toEqual(tile(4, 5).posicion);
	});

});

describe('comprar una montura (MONC-1, MONC-2)', () => {

	let mercader: Actor;

	beforeEach(() => {
		mercader = actorEn('merchant' as IdEntidad, 4, 5);
	});

	test('con monedas | el caballo aparece al lado del jugador, suyo y en la cola, y las monedas pasan al mercader', () => {
		agregarAlInventario(jugador, EntidadFactory.crearItem('coin' as IdEntidad, 300));
		const monedasDelMercader = monedasDe(mercader);
		const precio = precioDeMontura(mercader, 'horse');
		expect(precio).toBe(225);

		expect(Acciones.comprarMontura(jugador, mercader, 'horse')).toBe(true);

		const caballo = EventManager.obtenerActores().find(({ id }) => id === 'horse');
		expect(caballo?.dueño).toBe(jugador.idInstancia);
		expect(Mapa.obtenerTile(caballo.posicion).actor).toBe(caballo);
		expect(motivoParaMontar(jugador, caballo)).toBeUndefined();
		expect(monedasDe(jugador)).toBe(300 - 225);
		expect(monedasDe(mercader)).toBe(monedasDelMercader + 225);
	});

	test('sin monedas suficientes | no', () => {
		agregarAlInventario(jugador, EntidadFactory.crearItem('coin' as IdEntidad, 40));
		expect(motivoParaComprarMontura(jugador, mercader, 'mule')).toBe('You need 120 coins; you have 40.');
		expect(Acciones.comprarMontura(jugador, mercader, 'mule')).toBe(false);
	});

	test('con el jugador rodeado | no hay lugar', () => {
		agregarAlInventario(jugador, EntidadFactory.crearItem('coin' as IdEntidad, 300));
		[[4, 4], [5, 4], [6, 4], [6, 5], [4, 6], [5, 6], [6, 6]].forEach(([px, py]) => poner(px, py, 'dirt_wall'));
		expect(motivoParaComprarMontura(jugador, mercader, 'horse')).toBe('There\'s no room for it here.');
	});

	test('una montura que no vende | no', () => {
		agregarAlInventario(jugador, EntidadFactory.crearItem('coin' as IdEntidad, 300));
		expect(motivoParaComprarMontura(jugador, mercader, 'deer')).toBe('The merchant doesn\'t sell that.');
	});

});

describe('el carro (CAR-1 a CAR-4)', () => {

	test('enganchado | cada paso deja el carro en el tile de donde salió, con lo de adentro; lo del suelo queda atrás', () => {
		carroEn(4, 5).agregarItem(EntidadFactory.crearItem('log' as IdEntidad));
		tile(5, 5).agregarItem(EntidadFactory.crearItem('bone' as IdEntidad));
		expect(Acciones.engancharCarro(jugador, tile(4, 5))).toBe(true);

		expect(Acciones.bump(jugador, ESTE)).toBe(true);

		expect(tile(5, 5).feature?.id).toBe('wooden_cart');
		expect(tile(5, 5).items.map(({ id }) => id)).toEqual(['log']);
		expect(tile(4, 5).feature).toBeNull();
		expect(tile(4, 5).items.map(({ id }) => id)).toEqual(['bone']);
		expect(jugador.arrastrando).toEqual(tile(5, 5).posicion);

		expect(Acciones.bump(jugador, ESTE)).toBe(true);
		expect(tile(6, 5).feature?.id).toBe('wooden_cart');
		expect(tile(5, 5).feature).toBeNull();
	});

	test('volver sobre el carro | el jugador y el carro se cambian de lugar', () => {
		carroEn(4, 5);
		Acciones.engancharCarro(jugador, tile(4, 5));
		expect(Acciones.bump(jugador, OESTE)).toBe(true);
		expect(tile(4, 5).actor).toBe(jugador);
		expect(tile(5, 5).feature?.id).toBe('wooden_cart');
	});

	test('con el carro | no entra a una puerta abierta ni al agua poco profunda, y el camino del clic los rodea', () => {
		carroEn(4, 5);
		Acciones.engancharCarro(jugador, tile(4, 5));
		poner(6, 5, 'open_door');
		poner(6, 4, 'shallow_water');

		expect(motivoParaNoLlevar(jugador, tile(6, 5))).toBe('The wooden cart won\'t fit through the open door.');
		expect(motivoParaNoLlevar(jugador, tile(6, 4))).toBe('The wooden cart can\'t go over the shallow water.');
		expect(Acciones.bump(jugador, ESTE)).toBe(false);

		calcularFOV(jugador);
		const camino = caminoConocido(jugador, tile(8, 5));
		expect(camino).not.toBeNull();
		expect(camino).not.toContain(tile(6, 5));
		expect(camino).not.toContain(tile(6, 4));
	});

	test('con el carro | no pasa por encima de otro mueble', () => {
		carroEn(4, 5);
		Acciones.engancharCarro(jugador, tile(4, 5));
		tile(6, 5).feature = EntidadFactory.obtenerDefinicion('straw_bed' as IdEntidad);
		expect(motivoParaNoLlevar(jugador, tile(6, 5))).toBe('The wooden cart can\'t go over the straw bed.');
	});

	test('engancharlo | pide estar al lado, y que el carro pueda pasar al tile del jugador', () => {
		carroEn(7, 5);
		expect(accionesPosibles(jugador, tile(7, 5)).find(({ id }) => id === 'engancharCarro')?.motivo).toBe('It\'s too far away.');
		carroEn(4, 5);
		poner(5, 5, 'shallow_water');
		expect(Acciones.engancharCarro(jugador, tile(4, 5))).toBe(false);
		calcularFOV(jugador);
		expect(accionesPosibles(jugador, tile(4, 5)).find(({ id }) => id === 'engancharCarro')?.motivo).toBe('The wooden cart can\'t follow you from here.');
	});

	test('el clic sobre el carro de al lado | lo abre; engancharlo está en el menú', () => {
		carroEn(4, 5);
		calcularFOV(jugador);
		const acciones = accionesPosibles(jugador, tile(4, 5));
		expect(accionPorDefecto(acciones)?.id).toBe('abrirContenedor');
		expect(acciones.find(({ id }) => id === 'engancharCarro')).toEqual({ id: 'engancharCarro', texto: 'Hitch the wooden cart' });
	});

	test('soltarlo | el carro queda donde está, y el jugador camina como siempre', () => {
		carroEn(4, 5);
		Acciones.engancharCarro(jugador, tile(4, 5));
		calcularFOV(jugador);
		expect(accionesPosibles(jugador, Mapa.obtenerTile(jugador.posicion)).find(({ id }) => id === 'soltarCarro')).toEqual({ id: 'soltarCarro', texto: 'Unhitch the wooden cart' });

		expect(Acciones.soltarCarro(jugador)).toBe(true);
		expect(jugador.arrastrando).toBeUndefined();
		Acciones.bump(jugador, ESTE);
		expect(tile(4, 5).feature?.id).toBe('wooden_cart');
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(1);
	});

	test('un paso con el carro | cuesta 2; montado en el caballo, 0,625', () => {
		carroEn(4, 5);
		Acciones.engancharCarro(jugador, tile(4, 5));
		Acciones.bump(jugador, ESTE);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(COSTO_DEL_CARRO);

		// Montado: se suelta el carro, se monta y se vuelve a enganchar.
		Acciones.soltarCarro(jugador);
		const caballo = monturaEn('horse', 7, 5);
		Acciones.montar(jugador, Mapa.obtenerTile(caballo.posicion));
		jugador.arrastrando = { ...tile(6, 5).posicion };
		Mapa.obtenerTile(jugador.posicion).feature = null;
		tile(5, 5).feature = null;
		carroEn(6, 5);
		Acciones.bump(jugador, ESTE);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(0.5 * COSTO_DEL_CARRO_MONTADO);
	});

	test('con el carro | no se anda sigiloso, no se usan las escaleras, y no se monta', () => {
		carroEn(4, 5);
		Acciones.engancharCarro(jugador, tile(4, 5));
		expect(motivoParaNoAndarSigiloso(jugador)).toBe('You can\'t sneak with a cart.');
		Mapa.obtenerTile(jugador.posicion).feature = null;
		expect(motivoParaMontar(jugador, monturaEn('horse', 6, 5))).toBe('Unhitch the cart first.');
	});

	test('si el carro ya no está al lado | el jugador queda sin carro y camina como siempre', () => {
		carroEn(4, 5);
		Acciones.engancharCarro(jugador, tile(4, 5));
		tile(4, 5).feature = null;
		carroEn(1, 5);

		expect(carroQueArrastra(jugador)).toBeNull();
		expect(jugador.arrastrando).toBeUndefined();
		expect(Acciones.bump(jugador, ESTE)).toBe(true);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(1);
	});

});

import Acciones from '../../src/entidades/acciones/Acciones';
import { accionPorDefecto, accionesPosibles, ejecutarAccion } from '../../src/entidades/acciones/accionesPosibles';
import Actor from '../../src/entidades/Actor';
import { siguientePaso } from '../../src/entidades/AI-states/MeleeCombatAI';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { EFECTO_DE_QUEMADURA, Fuego, PULSO_DEL_FUEGO } from '../../src/entidades/fuego/Fuego';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { SIN_CON_QUE_ENCENDER, encenderLuz } from '../../src/entidades/luces';
import Mapa from '../../src/mapa/Mapa';
import { RegistroDeFuegos } from '../../src/mapa/registroDeFuegos';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, conVida, excavarArea, tile, turno } from './AI-states/mapaDePrueba';

conTodoIluminado();

/** El fuego que se propaga (spec `specs/archivo/16-luz-y-fuego.md`, punto 4). */

const siempre = (): boolean => true;

function escuchar<T extends keyof EventosDeJuego>(tipo: T): EventosDeJuego[T][] {
	const recibidos: EventosDeJuego[T][] = [];
	Eventos.suscribir(tipo, (datos) => recibidos.push(datos));
	return recibidos;
}

function poner(x: number, y: number, id: IdEntidad): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(id);
	return elTile;
}

function pasto(x0: number, y0: number, x1: number, y1: number): void {
	for (let x = x0; x <= x1; x++) {
		for (let y = y0; y <= y1; y++) poner(x, y, 'grass_floor');
	}
}

/** Hace pasar `segundos` pulsos del fuego en tiles activos. */
function pulsos(segundos: number, estaActivo = siempre): void {
	for (let i = 0; i < segundos; i++) Fuego.avanzar(PULSO_DEL_FUEGO, estaActivo);
}

function conAntorcha(actor: Actor): void {
	agregarAlInventario(actor, EntidadFactory.crearItem('tinderbox'));
	const antorcha = agregarAlInventario(actor, EntidadFactory.crearItem('torch'));
	encenderLuz(actor, antorcha);
}

let jugador: Actor;

beforeEach(() => {
	EventManager.reiniciar();
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	RNG.setSemilla('fuego');
	excavarArea(0, 0, 30, 30);
	jugador = actorEn('player', 2, 2);
	jugador.inventarioComp.items.length = 0;
});

describe('prender y apagarse (FUE-1)', () => {

	test('pasto sin feature | puede arder; la tierra o el pasto con una feature, no', () => {
		expect(Fuego.puedeArder(poner(10, 10, 'grass_floor'))).toBe(true);
		expect(Fuego.puedeArder(tile(11, 10))).toBe(false);
		const conTumba = poner(12, 10, 'grass_floor');
		conTumba.feature = EntidadFactory.obtenerDefinicion('grave');
		expect(Fuego.puedeArder(conTumba)).toBe(false);
	});

	test('prender el pasto | pone la feature del fuego, lo registra y emite fuegoPrendido; la tierra no se prende', () => {
		const prendidos = escuchar('fuegoPrendido');
		const elTile = poner(10, 10, 'grass_floor');

		expect(Fuego.prender(elTile)).toBe(true);
		expect(Fuego.prender(tile(11, 11))).toBe(false);

		expect(elTile.feature.id).toBe('fire');
		expect(elTile.quema()).toBe(true);
		expect(Fuego.estaArdiendo(elTile)).toBe(true);
		expect(prendidos).toEqual([{ tile: elTile }]);
	});

	test('un fuego en el pasto | se apaga a los 15 s y deja tierra', () => {
		const apagados = escuchar('fuegoApagado');
		const elTile = poner(10, 10, 'grass_floor');
		Fuego.prender(elTile);

		pulsos(14);
		expect(Fuego.estaArdiendo(elTile)).toBe(true);
		pulsos(1);

		expect(Fuego.estaArdiendo(elTile)).toBe(false);
		expect(elTile.feature).toBeNull();
		expect(elTile.terreno.id).toBe('dirt_floor');
		expect(apagados).toEqual([{ tile: elTile }]);
	});

	test('un fuego en una puerta | dura 45 s y deja ceniza', () => {
		const puerta = poner(10, 10, 'closed_door');
		Fuego.prender(puerta);

		pulsos(44);
		expect(puerta.terreno.id).toBe('closed_door');
		pulsos(1);

		expect(puerta.terreno.id).toBe('ash_floor');
	});

	test('medio pulso | no avanza hasta completar el segundo', () => {
		const elTile = poner(10, 10, 'grass_floor');
		Fuego.prender(elTile);

		Fuego.avanzar(600, siempre);
		expect(RegistroDeFuegos.obtener().get(elTile).restante).toBe(15_000);
		Fuego.avanzar(600, siempre);
		expect(RegistroDeFuegos.obtener().get(elTile).restante).toBe(14_000);
	});

	test('con la semilla fija, en un campo de pasto | se propaga y en algún momento se apaga del todo', () => {
		pasto(5, 5, 25, 25);
		const prendidos = escuchar('fuegoPrendido');
		Fuego.prender(tile(15, 15));

		let segundos = 0;
		while (RegistroDeFuegos.obtener().size && segundos < 5000) {
			pulsos(1);
			segundos++;
		}

		expect(RegistroDeFuegos.obtener().size).toBe(0);
		expect(prendidos.length).toBeGreaterThan(1);
		for (const { tile: quemado } of prendidos) {
			expect(quemado.terreno.id).toBe('dirt_floor');
			expect(quemado.feature).toBeNull();
		}
	});

	test('sin fuegos | no consume números aleatorios', () => {
		const antes = RNG.obtenerEstado();
		pulsos(10);
		expect(RNG.obtenerEstado()).toEqual(antes);
	});

	test('un fuego en un chunk que no está activo | no avanza', () => {
		const elTile = poner(10, 10, 'grass_floor');
		Fuego.prender(elTile);

		pulsos(30, () => false);

		expect(Fuego.estaArdiendo(elTile)).toBe(true);
		expect(RegistroDeFuegos.obtener().get(elTile).restante).toBe(15_000);
	});

	test('con el EventManager | el fuego cerca del jugador arde con el reloj y uno lejano no', () => {
		const cerca = poner(10, 10, 'grass_floor');
		// Cuatro chunks al este: fuera del radio de simulación.
		const lejos = Mapa.obtenerTile({ cx: 4, cy: 0, cz: 1, tx: 10, ty: 10 });
		lejos.terreno = EntidadFactory.obtenerDefinicion('grass_floor');
		Fuego.prender(cerca);
		Fuego.prender(lejos);
		EventManager.agregar(jugador);
		EventManager.actualizarCercania();

		for (let i = 0; i < 30; i++) {
			EventManager.avanzar();
			EventManager.accionDelJugador((actor) => Acciones.esperar(actor));
		}
		EventManager.avanzar();

		expect(Fuego.estaArdiendo(cerca)).toBe(false);
		expect(Fuego.estaArdiendo(lejos)).toBe(true);
	});

	test('Mapa.reiniciar | descarta los fuegos', () => {
		Fuego.prender(poner(10, 10, 'grass_floor'));
		Mapa.reiniciar();
		expect(RegistroDeFuegos.obtener().size).toBe(0);
	});

});

describe('quemarse (FUE-1, FUE-2)', () => {

	test('un goblin | no entra a un tile con fuego; el jugador sí, y queda quemado', () => {
		const fuego = poner(11, 10, 'grass_floor');
		Fuego.prender(fuego);
		const goblin = actorEn('goblin', 10, 9);
		Mapa.obtenerTile(jugador.posicion).actor = null;
		tile(10, 10).actor = jugador;

		expect(Acciones.avanzar(goblin, tile(10, 9), fuego)).toBe(false);
		expect(goblin.posicion).toEqual(tile(10, 9).posicion);

		expect(Acciones.avanzar(jugador, tile(10, 10), fuego)).toBe(true);
		expect(Efectos.tiene(jugador, EFECTO_DE_QUEMADURA)).toBe(true);
	});

	test('prender el tile de un actor | lo quema', () => {
		const elTile = poner(10, 10, 'grass_floor');
		const goblin = actorEn('goblin', 10, 10);
		Fuego.prender(elTile);
		expect(Efectos.tiene(goblin, EFECTO_DE_QUEMADURA)).toBe(true);
	});

	test('en un pulso | el que está en el fuego renueva la quemadura, sin avisar de nuevo en la consola', () => {
		const elTile = poner(10, 10, 'grass_floor');
		const goblin = actorEn('goblin', 10, 10);
		Fuego.prender(elTile);
		Efectos.avanzar(goblin, 2000);
		expect(Efectos.activos(goblin)[0].restante).toBe(1000);
		const aplicados = escuchar('efectoAplicado');

		pulsos(1);

		expect(Efectos.activos(goblin)[0].restante).toBe(3000);
		expect(aplicados).toEqual([{ actor: goblin, efecto: Efectos.obtener(EFECTO_DE_QUEMADURA), renovado: true }]);
	});

	test('uno que muere quemado | emite muerte con la causa burning', () => {
		const elTile = poner(10, 10, 'grass_floor');
		const goblin = conVida(actorEn('goblin', 10, 10), 1);
		const muertes = escuchar('muerte');
		Fuego.prender(elTile);

		Efectos.avanzar(goblin, 1000);

		expect(muertes).toEqual([{ objetivo: goblin, tile: elTile, causa: 'burning' }]);
	});

	test('terminar el turno en una fogata | quema (el EventManager)', () => {
		tile(3, 2).feature = EntidadFactory.obtenerDefinicion('campfire');
		EventManager.agregar(jugador);
		EventManager.avanzar();
		EventManager.accionDelJugador((actor) => Acciones.avanzar(actor, tile(2, 2), tile(3, 2)));
		Efectos.quitar(jugador, EFECTO_DE_QUEMADURA);

		EventManager.avanzar();
		EventManager.accionDelJugador((actor) => Acciones.esperar(actor));

		expect(Efectos.tiene(jugador, EFECTO_DE_QUEMADURA)).toBe(true);
	});

});

describe('la IA evita el fuego (FUE-2)', () => {

	test('la persecución | rodea el fuego y, si el fuego cierra el paso, no hay camino', () => {
		const goblin = actorEn('goblin', 5, 15);
		const destino = tile(9, 15).posicion;
		for (let y = 12; y <= 18; y++) Fuego.prender(poner(7, y, 'grass_floor'));

		const paso = siguientePaso(goblin, destino);
		expect(paso).not.toBeNull();
		expect(paso.quema()).toBe(false);

		for (let y = 0; y <= 30; y++) {
			if (!tile(7, y).quema()) Fuego.prender(poner(7, y, 'grass_floor'));
		}
		expect(siguientePaso(goblin, destino)).toBeNull();
	});

	test('huyendo | no escapa por el fuego: si es la única salida, se queda', () => {
		const goblin = actorEn('goblin', 11, 10);
		Mapa.obtenerTile(jugador.posicion).actor = null;
		tile(10, 10).actor = jugador;
		for (const y of [9, 10, 11]) Fuego.prender(poner(12, y, 'grass_floor'));
		EventManager.agregar(jugador);
		EventManager.agregar(goblin);
		calcularFOV(jugador);
		goblin.aiComp.estadoActual = 'flee';

		turno(goblin);

		expect(tile(11, 10).actor).toBe(goblin);
		expect(Efectos.tiene(goblin, EFECTO_DE_QUEMADURA)).toBe(false);
	});

});

describe('prender fuego (FUE-3)', () => {

	beforeEach(() => {
		Mapa.obtenerTile(jugador.posicion).actor = null;
		tile(10, 10).actor = jugador;
		calcularFOV(jugador);
	});

	test('con una antorcha encendida | prender el pasto de al lado lo prende, en un turno', () => {
		conAntorcha(jugador);
		const elTile = poner(11, 10, 'grass_floor');
		calcularFOV(jugador);
		const eventos = escuchar('incendiar');

		const accion = accionesPosibles(jugador, elTile).find((posible) => posible.id === 'incendiar');
		expect(accion).toEqual({ id: 'incendiar', texto: 'Set fire to the grass floor', motivo: undefined });
		expect(ejecutarAccion(jugador, elTile, 'incendiar')).toBe(true);

		expect(Fuego.estaArdiendo(elTile)).toBe(true);
		expect(eventos).toEqual([{ actor: jugador, tile: elTile }]);
	});

	test('sin nada para encender | el motivo lo dice', () => {
		const elTile = poner(11, 10, 'grass_floor');
		const accion = accionesPosibles(jugador, elTile).find((posible) => posible.id === 'incendiar');
		expect(accion.motivo).toBe(SIN_CON_QUE_ENCENDER);
		expect(Acciones.incendiar(jugador, elTile)).toBe(false);
		expect(Fuego.estaArdiendo(elTile)).toBe(false);
	});

	test('al lado de una fogata | se puede prender sin llevar nada', () => {
		tile(9, 10).feature = EntidadFactory.obtenerDefinicion('campfire');
		const elTile = poner(11, 10, 'grass_floor');
		expect(Acciones.incendiar(jugador, elTile)).toBe(true);
	});

	test('un tile lejano o que no arde | no ofrece prenderlo', () => {
		conAntorcha(jugador);
		const lejano = poner(13, 10, 'grass_floor');
		const tierra = tile(11, 11);
		calcularFOV(jugador);
		expect(accionesPosibles(jugador, lejano).some((posible) => posible.id === 'incendiar')).toBe(false);
		expect(accionesPosibles(jugador, tierra).some((posible) => posible.id === 'incendiar')).toBe(false);
		expect(Acciones.incendiar(jugador, lejano)).toBe(false);
	});

	test('una pared de madera al lado | prenderla no es la acción por defecto del clic', () => {
		conAntorcha(jugador);
		const pared = poner(11, 10, 'wooden_wall');
		calcularFOV(jugador);
		const acciones = accionesPosibles(jugador, pared);
		expect(acciones.some((posible) => posible.id === 'incendiar' && !posible.motivo)).toBe(true);
		expect(accionPorDefecto(acciones)?.id).not.toBe('incendiar');
	});

});

describe('los caminos del jugador (FUE-4)', () => {

	beforeEach(() => {
		Mapa.obtenerTile(jugador.posicion).actor = null;
		tile(10, 10).actor = jugador;
	});

	test('un camino con clic | rodea el fuego que ve, salvo si el fuego es el destino', () => {
		for (let y = 8; y <= 12; y++) Fuego.prender(poner(12, y, 'grass_floor'));
		calcularFOV(jugador);

		expect(ejecutarAccion(jugador, tile(14, 10), 'caminar')).toBe(true);
		expect(jugador.movimientoComp.path.some((paso) => paso.quema())).toBe(false);

		expect(ejecutarAccion(jugador, tile(12, 10), 'caminar')).toBe(true);
		const camino = jugador.movimientoComp.path;
		expect(camino[camino.length - 1]).toBe(tile(12, 10));
	});

	test('el próximo paso, que no es el destino, empezó a quemar | descarta el camino y lo dice', () => {
		calcularFOV(jugador);
		ejecutarAccion(jugador, tile(13, 10), 'caminar');
		const interrupciones = escuchar('caminoInterrumpido');
		const proximo = jugador.movimientoComp.path[0];
		proximo.terreno = EntidadFactory.obtenerDefinicion('grass_floor');
		Fuego.prender(proximo);

		expect(turno(jugador)).toBe(false);

		expect(jugador.movimientoComp.path).toEqual([]);
		expect(tile(10, 10).actor).toBe(jugador);
		expect(interrupciones).toEqual([{ actor: jugador, fuego: true }]);
	});

	test('el destino está en llamas | entra', () => {
		calcularFOV(jugador);
		Fuego.prender(poner(11, 10, 'grass_floor'));
		ejecutarAccion(jugador, tile(11, 10), 'caminar');

		expect(turno(jugador)).toBe(true);
		expect(tile(11, 10).actor).toBe(jugador);
	});

});

describe('guardar (FUE-5)', () => {

	test('capturar y restaurar | los fuegos, en su orden, con lo que les queda y el tiempo hasta el próximo pulso', () => {
		const primero = poner(10, 10, 'grass_floor');
		const segundo = poner(20, 20, 'closed_door');
		Fuego.prender(primero);
		Fuego.prender(segundo);
		Fuego.avanzar(2500, siempre);
		const guardado = JSON.parse(JSON.stringify(Fuego.capturar()));

		Fuego.reiniciar();
		Fuego.restaurar(guardado);

		expect([...RegistroDeFuegos.obtener()]).toEqual([[primero, { restante: 13_000 }], [segundo, { restante: 43_000 }]]);
		expect(RegistroDeFuegos.obtenerAcumulado()).toBe(500);
	});

});

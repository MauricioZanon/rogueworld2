import Actor from '../../../src/entidades/Actor';
import { accionesPosibles } from '../../../src/entidades/acciones/accionesPosibles';
import Acciones from '../../../src/entidades/acciones/Acciones';
import { avisar } from '../../../src/entidades/AI-states/aviso';
import { DISTANCIA_DE_EMBOSCADA, chanceDeDescubrirlo, estaOculto } from '../../../src/entidades/AI-states/emboscada';
import { enemigosALaVista } from '../../../src/entidades/AI-states/percepcion';
import { motivoParaNoArrojar } from '../../../src/entidades/distancia';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import { conoce } from '../../../src/entidades/enciclopedia/conocimiento';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { hacerRuido } from '../../../src/entidades/ruido';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import { estaDesprevenido, nivelDeSospecha } from '../../../src/entidades/sigilo';
import { enemigosVisibles } from '../../../src/entidades/vigilancia';
import Mapa from '../../../src/mapa/Mapa';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import RNG from '../../../src/utils/RNG/RNG';
import { describirTile } from '../../../src/vistas/gamescreen/utils/describirTile';
import { conTodoIluminado } from '../../luzDePrueba';
import { actorEn, dondeEsta, excavarArea, tile, turno } from './mapaDePrueba';

conTodoIluminado();

/** Los emboscadores (spec `specs/archivo/51-ia-tactica.md`, punto 4). */

function escuchar<T extends keyof EventosDeJuego>(evento: T): EventosDeJuego[T][] {
	const recibidos: EventosDeJuego[T][] = [];
	Eventos.suscribir(evento, (datos) => recibidos.push(datos));
	return recibidos;
}

/** Todas las tiradas de 0 a 1 salen así. */
function conElDado(valor: number): void {
	jest.spyOn(RNG, 'getRandom').mockReturnValue(valor);
}

/** El jugador espera un turno y actúan los demás. */
function esperar(): void {
	EventManager.avanzar();
	if (!EventManager.accionDelJugador(Acciones.esperar)) throw new Error('No era el turno del jugador');
	EventManager.avanzar();
}

let jugador: Actor;
let araña: Actor;

beforeEach(() => {
	RNG.setSemilla('emboscada');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	excavarArea(0, 0, 14, 10);
	jugador = actorEn('player', 4, 5);
	araña = actorEn('giant_spider', 6, 5);
	calcularFOV(jugador);
});

afterEach(() => {
	jest.restoreAllMocks();
});

describe('oculta (IAE-1)', () => {

	test('empieza oculta | y el jugador no la ve: ni en el mapa, ni en la descripción, ni en sus acciones', () => {
		const suelo = EntidadFactory.obtenerDefinicion('dirt_floor').renderComp.simbolo;

		expect(estaOculto(araña)).toBe(true);
		expect(tile(6, 5).actorVisible).toBeNull();
		expect(tile(6, 5).simbolo).toBe(suelo);
		expect(enemigosALaVista(jugador)).toEqual([]);
		expect(enemigosVisibles(jugador).size).toBe(0);
		expect(describirTile(tile(6, 5), jugador.visionComp, jugador).join(' ')).not.toMatch(/spider/i);
		expect(accionesPosibles(jugador, tile(6, 5)).map(({ texto }) => texto).join(' ')).not.toMatch(/spider/i);
		expect(accionesPosibles(jugador, tile(6, 5)).find(({ id }) => id === 'caminar').motivo).toBeUndefined();
		expect(nivelDeSospecha(araña, jugador)).toBeNull();
		expect(conoce(jugador, 'criaturas', 'giant_spider')).toBe(false);
	});

	test('en la trayectoria de lo que arroja | no lo delata', () => {
		const piedra = EntidadFactory.crearItem('stone');
		jugador.inventarioComp.items.push(piedra);

		expect(motivoParaNoArrojar(jugador, piedra, tile(8, 5))).toBeUndefined();
	});

	test('los demás NPC | la ven', () => {
		const goblin = actorEn('goblin', 8, 5);

		expect(enemigosALaVista(goblin)).toContain(araña);
	});

	test('otro animal | no empieza oculto', () => {
		expect(estaOculto(actorEn('wolf', 10, 5))).toBe(false);
	});

});

describe('descubrirla (IAE-2)', () => {

	test('la chance | 50 % más la diferencia entre la percepción y el sigilo', () => {
		const antes = chanceDeDescubrirlo(jugador, araña);
		jugador.modificadores.push({ fuente: 'prueba', nombre: 'prueba', stat: 'percepcion', tipo: 'suma', valor: 10 });
		expect(chanceDeDescubrirlo(jugador, araña)).toBe(antes + 10);

		jugador.modificadores.push({ fuente: 'prueba', nombre: 'prueba', stat: 'percepcion', tipo: 'suma', valor: 500 });
		expect(chanceDeDescubrirlo(jugador, araña)).toBe(95);
	});

	test('a 2 tiles, con el dado a acertar | se revela, se dibuja y queda en la enciclopedia', () => {
		const revelados = escuchar('revelado');
		conElDado(0);

		esperar();

		expect(revelados).toEqual([{ actor: araña, como: 'visto' }]);
		expect(Mapa.obtenerTile(araña.posicion)).toMatchObject({ actorVisible: araña, simbolo: araña.renderComp.simbolo });
		expect(conoce(jugador, 'criaturas', 'giant_spider')).toBe(true);
	});

	test('con el dado a fallar | sigue oculta y no se mueve', () => {
		conElDado(0.999);

		for (let i = 0; i < 5; i++) esperar();

		expect(estaOculto(araña)).toBe(true);
		expect(dondeEsta(araña)).toEqual({ x: 6, y: 5 });
	});

	test(`a más de ${ DISTANCIA_DE_EMBOSCADA } tiles o detrás de una pared | no hay tirada`, () => {
		const lejos = actorEn('giant_spider', 8, 5);
		tile(6, 5).actor = null;
		EventManager.quitar(araña);
		conElDado(0);

		esperar();
		expect(estaOculto(lejos)).toBe(true);

		const tapada = actorEn('giant_spider', 6, 5);
		tile(5, 5).terreno = EntidadFactory.obtenerDefinicion('dirt_wall');
		calcularFOV(jugador);
		esperar();
		expect(estaOculto(tapada)).toBe(true);
	});

});

describe('la emboscada (IAE-3)', () => {

	test('pasar al lado | recibe un golpe a traición, crítico, y queda a la vista', () => {
		const ataques = escuchar('ataque');
		const revelados = escuchar('revelado');
		conElDado(0.96);
		EventManager.avanzar();
		// Al caminar al lado, el jugador no la descubre (el dado falla); la araña, en su turno, ataca.
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0.96);
		EventManager.accionDelJugador((actor) => Acciones.bump(actor, { x: 1, y: 0 }));
		expect(estaDesprevenido(jugador, araña)).toBe(true);
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0);
		EventManager.avanzar();

		expect(ataques[0]).toMatchObject({ atacante: araña, objetivo: jugador, acerto: true, critico: true, aTraicion: true });
		expect(revelados).toEqual([{ actor: araña, como: 'ataque' }]);
		expect(araña.aiComp.estadoActual).toBe('combat');
		expect(estaDesprevenido(jugador, araña)).toBe(false);
	});

	test('chocarse con ella | la revela y pierde el paso, sin atacarla', () => {
		const ataques = escuchar('ataque');
		const revelados = escuchar('revelado');
		tile(6, 5).actor = null;
		tile(5, 5).actor = araña;

		expect(Acciones.bump(jugador, { x: 1, y: 0 })).toBe(true);

		expect(revelados).toEqual([{ actor: araña, como: 'pisado' }]);
		expect(ataques).toEqual([]);
		expect(dondeEsta(jugador)).toEqual({ x: 4, y: 5 });
	});

	test('un golpe | la revela, aunque falle', () => {
		const goblin = actorEn('goblin', 7, 5);
		Acciones.atacar(goblin, tile(6, 5));

		expect(estaOculto(araña)).toBe(false);
	});

	test('una luz en su tile | la revela en su turno', () => {
		tile(6, 5).feature = EntidadFactory.obtenerDefinicion('brazier');

		turno(araña);

		expect(estaOculto(araña)).toBe(false);
	});

	test('un aviso o un ruido | no la mueven', () => {
		const oso = actorEn('wolf', 8, 5);

		avisar(oso, jugador);
		hacerRuido(tile(7, 5), 10, jugador);

		expect(araña.aiComp.estadoActual).toBe('idle');
		expect(estaOculto(araña)).toBe(true);
	});

	test('el daño de un efecto | la revela', () => {
		Efectos.aplicar(araña, 'bleeding');
		Efectos.avanzar(araña, 600_000);

		expect(estaOculto(araña)).toBe(false);
	});

});

describe('guardar y cargar (IAE-5)', () => {

	const copiar = (actor: Actor): Actor => deserializar(JSON.parse(JSON.stringify(serializar(actor))));

	test('oculta | sigue oculta; descubierta, sigue a la vista', () => {
		expect(estaOculto(copiar(araña))).toBe(true);

		araña.aiComp.oculto = false;
		expect(estaOculto(copiar(araña))).toBe(false);
		expect(serializar(araña).ia).not.toHaveProperty('oculto');
	});

});

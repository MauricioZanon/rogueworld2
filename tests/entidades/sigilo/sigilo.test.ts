import Acciones from '../../../src/entidades/acciones/Acciones';
import Actor from '../../../src/entidades/Actor';
import { duermeElNPC } from '../../../src/entidades/AI-states/rutina';
import { chanceDeAcertar, peligrosidad } from '../../../src/entidades/combate';
import Entidad from '../../../src/entidades/Entidad';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../../src/entidades/equipo';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import { reputacionCon } from '../../../src/entidades/reputacion';
import { hacerRuido } from '../../../src/entidades/ruido';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import {
	COSTO_SIGILOSO, PRACTICA_POR_TRAICION, SOSPECHA_MAXIMA, UMBRAL_DE_SOSPECHA, actualizarSospecha, cambiarSigilo, cuantoNota, estaDesprevenido,
	loDescubrio, motivoParaNoAndarSigiloso,
} from '../../../src/entidades/sigilo';
import { IDS_SKILLS } from '../../../src/entidades/skills/RegistroDeSkills';
import { Skills } from '../../../src/entidades/skills/Skills';
import { ESTE } from '../../../src/mapa/Direcciones';
import Mapa from '../../../src/mapa/Mapa';
import { distanciaEntre, obtenerGlobal } from '../../../src/mapa/Posicion';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../../src/utils/FOV/luz';
import RNG from '../../../src/utils/RNG/RNG';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { dadosFijos } from '../../dadosFijos';
import { actorEn, distancia, excavarArea, levantarPared, local, tile, turno } from '../AI-states/mapaDePrueba';

/**
 * El sigilo (spec `specs/archivo/sigilo.md`, puntos 2 a 5). Bajo tierra (`z = 1`): todo es pared salvo lo que se excava y, salvo con
 * `conLuz`, está oscuro.
 */

const HORA = 3_600_000;

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('sigilo');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	usarLuzNatural(null);
});

afterAll(() => {
	usarLuzNatural(null);
	Tiempo.reiniciar();
});

function conLuz(): void {
	usarLuzNatural(() => 1);
}

/** El jugador en (x, y), primero en la cola, con su FOV calculado. */
function jugadorEn(x: number, y: number): Actor {
	jugador = actorEn('jugador', x, y);
	calcularFOV(jugador);
	return jugador;
}

/** Mueve al jugador a otro tile (sin que sea un paso) y recalcula su FOV. */
function llevarAlJugador(x: number, y: number): void {
	Mapa.obtenerTile(jugador.posicion).actor = null;
	tile(x, y).actor = jugador;
	calcularFOV(jugador);
}

/** Un turno del NPC como lo hace el `EventManager`: primero nota (o va olvidando) al jugador, después actúa. */
function turnoDe(npc: Entidad): boolean {
	actualizarSospecha(npc);
	return turno(npc);
}

function escuchar<T extends keyof EventosDeJuego>(evento: T): EventosDeJuego[T][] {
	const recibidos: EventosDeJuego[T][] = [];
	Eventos.suscribir(evento, (datos) => recibidos.push(datos));
	return recibidos;
}

/**
 * Un pasillo de (0, 3) a (x, 3), con el goblin en la punta y otro goblin adelante que le tapa el paso: no se puede mover, ni al
 * azar ni para investigar, así que siempre está a la misma distancia del jugador.
 */
function goblinQuietoEn(x: number): Actor {
	excavarArea(0, 3, x, 3);
	actorEn('goblin', x - 1, 3);
	return actorEn('goblin', x, 3);
}

describe('andar sigiloso (SIGA-1 a SIGA-3)', () => {

	beforeEach(() => {
		excavarArea(0, 0, 10, 6);
		jugadorEn(2, 3);
	});

	test('un paso por pasto | cuesta 1,5 veces más; por agua poco profunda, 3 veces lo de un paso por pasto', () => {
		tile(3, 3).terreno = EntidadFactory.obtenerDefinicion('piso_pasto');
		tile(4, 3).terreno = EntidadFactory.obtenerDefinicion('agua_poco_profunda');
		cambiarSigilo(jugador, true);

		Acciones.bump(jugador, ESTE);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(COSTO_SIGILOSO);

		Acciones.bump(jugador, ESTE);
		expect(jugador.aiComp.multiplicadorDeCosto).toBe(3);
	});

	test('cambiar de modo | no avanza el reloj ni consume el turno, y avisa con sigilo', () => {
		const avisos = escuchar('sigilo');
		const turnoAntes = jugador.aiComp.proximoTurno;
		const relojAntes = Tiempo.obtenerTranscurrido();

		cambiarSigilo(jugador, true);
		cambiarSigilo(jugador, true);
		expect(jugador.sigiloso).toBe(true);
		cambiarSigilo(jugador, false);

		expect(jugador.sigiloso).toBeUndefined();
		expect(avisos).toEqual([{ actor: jugador, sigiloso: true }, { actor: jugador, sigiloso: false }]);
		expect(jugador.aiComp.proximoTurno).toBe(turnoAntes);
		expect(Tiempo.obtenerTranscurrido()).toBe(relojAntes);
		expect(EventManager.esTurnoDelJugador()).toBe(true);
	});

	test('se puede andar sigiloso siempre', () => {
		expect(motivoParaNoAndarSigiloso(jugador)).toBeUndefined();
	});

	test('guardar y cargar | conserva el modo sigiloso', () => {
		expect(deserializar(serializar(jugador)).sigiloso).toBeUndefined();
		cambiarSigilo(jugador, true);
		expect(deserializar(serializar(jugador)).sigiloso).toBe(true);
	});

});

describe('la sospecha (SIGN-1 a SIGN-7)', () => {

	test('un goblin a 8 tiles, con luz, el jugador sin andar sigiloso | no lo ataca en el primer turno; lo descubre en el tercero', () => {
		conLuz();
		jugadorEn(1, 3);
		const goblin = goblinQuietoEn(9);
		calcularFOV(jugador);
		const descubiertos = escuchar('descubierto');

		turnoDe(goblin);
		expect(goblin.aiComp.sospecha).toBe(48);
		expect(goblin.aiComp.estadoActual).toBe('idle');
		turnoDe(goblin);
		expect(goblin.aiComp.estadoActual).toBe('idle');
		turnoDe(goblin);

		expect(goblin.aiComp.sospecha).toBe(SOSPECHA_MAXIMA);
		expect(descubiertos).toEqual([{ npc: goblin, jugador }]);
		expect(goblin.aiComp.estadoActual).toBe('combat');
	});

	test('el mismo goblin a 2 tiles | lo descubre en el acto', () => {
		conLuz();
		jugadorEn(1, 3);
		const goblin = goblinQuietoEn(3);
		calcularFOV(jugador);

		turnoDe(goblin);

		expect(goblin.aiComp.estadoActual).toBe('combat');
	});

	test('sigiloso, a oscuras y a 5 tiles | tarda 10 turnos; con la skill sigilo en 3, más', () => {
		jugadorEn(1, 3);
		const goblin = goblinQuietoEn(6);
		calcularFOV(jugador);
		cambiarSigilo(jugador, true);

		const turnosHastaDescubrirlo = (): number => {
			let turnos = 0;
			while (goblin.aiComp.estadoActual === 'idle' && turnos < 50) {
				turnoDe(goblin);
				turnos++;
			}
			return turnos;
		};

		expect(cuantoNota(goblin, jugador)).toBe(11);
		expect(turnosHastaDescubrirlo()).toBe(10);

		goblin.aiComp.estadoActual = 'idle';
		goblin.aiComp.sospecha = 0;
		Skills.subirHasta(jugador, IDS_SKILLS.sigilo, 3);
		expect(turnosHastaDescubrirlo()).toBeGreaterThan(10);
	});

	test('el jugador sale de su vista | la sospecha baja 5 por turno, hasta 0', () => {
		conLuz();
		jugadorEn(1, 3);
		const goblin = goblinQuietoEn(9);
		levantarPared(5, 3, 3);
		calcularFOV(jugador);
		goblin.aiComp.sospecha = 12;

		actualizarSospecha(goblin);
		expect(goblin.aiComp.sospecha).toBe(7);
		actualizarSospecha(goblin);
		actualizarSospecha(goblin);
		expect(goblin.aiComp.sospecha).toBe(0);
	});

	test('un goblin en combate que lo pierde de vista | lo busca alerta: no lo descubre en el acto, salvo a 2 tiles andando', () => {
		conLuz();
		excavarArea(0, 0, 12, 6);
		jugadorEn(1, 3);
		const goblin = actorEn('goblin', 6, 3);
		goblin.aiComp.estadoActual = 'combat';
		goblin.aiComp.ultimaPosicionVista = local(6, 3);
		levantarPared(4, 0, 6);
		calcularFOV(jugador);

		turnoDe(goblin);
		expect(goblin.aiComp.estadoActual).toBe('searching');
		expect(goblin.aiComp.sospecha).toBe(UMBRAL_DE_SOSPECHA);

		// Vuelve a verlo, sigiloso, a 5 tiles: alerta, lo nota el doble, pero no lo descubre.
		tile(4, 3).terreno = EntidadFactory.obtenerDefinicion('piso_tierra');
		cambiarSigilo(jugador, true);
		const donde = obtenerGlobal(goblin.posicion);
		llevarAlJugador(donde.x - 5, donde.y);
		actualizarSospecha(goblin);
		expect(goblin.aiComp.sospecha).toBeLessThan(SOSPECHA_MAXIMA);
		expect(loDescubrio(goblin, jugador)).toBe(false);

		// Andando y a 2 tiles, sí.
		cambiarSigilo(jugador, false);
		llevarAlJugador(donde.x - 2, donde.y);
		actualizarSospecha(goblin);
		expect(loDescubrio(goblin, jugador)).toBe(true);
	});

	test('un ciervo | no huye del jugador sigiloso que se le acerca mientras no lo descubre; al descubrirlo, huye', () => {
		conLuz();
		excavarArea(0, 0, 20, 10);
		jugadorEn(2, 5);
		cambiarSigilo(jugador, true);
		const ciervo = actorEn('ciervo', 6, 5);

		turnoDe(ciervo);
		expect(distancia(ciervo, jugador)).toBeLessThanOrEqual(6);
		expect(ciervo.aiComp.estadoActual).toBe('idle');

		let turnos = 1;
		while (ciervo.aiComp.sospecha < SOSPECHA_MAXIMA && turnos < 20) {
			expect(ciervo.aiComp.estadoActual).toBe('idle');
			turnoDe(ciervo);
			turnos++;
		}

		expect(ciervo.aiComp.estadoActual).toBe('flee');
	});

	test('un aldeano que no es hostil | no acumula sospecha', () => {
		conLuz();
		excavarArea(0, 0, 10, 6);
		jugadorEn(2, 3);
		const aldeano = actorEn('aldeano', 5, 3);

		for (let i = 0; i < 5; i++) turnoDe(aldeano);

		expect(aldeano.aiComp.sospecha).toBe(0);
	});

	test('andar sigiloso cerca de goblins que no lo descubren | practica sigilo un punto por turno, aunque sean dos', () => {
		conLuz();
		jugadorEn(1, 3);
		goblinQuietoEn(9);
		cambiarSigilo(jugador, true);
		calcularFOV(jugador);

		EventManager.accionDelJugador((actor) => Acciones.esperar(actor));

		expect(Skills.experiencia(jugador, IDS_SKILLS.sigilo)).toBe(1);
	});

	test('sin andar sigiloso | no practica', () => {
		conLuz();
		jugadorEn(1, 3);
		goblinQuietoEn(9);

		EventManager.accionDelJugador((actor) => Acciones.esperar(actor));

		expect(Skills.experiencia(jugador, IDS_SKILLS.sigilo)).toBe(0);
	});

	test('volver a idle | olvida la sospecha y la pista', () => {
		conLuz();
		excavarArea(0, 0, 10, 6);
		jugadorEn(1, 3);
		const goblin = actorEn('goblin', 8, 3);
		goblin.aiComp.estadoActual = 'searching';
		goblin.aiComp.busqueda = { centro: local(8, 3), turnosRestantes: 0 };
		goblin.aiComp.sospecha = 40;
		levantarPared(4, 0, 6);
		calcularFOV(jugador);

		turnoDe(goblin);

		expect(goblin.aiComp.estadoActual).toBe('idle');
		expect(goblin.aiComp.sospecha).toBe(0);
		expect(goblin.aiComp.pista).toBeUndefined();
	});

	test('guardar y cargar | conserva la sospecha y la pista', () => {
		excavarArea(0, 0, 10, 6);
		jugadorEn(1, 3);
		const goblin = actorEn('goblin', 8, 3);
		goblin.aiComp.sospecha = 35;
		goblin.aiComp.pista = local(2, 3);

		const cargado = deserializar(serializar(goblin));

		expect(cargado.aiComp.sospecha).toBe(35);
		expect(cargado.aiComp.pista).toEqual(local(2, 3));
		expect(deserializar(serializar(actorEn('goblin', 9, 3))).aiComp.sospecha).toBe(0);
	});

	test('notar no consume números del RNG', () => {
		conLuz();
		jugadorEn(1, 3);
		const goblin = goblinQuietoEn(9);
		calcularFOV(jugador);
		const antes = RNG.obtenerEstado();

		actualizarSospecha(goblin);

		expect(RNG.obtenerEstado()).toEqual(antes);
	});

});

describe('el ruido leve e investigar (SIGR-1 a SIGR-4)', () => {

	/**
	 * Una sala con una pared en y = 2 que se abre en x = 9: el goblin, en (3, 1), no ve al jugador, que camina por y = 3. Un
	 * paso a (3, 3) o (4, 3) se oye a 2 tiles.
	 */
	function salaConPared(): Actor {
		excavarArea(0, 0, 10, 6);
		for (let x = 0; x <= 8; x++) tile(x, 2).terreno = EntidadFactory.obtenerDefinicion('pared_tierra');
		jugadorEn(2, 3);
		return actorEn('goblin', 3, 1);
	}

	test('un goblin del otro lado de la pared | oye los pasos: suma 30; con otro paso va a investigar adonde los oyó y lo busca ahí', () => {
		conLuz();
		const goblin = salaConPared();
		const ruidos = escuchar('ruido');
		const sospechas = escuchar('sospecha');

		EventManager.accionDelJugador((actor) => Acciones.bump(actor, ESTE));
		expect(goblin.aiComp.sospecha).toBe(30);
		expect(ruidos).toEqual([expect.objectContaining({ leve: true, oyentes: [goblin] })]);

		actualizarSospecha(goblin);
		expect(goblin.aiComp.sospecha).toBe(25);
		Acciones.bump(jugador, ESTE);
		expect(goblin.aiComp.sospecha).toBe(55);
		expect(goblin.aiComp.pista).toEqual(local(4, 3));
		expect(sospechas).toEqual([{ npc: goblin, pista: local(4, 3) }]);

		// El jugador se va lejos, a otra sala: el goblin va hasta donde lo oyó.
		excavarArea(40, 40, 42, 42);
		llevarAlJugador(41, 41);
		for (let i = 0; i < 40 && goblin.aiComp.estadoActual === 'idle'; i++) turnoDe(goblin);

		expect(goblin.aiComp.estadoActual).toBe('searching');
		expect(goblin.aiComp.busqueda.centro).toEqual(local(4, 3));
		// Llegó y, en el mismo turno, ya dio el primer paso buscando.
		expect(distanciaEntre(goblin.posicion, local(4, 3))).toBeLessThanOrEqual(1);
	});

	test('andando sigiloso | los pasos no suman sospecha', () => {
		conLuz();
		const goblin = salaConPared();
		cambiarSigilo(jugador, true);

		Acciones.bump(jugador, ESTE);

		expect(goblin.aiComp.sospecha).toBe(0);
	});

	test('un ataque del jugador | un goblin tranquilo a 5 tiles que no ve la pelea suma 30', () => {
		conLuz();
		excavarArea(0, 0, 12, 6);
		jugadorEn(2, 3);
		const zombi = actorEn('zombi', 3, 3);
		zombi.aiComp.estadoActual = 'combat';
		levantarPared(5, 0, 6);
		const goblin = actorEn('goblin', 7, 3);
		calcularFOV(jugador);

		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ acierto: 0.99 }));

		expect(goblin.aiComp.sospecha).toBe(30);
	});

	test('un goblin que investiga y ve al jugador | sigue llenando la sospecha: no lo descubre por haber oído algo', () => {
		conLuz();
		excavarArea(0, 0, 12, 6);
		jugadorEn(1, 3);
		cambiarSigilo(jugador, true);
		const goblin = actorEn('goblin', 7, 3);
		goblin.aiComp.sospecha = 55;
		goblin.aiComp.pista = local(1, 3);
		calcularFOV(jugador);

		turnoDe(goblin);

		expect(goblin.aiComp.sospecha).toBe(55 + 20);
		expect(goblin.aiComp.estadoActual).toBe('idle');
		expect(distancia(goblin, jugador)).toBe(5);
	});

	test('un ruido leve | nunca deja la sospecha en 100', () => {
		conLuz();
		const goblin = salaConPared();
		goblin.aiComp.sospecha = 90;

		Acciones.bump(jugador, ESTE);

		expect(goblin.aiComp.sospecha).toBe(SOSPECHA_MAXIMA - 1);
		expect(loDescubrio(goblin, jugador)).toBe(false);
	});

	test('el ruido fuerte | no cambia: pasa a combat a los que lo oyen', () => {
		conLuz();
		const goblin = salaConPared();

		hacerRuido(tile(2, 2), 5, jugador);

		expect(goblin.aiComp.estadoActual).toBe('combat');
	});

	test('guardar y cargar | conserva la pista: el goblin sigue yendo al mismo lugar', () => {
		const goblin = salaConPared();
		goblin.aiComp.sospecha = 55;
		goblin.aiComp.pista = local(4, 3);
		const cargado = deserializar(serializar(goblin));
		Mapa.obtenerTile(goblin.posicion).actor = null;
		tile(3, 1).actor = cargado;
		EventManager.quitar(goblin);
		excavarArea(40, 40, 42, 42);
		llevarAlJugador(41, 41);

		for (let i = 0; i < 40 && cargado.aiComp.estadoActual === 'idle'; i++) turnoDe(cargado);

		expect(cargado.aiComp.busqueda.centro).toEqual(local(4, 3));
	});

});

describe('el golpe a traición (SIGT-1 a SIGT-4)', () => {

	let goblin: Actor;

	beforeEach(() => {
		conLuz();
		excavarArea(0, 0, 12, 6);
		jugadorEn(2, 3);
		cambiarSigilo(jugador, true);
		goblin = actorEn('goblin', 3, 3);
		goblin.statsComp.salud.actual = 100;
		calcularFOV(jugador);
	});

	test('un golpe a un goblin desprevenido | acierta con la chance de una esquiva 0 y hace el doble de daño; a uno en combate, no', () => {
		const ataques = escuchar('ataque');
		expect(estaDesprevenido(goblin, jugador)).toBe(true);
		expect(chanceDeAcertar(jugador, goblin, 1, true)).toBe(0.95);

		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ acierto: 0.9, tirada: 3 }));
		expect(ataques[0]).toMatchObject({ acerto: true, critico: true, daño: 6, aTraicion: true });

		expect(goblin.aiComp.estadoActual).toBe('combat');
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ acierto: 0.9, tirada: 3 }));
		expect(ataques[1]).toMatchObject({ acerto: false });
		expect(ataques[1].aTraicion).toBeUndefined();
	});

	test('un disparo a un goblin desprevenido | ignora su esquiva pero no es crítico seguro', () => {
		Mapa.obtenerTile(goblin.posicion).actor = null;
		tile(8, 3).actor = goblin;
		calcularFOV(jugador);
		const arco = EntidadFactory.crearItem('arco_corto');
		ponerEquipo(jugador, arco);
		agregarAlInventario(jugador, EntidadFactory.crearItem('flecha', 5));
		const ataques = escuchar('ataque');

		Acciones.disparar(jugador, tile(8, 3), dadosFijos({ acierto: 0.9, tirada: 3 }));

		expect(ataques[0]).toMatchObject({ acerto: true, critico: false, aTraicion: true });
	});

	test('después del golpe | el goblin está en combate y avisó a los suyos', () => {
		const otro = actorEn('goblin', 9, 3);
		const avisos = escuchar('aviso');

		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 1 }));

		expect(goblin.aiComp.sospecha).toBe(SOSPECHA_MAXIMA);
		expect(goblin.aiComp.estadoActual).toBe('combat');
		expect(avisos.map(({ actor }) => actor)).toEqual([goblin]);
		expect(otro.aiComp.estadoActual).toBe('combat');
	});

	test('un golpe a traición | practica sigilo, además de la skill del arma', () => {
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 1 }));

		expect(Skills.experiencia(jugador, IDS_SKILLS.sigilo)).toBe(PRACTICA_POR_TRAICION);
		expect(Skills.experiencia(jugador, IDS_SKILLS.desarmado)).toBe(1);
	});

	test('peligrosidad | no cambia con un goblin desprevenido', () => {
		const desprevenido = peligrosidad(goblin, jugador);
		goblin.aiComp.sospecha = SOSPECHA_MAXIMA;
		expect(peligrosidad(goblin, jugador)).toBe(desprevenido);
	});

	test('un aldeano dormido | es un golpe a traición, y baja la reputación', () => {
		Mapa.obtenerTile(goblin.posicion).actor = null;
		EventManager.quitar(goblin);
		Tiempo.fijarTranscurrido(10 * HORA);
		const aldeano = actorEn('aldeano', 3, 3);
		aldeano.aiComp.hogar = local(3, 3);
		expect(duermeElNPC(aldeano)).toBe(true);
		const reputacion = reputacionCon(jugador, 'aldeanos');
		const ataques = escuchar('ataque');

		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ acierto: 0.9, tirada: 1 }));

		expect(ataques[0]).toMatchObject({ acerto: true, critico: true, aTraicion: true });
		expect(reputacionCon(jugador, 'aldeanos')).toBeLessThan(reputacion);
	});

});

import Acciones from '../../src/entidades/acciones/Acciones';
import { accionesPosibles } from '../../src/entidades/acciones/accionesPosibles';
import Morir from '../../src/entidades/acciones/Morir';
import type { TipoDeDaño } from '../../src/datos/esquemas/componentes';
import Actor from '../../src/entidades/Actor';
import { Ataque, dañoEsperado, punteriaDe, resolverAtaque } from '../../src/entidades/combate';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { Fuego } from '../../src/entidades/fuego/Fuego';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { regenerar } from '../../src/entidades/regeneracion';
import { DAÑO_SIN_LO_QUE_PIDE, TURNOS_PARA_LEVANTARSE, TURNOS_SIN_REGENERAR } from '../../src/entidades/rasgos';
import { deserializar, serializar, serializarItem } from '../../src/entidades/serializacion';
import { Stats } from '../../src/entidades/stats/stats';
import { asustarse, chanceDeAsustarse } from '../../src/entidades/terror';
import { peligrosPara, puedePisar } from '../../src/entidades/transitabilidad';
import { caidosEn, levantarCaidos } from '../../src/mapa/caidos';
import Mapa from '../../src/mapa/Mapa';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { usarLuzNatural } from '../../src/utils/FOV/luz';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import { reiniciarEstadoDePartida } from '../../src/utils/partida/reiniciarPartida';
import { aStar } from '../../src/utils/path-finding/AStar';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { casiMuerto } from '../cuerpoDePrueba';
import { dadosFijos } from '../dadosFijos';
import { actorEn, conVida, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

/** Los rasgos de las criaturas (spec `specs/archivo/61-criaturas.md`, punto 1). */

conTodoIluminado();

const TURNO = 1000;
let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('rasgos');
	reiniciarEstadoDePartida();
	Eventos.reiniciar();
	excavarArea(0, 0, 14, 8);
	jugador = actorEn('player', 2, 3);
	calcularFOV(jugador);
});
afterEach(() => jest.restoreAllMocks());

const arma = (id: string): ReturnType<typeof EntidadFactory.crearItem> => EntidadFactory.crearItem(id as IdEntidad);

/** El daño de un golpe de 10 con esa arma (sin fuerza ni armadura). */
function golpeDe(id: string, defensor: Actor): ReturnType<typeof resolverAtaque> {
	const atacante = EntidadFactory.crearEntidad('player');
	ponerEquipo(atacante, arma(id));
	Stats.agregarModificador(defensor, { fuente: 'test', nombre: 'test', stat: 'armadura', tipo: 'suma', valor: -100 });
	return resolverAtaque(atacante, defensor, dadosFijos({ tirada: 10 }));
}

function mover(actor: Actor, x: number, y: number): void {
	Mapa.obtenerTile(actor.posicion).actor = null;
	tile(x, y).actor = actor;
}

function esperarTurnos(turnos: number): void {
	for (let i = 0; i < turnos; i++) {
		EventManager.avanzar();
		EventManager.accionDelJugador(Acciones.esperar);
		EventManager.avanzar();
	}
}

describe('las resistencias (CRR-1, CRR-2, CRR-7)', () => {

	test.each([['long_sword', 5], ['spear', 5], ['club', 15]])('un esqueleto y un golpe de 10 de %s | recibe %i', (id, daño) => {
		const esqueleto = EntidadFactory.crearEntidad('skeleton');
		esqueleto.inventarioComp.equipo = {};
		expect(golpeDe(id, esqueleto).daño).toBe(daño);
	});

	test('el resultado dice que lo resistió | con la espada; con el garrote, no', () => {
		expect(golpeDe('long_sword', EntidadFactory.crearEntidad('skeleton')).resistido).toBe(true);
		expect(golpeDe('club', EntidadFactory.crearEntidad('skeleton'))).not.toHaveProperty('resistido');
		expect(golpeDe('long_sword', EntidadFactory.crearEntidad('goblin'))).not.toHaveProperty('resistido');
	});

	test('la resistencia va antes que la armadura | y el daño esperado también la cuenta', () => {
		const atacante = EntidadFactory.crearEntidad('player');
		ponerEquipo(atacante, arma('long_sword'));
		const esqueleto = EntidadFactory.crearEntidad('skeleton');
		// 10 × 0,5 − 1 de armadura natural.
		expect(resolverAtaque(atacante, esqueleto, dadosFijos({ tirada: 10 }))).toMatchObject({ daño: 4, absorbido: 1 });
		const conEspada = dañoEsperado(atacante, esqueleto);
		ponerEquipo(atacante, arma('club'));
		expect(dañoEsperado(atacante, esqueleto)).toBeGreaterThan(conEspada);
	});

	test('un efecto de fuego | se multiplica por la resistencia al fuego', () => {
		const golem = actorEn('rune_golem' as IdEntidad, 6, 3);
		const resistencias = { ...golem.combateComp.resistencias, fuego: 0.5 };
		jest.spyOn(golem, 'combateComp', 'get').mockReturnValue({ ...golem.combateComp, resistencias });
		const antes = golem.statsComp.salud.actual;
		Efectos.aplicar(golem, 'burning');
		Efectos.avanzar(golem, 1000);
		expect(antes - golem.statsComp.salud.actual).toBe(1);
	});

	test('un hechizo sin tipo | es magia: el gólem recibe la mitad', () => {
		const golem = actorEn('rune_golem' as IdEntidad, 3, 3);
		jest.spyOn(RNG, 'getRandomEntre').mockReturnValue(10);
		jugador.hechizosAprendidos = ['withering_touch'];
		const impactos: unknown[] = [];
		Eventos.suscribir('hechizoAlcanzo', (datos) => impactos.push(datos));
		jugador.mana = 50;
		Acciones.lanzar(jugador, { hechizo: 'withering_touch' }, tile(3, 3), { lanzar: 0 });
		expect(impactos).toEqual([expect.objectContaining({ objetivo: golem, resistido: true })]);
		expect((impactos[0] as { daño: number }).daño).toBeLessThanOrEqual(6);
	});

});

describe('soloLoDaña (CRR-3)', () => {

	test('un espectro | el 20 % de una espada de acero, todo el de una de plata y el de un arma encantada', () => {
		const espectro = (): Actor => EntidadFactory.crearEntidad('wraith' as IdEntidad);
		expect(golpeDe('steel_longsword', espectro())).toMatchObject({ daño: 10 * DAÑO_SIN_LO_QUE_PIDE, atraviesa: true });
		// La plata, además, le hace más a un no muerto (MTL-4).
		expect(golpeDe('silver_sword', espectro()).daño).toBe(15);
		expect(golpeDe('silver_sword', espectro())).not.toHaveProperty('atraviesa');
		expect(golpeDe('flame_sword', espectro()).daño).toBe(10);
		expect(golpeDe('frost_blade', espectro()).daño).toBe(10);
	});

	test('un dardo de fuego | le hace todo el daño', () => {
		const espectro = actorEn('wraith' as IdEntidad, 5, 3);
		calcularFOV(jugador);
		jugador.hechizosAprendidos = ['fire_dart'];
		jest.spyOn(RNG, 'getRandomEntre').mockReturnValue(9);
		const antes = espectro.statsComp.salud.actual;
		jugador.mana = 50;
		Acciones.lanzar(jugador, { hechizo: 'fire_dart' }, tile(5, 3), { lanzar: 0 });
		expect(antes - espectro.statsComp.salud.actual).toBeGreaterThanOrEqual(7);
	});

	test('una flecha de plata | cuenta como plata', () => {
		const espectro = EntidadFactory.crearEntidad('wraith' as IdEntidad);
		const flecha: Ataque = { daño: { min: 10, max: 10 }, tipo: 'disparo', conFuerza: false, tipoDeDaño: 'perforacion' };
		const conDados = (ataque: Ataque): number => resolverAtaque(jugador, espectro, dadosFijos({ tirada: 10 }), { ataque }).daño;
		expect(conDados(flecha)).toBe(2);
		expect(conDados({ ...flecha, plata: true })).toBe(15);
	});

});

describe('regenera (CRR-4)', () => {

	let trol: Actor;
	beforeEach(() => {
		trol = conVida(actorEn('bog_troll' as IdEntidad, 6, 3), 10);
	});

	test('herido | se cura cada turno, sin pasar de su máximo', () => {
		regenerar(trol, TURNO);
		expect(trol.statsComp.salud.actual).toBeCloseTo(11, 1);
		regenerar(trol, 1000 * TURNO);
		expect(trol.statsComp.salud.actual).toBe(Stats.valor(trol, 'saludMaxima'));
	});

	test('ardiendo | no; y tampoco los turnos siguientes', () => {
		Efectos.aplicar(trol, 'burning');
		const antes = trol.statsComp.salud.actual;
		regenerar(trol, TURNO);
		expect(trol.statsComp.salud.actual - antes).toBeLessThan(0.1);

		Efectos.avanzar(trol, 5000);
		expect(Efectos.tiene(trol, 'burning')).toBe(false);
		const quemado = trol.statsComp.salud.actual;
		regenerar(trol, TURNO);
		expect(trol.statsComp.salud.actual - quemado).toBeLessThan(0.1);
		Tiempo.avanzar(TURNOS_SIN_REGENERAR, 'second');
		regenerar(trol, TURNO);
		expect(trol.statsComp.salud.actual - quemado).toBeGreaterThan(0.9);
	});

	test('un golpe que no es de fuego | no se lo impide', () => {
		Acciones.atacar(jugador, tile(6, 3), dadosFijos({ tirada: 3 }));
		expect(trol.ultimoFuegoEn).toBeUndefined();
	});

	test('una parte dañada | también se cura', () => {
		trol.partes = { torso: 5 };
		regenerar(trol, TURNO);
		expect(trol.partes.torso).toBeCloseTo(4, 1);
	});

});

describe('se levanta (CRR-4)', () => {

	/** Un trol muerto en 6, 3 por un golpe de ese tipo. */
	function trolMuerto(tipo: TipoDeDaño = 'corte'): Actor {
		const trol = conVida(actorEn('bog_troll' as IdEntidad, 6, 3), 0);
		Morir(trol, tipo);
		return trol;
	}
	const elDelTile = (): string | undefined => tile(6, 3).actor?.id;

	test('muerto a espadazos | vuelve a los 20 turnos en su tile, con la mitad de la vida; ni antes ni con el cadáver', () => {
		const levantados: string[] = [];
		Eventos.suscribir('seLevanta', ({ actor }) => levantados.push(actor.id));
		trolMuerto();
		expect(tile(6, 3).items.map(({ id }) => id)).toEqual(['bog_troll_corpse']);

		esperarTurnos(TURNOS_PARA_LEVANTARSE - 2);
		expect(elDelTile()).toBeUndefined();
		esperarTurnos(3);

		expect(levantados).toEqual(['bog_troll']);
		const trol = EventManager.obtenerActores().find(({ id }) => id === 'bog_troll');
		expect(trol.statsComp.salud.actual).toBeLessThanOrEqual((Stats.valor(trol, 'saludMaxima') / 2) + 3);
		expect(tile(6, 3).items).toEqual([]);
	});

	test('muerto por el jugador con una espada | también: Acciones.atacar le pasa el tipo del golpe', () => {
		const trol = actorEn('bog_troll' as IdEntidad, 3, 3);
		casiMuerto(trol);
		ponerEquipo(jugador, arma('long_sword'));
		Acciones.atacar(jugador, tile(3, 3), dadosFijos({ tirada: 8 }));
		expect(trol.aiComp.estaActivo).toBe(false);
		expect(caidosEn(tile(3, 3))).toHaveLength(1);
	});

	test('muerto con fuego o ardiendo | no', () => {
		trolMuerto('fuego');
		expect(caidosEn(tile(6, 3))).toEqual([]);

		const otro = conVida(actorEn('bog_troll' as IdEntidad, 8, 3), 1);
		Efectos.aplicar(otro, 'burning');
		Efectos.avanzar(otro, 1000);
		expect(tile(8, 3).items.map(({ id }) => id)).toEqual(['bog_troll_corpse']);
		expect(caidosEn(tile(8, 3))).toEqual([]);
	});

	test('carneado | no', () => {
		trolMuerto();
		tile(6, 3).quitarItem(tile(6, 3).items[0]);
		esperarTurnos(TURNOS_PARA_LEVANTARSE + 2);
		expect(elDelTile()).toBeUndefined();
	});

	test('mientras lo carnean | espera; si lo dejan, se levanta', () => {
		trolMuerto();
		const cadaver = tile(6, 3).items[0];
		jugador.actividad = { id: 'recolectar', transcurrido: 0, recurso: cadaver.id, origen: { ...tile(6, 3).posicion } };
		Tiempo.avanzar(TURNOS_PARA_LEVANTARSE + 1, 'second');
		levantarCaidos();
		expect(elDelTile()).toBeUndefined();
		jugador.actividad.pausa = 'something';
		levantarCaidos();
		expect(elDelTile()).toBe('bog_troll');
	});

	test('quemado con fuego en su tile o por el jugador, sobre un suelo que no arde | no', () => {
		trolMuerto();
		mover(jugador, 5, 3);
		agregarAlInventario(jugador, arma('tinderbox'));
		expect(Fuego.puedeArder(tile(6, 3))).toBe(false);
		expect(accionesPosibles(jugador, tile(6, 3)).find(({ id }) => id === 'incendiar').motivo).toBeUndefined();
		const quemados: unknown[] = [];
		Eventos.suscribir('cadaverQuemado', (datos) => quemados.push(datos));

		expect(Acciones.incendiar(jugador, tile(6, 3))).toBe(true);
		expect(quemados).toHaveLength(1);
		esperarTurnos(TURNOS_PARA_LEVANTARSE + 2);
		expect(elDelTile()).toBeUndefined();
		expect(tile(6, 3).items).toHaveLength(1);
		// Ya no hay nada que quemar.
		expect(accionesPosibles(jugador, tile(6, 3)).some(({ id }) => id === 'incendiar')).toBe(false);
	});

	test('con alguien encima | espera a que se vaya', () => {
		trolMuerto();
		mover(jugador, 6, 3);
		Tiempo.avanzar(TURNOS_PARA_LEVANTARSE + 1, 'second');
		levantarCaidos();
		expect(elDelTile()).toBe('player');
		mover(jugador, 5, 3);
		levantarCaidos();
		expect(elDelTile()).toBe('bog_troll');
	});

	test('guardar y cargar | conserva cuándo se levanta, y se levanta', () => {
		trolMuerto();
		const cuando = tile(6, 3).items[0].seLevantaEn;
		expect(serializarItem(tile(6, 3).items[0])).toMatchObject({ seLevantaEn: cuando, quienSeLevanta: 'bog_troll' });

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(tile(6, 3).items[0].seLevantaEn).toBe(cuando);
		esperarTurnos(TURNOS_PARA_LEVANTARSE + 1);
		expect(EventManager.obtenerActores().some(({ id }) => id === 'bog_troll')).toBe(true);
	});

	test('con el chunk descargado | se levanta al volver a cargarlo', () => {
		trolMuerto();
		const lejos = Mapa.obtenerTile({ cx: 40, cy: 40, cz: 1, tx: 5, ty: 5 });
		lejos.terreno = EntidadFactory.obtenerDefinicion('dirt_floor');
		tile(2, 3).actor = null;
		lejos.actor = jugador;
		Mapa.descargarLejanos({ cx: 40, cy: 40, cz: 1 });
		Tiempo.avanzar(TURNOS_PARA_LEVANTARSE + 1, 'second');
		levantarCaidos();
		expect(tile(6, 3).actor).toBeNull();
		levantarCaidos();
		expect(elDelTile()).toBe('bog_troll');
	});

});

describe('vuela (CRR-5)', () => {

	const agua = EntidadFactory.obtenerDefinicion('deep_water');

	test.each(['giant_bat', 'wyvern'])('%s | cruza el agua profunda, el pantano maldito y los pozos sin sufrirlos; un muro no', (id) => {
		const volador = actorEn(id as IdEntidad, 6, 3);
		tile(7, 3).terreno = agua;
		expect(puedePisar(volador, agua)).toBe(true);
		expect(peligrosPara(volador, tile(7, 3))).toEqual([]);
		expect(puedePisar(volador, EntidadFactory.obtenerDefinicion('stone_wall'))).toBe(false);

		tile(6, 4).terreno = EntidadFactory.obtenerDefinicion('cursed_mire');
		tile(6, 4).feature = EntidadFactory.obtenerDefinicion('spiked_pit' as IdEntidad);
		const salud = volador.statsComp.salud.actual;
		expect(Acciones.avanzar(volador, tile(6, 3), tile(6, 4))).toBe(true);
		expect(tile(6, 4).actor).toBe(volador);
		expect(volador.statsComp.salud.actual).toBe(salud);
		expect(volador.efectos).toEqual([]);
	});

	test('el camino del guiverno | cruza el lago en línea recta; el del goblin lo rodea', () => {
		for (let y = 0; y < 8; y++) tile(8, y).terreno = agua;
		const guiverno = actorEn('wyvern' as IdEntidad, 6, 3);
		const camino = (actor: Actor): unknown[] | null => aStar({ x: 6, y: 3, z: 1 }, { x: 10, y: 3, z: 1 }, { actor });
		expect(camino(guiverno)).toHaveLength(4);
		expect(camino(EntidadFactory.crearEntidad('goblin')).length).toBeGreaterThan(8);
	});

});

describe('aterra (CRR-6)', () => {

	let espectro: Actor;
	beforeEach(() => {
		espectro = actorEn('wraith' as IdEntidad, 6, 3);
		calcularFOV(jugador);
	});

	test('la chance | sube 5 puntos por cada punto de WIS que falta para 10, entre 5 % y 95 %', () => {
		expect(chanceDeAsustarse(jugador, espectro)).toBe(50);
		Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'WIS', tipo: 'suma', valor: 4 });
		expect(chanceDeAsustarse(jugador, espectro)).toBe(30);
		Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'WIS', tipo: 'suma', valor: 20 });
		expect(chanceDeAsustarse(jugador, espectro)).toBe(5);
		expect(chanceDeAsustarse(jugador, EntidadFactory.crearEntidad('goblin'))).toBe(0);
	});

	test('al verlo por primera vez, si falla | se asusta: −2 de puntería y de percepción; no vuelve a tirar', () => {
		const punteria = Stats.valor(jugador, 'punteria');
		const percepcion = Stats.valor(jugador, 'percepcion');
		const dado = jest.spyOn(RNG, 'getRandom').mockReturnValue(0);
		asustarse(jugador);
		expect(Efectos.tiene(jugador, 'frightened')).toBe(true);
		expect([Stats.valor(jugador, 'punteria'), Stats.valor(jugador, 'percepcion')]).toEqual([punteria - 2, percepcion - 2]);

		dado.mockClear();
		Efectos.quitar(jugador, 'frightened');
		asustarse(jugador);
		expect(dado).not.toHaveBeenCalled();
		expect(Efectos.tiene(jugador, 'frightened')).toBe(false);
	});

	test('si no falla | no se asusta, y tampoco vuelve a tirar', () => {
		jest.spyOn(RNG, 'getRandom').mockReturnValue(0.99);
		asustarse(jugador);
		expect(Efectos.tiene(jugador, 'frightened')).toBe(false);
		expect(espectro.yaAterro).toBe(true);
	});

	test('de lejos o sin verlo | no tira', () => {
		mover(espectro, 12, 3);
		calcularFOV(jugador);
		asustarse(jugador);
		expect(espectro.yaAterro).toBeUndefined();
	});

	test('en la partida | lo revisa el EventManager al terminar el turno del jugador', () => {
		EventManager.avanzar();
		EventManager.accionDelJugador(Acciones.esperar);
		expect(espectro.yaAterro).toBe(true);
	});

});

describe('la luz le molesta (CRS-2)', () => {

	test('un troglodita en un tile iluminado | apunta peor', () => {
		const troglodita = actorEn('troglodyte' as IdEntidad, 6, 3);
		const punteria = Stats.valor(troglodita, 'punteria');
		expect(punteriaDe(troglodita)).toBe(punteria - 2);
		usarLuzNatural(() => 0);
		expect(punteriaDe(troglodita)).toBe(punteria);
	});

});

describe('guardar y cargar', () => {

	test('un actor | conserva cuándo lo quemaron, si ya asustó y los rasgos descubiertos', () => {
		const trol = EntidadFactory.crearEntidad('bog_troll' as IdEntidad);
		trol.ultimoFuegoEn = 1234;
		const espectro = EntidadFactory.crearEntidad('wraith' as IdEntidad);
		espectro.yaAterro = true;
		jugador.rasgosDescubiertos = { skeleton: ['resiste:corte'] };

		expect(deserializar(serializar(trol)).ultimoFuegoEn).toBe(1234);
		expect(deserializar(serializar(espectro)).yaAterro).toBe(true);
		expect(deserializar(serializar(jugador)).rasgosDescubiertos).toEqual({ skeleton: ['resiste:corte'] });
		expect(serializar(EntidadFactory.crearEntidad('goblin'))).not.toHaveProperty('yaAterro');
	});

	test('un cadáver común | no guarda nada de más', () => {
		agregarAlInventario(jugador, arma('goblin_corpse'));
		expect(serializarItem(arma('goblin_corpse'))).not.toHaveProperty('seLevantaEn');
	});

});

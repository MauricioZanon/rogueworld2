import Acciones from '../../../src/entidades/acciones/Acciones';
import { Actividades } from '../../../src/entidades/actividades/Actividades';
import Actor from '../../../src/entidades/Actor';
import { monedasDe } from '../../../src/entidades/comercio';
import { hablaCon } from '../../../src/entidades/conversacion';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { itemEn } from '../../../src/entidades/equipo';
import { sonEnemigos } from '../../../src/entidades/Facciones';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import { motivoParaNoAlimentar, motivoParaNoContratar } from '../../../src/entidades/reclutar';
import { cambiarReputacion, reputacionCon } from '../../../src/entidades/reputacion';
import { jefeDe, vincular } from '../../../src/entidades/seguidores';
import { motivoParaNoPedirle } from '../../../src/entidades/acciones/Seguidores';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import AldeaFactory from '../../../src/mapa/aldea/AldeaFactory';
import CabanaFactory from '../../../src/mapa/cabana/CabanaFactory';
import CampamentoFactory from '../../../src/mapa/campamento/CampamentoFactory';
import FortalezaGoblinFactory from '../../../src/mapa/fortaleza/FortalezaGoblinFactory';
import { hayCompañia } from '../../../src/mapa/locaciones/compañia';
import { DIAS_PARA_EL_SIGUIENTE, pasarLaHoraEnLasAldeas } from '../../../src/mapa/locaciones/llegadas';
import Mapa from '../../../src/mapa/Mapa';
import { distanciaEntre, PosicionLocal } from '../../../src/mapa/Posicion';
import PuebloFactory from '../../../src/mapa/pueblo/PuebloFactory';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import RNG from '../../../src/utils/RNG/RNG';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../../luzDePrueba';
import { alguienEn, conMonedas, hacer, mundoConJugador, seguidorEn } from './grupoDePrueba';

conTodoIluminado();

/** De dónde salen (punto 5 de `specs/archivo/66-seguidores.md`) y pasarse cosas (SEL-5). */

const DIA = 24 * 3_600_000;
const CENTROS: PosicionLocal[] = Array.from({ length: 12 }, (_, i) => ({ cx: 40 + (i * 7), cy: 40, cz: 0, tx: 12, ty: 12 }));
let jugador: Actor;

function mundo(semilla = 'c1'): void {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
	Tiempo.reiniciar();
}

/** La fábrica, ya construida. */
function construida<T extends { construir(): unknown }>(fabrica: T): T {
	fabrica.construir();
	return fabrica;
}

const quien = (actor: Actor): string => `${ actor.id } ${ actor.raza } ${ actor.nombrePropio } ${ itemEn(actor, 'manoPrincipal')?.id }`;

describe('contratar (SEC-3)', () => {
	beforeEach(() => {
		jugador = mundoConJugador();
	});

	it('paga el precio y lo sigue', () => {
		conMonedas(jugador, 65);
		const mercenario = alguienEn('mercenary', 6, 5);
		expect(hacer((yo) => Acciones.contratar(yo, mercenario))).toBe(true);
		expect(monedasDe(jugador)).toBe(5);
		expect(jefeDe(mercenario)).toBe(jugador);
		expect(mercenario.seguidor.lealtad).toBe(50);
	});

	it('sin las monedas, sin lugar o con mala fama, no', () => {
		conMonedas(jugador, 10);
		const mercenario = alguienEn('mercenary', 6, 5);
		expect(motivoParaNoContratar(jugador, mercenario)).toBe('You need 60 coins; you have 10.');
		conMonedas(jugador, 100);
		expect(motivoParaNoContratar(jugador, mercenario)).toBeUndefined();
		cambiarReputacion(jugador, 'villagers', -10);
		expect(motivoParaNoContratar(jugador, mercenario)).toMatch(/bad name/);
		expect(Acciones.contratar(jugador, mercenario)).toBe(false);
		cambiarReputacion(jugador, 'villagers', 10);
		seguidorEn(jugador, 'squire', 4, 5);
		expect(motivoParaNoContratar(jugador, mercenario)).toBe('You can\'t lead any more people.');
	});

	it('un mercader no se contrata', () => {
		conMonedas(jugador, 500);
		expect(motivoParaNoContratar(jugador, alguienEn('merchant', 6, 5))).toMatch(/isn't for hire/);
	});
});

describe('el sabueso (SEC-4)', () => {
	it('atado no ataca, y con carne cruda se queda con el jugador', () => {
		jugador = mundoConJugador();
		const sabueso = alguienEn('hound', 6, 5);
		sabueso.atado = true;
		expect(sonEnemigos(sabueso, jugador)).toBe(false);
		expect(motivoParaNoAlimentar(jugador, sabueso)).toMatch(/raw meat/);
		agregarAlInventario(jugador, EntidadFactory.crearItem('chunk_of_raw_meat', 2));
		expect(hacer((yo) => Acciones.alimentar(yo, sabueso))).toBe(true);
		expect(jefeDe(sabueso)).toBe(jugador);
		expect(sabueso.atado).toBeUndefined();
		expect(jugador.inventarioComp.items.find(({ id }) => id === 'chunk_of_raw_meat').cantidad).toBe(1);
	});
});

describe('el cautivo (SEC-5, SEC-6)', () => {
	let cautivo: Actor;

	beforeEach(() => {
		jugador = mundoConJugador();
		cautivo = alguienEn('captive', 6, 5);
		cautivo.atado = true;
	});

	it('atado no es enemigo de nadie, no habla ni se mueve', () => {
		const bandido = alguienEn('bandit', 8, 5);
		expect(sonEnemigos(bandido, cautivo)).toBe(false);
		expect(hablaCon(jugador, cautivo)).toBe(false);
		const { posicion } = cautivo;
		for (let i = 0; i < 10; i++) hacer((yo) => Acciones.esperar(yo));
		expect(cautivo.posicion).toEqual(posicion);
		expect(cautivo.statsComp.salud.actual).toBeGreaterThan(0);
	});

	it('con un bandido a la vista no se lo puede soltar; sin nadie, tarda 10 s y después habla', () => {
		const bandido = alguienEn('bandit', 12, 5);
		expect(Actividades.motivoParaEmpezar(jugador, 'liberar', { origen: cautivo.posicion })).toBe('There are enemies in sight.');
		EventManager.quitar(bandido);
		Mapa.sacarSinCargar(bandido);
		const antes = Tiempo.obtenerTranscurrido();
		expect(Actividades.empezar(jugador, 'liberar', { origen: cautivo.posicion })).toBe(true);
		for (let i = 0; i < 30 && cautivo.atado; i++) EventManager.avanzar();
		expect(cautivo.atado).toBeUndefined();
		expect(Tiempo.obtenerTranscurrido() - antes).toBeGreaterThanOrEqual(10_000);
		expect(Tiempo.obtenerTranscurrido() - antes).toBeLessThan(20_000);
		expect(hablaCon(jugador, cautivo)).toBe(true);
	});

	it('libre, viene con el jugador sin cobrar', () => {
		Acciones.liberar(jugador, cautivo);
		expect(hacer(() => Acciones.unirse(cautivo, jugador))).toBe(true);
		expect(cautivo.seguidor.lealtad).toBe(70);
		expect(cautivo.seguidor.pagadoHasta).toBeUndefined();
	});

	it('mandado a su casa, la reputación sube 10 una vez cuando llega, aunque el jugador esté en otro lado', () => {
		Acciones.liberar(jugador, cautivo);
		const antes = reputacionCon(jugador, 'villagers');
		expect(Acciones.mandarACasa(jugador, cautivo)).toBe(true);
		pasarLaHoraEnLasAldeas(jugador);
		expect(reputacionCon(jugador, 'villagers')).toBe(antes);
		// El jugador se fue: el cautivo se duerme y llega por la fecha.
		cautivo.vuelve.llegaEn = Tiempo.obtenerTranscurrido() + DIA;
		Tiempo.avanzar(2 * DIA);
		pasarLaHoraEnLasAldeas(jugador);
		pasarLaHoraEnLasAldeas(jugador);
		expect(reputacionCon(jugador, 'villagers')).toBe(antes + 10);
	});

	it('guardar y cargar conserva que sigue atado', () => {
		expect(deserializar(serializar(cautivo)).atado).toBe(true);
	});
});

describe('las locaciones (SEC-1, SEC-2)', () => {
	it('el mismo pueblo ofrece al mismo mercenario; desde el nivel 5, un veterano', () => {
		const pueblo = (nivel: number, semilla?: string): Actor => {
			mundo(semilla);
			return construida(new PuebloFactory({ centro: { ...CENTROS[0] }, nivel })).mercenario;
		};
		const uno = quien(pueblo(3));
		expect(uno).toMatch(/^mercenary/);
		expect(quien(pueblo(3))).toBe(uno);
		expect(pueblo(5).id).toBe('veteran_mercenary');
		expect(new Set(['a', 'b', 'c', 'd'].map((semilla) => quien(pueblo(3, semilla)))).size).toBeGreaterThan(1);
	});

	it('una aldea de cada dos tiene un escudero, y un campamento o una fortaleza goblin, un cautivo atado', () => {
		mundo();
		const con = CENTROS.find((centro) => hayCompañia(centro));
		const sin = CENTROS.find((centro) => !hayCompañia(centro));
		const construir = (centro: PosicionLocal): (Actor | null)[] => [
			(mundo(), construida(new AldeaFactory({ centro: { ...centro }, nivel: 1 })).escudero),
			(mundo(), construida(new CampamentoFactory({ centro: { ...centro }, nivel: 2, faccion: 'bandits' })).cautivo),
			(mundo(), construida(new FortalezaGoblinFactory({ centro: { ...centro }, nivel: 5 })).cautivo),
		];
		expect(construir(con).map((actor) => actor?.id)).toEqual(['squire', 'captive', 'captive']);
		expect(construir(sin)).toEqual([null, null, null]);
		expect(construir(con).slice(1).every((actor) => actor.atado)).toBe(true);
	});

	it('la cabaña del cazador tiene un sabueso atado afuera', () => {
		mundo();
		const { sabueso } = construida(new CabanaFactory({ centro: { ...CENTROS[0] }, nivel: 1 }));
		expect(sabueso.id).toBe('hound');
		expect(sabueso.atado).toBe(true);
	});

	it('contratado o muerto, a los 30 días se ofrece otro; despedido, vuelve a ser él', () => {
		mundo();
		const { mercenario } = construida(new PuebloFactory({ centro: { ...CENTROS[0] }, nivel: 3 }));
		const encargado = EventManager.obtenerActores().find(({ recluta }) => recluta);
		const { lugar } = encargado.recluta;
		const yo = EntidadFactory.crearEntidad('player');
		vincular(mercenario, yo);
		pasarLaHoraEnLasAldeas(yo);
		Tiempo.avanzar((DIAS_PARA_EL_SIGUIENTE - 1) * DIA);
		pasarLaHoraEnLasAldeas(yo);
		const losQueSeOfrecen = (): Actor[] => (EventManager.obtenerActores() as Actor[]).filter((actor) => actor.id === 'mercenary' && !actor.seguidor);
		expect(losQueSeOfrecen()).toHaveLength(0);
		Tiempo.avanzar(2 * DIA);
		pasarLaHoraEnLasAldeas(yo);
		pasarLaHoraEnLasAldeas(yo);
		expect(losQueSeOfrecen()).toHaveLength(1);
		const [nuevo] = losQueSeOfrecen();
		expect(nuevo.idInstancia).toBe(encargado.recluta.instancia);
		expect(distanciaEntre(nuevo.posicion, lugar)).toBeLessThanOrEqual(3);
		expect((deserializar(serializar(encargado as Actor)) as Actor).recluta).toEqual(encargado.recluta);
	});
});

describe('pasarse cosas (SEL-5)', () => {
	it('se le da y se le pide, un turno por pasada; lo que tenía al llegar no lo da', () => {
		jugador = mundoConJugador();
		const escudero = seguidorEn(jugador, 'squire', 6, 5);
		const malla = EntidadFactory.crearItem('chain_mail');
		agregarAlInventario(jugador, malla);
		expect(hacer((yo) => Acciones.darle(yo, escudero, malla))).toBe(true);
		expect(jugador.inventarioComp.items).not.toContain(malla);
		const garrote = itemEn(escudero, 'manoPrincipal');
		expect(motivoParaNoPedirle(jugador, escudero, garrote)).toBe('That\'s theirs.');
		expect(Acciones.pedirle(jugador, escudero, garrote)).toBe(false);
		// Ya se la puso: igual la devuelve.
		for (let i = 0; i < 12 && itemEn(escudero, 'torso') !== malla; i++) hacer((yo) => Acciones.esperar(yo));
		expect(itemEn(escudero, 'torso')).toBe(malla);
		expect(hacer((yo) => Acciones.pedirle(yo, escudero, malla))).toBe(true);
		expect(jugador.inventarioComp.items).toContain(malla);
		expect(escudero.seguidor.lealtad).toBe(60);
	});

	it('de lejos no, ni más de lo que puede cargar', () => {
		jugador = mundoConJugador();
		const escudero = seguidorEn(jugador, 'squire', 9, 5);
		const pan = EntidadFactory.crearItem('bread');
		agregarAlInventario(jugador, pan);
		expect(Acciones.darle(jugador, escudero, pan)).toBe(false);
	});
});

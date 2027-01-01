import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import { leccionesDe } from '../../src/entidades/maestros';
import { biomaDeLaZona } from '../../src/mapa/biomas/biomas';
import CabanaFactory from '../../src/mapa/cabana/CabanaFactory';
import CiudadelaFactory from '../../src/mapa/ciudadela/CiudadelaFactory';
import { Direcciones } from '../../src/mapa/Direcciones';
import FortalezaGoblinFactory from '../../src/mapa/fortaleza/FortalezaGoblinFactory';
import FortinFactory from '../../src/mapa/fortin/FortinFactory';
import GuaridaDelTrolFactory from '../../src/mapa/guaridaDelTrol/GuaridaDelTrolFactory';
import { bajoTecho, habitacionDe } from '../../src/mapa/habitaciones';
import { ContextoDeFabrica } from '../../src/mapa/locaciones/contexto';
import { alcanceDe, construirRegion, Locacion, locacionDeLaRegion, usarVariantes } from '../../src/mapa/locaciones/locaciones';
import { RegistroDeLocaciones } from '../../src/mapa/locaciones/RegistroDeLocaciones';
import { RegionPos } from '../../src/mapa/locaciones/regiones';
import Mapa from '../../src/mapa/Mapa';
import MolinoFactory from '../../src/mapa/molino/MolinoFactory';
import NidoDeGuivernosFactory from '../../src/mapa/nido/NidoDeGuivernosFactory';
import PesqueraFactory from '../../src/mapa/pesquera/PesqueraFactory';
import { obtenerGlobal, obtenerLocal, PosicionLocal } from '../../src/mapa/Posicion';
import PuebloFactory from '../../src/mapa/pueblo/PuebloFactory';
import PuestoFactory from '../../src/mapa/puesto/PuestoFactory';
import SalonEnanoFactory from '../../src/mapa/salonEnano/SalonEnanoFactory';
import AldeaSaqueadaFactory from '../../src/mapa/saqueada/AldeaSaqueadaFactory';
import Tile from '../../src/mapa/Tile';
import TorreDelHechiceroFactory from '../../src/mapa/torreDelHechicero/TorreDelHechiceroFactory';
import TumuloFactory from '../../src/mapa/tumulo/TumuloFactory';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';

/** Las locaciones que llenan los niveles (spec `specs/archivo/62-locaciones-por-nivel.md`, puntos 1 a 4): dónde salen y lo que construye cada una. */

/** Lejos del inicio y de las locaciones fijas. */
const CENTRO: PosicionLocal = { cx: 40, cy: 40, cz: 0, tx: 12, ty: 12 };
const SEMILLAS = ['n1', 'n2', 'n3'];
const AREA = 30;
const HORA = 3_600_000;

/** Cada una con el nivel desde el que aparece. */
const NIVELES: [string, number][] = [
	['hunters_cabin', 1], ['abandoned_mill', 1], ['fishing_shack', 1], ['waystation', 2], ['deserter_fort', 3], ['ravaged_village', 3], ['troll_den', 4], ['town', 3],
	['goblin_stronghold', 5], ['royal_barrow', 6], ['sorcerer_tower', 5], ['dwarven_hall', 8], ['wyvern_roost', 8], ['ruined_citadel', 8],
];

function mundo(semilla: string): void {
	RNG.setSemilla(semilla);
	Mapa.reiniciar();
	EventManager.reiniciar();
	Tiempo.reiniciar();
}

function contexto(nivel: number, faccion?: string): ContextoDeFabrica {
	return { centro: { ...CENTRO }, nivel, faccion };
}

function tileRelativo(dx: number, dy: number, dz = 0): Tile {
	const { x, y, z } = obtenerGlobal(CENTRO);
	return Mapa.obtenerTile(obtenerLocal({ x: x + dx, y: y + dy, z: z + dz }));
}

/** Los tiles alcanzables desde `desde` en 8 direcciones, en su nivel y a `AREA` tiles o menos del centro, pasando por los que cumplen `pasa`. */
function alcanzables(desde: Tile, pasa: (tile: Tile) => boolean): Set<Tile> {
	const centro = obtenerGlobal(CENTRO);
	const vistos = new Set<Tile>([desde]);
	const pendientes = [desde];
	while (pendientes.length) {
		const { x, y, z } = obtenerGlobal(pendientes.pop().posicion);
		Direcciones.TODAS.forEach((d) => {
			const global = { x: x + d.x, y: y + d.y, z };
			if (Math.max(Math.abs(global.x - centro.x), Math.abs(global.y - centro.y)) > AREA) return;
			const vecino = Mapa.obtenerTile(obtenerLocal(global));
			if (!vistos.has(vecino) && pasa(vecino)) {
				vistos.add(vecino);
				pendientes.push(vecino);
			}
		});
	}
	return vistos;
}

const transitable = (tile: Tile): boolean => !tile.terreno.flags.has('INTRANSITABLE') && tile.terreno.id !== 'flooded_passage';
const conPuertas = (tile: Tile): boolean => transitable(tile) || Boolean(tile.terreno.abrir);
const ids = (tile: Tile): string[] => tile.items.map(({ id }) => id);

/** La región más cercana al inicio cuya locación es de ese tipo. */
function regionCon(tipo: string): Locacion {
	const regiones: RegionPos[] = [];
	for (let rx = -20; rx <= 20; rx++) {
		for (let ry = -20; ry <= 20; ry++) regiones.push({ rx, ry });
	}
	const suyas = regiones.map(locacionDeLaRegion).filter((locacion) => locacion?.tipo.id === tipo && !locacion.fija);
	if (!suyas.length) throw new Error(`No hay ninguna región con ${ tipo }`);
	return suyas.sort((a, b) => a.distancia - b.distancia)[0];
}

/** Lo que hay en el área de una locación, en sus tres niveles: el terreno, la feature, los items y el actor de cada tile. */
function describirArea({ centro, tipo }: Locacion): string {
	const { x, y } = obtenerGlobal(centro);
	const alcance = alcanceDe(tipo.fabrica);
	const lineas: string[] = [];
	for (const z of [0, 1, 2]) {
		for (let dx = -alcance; dx <= alcance; dx++) {
			for (let dy = -alcance; dy <= alcance; dy++) {
				const tile = Mapa.obtenerTile(obtenerLocal({ x: x + dx, y: y + dy, z }));
				const items = tile.items.map((item) => `${ item.id }×${ item.cantidad }`).join(',');
				lineas.push(`${ dx },${ dy },${ z }: ${ tile.terreno?.id }|${ tile.feature?.id ?? '' }|${ items }|${ tile.actor?.id ?? '' }`);
			}
		}
	}
	return lineas.join('\n');
}

/** Un jugador sin nada encima en ese tile (que queda sin el actor que tenía). */
function jugadorEn(tile: Tile): Actor {
	const jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.splice(0);
	tile.actor = jugador;
	EventManager.agregar(jugador);
	return jugador;
}

beforeEach(() => {
	Eventos.reiniciar();
	usarVariantes({});
});

afterAll(() => usarVariantes(null));

describe('dónde sale cada una', () => {

	test.each(NIVELES)('%s | la distancia mínima de los datos es la de su nivel, %d', (id, nivel) => {
		const { distancia } = RegistroDeLocaciones.obtener(id);
		// Las del nivel 1 no salen encima del inicio (la cabaña, donde ya hay lobos); el nido, más allá del nivel 8.
		expect(distancia.min).toBe({ hunters_cabin: 3, abandoned_mill: 2, fishing_shack: 3, wyvern_roost: 48 }[id] ?? 6 * (nivel - 1));
	});

	test.each(NIVELES)('%s | con una semilla, se construye en un bioma que acepta y a una distancia de su nivel; con la misma semilla, el plano es el mismo', (id) => {
		mundo('por nivel');
		const locacion = regionCon(id);
		const { tipo, centro, distancia } = locacion;
		expect(tipo.biomas).toContain(biomaDeLaZona(centro).id);
		expect(distancia).toBeGreaterThanOrEqual(tipo.distancia.min);
		expect(distancia).toBeLessThanOrEqual(tipo.distancia.max ?? Infinity);
		construirRegion(locacion.region);
		const primera = describirArea(locacion);

		mundo('por nivel');
		construirRegion(locacion.region);

		expect(describirArea(locacion) === primera).toBe(true);
	});

	test('el pueblo | uno por cada cuadrado de 5 × 5 regiones, como mucho, y en casi todos', () => {
		mundo('pueblos');
		const pueblos: string[] = [];
		for (let rx = -20; rx < 20; rx++) {
			for (let ry = -20; ry < 20; ry++) {
				if (locacionDeLaRegion({ rx, ry })?.tipo.id === 'town') pueblos.push(`${ Math.floor(rx / 5) },${ Math.floor(ry / 5) }`);
			}
		}
		expect(RegistroDeLocaciones.obtener('town').cadaRegiones).toBe(5);
		expect(new Set(pueblos).size).toBe(pueblos.length);
		expect(pueblos.length).toBeGreaterThan(0.8 * 64);
	});

});

describe('la casilla del pescador (PEI-1 de `specs/archivo/67-pesca-y-botes.md`)', () => {

	test.each(SEMILLAS)('semilla %s | la caña, el manual y la carnada; el muelle, la balsa y las nasas; se llega desde afuera y no hay enemigos', (semilla) => {
		mundo(semilla);
		const casilla = new PesqueraFactory(contexto(1));
		casilla.construir();

		expect(ids(casilla.cofre)).toEqual(expect.arrayContaining(['anglers_primer', 'worm', 'fishing_rod']));
		expect(casilla.cofre.items.find(({ id }) => id === 'fishing_rod').durabilidad).toBeLessThan(20);
		expect(casilla.nasas.map(({ feature, terreno }) => [feature.id, terreno.id])).toEqual([['fish_trap', 'shallow_water'], ['fish_trap', 'shallow_water']]);
		expect(casilla.balsa.feature.id).toBe('raft');
		expect(casilla.balsa.terreno.flags.has('AGUA')).toBe(true);
		expect(habitacionDe(tileRelativo(-5, 0))).toMatchObject({ cerrada: true });
		const desdeAfuera = alcanzables(tileRelativo(-12, 0), conPuertas);
		expect(desdeAfuera.has(casilla.cofre)).toBe(true);
		// Desde la punta del muelle se sube a la balsa.
		expect(casilla.muelle.every((tile) => desdeAfuera.has(tile))).toBe(true);
		expect(casilla.muelle.some((tile) => Math.max(Math.abs(tile.posicion.tx - casilla.balsa.posicion.tx), Math.abs(tile.posicion.ty - casilla.balsa.posicion.ty)) === 1)).toBe(true);
		expect(EventManager.obtenerActores()).toHaveLength(0);
	});

});

describe('niveles 1 y 2 (punto 1)', () => {

	test.each(SEMILLAS)('la cabaña, semilla %s | es un refugio con chimenea; el cofre tiene el cuchillo y las flechas; ronda un lobo, y en el nivel 4, una manada', (semilla) => {
		mundo(semilla);
		const cabana = new CabanaFactory(contexto(1));
		cabana.construir();

		expect(cabana.chimenea.feature.id).toBe('fireplace');
		expect(cabana.ahumadero.feature.id).toBe('smoking_rack');
		expect(ids(cabana.cofre)).toEqual(expect.arrayContaining(['skinning_knife', 'arrow']));
		expect(cabana.lazos.map(({ feature }) => feature.id)).toEqual(['snare', 'snare']);
		expect(habitacionDe(tileRelativo(0, 0))).toMatchObject({ cerrada: true });
		expect(cabana.lobos).toHaveLength(1);
		cabana.lobos.forEach((lobo) => expect(lobo.origen).toBeDefined());
		expect(alcanzables(tileRelativo(0, 12), conPuertas).has(tileRelativo(0, 0))).toBe(true);

		mundo(semilla);
		const mayor = new CabanaFactory(contexto(4));
		mayor.construir();
		expect(mayor.lobos.length).toBeGreaterThanOrEqual(3);
	});

	test.each(SEMILLAS)('el molino, semilla %s | la muela, el trigo y, por la escalera, un sótano a oscuras con ratas y un cofre', (semilla) => {
		mundo(semilla);
		const molino = new MolinoFactory(contexto(2));
		molino.construir();

		expect(molino.muela.feature.id).toBe('millstone');
		expect(molino.trigo.length).toBeGreaterThan(20);
		expect(molino.subida.feature.id).toBe('upstairs');
		expect(molino.cofre.posicion.cz).toBe(1);
		expect(molino.enemigos.map(({ id }) => id)).toEqual(expect.arrayContaining(['giant_rat', 'giant_rat', 'giant_rat']));
		const sotano = alcanzables(molino.subida, transitable);
		expect(sotano.has(molino.cofre)).toBe(true);
		// A oscuras: ninguna luz en todo el sótano, ni la del día.
		expect([...sotano].filter((tile) => tile.feature?.luzComp || !bajoTecho(tile.posicion))).toEqual([]);
		expect(alcanzables(tileRelativo(-14, 0), conPuertas).has(molino.escalera)).toBe(true);
	});

	test.each(SEMILLAS)('el puesto, semilla %s | la caja fuerte está cerrada y se abre con la llave que lleva un salteador; el camino se anda más rápido', (semilla) => {
		mundo(semilla);
		const puesto = new PuestoFactory(contexto(2));
		puesto.construir();
		const [salteador] = puesto.enemigos;
		const llave = salteador.inventarioComp.items.find(({ id }) => id === 'iron_key');
		expect(llave).toBeDefined();
		const jugador = jugadorEn(tileRelativo(4, -4));

		expect(Acciones.abrirConLlave(jugador, puesto.cajaFuerte)).toBe(false);
		agregarAlInventario(jugador, llave);
		expect(Acciones.abrirConLlave(jugador, puesto.cajaFuerte)).toBe(true);
		expect(puesto.cajaFuerte.feature.cerradura).toBeUndefined();
		expect(puesto.camino[0].terreno.costoMovimiento).toBe(0.8);
	});

});

describe('niveles 3 y 4 (punto 2)', () => {

	test.each(SEMILLAS)('el fortín, semilla %s | el capitán está en el cuartel; el portón, trabado por dentro; se entra por la brecha', (semilla) => {
		mundo(semilla);
		const fortin = new FortinFactory(contexto(3, 'bandits'));
		fortin.construir();
		const [capitan] = fortin.enemigos;

		expect(capitan.id).toBe('bandit_captain');
		const cuartel = alcanzables(fortin.cofre, transitable);
		expect(cuartel.has(Mapa.obtenerTile(capitan.posicion))).toBe(true);
		expect(cuartel.has(fortin.porton)).toBe(false);
		expect(capitan.inventarioComp.items.some(({ id }) => id === 'iron_key')).toBe(true);

		const { x, y, z } = obtenerGlobal(fortin.porton.posicion);
		const afuera = Mapa.obtenerTile(obtenerLocal({ x, y: y + 1, z }));
		const adentro = Mapa.obtenerTile(obtenerLocal({ x, y: y - 1, z }));
		const jugador = jugadorEn(afuera);
		expect(Acciones.destrabar(jugador, fortin.porton)).toBe(false);
		expect(alcanzables(afuera, conPuertas).has(fortin.cofre)).toBe(false);
		expect(alcanzables(afuera, (tile) => conPuertas(tile) || fortin.brecha.includes(tile)).has(fortin.cofre)).toBe(true);
		afuera.actor = null;
		adentro.actor = jugador;
		expect(Acciones.destrabar(jugador, fortin.porton)).toBe(true);
	});

	test.each(SEMILLAS)('la aldea saqueada, semilla %s | necrófagos, un pozo y la herrería detrás del derrumbe, con el yunque y la forja a medio hacer', (semilla) => {
		mundo(semilla);
		const aldea = new AldeaSaqueadaFactory(contexto(3, 'undead'));
		aldea.construir();

		expect(aldea.pozo.feature.id).toBe('well');
		expect(aldea.yunque.feature.id).toBe('anvil');
		expect(aldea.forja.feature.id).toBe('unfinished_forge');
		expect(aldea.enemigos.some(({ id }) => id === 'ghoul')).toBe(true);
		const plaza = tileRelativo(0, 2);
		expect(alcanzables(plaza, transitable).has(aldea.forja)).toBe(false);
		expect(alcanzables(plaza, (tile) => transitable(tile) || tile === aldea.derrumbe).has(aldea.forja)).toBe(true);
	});

	test.each(SEMILLAS)('la guarida, semilla %s | el trol, jefe con nombre, en una isla rodeada de barro maldito', (semilla) => {
		mundo(semilla);
		const guarida = new GuaridaDelTrolFactory(contexto(4, 'predators'));
		guarida.construir();
		const [trol] = guarida.enemigos;

		expect(trol.id).toBe('old_bog_troll');
		expect(trol.jefe.nombre).toBe('Grandmother Mirebone');
		const sinBarro = (tile: Tile): boolean => transitable(tile) && tile.terreno.id !== 'cursed_mire';
		expect(alcanzables(tileRelativo(14, 0), sinBarro).has(Mapa.obtenerTile(trol.posicion))).toBe(false);
		// El barro no lo enferma: puede salir a buscar a quien le tira flechas.
		expect(trol.flags.has('DEL_PANTANO')).toBe(true);
	});

	test.each(SEMILLAS)('el pueblo, semilla %s | la muralla no tiene más entradas que los portones, abiertos de día y trabados de noche', (semilla) => {
		mundo(semilla);
		// La partida empieza a mediodía.
		const deDia = new PuebloFactory(contexto(3));
		deDia.construir();
		expect(deDia.portones.map(({ terreno }) => terreno.id)).toEqual(['open_gate_north', 'open_gate_south']);
		expect(alcanzables(tileRelativo(26, 0), transitable).has(tileRelativo(0, 0))).toBe(true);

		mundo(semilla);
		Tiempo.fijarTranscurrido(11 * HORA);
		const deNoche = new PuebloFactory(contexto(3));
		deNoche.construir();
		expect(deNoche.portones.map(({ terreno }) => terreno.id)).toEqual(['barred_gate_north', 'barred_gate_south']);
		expect(alcanzables(tileRelativo(26, 0), conPuertas).has(tileRelativo(0, 0))).toBe(false);
	});

	test('el pueblo | están todos los vecinos; la biblioteca vende los manuales de oficial (hasta el nivel 5)', () => {
		mundo('vecinos');
		const pueblo = new PuebloFactory(contexto(3));
		pueblo.construir();
		const vecino = (id: string): Actor => pueblo.vecinos.find((otro) => otro.id === id);

		['gatekeeper', 'librarian', 'master_blacksmith', 'alchemist', 'merchant', 'innkeeper', 'healer', 'guard', 'villager'].forEach((id) => expect(vecino(id)).toBeDefined());
		expect(pueblo.vecinos).toHaveLength(15);
		expect(pueblo.camasDeLaPosada).toHaveLength(4);
		const manuales = vecino('librarian').inventarioComp.items.filter((item) => item.lecturaComp?.skill);
		expect(manuales.length).toBeGreaterThan(10);
		manuales.forEach(({ lecturaComp }) => expect(lecturaComp.skill.hasta).toBe(5));
		expect(vecino('librarian').comercio).toBeDefined();
		// A todas las casas se entra desde la plaza.
		const plaza = alcanzables(tileRelativo(0, 0), conPuertas);
		[...pueblo.camasDeLaPosada, pueblo.forja, ...pueblo.vecinos.map(({ posicion }) => Mapa.obtenerTile(posicion))].forEach((tile) => expect(plaza.has(tile)).toBe(true));
	});

});

describe('niveles 5 y 6 (punto 3)', () => {

	test.each(SEMILLAS)('la fortaleza, semilla %s | el caudillo está en el nivel más bajo; la armería tiene acero, detrás de los rastrillos', (semilla) => {
		mundo(semilla);
		const fortaleza = new FortalezaGoblinFactory(contexto(5, 'goblins'));
		fortaleza.construir();
		const [caudillo] = fortaleza.guardia;

		expect(caudillo.id).toBe('goblin_warchief');
		expect(caudillo.posicion.cz).toBe(2);
		expect(caudillo.inventarioComp.items.some(({ id }) => id === 'iron_key')).toBe(true);
		expect(ids(fortaleza.armeria)).toEqual(expect.arrayContaining(['steel_longsword', 'steel_ingot']));
		expect(fortaleza.enemigos.filter(({ id }) => id === 'war_wolf').length).toBeGreaterThanOrEqual(3);
		expect(alcanzables(fortaleza.subidaDelFondo, transitable).has(fortaleza.cofre)).toBe(true);

		// Con los rastrillos bajos, al salón solo se llega por el agua, y a la armería, de ninguna manera; el corral, abierto.
		const aSalvo = alcanzables(fortaleza.subida, transitable);
		expect(aSalvo.has(fortaleza.palanca)).toBe(true);
		expect(aSalvo.has(fortaleza.bajada)).toBe(false);
		const buceando = alcanzables(fortaleza.subida, (tile) => transitable(tile) || fortaleza.pasaje.includes(tile));
		expect(buceando.has(fortaleza.bajada)).toBe(true);
		expect(buceando.has(fortaleza.armeria)).toBe(false);

		// La palanca levanta los dos.
		const jugador = jugadorEn(Mapa.buscarTileLibreCercano(fortaleza.palanca.posicion, 1));
		expect(Acciones.accionar(jugador, fortaleza.palanca)).toBe(true);
		const abierta = alcanzables(fortaleza.subida, transitable);
		expect(abierta.has(fortaleza.bajada)).toBe(true);
		expect(abierta.has(fortaleza.armeria)).toBe(true);
	});

	test.each(SEMILLAS)('el túmulo, semilla %s | sin romper el sello, se llega a la cámara por la entrada derrumbada, que pide un buen pico', (semilla) => {
		mundo(semilla);
		const tumulo = new TumuloFactory(contexto(6, 'undead'));
		tumulo.construir();

		expect(tumulo.corte[0].id).toBe('barrow_lord');
		expect(tumulo.sello.terreno.id).toBe('sealed_door');
		const afuera = tileRelativo(-14, 0);
		// Cavando la tierra del montículo tampoco se entra: por dentro es de ladrillo.
		const cavando = (tile: Tile): boolean => conPuertas(tile) || tile.terreno.id === 'dirt_wall';
		expect(alcanzables(afuera, cavando).has(tumulo.escalera)).toBe(false);
		expect(alcanzables(afuera, cavando).has(tumulo.escaleraLateral)).toBe(false);
		const conPico = alcanzables(afuera, (tile) => cavando(tile) || tumulo.derrumbe.includes(tile));
		expect(conPico.has(tumulo.escaleraLateral)).toBe(true);
		expect(conPico.has(tumulo.escalera)).toBe(false);
		tumulo.derrumbe.forEach(({ terreno }) => expect(terreno.recoleccion.herramienta).toMatchObject({ cualidad: 'CAVAR', nivel: 2 }));
		expect(tumulo.subidaLateral.feature.id).toBe('upstairs');
		const abajo = alcanzables(tumulo.subidaLateral, conPuertas);
		expect(abajo.has(tumulo.cofre)).toBe(true);
		expect(abajo.has(Mapa.obtenerTile(tumulo.corte[0].posicion))).toBe(true);
		expect(tumulo.pozos.every(({ feature }) => feature.id === 'spiked_pit')).toBe(true);
		expect(ids(tumulo.cofre).some((id) => ['deep_kings_pattern_book', 'treatise_on_the_deep_metals'].includes(id))).toBe(true);
	});

	test.each(SEMILLAS)('la torre, semilla %s | el hechicero enseña lo alto de dos escuelas; el cuarto está sellado, con los gólems adentro', (semilla) => {
		mundo(semilla);
		const torre = new TorreDelHechiceroFactory(contexto(5));
		torre.construir();

		expect(torre.sello.terreno.id).toBe('sealed_door');
		expect(torre.golems).toHaveLength(2);
		const adentro = alcanzables(torre.cofre, conPuertas);
		torre.golems.forEach(({ posicion }) => expect(adentro.has(Mapa.obtenerTile(posicion))).toBe(true));
		const torreon = alcanzables(tileRelativo(0, 12), conPuertas);
		expect(torreon.has(Mapa.obtenerTile(torre.hechicero.posicion))).toBe(true);
		expect(torreon.has(torre.cofre)).toBe(false);
		const alumno = jugadorEn(Mapa.buscarTileLibreCercano(torre.hechicero.posicion, 1));
		expect(leccionesDe(torre.hechicero, alumno).length).toBeGreaterThan(5);
	});

});

describe('niveles 7 y 8 (punto 4)', () => {

	test.each(SEMILLAS)('el salón enano, semilla %s | se entra por el respiradero; la forja, los gólems y una escalera que baja al subsuelo 2', (semilla) => {
		mundo(semilla);
		const salon = new SalonEnanoFactory(contexto(8, 'constructs'));
		salon.construir();

		expect(salon.puerta.terreno.id).toBe('living_rock');
		expect(salon.respiradero[0].terreno.id).toBe('narrow_vent');
		const afuera = tileRelativo(-9, -1);
		expect(alcanzables(afuera, transitable).has(salon.escalera)).toBe(true);
		expect(alcanzables(afuera, (tile) => transitable(tile) && !salon.respiradero.includes(tile)).has(salon.escalera)).toBe(false);
		const abajo = alcanzables(salon.subida, transitable);
		[salon.forja, salon.bajada, salon.cofre].forEach((tile) => expect(abajo.has(tile)).toBe(true));
		expect(salon.forja.feature.id).toBe('dwarven_forge');
		expect(salon.enemigos.some(({ id }) => id === 'rune_golem')).toBe(true);
		expect(salon.bajada.feature.id).toBe('downstairs');
		expect(salon.subidaDelFondo.posicion.cz).toBe(2);
		expect(salon.subidaDelFondo.feature.id).toBe('upstairs');
	});

	test.each(SEMILLAS)('el nido, semilla %s | el guiverno mayor en la cumbre; la ladera cuesta como tres pasos; el botín, en los nidos', (semilla) => {
		mundo(semilla);
		const nido = new NidoDeGuivernosFactory(contexto(8, 'predators'));
		nido.construir();

		expect(nido.enemigos[0].id).toBe('elder_wyvern');
		expect(nido.enemigos[0].jefe.nombre).toBe('Veshkara the Pale');
		const empinados = nido.ladera.filter(({ terreno }) => terreno.id === 'steep_slope');
		expect(empinados.length).toBeGreaterThan(nido.ladera.length / 2);
		expect(empinados[0].terreno.costoMovimiento).toBe(3);
		nido.nidos.forEach((tile) => {
			expect(tile.feature.id).toBe('wyvern_nest');
			expect(tile.items.length).toBeGreaterThan(0);
		});
	});

	test('el nido | con una semilla, está en la montaña y a 48 chunks o más', () => {
		mundo('por nivel');
		const { centro, distancia } = regionCon('wyvern_roost');
		expect(biomaDeLaZona(centro).id).toBe('mountains');
		expect(distancia).toBeGreaterThanOrEqual(48);
	});

	test.each(SEMILLAS)('la ciudadela, semilla %s | la cámara está detrás del sello, la roca viva y el pasaje inundado', (semilla) => {
		mundo(semilla);
		const ciudadela = new CiudadelaFactory(contexto(8, 'undead'));
		ciudadela.construir();

		expect(ciudadela.sello.terreno.id).toBe('sealed_door');
		expect(ciudadela.rocaViva.map(({ terreno }) => terreno.id)).toEqual(['living_rock', 'living_rock']);
		expect(ciudadela.pasaje.length).toBeGreaterThan(3);
		ciudadela.pasaje.forEach(({ terreno }) => expect(terreno.id).toBe('flooded_passage'));
		expect(ciudadela.guardianes.length).toBeGreaterThan(0);
		expect(ciudadela.caballeros.some(({ id }) => id === 'deserter_knight')).toBe(true);
		expect(alcanzables(tileRelativo(0, 26), conPuertas).has(ciudadela.escalera)).toBe(true);
		// Con cualquiera de las tres barreras en pie, no se llega.
		const barreras = [[ciudadela.sello], ciudadela.rocaViva, ciudadela.pasaje];
		const pasando = (abiertas: Tile[][]): boolean => (
			alcanzables(ciudadela.subida, (tile) => conPuertas(tile) || abiertas.some((tiles) => tiles.includes(tile))).has(ciudadela.cofre)
		);
		expect(pasando(barreras)).toBe(true);
		barreras.forEach((una) => expect(pasando(barreras.filter((otra) => otra !== una))).toBe(false));
	});

});

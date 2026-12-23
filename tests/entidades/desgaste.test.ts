import Acciones from '../../src/entidades/acciones/Acciones';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { DAÑO_ARROJADO_POR_DEFECTO, ataqueArrojando, ataqueDe, dañoEsperado, rangoDeDaño, resolverAtaque } from '../../src/entidades/combate';
import { completarCrafteo, duracionDeCrafteo } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import { armaduraEn } from '../../src/entidades/cuerpo';
import { dejarEntero, gastar } from '../../src/entidades/desgaste';
import { durabilidadDe, estadoDeDesgaste, fraccionDeDurabilidad } from '../../src/entidades/durabilidad';
import { motivoParaNoDisparar } from '../../src/entidades/distancia';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { herramientaPara, nivelDeCualidad } from '../../src/entidades/herramientas';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { duracionDeRecoleccion, motivoParaNoRecolectar, recursoDe } from '../../src/entidades/recoleccion';
import {
	completarReparacion, itemsParaReparar, motivoParaNoReparar, requisitosDeReparacion
} from '../../src/entidades/reparacion';
import { deserializar, serializar } from '../../src/entidades/serializacion';
import { experienciaParaNivel } from '../../src/entidades/skills/niveles';
import { skillDelAtaque } from '../../src/entidades/skills/Skills';
import { construirRegion, locacionDeLaRegion, usarVariantes } from '../../src/mapa/locaciones/locaciones';
import Mapa from '../../src/mapa/Mapa';
import { obtenerLocal } from '../../src/mapa/Posicion';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { dadosFijos as dados } from '../dadosFijos';
import { conTodoIluminado } from '../luzDePrueba';
import { yaLoDescubrio } from '../sigiloDePrueba';

conTodoIluminado();

/** El desgaste y la reparación (spec `specs/archivo/54-desgaste-y-reparacion.md`, puntos 2 a 4). En `z = 1`, todo pared salvo lo excavado. */

const FALLA = { acierto: 0.999 };

function tile(x: number, y: number): Tile {
	return Mapa.obtenerTile(obtenerLocal({ x, y, z: 1 }));
}

function poner(x: number, y: number, terreno: IdEntidad, feature: IdEntidad | null = null): Tile {
	const elTile = tile(x, y);
	elTile.terreno = EntidadFactory.obtenerDefinicion(terreno);
	elTile.feature = feature ? EntidadFactory.obtenerDefinicion(feature) : null;
	return elTile;
}

/** Un item en el inventario, con esa fracción de su durabilidad. */
function darle(id: string, { cantidad = 1, fraccion }: { cantidad?: number, fraccion?: number } = {}): Item {
	const item = agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad, cantidad));
	if (fraccion !== undefined) item.durabilidad = Math.round(item.durabilidadMaxima * fraccion);
	return item;
}

/** Lo mismo, y se lo pone. */
function puesto(id: string, fraccion?: number): Item {
	const item = darle(id);
	Acciones.equipar(jugador, item);
	if (fraccion !== undefined) item.durabilidad = Math.round(item.durabilidadMaxima * fraccion);
	return item;
}

/** Como el game loop: avanza mientras el jugador tiene una actividad en curso (con un tope). */
function avanzarMientrasHaga(): void {
	for (let i = 0; i < 20000 && Actividades.enCurso(jugador); i++) {
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

/** Herrería a ese nivel, el martillo, el yunque al lado y con qué reparar la espada. */
function enLaHerreria({ nivel = 3, lingotes = 2 } = {}): void {
	jugador.skills = { smithing: experienciaParaNivel(nivel) };
	poner(5, 4, 'dirt_floor', 'anvil' as IdEntidad);
	darle('hammer');
	darle('plant_fiber', { cantidad: 4 });
	if (lingotes) darle('iron_ingot', { cantidad: lingotes });
}

/** Un goblin quieto al lado, que aguanta lo que sea. */
function ponerGoblin(): Actor {
	const goblin = yaLoDescubrio(EntidadFactory.crearEntidad('goblin'));
	EventManager.quitar(goblin);
	tile(3, 4).actor = goblin;
	return goblin;
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('desgaste');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	EventManager.usarPasosGrandes(false);
	for (let x = 0; x <= 8; x++) {
		for (let y = 0; y <= 8; y++) {
			poner(x, y, 'dirt_floor');
			tile(x, y).actor = null;
		}
	}
	jugador = EntidadFactory.crearEntidad('player');
	jugador.inventarioComp.items.length = 0;
	jugador.inventarioComp.equipo = {};
	tile(4, 4).actor = jugador;
	calcularFOV(jugador);
	EventManager.avanzar();
});

describe('gastar (DUD-1)', () => {

	test('baja hasta 0; avisa una vez al gastarse y una al romperse', () => {
		const avisos: string[] = [];
		Eventos.suscribir('itemGastado', ({ item, dueño }) => avisos.push(`gastado ${ item.id } ${ dueño.id }`));
		Eventos.suscribir('itemRoto', ({ item, dueño }) => avisos.push(`roto ${ item.id } ${ dueño.id }`));
		const espada = darle('short_sword', { fraccion: 0.5 });
		espada.durabilidad = 151;

		gastar(espada, jugador);
		gastar(espada, jugador, 100);
		expect(avisos).toEqual(['gastado short_sword player']);
		gastar(espada, jugador, 100);
		gastar(espada, jugador);

		expect(espada.durabilidad).toBe(0);
		expect(avisos).toEqual(['gastado short_sword player', 'roto short_sword player']);
	});

	test('lo que no se gasta | queda como está', () => {
		const pan = darle('bread');

		gastar(pan, jugador);

		expect(pan.durabilidad).toBeUndefined();
		expect(estadoDeDesgaste(pan)).toBe('entero');
	});

	test.each([[1, 'entero'], [151 / 300, 'entero'], [0.5, 'gastado'], [76 / 300, 'gastado'], [0.25, 'muyGastado'], [1 / 300, 'muyGastado'], [0, 'roto']])('con %d de fracción | %s (DUG-1)', (fraccion, estado) => {
		expect(estadoDeDesgaste(darle('short_sword', { fraccion }))).toBe(estado);
	});

});

describe('pelear gasta (DUD-2)', () => {

	test('diez golpes que aciertan | la espada queda en 290; diez que fallan, en 300', () => {
		const espada = puesto('short_sword');
		const goblin = ponerGoblin();
		const atacar = (tiradas = {}): void => {
			for (let i = 0; i < 10; i++) {
				goblin.statsComp.salud.actual = 100;
				goblin.partes = undefined;
				Acciones.atacar(jugador, goblin.posicion && tile(3, 4), dados({ tirada: 1, ...tiradas }));
			}
		};

		atacar(FALLA);
		expect(durabilidadDe(espada)).toBe(300);
		atacar();
		expect(durabilidadDe(espada)).toBe(290);
	});

	test('un golpe en el torso con la armadura de cuero | la gasta; uno en la pierna, no', () => {
		const armadura = puesto('leather_armor');
		const goblin = ponerGoblin();

		Acciones.atacar(goblin, tile(4, 4), dados({ parte: 'left_leg' }));
		expect(durabilidadDe(armadura)).toBe(150);
		Acciones.atacar(goblin, tile(4, 4), dados({ parte: 'torso' }));
		expect(durabilidadDe(armadura)).toBe(149);
	});

	test('una esquiva | gasta el escudo, no la armadura', () => {
		const escudo = puesto('wooden_shield');
		const armadura = puesto('leather_armor');

		Acciones.atacar(ponerGoblin(), tile(4, 4), dados(FALLA));

		expect(durabilidadDe(escudo)).toBe(99);
		expect(durabilidadDe(armadura)).toBe(150);
	});

	test('el arma de un goblin | también se gasta', () => {
		const goblin = ponerGoblin();
		goblin.inventarioComp.equipo.manoPrincipal.durabilidad = 50;

		Acciones.atacar(goblin, tile(4, 4), dados());

		expect(goblin.inventarioComp.equipo.manoPrincipal.durabilidad).toBe(49);
	});

	test('disparar | gasta el arco si acierta', () => {
		const arco = puesto('short_bow');
		darle('arrow', { cantidad: 5 });
		const goblin = EntidadFactory.crearEntidad('goblin');
		EventManager.quitar(goblin);
		goblin.statsComp.salud.actual = 1000;
		tile(1, 4).actor = goblin;
		let aciertos = 0;
		Eventos.suscribir('ataque', ({ acerto }) => {
			if (acerto) aciertos++;
		});

		for (let i = 0; i < 5; i++) Acciones.disparar(jugador, tile(1, 4));

		expect(aciertos).toBeGreaterThan(0);
		expect(durabilidadDe(arco)).toBe(150 - aciertos);
	});

});

describe('las herramientas (DUD-3)', () => {

	test('talar un árbol | gasta el hacha en 1; pausarlo, nada', () => {
		const hacha = darle('axe');
		const arbol = poner(5, 4, 'tree' as IdEntidad);

		expect(Actividades.empezar(jugador, 'recolectar', { origen: arbol.posicion, parte: 'terreno', recurso: 'tree' })).toBe(true);
		expect(durabilidadDe(hacha)).toBe(300);
		avanzarMientrasHaga();

		expect(arbol.terreno.id).not.toBe('tree');
		expect(durabilidadDe(hacha)).toBe(299);
	});

	test('craftear | gasta la herramienta, también la del suelo', () => {
		enLaHerreria({ lingotes: 3 });
		const martillo = jugador.inventarioComp.items.find(({ id }) => id === 'hammer');
		Acciones.soltar(jugador, martillo);

		completarCrafteo(jugador, RegistroDeRecetas.obtener('short_sword'));

		expect(durabilidadDe(martillo)).toBe(299);
	});

	test('gastada | se trabaja más lento; con otra igual de buena y entera, se usa esa (DUG-2)', () => {
		const hacha = darle('axe');
		const { recoleccion } = recursoDe(poner(5, 4, 'tree' as IdEntidad));
		const entera = duracionDeRecoleccion(jugador, recoleccion);

		hacha.durabilidad = 150;
		expect(duracionDeRecoleccion(jugador, recoleccion)).toBe(Math.round(entera * 1.25));
		hacha.durabilidad = 75;
		expect(duracionDeRecoleccion(jugador, recoleccion)).toBe(Math.round(entera * 1.5));
		const otra = darle('axe');
		expect(herramientaPara(jugador, 'TALAR', 1)).toBe(otra);
		expect(duracionDeRecoleccion(jugador, recoleccion)).toBe(entera);
	});

	test('craftear con el martillo gastado | más lento', () => {
		enLaHerreria({ lingotes: 3 });
		const receta = RegistroDeRecetas.obtener('short_sword');
		const entero = duracionDeCrafteo(jugador, receta);

		jugador.inventarioComp.items.find(({ id }) => id === 'hammer').durabilidad = 100;

		expect(duracionDeCrafteo(jugador, receta)).toBeCloseTo(entero * 1.25, -1);
	});

	test('un hacha rota | no sirve para talar (DUG-3)', () => {
		darle('axe', { fraccion: 0 });
		const arbol = poner(5, 4, 'tree' as IdEntidad);

		expect(nivelDeCualidad(jugador, 'TALAR')).toBe(0);
		expect(herramientaPara(jugador, 'TALAR', 1)).toBeNull();
		expect(motivoParaNoRecolectar(jugador, arbol)).toBe('You need something to chop with, like an axe.');
	});

});

describe('gastado y roto (DUG-2, DUG-3)', () => {

	test('la espada al 50 % | el daño máximo baja un 20 %; al 25 %, un 40 %', () => {
		const espada = puesto('short_sword');
		const { max } = rangoDeDaño(jugador);
		const esperado = dañoEsperado(jugador, ponerGoblin());

		espada.durabilidad = 150;
		expect(rangoDeDaño(jugador).max).toBe(Math.round(max * 0.8));
		expect(resolverAtaque(jugador, tile(3, 4).actor, dados({ tirada: max })).daño).toBe(Math.round(max * 0.8));
		expect(dañoEsperado(jugador, tile(3, 4).actor)).toBeLessThan(esperado);
		espada.durabilidad = 75;
		expect(rangoDeDaño(jugador).max).toBe(Math.round(max * 0.6));
	});

	test('la espada rota | pelea con los puños, sigue puesta y no se vuelve a equipar', () => {
		const espada = puesto('short_sword', 0);

		expect(ataqueDe(jugador).arma).toBeUndefined();
		expect(skillDelAtaque(jugador)).toBe('unarmed');
		expect(jugador.inventarioComp.equipo.manoPrincipal).toBe(espada);
		Acciones.desequipar(jugador, 'manoPrincipal');
		expect(Acciones.equipar(jugador, espada)).toBe(false);
		expect(jugador.inventarioComp.equipo.manoPrincipal).toBeFalsy();
	});

	test('una daga rota arrojada | como cualquier cosa; un arco roto no dispara', () => {
		expect(ataqueArrojando(darle('rusty_dagger', { fraccion: 0 })).daño).toEqual(DAÑO_ARROJADO_POR_DEFECTO);
		puesto('short_bow', 0);
		darle('arrow', { cantidad: 5 });
		ponerGoblin();
		expect(motivoParaNoDisparar(jugador, tile(3, 4))).toBe('Your short bow is broken.');
	});

	test('la cota de malla | resta 1 menos gastada, la mitad muy gastada y nada rota', () => {
		const cota = puesto('chain_mail');
		const { armadura } = cota.armaduraComp;

		expect(armaduraEn(jugador, 'torso')).toBe(armadura);
		cota.durabilidad = 200;
		expect(armaduraEn(jugador, 'torso')).toBe(armadura - 1);
		cota.durabilidad = 100;
		expect(armaduraEn(jugador, 'torso')).toBe(Math.floor(armadura / 2));
		cota.durabilidad = 0;
		expect(armaduraEn(jugador, 'torso')).toBe(0);
	});

	test('un escudo que se rompe | pierde sus modificadores; entero, los recupera sin repetirlos', () => {
		const escudo = puesto('wooden_shield');
		const conEscudo = [...jugador.modificadores];
		escudo.durabilidad = 1;

		gastar(escudo, jugador);
		expect(jugador.modificadores.filter(({ fuente }) => conEscudo.some((mod) => mod.fuente === fuente))).toEqual([]);
		dejarEntero(escudo, jugador);
		expect(jugador.modificadores).toEqual(conEscudo);
		dejarEntero(escudo, jugador);
		expect(jugador.modificadores).toEqual(conEscudo);
	});

});

describe('el botín (DUG-4)', () => {

	/** Los items con durabilidad de la región de la cueva del inicio, y la fracción de cada uno. */
	function botin(): [string, number][] {
		RNG.setSemilla('botin');
		Mapa.reiniciar();
		EventManager.reiniciar();
		usarVariantes({ cave: 'goblin_cave' });
		const region = { rx: 0, ry: -1 };
		expect(locacionDeLaRegion(region).tipo.id).toBe('cave');
		construirRegion(region);
		return EventManager.obtenerActores()
			.flatMap((actor) => Object.values(actor.inventarioComp?.equipo ?? {}).filter((item) => item?.durabilidadMaxima))
			.map((item): [string, number] => [item.id, fraccionDeDurabilidad(item)]);
	}

	afterEach(() => usarVariantes(null));

	test('los goblins de la cueva | llevan la daga entre el 30 y el 90 %, igual con la misma semilla', () => {
		const primero = botin();

		expect(primero.some(([id]) => id === 'rusty_dagger')).toBe(true);
		primero.forEach(([, fraccion]) => {
			expect(fraccion).toBeGreaterThanOrEqual(0.3);
			expect(fraccion).toBeLessThanOrEqual(0.9);
		});
		expect(new Set(primero.map(([, fraccion]) => fraccion)).size).toBeGreaterThan(1);
		expect(botin()).toEqual(primero);
	});

	test('fuera de una locación | entero', () => {
		expect(EntidadFactory.crearEntidad('goblin').inventarioComp.equipo.manoPrincipal.durabilidad).toBeUndefined();
	});

});

describe('qué pide reparar (RPR-1, RPR-2)', () => {

	test('la espada rota | la mitad de la receta, hacia arriba, y la mitad del tiempo', () => {
		expect(requisitosDeReparacion(darle('short_sword', { fraccion: 0 }))).toEqual({
			componentes: [[{ id: 'iron_ingot', cantidad: 2 }], [{ id: 'hide', cantidad: 1 }, { id: 'plant_fiber', cantidad: 2 }]],
			herramientas: [{ cualidad: 'MARTILLAR' }], cerca: ['anvil'], skill: 'smithing', nivel: 3, tiempo: 1800,
		});
	});

	test('la daga oxidada, sin receta | lo de su reparacion', () => {
		expect(requisitosDeReparacion(darle('rusty_dagger', { fraccion: 0.5 }))).toMatchObject({
			componentes: [[{ id: 'iron_ingot', cantidad: 1 }]], skill: 'smithing', nivel: 1, tiempo: 300,
		});
	});

	test('todo lo que se gasta | se puede reparar roto', () => {
		const ids = ['stone_knife', 'axe', 'chain_mail', 'sling', 'flame_sword', 'runic_pickaxe'];

		ids.forEach((id) => expect(requisitosDeReparacion(darle(id, { fraccion: 0 })).componentes.length).toBeGreaterThan(0));
	});

	test('entera o sin durabilidad | no hace falta', () => {
		enLaHerreria();

		expect(motivoParaNoReparar(jugador, darle('short_sword'))).toBe('It doesn\'t need repairs.');
		expect(motivoParaNoReparar(jugador, darle('bread'))).toBe('It doesn\'t need repairs.');
	});

	test('con herrería 2 | no sabe; sin lingotes, le faltan; en el suelo, no lo lleva', () => {
		enLaHerreria({ nivel: 2, lingotes: 0 });
		const espada = darle('short_sword', { fraccion: 0.1 });

		expect(motivoParaNoReparar(jugador, espada)).toBe('You need smithing 3 to repair the short sword.');
		jugador.skills = { smithing: experienciaParaNivel(3) };
		expect(motivoParaNoReparar(jugador, espada)).toBe('Missing: 2 iron ingots.');
		Acciones.soltar(jugador, espada);
		expect(motivoParaNoReparar(jugador, espada)).toBe('You aren\'t carrying it.');
	});

	test('lo que se puede reparar | lo que lleva o tiene puesto y no está entero', () => {
		const espada = puesto('short_sword', 0.4);
		const hacha = darle('axe', { fraccion: 0.9 });
		darle('hammer');
		darle('bread');

		expect(itemsParaReparar(jugador)).toEqual([espada, hacha]);
	});

});

describe('reparar (RPR-3)', () => {

	test('la espada al 10 %, sin conocer la receta | queda entera, gasta lo que pide y practica', () => {
		enLaHerreria();
		jugador.recetasAprendidas = [];
		const espada = darle('short_sword', { fraccion: 0.1 });
		const antes = jugador.skills.smithing;
		const reparados: string[] = [];
		Eventos.suscribir('reparado', ({ item }) => reparados.push(item.id));

		expect(Acciones.empezarReparacion(jugador, espada)).toBe(true);
		expect(jugador.actividad).toMatchObject({ id: 'reparar', item: espada.idInstancia, recurso: 'short_sword' });
		avanzarMientrasHaga();

		expect(fraccionDeDurabilidad(espada)).toBe(1);
		expect(reparados).toEqual(['short_sword']);
		expect(jugador.skills.smithing).toBeGreaterThan(antes);
		expect(jugador.inventarioComp.items.map(({ id, cantidad }) => [id, cantidad])).toEqual([['hammer', 1], ['plant_fiber', 2], ['short_sword', 1]]);
		expect(durabilidadDe(jugador.inventarioComp.items[0])).toBe(299);
	});

	test('una espada rota | se puede volver a equipar; puesta, vuelve a atacar', () => {
		enLaHerreria({ lingotes: 4 });
		const espada = darle('short_sword', { fraccion: 0 });

		expect(Acciones.equipar(jugador, espada)).toBe(false);
		completarReparacion(jugador, espada);
		expect(Acciones.equipar(jugador, espada)).toBe(true);
		espada.durabilidad = 0;
		expect(Acciones.empezarReparacion(jugador, espada)).toBe(true);
		avanzarMientrasHaga();
		expect(ataqueDe(jugador).arma).toBe(espada);
	});

	test('si le falta algo al terminar | se pausa y no gasta nada', () => {
		enLaHerreria();
		const espada = darle('short_sword', { fraccion: 0 });
		Acciones.empezarReparacion(jugador, espada);
		EventManager.avanzar({ pasosDeActividad: 20 });

		tile(5, 4).feature = null;
		avanzarMientrasHaga();

		expect(Actividades.enCurso(jugador)).toBe(false);
		expect(jugador.actividad?.id).toBe('reparar');
		expect(espada.durabilidad).toBe(0);
		expect(jugador.inventarioComp.items.find(({ id }) => id === 'iron_ingot').cantidad).toBe(2);
	});

});

describe('guardar y cargar', () => {

	test('un actor | conserva la durabilidad de lo que lleva y de lo puesto; lo entero no la guarda', () => {
		puesto('short_sword', 0.4);
		darle('axe', { fraccion: 0 });
		darle('hammer');

		const datos = JSON.parse(JSON.stringify(serializar(jugador)));
		const cargado = deserializar(datos);

		expect(datos.inventario.map(({ durabilidad }: { durabilidad?: number }) => durabilidad)).toEqual([0, undefined]);
		expect(cargado.inventarioComp.equipo.manoPrincipal.durabilidad).toBe(120);
		expect(cargado.inventarioComp.items.map(durabilidadDe)).toEqual([0, 300]);
	});

	test('en medio de la reparación | la partida cargada la retoma y la termina; lo del suelo conserva la durabilidad', () => {
		enLaHerreria();
		const espada = darle('short_sword', { fraccion: 0 });
		const pala = darle('shovel', { fraccion: 0.2 });
		Acciones.soltar(jugador, pala);
		Acciones.empezarReparacion(jugador, espada);
		EventManager.avanzar({ pasosDeActividad: 20 });
		const { transcurrido } = jugador.actividad;
		expect(transcurrido).toBeGreaterThan(0);

		jugador = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));
		EventManager.usarPasosGrandes(false);
		expect(jugador.actividad).toMatchObject({ id: 'reparar', transcurrido });
		expect(tile(4, 4).items.find(({ id }) => id === 'shovel').durabilidad).toBe(60);
		EventManager.avanzar();
		if (!Actividades.enCurso(jugador)) Actividades.retomar(jugador);
		avanzarMientrasHaga();

		expect(fraccionDeDurabilidad(jugador.inventarioComp.items.find(({ id }) => id === 'short_sword'))).toBe(1);
	});

});

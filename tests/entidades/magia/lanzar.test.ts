import { DatosHechizo } from '../../../src/datos/esquemas/hechizos';
import Acciones from '../../../src/entidades/acciones/Acciones';
import Actor from '../../../src/entidades/Actor';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import Item from '../../../src/entidades/Item';
import { radioDeLuz } from '../../../src/entidades/luces';
import { alcanzados, chanceDeLanzar, esDañino, motivoParaLanzar, vistaDelLanzamiento } from '../../../src/entidades/magia/hechizos';
import { Mana } from '../../../src/entidades/magia/mana';
import { hechizosDisponibles } from '../../../src/entidades/magia/pergaminos';
import { RegistroDeHechizos } from '../../../src/entidades/magia/RegistroDeHechizos';
import { experienciaParaNivel } from '../../../src/entidades/skills/niveles';
import { Skills } from '../../../src/entidades/skills/Skills';
import { Stats } from '../../../src/entidades/stats/stats';
import { FuentesDeLuz } from '../../../src/mapa/fuentesDeLuz';
import Mapa from '../../../src/mapa/Mapa';
import Tile from '../../../src/mapa/Tile';
import { IdEntidad } from '../../../src/types/types';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../../src/utils/FOV/FOV';
import { estaIluminado, usarLuzNatural } from '../../../src/utils/FOV/luz';
import RNG from '../../../src/utils/RNG/RNG';
import { Tiempo } from '../../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../../luzDePrueba';
import { actorEn, excavarArea, tile } from '../AI-states/mapaDePrueba';

/** Lanzar hechizos (spec `specs/archivo/34-mana-y-hechizos.md`, punto 3) y la barra de hechizos (PERG-2). */

conTodoIluminado();

const SALE_BIEN = { lanzar: 0 };
const FALLA = { lanzar: 0.99, contragolpe: 0.99 };
const FALLA_CON_CONTRAGOLPE = { lanzar: 0.99, contragolpe: 0 };

function conAtributo(actor: Actor, stat: 'INT' | 'WIS' | 'CON', valor: number): void {
	Stats.agregarModificador(actor, { fuente: `test:${ stat }`, nombre: 'test', stat, tipo: 'suma', valor: valor - Stats.valor(actor, stat) });
}

function pergamino(hechizo: string, cantidad = 1): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(`scroll_of_${ hechizo }` as IdEntidad, cantidad));
}

/** Un actor que aguanta varios golpes. */
function resistente(id: IdEntidad, x: number, y: number): Actor {
	const actor = actorEn(id, x, y);
	conAtributo(actor, 'CON', 40);
	actor.statsComp.salud.actual = Stats.valor(actor, 'saludMaxima');
	return actor;
}

function escuchar<T extends keyof EventosDeJuego>(tipo: T): EventosDeJuego[T][] {
	const eventos: EventosDeJuego[T][] = [];
	Eventos.suscribir(tipo, (datos) => eventos.push(datos));
	return eventos;
}

function vida(actor: Actor): number {
	return actor.statsComp.salud.actual;
}

function lanzar(hechizo: string, pergaminoUsado: Item, objetivo?: Tile, tiradas = SALE_BIEN): boolean {
	return Acciones.lanzar(jugador, { hechizo, pergamino: pergaminoUsado }, objetivo, tiradas);
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('hechizos');
	Mapa.reiniciar();
	EventManager.reiniciar();
	Eventos.reiniciar();
	Tiempo.reiniciar();
	excavarArea(0, 0, 14, 10);
	jugador = actorEn('player', 2, 5);
	jugador.inventarioComp.items.length = 0;
	conAtributo(jugador, 'INT', 10);
	conAtributo(jugador, 'WIS', 10);
	calcularFOV(jugador);
});

describe('la chance (HEZ-1, HEZD-1)', () => {

	test('INT 10 y sin práctica | 55 % para un hechizo de dificultad 15', () => {
		expect(chanceDeLanzar(jugador, RegistroDeHechizos.obtener('fire_dart'))).toBe(55);
	});

	test('con elementos en 2 | 75 %; la escuela no suma a otra ni fuera de un lanzamiento', () => {
		jugador.skills.elements = experienciaParaNivel(2);

		expect(chanceDeLanzar(jugador, RegistroDeHechizos.obtener('fire_dart'))).toBe(75);
		expect(Stats.valor(vistaDelLanzamiento(jugador, RegistroDeHechizos.obtener('mend_wounds')), 'lanzarHechizos')).toBe(70);
		expect(Stats.valor(jugador, 'lanzarHechizos')).toBe(70);
	});

	test('nunca pasa de 95 ni baja de 5', () => {
		conAtributo(jugador, 'INT', 40);
		expect(chanceDeLanzar(jugador, RegistroDeHechizos.obtener('light'))).toBe(95);

		conAtributo(jugador, 'INT', 1);
		expect(chanceDeLanzar(jugador, RegistroDeHechizos.obtener('tremor'))).toBe(5);
	});

	test('dañinos: el daño y los efectos perjudiciales', () => {
		expect(esDañino(RegistroDeHechizos.obtener('fire_dart'))).toBe(true);
		expect(esDañino(RegistroDeHechizos.obtener('daze'))).toBe(true);
		expect(esDañino(RegistroDeHechizos.obtener('mend_wounds'))).toBe(false);
		expect(esDañino(RegistroDeHechizos.obtener('light'))).toBe(false);
	});

});

describe('los motivos (HEZ-2, HEZ-3)', () => {

	test('sin pergamino | no conoce el hechizo', () => {
		expect(motivoParaLanzar(jugador, { hechizo: 'light' })).toBe('You don\'t know that spell.');
	});

	test('un pergamino que no lleva | no lo lleva', () => {
		const ajeno = EntidadFactory.crearItem('scroll_of_light' as IdEntidad);

		expect(motivoParaLanzar(jugador, { hechizo: 'light', pergamino: ajeno })).toBe('You aren\'t carrying it.');
	});

	test('sin saber leer | no puede leerlo', () => {
		const lector = EntidadFactory.crearEntidad('player', { traits: ['illiterate'] });
		tile(4, 4).actor = lector;
		const escrito = agregarAlInventario(lector, EntidadFactory.crearItem('scroll_of_light' as IdEntidad));

		expect(motivoParaLanzar(lector, { hechizo: 'light', pergamino: escrito })).toBe('You can\'t read.');
	});

	test('a oscuras | no puede leerlo', () => {
		const escrito = pergamino('light');
		usarLuzNatural(() => 0);

		expect(motivoParaLanzar(jugador, { hechizo: 'light', pergamino: escrito })).toBe('It\'s too dark to read.');
	});

	test('sin maná | lo dice con el que tiene y el que hace falta', () => {
		const escrito = pergamino('fire_dart');
		Mana.gastar(jugador, 17);

		expect(motivoParaLanzar(jugador, { hechizo: 'fire_dart', pergamino: escrito })).toBe('Not enough mana: 3/5.');
	});

	test('el objetivo: fuera de alcance, sin nadie, un aliado, un tile que no se puede moldear', () => {
		const dardo = pergamino('fire_dart');
		const moldear = pergamino('shape_earth');
		const como = { hechizo: 'fire_dart', pergamino: dardo };
		actorEn('goblin', 12, 5);
		calcularFOV(jugador);

		expect(motivoParaLanzar(jugador, como, tile(12, 5))).toBe('It\'s out of range (8 tiles).');
		expect(motivoParaLanzar(jugador, como, tile(4, 5))).toBe('There\'s nobody there.');
		expect(motivoParaLanzar(jugador, como, tile(2, 5))).toBe('You can\'t attack yourself.');
		tile(3, 5).terreno = EntidadFactory.obtenerDefinicion('stone_wall');
		expect(motivoParaLanzar(jugador, { hechizo: 'shape_earth', pergamino: moldear }, tile(3, 5))).toBe('The spell can\'t shape the stone wall.');
		expect(motivoParaLanzar(jugador, { hechizo: 'shape_earth', pergamino: moldear }, tile(4, 5))).toBe('It\'s out of range (1 tile).');
	});

	test('una dirección hacia el propio tile | pide una dirección', () => {
		const escrito = pergamino('frost_blast');

		expect(motivoParaLanzar(jugador, { hechizo: 'frost_blast', pergamino: escrito }, tile(2, 5))).toBe('Choose a direction.');
	});

	test('un tile que no ve | no lo ve', () => {
		const escrito = pergamino('kindle');
		jugador.visionComp.tilesVisibles = new Set([tile(2, 5)]);

		expect(motivoParaLanzar(jugador, { hechizo: 'kindle', pergamino: escrito }, tile(4, 5))).toBe('You can\'t see there.');
	});

});

describe('lo que alcanza (HEZ-4)', () => {

	const AREA: DatosHechizo = {
		id: 'prueba', nombre: 'test', descripcion: 'Test.', escuela: 'earth', costo: 1, dificultad: 0, objetivo: 'area', alcance: 8, radio: 2,
		hace: { daño: { min: 1, max: 1 } }, contragolpe: { daño: { min: 1, max: 1 } },
	};

	test('un área de radio 2 | los actores a 2 o menos del centro, no los de 3, ni el que lanza, ni detrás de una pared', () => {
		const cerca = actorEn('goblin', 7, 5);
		const borde = actorEn('goblin', 8, 6);
		const lejos = actorEn('goblin', 9, 5);
		const tapado = actorEn('goblin', 6, 3);
		tile(6, 4).terreno = EntidadFactory.obtenerDefinicion('dirt_wall');
		tile(5, 4).terreno = EntidadFactory.obtenerDefinicion('dirt_wall');
		tile(7, 4).terreno = EntidadFactory.obtenerDefinicion('dirt_wall');
		const conElQueLanza = { ...AREA, alcance: 8 };

		const { actores, tiles } = alcanzados(jugador, conElQueLanza, tile(6, 5));

		expect(actores).toContain(cerca);
		expect(actores).toContain(borde);
		expect(actores).not.toContain(lejos);
		expect(actores).not.toContain(tapado);
		expect(tiles).toContain(tile(6, 5));
	});

	test('el que lanza dentro del área | no se alcanza', () => {
		const { actores, tiles } = alcanzados(jugador, AREA, tile(3, 5));

		expect(tiles).toContain(tile(2, 5));
		expect(actores).not.toContain(jugador);
	});

	test('una dirección | los actores de la línea hasta el alcance y la primera pared, que también alcanza', () => {
		const rafaga = RegistroDeHechizos.obtener('frost_blast');
		const primero = actorEn('goblin', 4, 5);
		const segundo = actorEn('goblin', 6, 5);
		const lejos = actorEn('goblin', 8, 5);

		expect(alcanzados(jugador, rafaga, tile(3, 5)).actores).toEqual([primero, segundo]);

		tile(5, 5).terreno = EntidadFactory.obtenerDefinicion('dirt_wall');
		const conPared = alcanzados(jugador, rafaga, tile(3, 5));

		expect(conPared.actores).toEqual([primero]);
		expect(conPared.tiles[conPared.tiles.length - 1]).toBe(tile(5, 5));
		expect(lejos).toBeDefined();
	});

	test('propio | el que lanza y su tile', () => {
		expect(alcanzados(jugador, RegistroDeHechizos.obtener('light'))).toEqual({ tiles: [tile(2, 5)], actores: [jugador] });
	});

});

describe('lanzar (HEZ-5 a HEZ-8)', () => {

	test('un dardo de fuego que sale bien | daño sin armadura, gasta el maná y el pergamino, avisa', () => {
		const goblin = resistente('goblin', 5, 5);
		Stats.agregarModificador(goblin, { fuente: 'test', nombre: 'test', stat: 'armadura', tipo: 'suma', valor: 20 });
		const pila = pergamino('fire_dart', 2);
		const antes = vida(goblin);
		const lanzamientos = escuchar('lanzamiento');
		const alcances = escuchar('hechizoAlcanzo');
		calcularFOV(jugador);

		expect(lanzar('fire_dart', pila, tile(5, 5))).toBe(true);

		const daño = antes - vida(goblin);
		expect(daño).toBeGreaterThanOrEqual(4);
		expect(daño).toBeLessThanOrEqual(9);
		expect(Mana.actual(jugador)).toBe(15);
		expect(pila.cantidad).toBe(1);
		expect(lanzamientos).toEqual([expect.objectContaining({ actor: jugador, exito: true, pergamino: expect.anything() })]);
		expect(lanzamientos[0].hechizo.id).toBe('fire_dart');
		expect(alcances).toEqual([expect.objectContaining({ lanzador: jugador, objetivo: goblin, daño, mata: false })]);
	});

	test('el último pergamino | se deshace', () => {
		const pila = pergamino('light');

		lanzar('light', pila);

		expect(jugador.inventarioComp.items).toHaveLength(0);
	});

	test('un dardo que mata | muerte con el atacante', () => {
		const goblin = actorEn('goblin', 5, 5);
		goblin.statsComp.salud.actual = 1;
		const muertes = escuchar('muerte');
		calcularFOV(jugador);

		lanzar('fire_dart', pergamino('fire_dart'), tile(5, 5));

		expect(muertes).toEqual([expect.objectContaining({ atacante: jugador, objetivo: goblin })]);
		expect(tile(5, 5).actor).toBeNull();
	});

	test('curar heridas | cura 8 sin pasar del máximo y quita el sangrado', () => {
		const maxima = Stats.valor(jugador, 'saludMaxima');
		jugador.statsComp.salud.actual = maxima - 5;
		Efectos.aplicar(jugador, 'bleeding');

		lanzar('mend_wounds', pergamino('mend_wounds'));

		expect(vida(jugador)).toBe(maxima);
		expect(Efectos.tiene(jugador, 'bleeding')).toBe(false);
	});

	test('temblor | lastima a los del área', () => {
		const goblin = resistente('goblin', 6, 5);
		const otro = resistente('goblin', 7, 6);
		const antes = [vida(goblin), vida(otro)];
		calcularFOV(jugador);

		lanzar('tremor', pergamino('tremor'), tile(6, 6));

		expect(vida(goblin)).toBeLessThan(antes[0]);
		expect(vida(otro)).toBeLessThan(antes[1]);
	});

	test('moldear la tierra | la pared de tierra queda en piso', () => {
		tile(3, 5).terreno = EntidadFactory.obtenerDefinicion('dirt_wall');
		calcularFOV(jugador);

		lanzar('shape_earth', pergamino('shape_earth'), tile(3, 5));

		expect(tile(3, 5).terreno.id).toBe('dirt_floor');
	});

	test('aturdir | aplica el efecto al objetivo', () => {
		const goblin = resistente('goblin', 5, 5);
		calcularFOV(jugador);

		lanzar('daze', pergamino('daze'), tile(5, 5));

		expect(Efectos.tiene(goblin, 'dazed')).toBe(true);
	});

	test('la luz (HEZ-7) | sin antorcha, ilumina 4 tiles alrededor; al terminar, no', () => {
		usarLuzNatural(() => 0);
		expect(estaIluminado(tile(5, 5))).toBe(false);
		usarLuzNatural(() => 1);

		lanzar('light', pergamino('light'));
		usarLuzNatural(() => 0);

		expect(radioDeLuz(jugador)).toBe(4);
		expect(FuentesDeLuz.esPortador(jugador)).toBe(true);
		expect(estaIluminado(tile(5, 5))).toBe(true);

		Efectos.quitar(jugador, 'magic_light');

		expect(radioDeLuz(jugador)).toBe(0);
		expect(FuentesDeLuz.esPortador(jugador)).toBe(false);
	});

	test('fallar | gasta la mitad del maná (hacia arriba), no el pergamino, y no alcanza a nadie', () => {
		const goblin = resistente('goblin', 5, 5);
		const pila = pergamino('fire_dart');
		const antes = vida(goblin);
		const lanzamientos = escuchar('lanzamiento');
		calcularFOV(jugador);

		expect(lanzar('fire_dart', pila, tile(5, 5), FALLA)).toBe(true);

		expect(Mana.actual(jugador)).toBe(17);
		expect(pila.cantidad).toBe(1);
		expect(jugador.inventarioComp.items).toContain(pila);
		expect(vida(goblin)).toBe(antes);
		expect(lanzamientos).toEqual([expect.objectContaining({ exito: false })]);
		expect(lanzamientos[0]).not.toHaveProperty('contragolpe');
	});

	test('fallar con contragolpe | lastima al que lanzó', () => {
		resistente('goblin', 5, 5);
		const antes = vida(jugador);
		const lanzamientos = escuchar('lanzamiento');
		calcularFOV(jugador);

		lanzar('fire_dart', pergamino('fire_dart'), tile(5, 5), FALLA_CON_CONTRAGOLPE);

		const daño = antes - vida(jugador);
		expect(daño).toBeGreaterThanOrEqual(2);
		expect(daño).toBeLessThanOrEqual(5);
		expect(lanzamientos[0].contragolpe).toEqual({ daño, efectos: [] });
	});

	test('un contragolpe con efectos | se los aplica al que lanzó', () => {
		lanzar('daze', pergamino('daze'), undefined, FALLA_CON_CONTRAGOLPE);

		expect(Efectos.tiene(jugador, 'dazed')).toBe(false);
		const goblin = resistente('goblin', 5, 5);
		calcularFOV(jugador);

		lanzar('daze', pergamino('daze'), tile(5, 5), FALLA_CON_CONTRAGOLPE);

		expect(Efectos.tiene(jugador, 'dazed')).toBe(true);
		expect(Efectos.tiene(goblin, 'dazed')).toBe(false);
	});

	test('un contragolpe que mata | muerte con la causa', () => {
		jugador.statsComp.salud.actual = 1;
		const muertes = escuchar('muerte');

		lanzar('withering_touch', pergamino('withering_touch'), undefined, FALLA_CON_CONTRAGOLPE);
		expect(muertes).toEqual([]);
		resistente('goblin', 3, 5);
		calcularFOV(jugador);

		lanzar('withering_touch', pergamino('withering_touch'), tile(3, 5), FALLA_CON_CONTRAGOLPE);

		expect(muertes).toEqual([expect.objectContaining({ objetivo: jugador, causa: 'a backfiring spell' })]);
	});

	test('con un motivo | no hace nada y no consume el turno', () => {
		expect(lanzar('fire_dart', pergamino('fire_dart'), tile(5, 5))).toBe(false);
		expect(Mana.actual(jugador)).toBe(20);
	});

	test('practica la escuela, salga bien o no', () => {
		const goblin = resistente('goblin', 5, 5);
		calcularFOV(jugador);

		lanzar('fire_dart', pergamino('fire_dart'), tile(5, 5));
		lanzar('fire_dart', pergamino('fire_dart'), tile(5, 5), FALLA);

		expect(Skills.experiencia(jugador, 'elements')).toBe(2);
		expect(goblin).toBeDefined();
	});

	test('con tiempo | el turno cuesta ese múltiplo', () => {
		jugador.aiComp.multiplicadorDeCosto = 1;

		lanzar('light', pergamino('light'));

		expect(jugador.aiComp.multiplicadorDeCosto).toBe(RegistroDeHechizos.obtener('light').tiempo ?? 1);
	});

	test('lastimar a un aldeano (HEZ-6) | baja la reputación y lo hace buscar al jugador', () => {
		const aldeano = resistente('villager', 5, 5);
		calcularFOV(jugador);

		lanzar('fire_dart', pergamino('fire_dart'), tile(5, 5));

		expect(jugador.reputacion.villagers).toBe(-50);
		expect(aldeano.aiComp.ultimaPosicionVista).toEqual(jugador.posicion);
	});

});

describe('la barra de hechizos (PERG-2)', () => {

	test('un hechizo por id, en el orden del inventario, con todos sus pergaminos', () => {
		const primero = pergamino('fire_dart', 2);
		pergamino('light');
		jugador.inventarioComp.items.push(EntidadFactory.crearItem('scroll_of_fire_dart' as IdEntidad, 3));
		agregarAlInventario(jugador, EntidadFactory.crearItem('bread'));

		const disponibles = hechizosDisponibles(jugador);

		expect(disponibles.map(({ hechizo, cantidad }) => [hechizo.id, cantidad])).toEqual([['fire_dart', 5], ['light', 1]]);
		expect(disponibles[0].pergamino).toBe(primero);
	});

});

import Acciones from '../../src/entidades/acciones/Acciones';
import { motivoParaNoUsar } from '../../src/entidades/acciones/Usar';
import Actor from '../../src/entidades/Actor';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import { hechizoContra, hechizoParaCurarse } from '../../src/entidades/AI-states/magiaDeLaIA';
import { completarCrafteo, motivoParaNoCraftear } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import { Efectos } from '../../src/entidades/efectos/Efectos';
import { efectosConcedidos } from '../../src/entidades/efectos/concedidos';
import { daLuz } from '../../src/entidades/efectos/luzDeEfectos';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { itemEn } from '../../src/entidades/equipo';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { conoceHechizo, hechizosConocidos } from '../../src/entidades/magia/conocimiento';
import { Mana } from '../../src/entidades/magia/mana';
import { completarRecoleccion, motivoParaNoRecolectar } from '../../src/entidades/recoleccion';
import { Stats } from '../../src/entidades/stats/stats';
import { esPeligroso, puedePisar } from '../../src/entidades/transitabilidad';
import Mapa from '../../src/mapa/Mapa';
import Tile from '../../src/mapa/Tile';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos, EventosDeJuego } from '../../src/utils/eventos/Eventos';
import { calcularFOV } from '../../src/utils/FOV/FOV';
import { capturarPartida, restaurarPartida } from '../../src/utils/partida/guardado';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { conTodoIluminado } from '../luzDePrueba';
import { actorEn, conVida, excavarArea, tile, turno } from './AI-states/mapaDePrueba';

conTodoIluminado();

/** El contenido mágico (spec `specs/archivo/contenido-magico.md`, puntos 1 a 3). En `z = 1`, todo pared salvo lo excavado. */

function darItem(actor: Actor, id: string, cantidad = 1): Item {
	return agregarAlInventario(actor, EntidadFactory.crearItem(id as IdEntidad, cantidad));
}

function ponerse(actor: Actor, id: string): Item {
	const item = darItem(actor, id);
	expect(Acciones.equipar(actor, item)).toBe(true);
	return item;
}

function poner(x: number, y: number, id: string): Tile {
	const elTile = tile(x, y);
	elTile.terreno = Definiciones.obtener(id);
	return elTile;
}

function escuchar<T extends keyof EventosDeJuego>(tipo: T): EventosDeJuego[T][] {
	const eventos: EventosDeJuego[T][] = [];
	Eventos.suscribir(tipo, (datos) => eventos.push(datos));
	return eventos;
}

function enCombate<T extends Actor>(actor: T): T {
	actor.aiComp.estadoActual = 'combat';
	return actor;
}

let jugador: Actor;

beforeEach(() => {
	EventManager.reiniciar();
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	RNG.setSemilla('contenido magico');
	// Una sala de 21 × 7 con el jugador en (2, 3).
	excavarArea(0, 0, 20, 6);
	jugador = actorEn('jugador', 2, 3);
});

describe('enemigos que lanzan hechizos (MAGN-1 a MAGN-6)', () => {

	test('el chamán conoce dardo de fuego y curar heridas, en ese orden; el jugador, ninguno', () => {
		const chaman = actorEn('goblin_chaman', 7, 3);

		expect(hechizosConocidos(chaman).map(({ id }) => id)).toEqual(['dardo_de_fuego', 'curar_heridas']);
		expect(conoceHechizo(chaman, 'dardo_de_fuego')).toBe(true);
		expect(hechizosConocidos(jugador)).toEqual([]);
		expect(Mana.maximo(chaman)).toBe(18);
	});

	test('el chamán con el jugador a 5 tiles | le lanza un dardo de fuego', () => {
		const chaman = enCombate(actorEn('goblin_chaman', 7, 3));
		calcularFOV(jugador);
		const lanzamientos = escuchar('lanzamiento');

		expect(turno(chaman)).toBe(true);

		expect(lanzamientos).toHaveLength(1);
		expect(lanzamientos[0]).toMatchObject({ actor: chaman, hechizo: { id: 'dardo_de_fuego' }, tile: tile(2, 3) });
		expect(Mana.actual(chaman)).toBeLessThan(18);
	});

	test('el chamán sin maná | le tira con la honda', () => {
		const chaman = enCombate(actorEn('goblin_chaman', 7, 3));
		chaman.mana = 0;
		calcularFOV(jugador);
		const ataques = escuchar('ataque');

		turno(chaman);

		expect(ataques[0]).toMatchObject({ atacante: chaman, objetivo: jugador, tipo: 'disparo' });
	});

	test('el chamán herido, sin hierbas ni vendas | se lanza curar heridas', () => {
		const chaman = enCombate(conVida(actorEn('goblin_chaman', 7, 3), 3));
		chaman.inventarioComp.items = chaman.inventarioComp.items.filter((item) => item.idDefinicion === 'piedra');
		calcularFOV(jugador);
		const lanzamientos = escuchar('lanzamiento');

		expect(hechizoParaCurarse(chaman)?.id).toBe('curar_heridas');
		turno(chaman);

		expect(lanzamientos[0]).toMatchObject({ actor: chaman, hechizo: { id: 'curar_heridas' } });
	});

	test('el chamán herido con hierbas | usa la hierba, no el hechizo', () => {
		const chaman = enCombate(conVida(actorEn('goblin_chaman', 7, 3), 3));
		const lanzamientos = escuchar('lanzamiento');

		turno(chaman);

		expect(lanzamientos).toHaveLength(0);
		expect(Efectos.tiene(chaman, 'regeneracion')).toBe(true);
	});

	test('el nigromante | debilitar primero; con el jugador debilitado, plaga; con un aliado al lado del jugador, no plaga', () => {
		const nigromante = actorEn('nigromante', 7, 3);
		calcularFOV(jugador);

		expect(hechizoContra(nigromante, jugador)?.id).toBe('debilitar');

		Efectos.aplicar(jugador, 'debilitado');
		expect(hechizoContra(nigromante, jugador)?.id).toBe('plaga');

		actorEn('esqueleto', 3, 3);
		expect(hechizoContra(nigromante, jugador)).toBeNull();
	});

	test('el nigromante al lado del jugador debilitado y con un esqueleto cerca | toque marchito', () => {
		const nigromante = actorEn('nigromante', 3, 3);
		actorEn('esqueleto', 2, 4);
		Efectos.aplicar(jugador, 'debilitado');
		calcularFOV(jugador);

		expect(hechizoContra(nigromante, jugador)?.id).toBe('toque_marchito');
	});

	test('el nigromante | facción no muertos, bastón arcano y una poción', () => {
		const nigromante = actorEn('nigromante', 7, 3);

		expect(nigromante.faccion).toBe('no_muertos');
		expect(itemEn(nigromante, 'manoPrincipal').idDefinicion).toBe('baston_arcano');
		expect(nigromante.inventarioComp.items.some((item) => item.idDefinicion === 'pocion_curacion')).toBe(true);
		expect(Mana.maximo(nigromante)).toBe(14 + 12 + 5);
	});

	test('guardar y cargar conserva el maná que le queda al chamán', () => {
		const chaman = actorEn('goblin_chaman', 7, 3);
		Mana.gastar(chaman, 5);

		restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		const cargado = tile(7, 3).actor;
		expect(cargado.id).toBe('goblin_chaman');
		expect(Mana.actual(cargado)).toBe(13);
	});

});

describe('items mágicos (MAGI-1 a MAGI-5)', () => {

	test('el anillo de las profundidades | deja pisar el agua profunda y no ahogarse; al sacárselo, no', () => {
		poner(4, 3, 'agua_profunda');
		poner(5, 3, 'agua_sumergida');
		const anillo = ponerse(jugador, 'anillo_profundidades');

		expect(itemEn(jugador, 'anillo')).toBe(anillo);
		expect(efectosConcedidos(jugador)).toEqual(['respirar_agua']);
		expect(Efectos.tiene(jugador, 'respirar_agua')).toBe(true);
		expect(Efectos.activos(jugador)).toEqual([]);
		expect(puedePisar(jugador, tile(4, 3).terreno)).toBe(true);
		expect(esPeligroso(jugador, tile(5, 3))).toBe(false);

		Acciones.desequipar(jugador, 'anillo');
		expect(Efectos.tiene(jugador, 'respirar_agua')).toBe(false);
		expect(puedePisar(jugador, tile(4, 3).terreno)).toBe(false);
	});

	test('la espada llameante | da luz puesta; guardada, no', () => {
		expect(daLuz(jugador)).toBe(false);
		ponerse(jugador, 'espada_llameante');
		expect(daLuz(jugador)).toBe(true);

		Acciones.desequipar(jugador, 'manoPrincipal');
		expect(daLuz(jugador)).toBe(false);
	});

	test('el anillo de fuerza | +2 a la fuerza mientras está puesto', () => {
		const antes = Stats.valor(jugador, 'STR');
		ponerse(jugador, 'anillo_fuerza');
		expect(Stats.valor(jugador, 'STR')).toBe(antes + 2);

		Acciones.desequipar(jugador, 'anillo');
		expect(Stats.valor(jugador, 'STR')).toBe(antes);
	});

	test('un anillo y un amuleto | van en ranuras distintas y se llevan a la vez', () => {
		ponerse(jugador, 'anillo_proteccion');
		ponerse(jugador, 'amuleto_arcano');

		expect(itemEn(jugador, 'anillo').idDefinicion).toBe('anillo_proteccion');
		expect(itemEn(jugador, 'cuello').idDefinicion).toBe('amuleto_arcano');
		expect(Stats.valor(jugador, 'armadura')).toBe(1);
		expect(Mana.maximo(jugador)).toBe(30);
	});

	test('el pico rúnico cava la roca viva; el pico, no', () => {
		const roca = poner(3, 3, 'roca_viva');
		darItem(jugador, 'pico');
		expect(motivoParaNoRecolectar(jugador, roca)).toBeDefined();

		darItem(jugador, 'pico_runico');
		expect(motivoParaNoRecolectar(jugador, roca)).toBeUndefined();
		completarRecoleccion(jugador, roca, 'terreno');
		expect(roca.terreno.id).toBe('piso_piedra');
	});

	test('guardar y cargar conserva el anillo puesto y lo que concede', () => {
		ponerse(jugador, 'anillo_profundidades');

		const cargado = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(itemEn(cargado, 'anillo').idDefinicion).toBe('anillo_profundidades');
		expect(Efectos.tiene(cargado, 'respirar_agua')).toBe(true);
	});

	test('guardar y cargar conserva la luz de la espada llameante', () => {
		ponerse(jugador, 'espada_llameante');

		const cargado = restaurarPartida(JSON.parse(JSON.stringify(capturarPartida())));

		expect(daLuz(cargado)).toBe(true);
	});

});

describe('alquimia (MAGA-1 a MAGA-6)', () => {

	test('la poción de maná | recupera 15 de maná; con el maná lleno, no se puede tomar', () => {
		const pocion = darItem(jugador, 'pocion_mana');
		const otra = darItem(jugador, 'pocion_mana');
		expect(motivoParaNoUsar(jugador, pocion)).toBe('It wouldn\'t do anything: your mana is full.');

		Mana.gastar(jugador, 18);
		expect(Acciones.usar(jugador, pocion)).toBe(true);
		expect(Mana.actual(jugador)).toBe(17);

		expect(Acciones.usar(jugador, otra)).toBe(true);
		expect(Mana.actual(jugador)).toBe(Mana.maximo(jugador));
	});

	test('el acólito con la mesa al lado, un frasco y dos raíces | hace un antídoto; sin la mesa, no', () => {
		const acolito = EntidadFactory.crearEntidad('jugador', { trasfondo: 'acolito' });
		tile(10, 3).actor = acolito;
		darItem(acolito, 'frasco_agua');
		darItem(acolito, 'raiz_amarga', 2);
		const receta = RegistroDeRecetas.obtener('antidoto');

		expect(motivoParaNoCraftear(acolito, receta)).toMatch(/alchemy bench/);

		tile(11, 3).feature = Definiciones.obtener('mesa_alquimia');
		expect(motivoParaNoCraftear(acolito, receta)).toBeUndefined();
		completarCrafteo(acolito, receta);
		expect(acolito.inventarioComp.items.map((item) => item.idDefinicion)).toContain('antidoto');
		expect(acolito.inventarioComp.items.some((item) => item.idDefinicion === 'raiz_amarga')).toBe(false);
	});

	test('las hierbas nuevas | se recolectan sin herramienta y dan su hierba', () => {
		const planta = tile(3, 3);
		[
			['hongos_luminosos', 'hongo_luminoso'], ['planta_raiz_amarga', 'raiz_amarga'], ['algas', 'alga'], ['planta_flor_escarcha', 'flor_escarcha'],
		].forEach(([id, hierba]) => {
			planta.feature = Definiciones.obtener(id);
			expect([id, motivoParaNoRecolectar(jugador, planta)]).toEqual([id, undefined]);
			completarRecoleccion(jugador, planta, 'feature');
			expect(planta.feature).toBeNull();
			expect(jugador.inventarioComp.items.some((item) => item.idDefinicion === hierba)).toBe(true);
		});
	});

	test('el acólito puede empezar a craftear un antídoto como actividad', () => {
		const acolito = EntidadFactory.crearEntidad('jugador', { trasfondo: 'acolito' });
		tile(10, 3).actor = acolito;
		tile(11, 3).feature = Definiciones.obtener('mesa_alquimia');
		darItem(acolito, 'frasco_agua');
		darItem(acolito, 'raiz_amarga', 2);

		expect(Actividades.motivoParaEmpezar(acolito, 'craftear', { receta: 'antidoto' })).toBeUndefined();
	});

});

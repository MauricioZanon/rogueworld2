import Acciones from '../../../src/entidades/acciones/Acciones';
import Actor from '../../../src/entidades/Actor';
import { Efectos } from '../../../src/entidades/efectos/Efectos';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../../src/entidades/equipo';
import { agregarAlInventario } from '../../../src/entidades/inventario';
import { RegistroDeHechizos } from '../../../src/entidades/magia/RegistroDeHechizos';
import { IDS_SKILLS } from '../../../src/entidades/skills/RegistroDeSkills';
import { Skills } from '../../../src/entidades/skills/Skills';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { IdEntidad } from '../../../src/types/types';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import RNG from '../../../src/utils/RNG/RNG';
import { describirItem } from '../../../src/vistas/gamescreen/utils/describirItem';
import { conTodoIluminado } from '../../luzDePrueba';
import { actorEn, excavarArea } from '../AI-states/mapaDePrueba';

// Para leer un pergamino hace falta luz.
conTodoIluminado();

/** El contenido del sigilo (spec `specs/archivo/39-sigilo.md`, punto 6). */

beforeEach(() => {
	RNG.setSemilla('contenido del sigilo');
	Mapa.reiniciar();
	EventManager.reiniciar();
});

function percepcion(id: IdEntidad): number {
	return Stats.valor(EntidadFactory.crearEntidad(id), 'percepcion');
}

describe('lo que cambia el sigilo (SIGC-1 a SIGC-3)', () => {

	test('el elfo con pies ligeros y CUN 10 | sigilo 15; con la cota de malla (estorbo 4), 7', () => {
		const elfo = EntidadFactory.crearEntidad('player', { raza: 'elf', traits: ['light_footed'] }) as Actor;
		expect(Stats.valor(elfo, 'sigilo')).toBe(15);

		const cota = EntidadFactory.crearItem('chain_mail' as IdEntidad);
		ponerEquipo(elfo, cota);
		expect(Stats.valor(elfo, 'sigilo')).toBe(7);
	});

	test('la cota de malla | la descripción dice que hace ruido', () => {
		const jugador = EntidadFactory.crearEntidad('player') as Actor;
		const cota = EntidadFactory.crearItem('chain_mail' as IdEntidad);
		expect(describirItem(cota, jugador).join(' ')).toContain('Noisy: easier to notice.');
	});

	test('un cazador nuevo | empieza con sigilo 1', () => {
		const cazador = EntidadFactory.crearEntidad('player', { raza: 'human', trasfondo: 'hunter' }) as Actor;
		expect(Skills.nivel(cazador, IDS_SKILLS.sigilo)).toBe(1);
	});

});

describe('la percepción de los NPC (SIGC-4)', () => {

	test('el conejo y el ciervo, más atentos; el lobo, algo; los no muertos, torpes; los demás, 10', () => {
		expect(percepcion('rabbit' as IdEntidad)).toBe(14);
		expect(percepcion('deer' as IdEntidad)).toBe(14);
		expect(percepcion('wolf' as IdEntidad)).toBe(12);
		expect(percepcion('zombie')).toBe(6);
		expect(percepcion('skeleton')).toBe(6);
		expect(percepcion('goblin')).toBe(10);
		expect(percepcion('bandit' as IdEntidad)).toBe(10);
	});

});

describe('el velo de sombras (SIGC-5)', () => {

	test('lanzarlo | aplica velado, que sube el sigilo 6 mientras dura', () => {
		excavarArea(0, 0, 6, 6);
		const jugador = actorEn('player', 3, 3);
		const antes = Stats.valor(jugador, 'sigilo');
		const pergamino = agregarAlInventario(jugador, EntidadFactory.crearItem('scroll_of_shadow_veil' as IdEntidad));

		expect(Acciones.lanzar(jugador, { hechizo: 'shadow_veil', pergamino }, undefined, { lanzar: 0 })).toBe(true);

		expect(jugador.efectos.map(({ id }) => id)).toContain('veiled');
		expect(Stats.valor(jugador, 'sigilo')).toBe(antes + 6);

		Efectos.quitar(jugador, 'veiled');
		expect(Stats.valor(jugador, 'sigilo')).toBe(antes);
	});

	test('el hechizo | de sombra, sobre uno mismo, fácil; lo enseña el grimorio de sombra', () => {
		expect(RegistroDeHechizos.obtener('shadow_veil')).toMatchObject({ escuela: 'shadow', objetivo: 'propio', dificultad: 10 });
		const grimorio = EntidadFactory.crearItem('black_grimoire' as IdEntidad);
		expect(grimorio.lecturaComp.hechizos).toContain('shadow_veil');
	});

});

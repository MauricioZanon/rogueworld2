import Acciones from '../../src/entidades/acciones/Acciones';
import Actor from '../../src/entidades/Actor';
import { puntosDePractica as puntosDelCrafteo } from '../../src/entidades/crafteo/crafteo';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { ponerEquipo } from '../../src/entidades/equipo';
import { puntosDePractica as puntosDeLaRecoleccion } from '../../src/entidades/recoleccion';
import { Skills, experienciaParaNivel } from '../../src/entidades/skills/Skills';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import RNG from '../../src/utils/RNG/RNG';
import { dadosFijos } from '../dadosFijos';
import { actorEn, excavarArea, tile } from '../entidades/AI-states/mapaDePrueba';
import { ATAQUES_POR_DIA, HORAS_DE_LECTURA_POR_DIA, HORAS_DE_OFICIO_POR_DIA, LANZAMIENTOS_POR_DIA } from './ritmo';

/** El ritmo de las skills (BPR de `specs/archivo/64-balance-del-combate.md`): el nivel 5 lleva unos dos meses y el 10, más de un año. */

const SEGUNDOS_POR_HORA = 3600;

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('ritmo');
	Mapa.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 10, 10);
	jugador = actorEn('player', 5, 5);
	// Un personaje de INT 10: aprende al 100 %.
	expect(Stats.valor(jugador, 'aprendizaje')).toBe(100);
});

const dias = (nivel: number, puntosPorDia: number): number => experienciaParaNivel(nivel) / puntosPorDia;

function esperarElRitmo(puntosPorDia: number): void {
	expect(dias(5, puntosPorDia)).toBeGreaterThanOrEqual(40);
	expect(dias(5, puntosPorDia)).toBeLessThanOrEqual(80);
	expect(dias(10, puntosPorDia)).toBeGreaterThan(300);
}

describe('cuántos días lleva una skill que se usa a diario (BPR-1)', () => {

	test('las armas | cada ataque, acierte o no, es una práctica', () => {
		ponerEquipo(jugador, EntidadFactory.crearItem('long_sword'));
		actorEn('bandit', 6, 5);

		Acciones.atacar(jugador, tile(6, 5), dadosFijos({ acierto: 0.99 }));

		esperarElRitmo(Skills.experiencia(jugador, 'long_blades') * ATAQUES_POR_DIA);
	});

	test('la recolección | talar, por las horas del día que le dedica', () => {
		const { recoleccion } = Definiciones.obtener('tree');
		const talar = Array.isArray(recoleccion) ? recoleccion[0] : recoleccion;

		esperarElRitmo(puntosDeLaRecoleccion(talar) * HORAS_DE_OFICIO_POR_DIA * SEGUNDOS_POR_HORA / talar.tiempo);
	});

	test.each(['iron_ingot', 'long_sword_repair', 'steel_longsword', 'plate_armor'].filter((id) => RegistroDeRecetas.existe(id)))('la herrería con %s | por las horas del día que le dedica', (id) => {
		const receta = RegistroDeRecetas.obtener(id);
		expect(receta.skill).toBe('smithing');

		esperarElRitmo(puntosDelCrafteo(receta) * HORAS_DE_OFICIO_POR_DIA * SEGUNDOS_POR_HORA / receta.tiempo);
	});

	test('una escuela | cada lanzamiento, salga o no, es una práctica', () => {
		jugador.hechizosAprendidos = ['light'];

		expect(Acciones.lanzar(jugador, { hechizo: 'light' })).toBe(true);

		esperarElRitmo(Skills.experiencia(jugador, 'elements') * LANZAMIENTOS_POR_DIA);
	});

});

describe('los manuales', () => {

	test('leer | enseña más lento que practicar con riesgo', () => {
		const manuales = Definiciones.todas().filter(({ lecturaComp }) => lecturaComp?.skill);
		expect(manuales.length).toBeGreaterThan(0);
		manuales.forEach(({ id, lecturaComp: { skill, tiempo } }) => {
			const porDia = skill.puntos * HORAS_DE_LECTURA_POR_DIA * SEGUNDOS_POR_HORA / tiempo;
			expect([id, porDia < ATAQUES_POR_DIA]).toEqual([id, true]);
		});
	});

});

import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import { ARCHIVOS_DE_DATOS } from '../../src/datos/index';
import { Actividades } from '../../src/entidades/actividades/Actividades';
import Actor from '../../src/entidades/Actor';
import { conoceReceta } from '../../src/entidades/crafteo/conocimiento';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { agregarAlInventario } from '../../src/entidades/inventario';
import Item from '../../src/entidades/Item';
import { YA_ENSENO_TODO, motivoParaNoLeer } from '../../src/entidades/lectura';
import { RegistroDeSkills } from '../../src/entidades/skills/RegistroDeSkills';
import { Skills, experienciaParaNivel } from '../../src/entidades/skills/Skills';
import { Stats } from '../../src/entidades/stats/stats';
import Mapa from '../../src/mapa/Mapa';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { Eventos } from '../../src/utils/eventos/Eventos';
import RNG from '../../src/utils/RNG/RNG';
import { Tiempo } from '../../src/utils/tiempo/Tiempo';
import { actorEn, excavarArea } from '../entidades/AI-states/mapaDePrueba';
import { conTodoIluminado } from '../luzDePrueba';

conTodoIluminado();

/** Los libros de skills y de recetas (spec `specs/archivo/60-materiales-y-equipo.md`, punto 5). */

const HORA = 3600;

function darle(id: string): Item {
	return agregarAlInventario(jugador, EntidadFactory.crearItem(id as IdEntidad));
}

function leer(libro: Item): void {
	EventManager.avanzar();
	expect(Actividades.empezar(jugador, 'leer', { item: libro.idInstancia, recurso: libro.id })).toBe(true);
	for (let i = 0; i < 20000 && jugador.actividad; i++) {
		// El hambre y la sed la pausan: acá solo importa lo que enseña.
		if (!Actividades.enCurso(jugador)) Actividades.retomar(jugador);
		EventManager.avanzar({ pasosDeActividad: 20 });
	}
}

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('libros');
	Mapa.reiniciar();
	Tiempo.reiniciar();
	Eventos.reiniciar();
	EventManager.reiniciar();
	excavarArea(0, 0, 20, 20);
	jugador = actorEn('player', 10, 10);
});

describe('leer un manual (LIBR-1)', () => {

	test('el básico de herrería con herrería 0 | da 12 puntos por lectura; con herrería 2, no se puede', () => {
		const manual = darle('smiths_primer');
		leer(manual);
		expect(Skills.experiencia(jugador, 'smithing')).toBe(12 * Stats.valor(jugador, 'aprendizaje') / 100);

		// Releerlo sigue enseñando, sin pasar del nivel 2.
		while (Skills.nivel(jugador, 'smithing') < 2) leer(manual);
		expect(Skills.experiencia(jugador, 'smithing')).toBe(experienciaParaNivel(2));
		expect(motivoParaNoLeer(jugador, manual)).toBe(YA_ENSENO_TODO);
		expect(YA_ENSENO_TODO).toBe('You\'ve learned all this book can teach you.');
		expect(Actividades.empezar(jugador, 'leer', { item: manual.idInstancia, recurso: manual.id })).toBe(false);
	});

	test('el aprendizaje | cambia los puntos', () => {
		Stats.agregarModificador(jugador, { fuente: 'test', nombre: 'test', stat: 'aprendizaje', tipo: 'multiplicador', valor: 1.5 });
		const puntos = 12 * Stats.valor(jugador, 'aprendizaje') / 100;

		leer(darle('smiths_primer'));

		expect(Skills.experiencia(jugador, 'smithing')).toBeCloseTo(puntos);
	});

	test('no baja a quien ya pasó el tope, y avisa al subir de nivel', () => {
		const subidas: number[] = [];
		Eventos.suscribir('skillSubio', ({ nivel }) => subidas.push(nivel));
		// Tres lecturas: 36 puntos, y el nivel 1 está a los 32.
		for (let i = 0; i < 3; i++) leer(darle('smiths_primer'));
		expect(subidas).toEqual([1]);

		Skills.subirHasta(jugador, 'smithing', 7);
		expect(Skills.practicar(jugador, 'smithing', 100, 5)).toBeNull();
		expect(Skills.experiencia(jugador, 'smithing')).toBe(experienciaParaNivel(7));
	});

});

describe('los manuales (LIBR-2)', () => {

	test('cada skill que no es de magia | tiene un básico, uno de oficial y uno de maestro', () => {
		const manuales = Definiciones.todas().filter(({ lecturaComp }) => lecturaComp?.skill).map(({ lecturaComp }) => lecturaComp);
		const skills = RegistroDeSkills.todas().filter(({ aplica }) => aplica !== 'hechizo').map(({ id }) => id);

		skills.forEach((id) => {
			const suyos = manuales.filter(({ skill }) => skill.id === id).map(({ skill: { hasta, puntos }, tiempo }) => [hasta, puntos, tiempo]).sort(([a], [b]) => a - b);
			expect([id, suyos]).toEqual([id, [[2, 12, HORA], [5, 36, 3 * HORA], [8, 72, 6 * HORA]]]);
		});
		expect(manuales).toHaveLength(skills.length * 3);
	});

	test('una skill que no existe | no carga', () => {
		const archivos = ARCHIVOS_DE_DATOS.map(({ ruta, datos }) => ({ ruta, datos: JSON.parse(JSON.stringify(datos)) as Record<string, unknown>[] }));
		const manual = archivos.find(({ ruta }) => ruta === 'items.json').datos.find(({ id }) => id === 'smiths_primer');
		manual.lecturaComp = { skill: { id: 'juggling', hasta: 2, puntos: 30 }, tiempo: 60 };

		expect(() => cargarDefiniciones(archivos)).toThrow('items.json: smiths_primer: lecturaComp.skill.id: no existe la skill: juggling');
	});

});

describe('los libros de recetas (LIBR-3)', () => {

	test('el tratado de los metales profundos | enseña a fundir y a forjar el mithril', () => {
		leer(darle('treatise_on_the_deep_metals'));

		['mithril_ingot', 'orichalcum_ingot', 'adamantine_ingot', 'mithril_sword', 'adamantine_greatsword'].forEach((id) => {
			expect([id, conoceReceta(jugador, RegistroDeRecetas.obtener(id))]).toEqual([id, true]);
		});
	});

	test('toda receta | se sabe desde el principio, o se aprende con la práctica, de un libro o de un maestro', () => {
		const iniciales = Definiciones.obtener('player').recetasIniciales;
		const deLibros = Definiciones.todas().flatMap(({ lecturaComp }) => lecturaComp?.recetas ?? []);
		const deMaestros = Definiciones.todas().flatMap(({ maestro }) => maestro?.recetas ?? []);
		const sinOrigen = RegistroDeRecetas.todas()
			.filter(({ id, conPractica }) => conPractica === undefined && ![...iniciales, ...deLibros, ...deMaestros].includes(id))
			.map(({ id }) => id);

		expect(sinOrigen).toEqual([]);
	});

	test('lo de los metales mágicos | no se aprende con la práctica', () => {
		const metales = ['mithril_ingot', 'orichalcum_ingot', 'adamantine_ingot'];
		const conPractica = RegistroDeRecetas.todas()
			.filter(({ id, componentes }) => metales.includes(id) || componentes.flat().some((componente) => metales.includes(componente.id)))
			.filter((receta) => receta.conPractica !== undefined)
			.map(({ id }) => id);

		expect(conPractica).toEqual([]);
	});

});

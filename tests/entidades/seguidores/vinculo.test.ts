import Acciones from '../../../src/entidades/acciones/Acciones';
import { golpear } from '../../../src/entidades/acciones/golpear';
import { motivoParaNoAtacar } from '../../../src/entidades/acciones/motivoParaNoAtacar';
import Actor from '../../../src/entidades/Actor';
import { sonEnemigos, Facciones } from '../../../src/entidades/Facciones';
import { cambiarReputacion } from '../../../src/entidades/reputacion';
import { cupoDe, jefeDe, motivoParaNoUnirse, ordenar, seguidoresDe } from '../../../src/entidades/seguidores';
import { rearmarRegistroDeSeguidores, vaciarRegistroDeSeguidores } from '../../../src/entidades/registroDeSeguidores';
import { deserializar, serializar } from '../../../src/entidades/serializacion';
import { Skills, experienciaParaNivel } from '../../../src/entidades/skills/Skills';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { Eventos } from '../../../src/utils/eventos/Eventos';
import { conTodoIluminado } from '../../luzDePrueba';
import { alguienEn, conMonedas, mundoConJugador, seguidorEn } from './grupoDePrueba';

conTodoIluminado();

/** El vínculo y de qué lado está un seguidor (punto 1 de `specs/archivo/66-seguidores.md`). */

let jugador: Actor;

beforeEach(() => {
	jugador = mundoConJugador();
});

const conSkill = (id: string, nivel: number): void => {
	jugador.skills = { ...jugador.skills, [id]: experienciaParaNivel(nivel) };
};

describe('de qué lado está (SEG-4)', () => {
	it('un goblin es enemigo del mercenario del jugador, y deja de serlo si las facciones se llevan bien', () => {
		const goblin = alguienEn('goblin', 10, 5);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		expect(sonEnemigos(goblin, mercenario)).toBe(true);
		expect(sonEnemigos(mercenario, goblin)).toBe(true);
		cambiarReputacion(jugador, goblin.faccion, 100);
		expect(sonEnemigos(goblin, jugador)).toBe(false);
		expect(sonEnemigos(goblin, mercenario)).toBe(false);
	});

	it('los guardias de una aldea hostil al jugador son enemigos de su seguidor, hasta que lo despide', () => {
		const guardia = alguienEn('guard', 10, 5);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		cambiarReputacion(jugador, 'villagers', -80);
		expect(sonEnemigos(guardia, mercenario)).toBe(true);
		expect(Acciones.despedir(jugador, mercenario)).toBe(true);
		expect(sonEnemigos(guardia, mercenario)).toBe(false);
	});

	it('el jefe y sus seguidores son aliados aunque sus facciones no lo sean', () => {
		const goblin = seguidorEn(jugador, 'goblin', 6, 5);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 6);
		expect(sonEnemigos(jugador, goblin)).toBe(false);
		expect(sonEnemigos(mercenario, goblin)).toBe(false);
		expect(Facciones.entre(mercenario, goblin)).toBe('aliado');
	});

	it('quien provocó el seguidor es enemigo de los dos', () => {
		const ciervo = alguienEn('boar', 7, 5);
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		expect(sonEnemigos(ciervo, jugador)).toBe(false);
		expect(Acciones.atacar(mercenario, Mapa.obtenerTile(ciervo.posicion))).toBe(true);
		if (ciervo.statsComp.salud.actual > 0) {
			expect(sonEnemigos(ciervo, mercenario)).toBe(true);
			expect(sonEnemigos(ciervo, jugador)).toBe(true);
		}
	});
});

describe('unirse y despedir (SEG-5, SEG-6, SEG-7)', () => {
	it('no se puede atacar a un compañero', () => {
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		expect(motivoParaNoAtacar(jugador, mercenario)).toBe('That\'s your companion.');
	});

	it('un golpe del jefe le baja la lealtad y no lo vuelve un agresor', () => {
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		const antes = mercenario.seguidor.lealtad;
		golpear(jugador, Mapa.obtenerTile(mercenario.posicion), { acerto: true, critico: false, daño: 1, absorbido: 0, efectos: [] } as Parameters<typeof golpear>[2], { tipo: 'cuerpoACuerpo', skill: 'unarmed' });
		expect(mercenario.seguidor.lealtad).toBe(antes - 15);
		expect(sonEnemigos(mercenario, jugador)).toBe(false);
	});

	it('despedido, vuelve a la IA de sus datos', () => {
		const mercenario = alguienEn('mercenary', 6, 5);
		const { idle } = mercenario.aiComp;
		expect(Acciones.unirse(mercenario, jugador)).toBe(true);
		expect(mercenario.aiComp.idle).toBe('seguidor');
		expect(Acciones.despedir(jugador, mercenario)).toBe(true);
		expect(mercenario.aiComp.idle).toBe(idle);
		expect(mercenario.seguidor).toBeUndefined();
		expect(jefeDe(mercenario)).toBeUndefined();
	});

	it('un enemigo no se une, ni quien ya sigue a alguien', () => {
		expect(motivoParaNoUnirse(alguienEn('goblin', 10, 5), jugador)).toMatch(/hostile/);
		expect(motivoParaNoUnirse(seguidorEn(jugador, 'squire', 6, 5), jugador)).toBe('They already follow you.');
	});

	it('al morir se rompe el vínculo y avisa', () => {
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		const murio = jest.fn();
		Eventos.suscribir('seguidorMurio', murio);
		Acciones.morir(mercenario);
		expect(murio).toHaveBeenCalledWith({ actor: mercenario, jefe: jugador });
		expect(seguidoresDe(jugador)).toEqual([]);
	});
});

describe('los cupos (SEG-8, SEG-9, SEG-10)', () => {
	it('con speechcraft 3 y un escudero no entra un mercenario, pero sí un sabueso; con 4, los dos', () => {
		conSkill('speechcraft', 3);
		seguidorEn(jugador, 'squire', 6, 5);
		const mercenario = alguienEn('mercenary', 6, 6);
		const sabueso = alguienEn('hound', 4, 5);
		expect(motivoParaNoUnirse(mercenario, jugador)).toBe('You can\'t lead any more people.');
		expect(motivoParaNoUnirse(sabueso, jugador)).toBeUndefined();
		conSkill('speechcraft', 4);
		expect(Acciones.unirse(mercenario, jugador)).toBe(true);
	});

	it.each([[0, 1], [3, 1], [4, 2], [7, 2], [8, 3], [10, 3]])('con la skill en %i, el cupo es %i', (nivel, cupo) => {
		conSkill('speechcraft', nivel);
		conSkill('animal_handling', nivel);
		expect(cupoDe(jugador, 'persona')).toBe(cupo);
		expect(cupoDe(jugador, 'animal')).toBe(cupo);
	});

	it('si el cupo baja, nadie se va, pero no entra otro', () => {
		conSkill('speechcraft', 4);
		seguidorEn(jugador, 'squire', 6, 5);
		seguidorEn(jugador, 'mercenary', 6, 6);
		conSkill('speechcraft', 0);
		expect(seguidoresDe(jugador)).toHaveLength(2);
		expect(motivoParaNoUnirse(alguienEn('squire', 4, 4), jugador)).toBe('You can\'t lead any more people.');
	});

	it('comerciar diez veces en un día con el mismo mercader practica una sola vez', () => {
		conMonedas(jugador, 500);
		const mercader = alguienEn('merchant', 6, 5);
		const experiencia = (): number => Skills.experiencia(jugador, 'speechcraft');
		const [item] = mercader.inventarioComp.items.filter(({ id }) => id !== 'coin');
		expect(Acciones.comprar(jugador, mercader, item, 1)).toBe(true);
		const despues = experiencia();
		expect(despues).toBeGreaterThan(0);
		for (let i = 0; i < 9; i++) Acciones.vender(jugador, mercader, jugador.inventarioComp.items.find(({ id }) => id !== 'coin'), 1);
		expect(experiencia()).toBe(despues);
	});
});

describe('el sigilo del grupo (SEO-7)', () => {
	it('cada seguidor resta sigilo al jefe, y un animal, menos', () => {
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'prueba', stat: 'sigilo', tipo: 'suma', valor: 40 });
		const solo = Stats.valor(jugador, 'sigilo');
		const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
		expect(Stats.valor(jugador, 'sigilo')).toBe(solo - 8);
		seguidorEn(jugador, 'hound', 4, 5);
		expect(Stats.valor(jugador, 'sigilo')).toBe(solo - 11);
		ordenar(mercenario, 'esperar');
		expect(Stats.valor(jugador, 'sigilo')).toBe(solo - 3);
	});
});

it('guardar y cargar conserva el vínculo, la orden y la lealtad', () => {
	const mercenario = seguidorEn(jugador, 'mercenary', 6, 5);
	mercenario.seguidor.lealtad = 33;
	ordenar(mercenario, 'esperar');
	const datos = JSON.parse(JSON.stringify([jugador, mercenario].map((actor) => serializar(actor))));
	vaciarRegistroDeSeguidores();
	const [otroJugador, otro] = datos.map((dato: Parameters<typeof deserializar>[0]) => deserializar(dato)) as Actor[];
	rearmarRegistroDeSeguidores([otroJugador, otro]);
	expect(jefeDe(otro)).toBe(otroJugador);
	expect(otro.seguidor).toEqual(mercenario.seguidor);
	expect(otro.seguidor.orden).toBe('esperar');
	expect(otro.aiComp.idle).toBe('seguidor');
});

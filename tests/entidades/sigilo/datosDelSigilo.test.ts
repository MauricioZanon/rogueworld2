import { cargarDefiniciones } from '../../../src/datos/cargarDefiniciones';
import Actor from '../../../src/entidades/Actor';
import EntidadFactory from '../../../src/entidades/EntidadFactory';
import { IDS_SKILLS, RegistroDeSkills } from '../../../src/entidades/skills/RegistroDeSkills';
import { Skills } from '../../../src/entidades/skills/Skills';
import { Stats } from '../../../src/entidades/stats/stats';
import Mapa from '../../../src/mapa/Mapa';
import { EventManager } from '../../../src/utils/event-manager/eventManager';
import RNG from '../../../src/utils/RNG/RNG';
import { vistaDelPersonaje } from '../../../src/vistas/gamescreen/utils/describirPersonaje';

/** Los datos del sigilo (spec `specs/archivo/39-sigilo.md`, punto 1): los stats `sigilo` y `percepcion` y la skill. */

let jugador: Actor;

beforeEach(() => {
	RNG.setSemilla('datos del sigilo');
	Mapa.reiniciar();
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
});

/** Deja el atributo en ese valor con un ajuste de la creación del personaje. */
function conAtributo(actor: Actor, atributo: 'CUN' | 'WIS', valor: number): Actor {
	actor.cambiarAtributos({ ...actor.atributos, [atributo]: valor - Stats.baseDeLaDefinicion(actor, atributo) });
	return actor;
}

describe('sigilo y percepcion (SIGD-1)', () => {

	test('sigilo | es la CUN; la skill suma 2 por nivel y un modificador lo cambia', () => {
		conAtributo(jugador, 'CUN', 12);
		expect(Stats.valor(jugador, 'sigilo')).toBe(12);
		expect(Stats.explicar(jugador, 'sigilo').partes[0]).toMatchObject({ tipo: 'base', descripcion: 'CUN 12' });

		Skills.subirHasta(jugador, IDS_SKILLS.sigilo, 2);
		expect(Stats.valor(jugador, 'sigilo')).toBe(16);

		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'prueba', stat: 'sigilo', tipo: 'suma', valor: -4 });
		expect(Stats.valor(jugador, 'sigilo')).toBe(12);
	});

	test('sigilo | nunca es menor que 0', () => {
		Stats.agregarModificador(jugador, { fuente: 'prueba', nombre: 'prueba', stat: 'sigilo', tipo: 'suma', valor: -50 });
		expect(Stats.valor(jugador, 'sigilo')).toBe(0);
	});

	test('percepcion | es la WIS', () => {
		conAtributo(jugador, 'WIS', 13);
		expect(Stats.valor(jugador, 'percepcion')).toBe(13);
		expect(Stats.explicar(jugador, 'percepcion').partes[0]).toMatchObject({ tipo: 'base', descripcion: 'WIS 13' });
	});

	test('los datos | un modificador de sigilo en un item carga; uno de un stat que no existe, no', () => {
		const item = (stat: string): Record<string, unknown> => ({
			id: 'capa',
			tipo: 'ITEM',
			nombreComp: { nombre: 'cloak' },
			renderComp: { simbolo: '[', colorSimbolo: '#fff' },
			peso: 1,
			armaduraComp: { ranura: 'torso', modificadores: [{ stat, tipo: 'suma', valor: 2 }] },
		});

		const [capa] = cargarDefiniciones([{ ruta: 'items.json', datos: [item('sigilo')] }]).definiciones;
		expect(capa.armaduraComp.modificadores).toEqual([{ stat: 'sigilo', tipo: 'suma', valor: 2 }]);
		expect(() => cargarDefiniciones([{ ruta: 'items.json', datos: [item('sigiloso')] }])).toThrow(/modificadores.0.stat/);
	});

});

describe('la skill sigilo (SIGD-2)', () => {

	test('existe, se llama stealth y siempre da +2 de sigilo por nivel', () => {
		const skill = RegistroDeSkills.obtener(IDS_SKILLS.sigilo);
		expect(skill).toMatchObject({ nombre: 'stealth', aplica: 'siempre', porNivel: [{ stat: 'sigilo', valor: 2 }] });
	});

});

describe('la pantalla del personaje (SIGD-3)', () => {

	test('muestra los dos stats en el grupo Stealth, con lo que hacen', () => {
		const lineas = vistaDelPersonaje(jugador);
		const sigilo = lineas.find(({ id }) => id === 'sigilo');
		const percepcion = lineas.find(({ id }) => id === 'percepcion');

		expect(sigilo).toMatchObject({ grupo: 'Stealth', texto: 'Stealth 10' });
		expect(sigilo.detalle[0]).toBe('How hard it is for enemies to notice you.');
		expect(percepcion).toMatchObject({ grupo: 'Stealth', texto: 'Perception 10' });
		expect(percepcion.detalle[0]).toBe('How quickly you notice someone sneaking around.');
	});

	test('la CUN dice que también ayuda a pasar desapercibido', () => {
		const cun = vistaDelPersonaje(jugador).find(({ id }) => id === 'CUN');
		expect(cun.detalle[0]).toMatch(/unnoticed/);
	});

});

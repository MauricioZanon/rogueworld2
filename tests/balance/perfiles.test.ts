import { itemEn, Ranura } from '../../src/entidades/equipo';
import { nivelDeExperiencia } from '../../src/entidades/skills/Skills';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { cargarPerfiles, jugadorDePerfil, NIVELES_DEL_MUNDO, perfilDeNivel } from './perfiles';

/** Los perfiles del jugador por nivel (HBP de `specs/archivo/48-herramientas-de-balance.md`). */

beforeEach(() => {
	EventManager.reiniciar();
});

describe('cargar los perfiles (HBP-1, HBP-2)', () => {

	test.each(NIVELES_DEL_MUNDO)('el perfil de nivel %i | crea un jugador con el equipo puesto y las skills en su nivel', (nivel) => {
		const perfil = perfilDeNivel(nivel);
		const jugador = jugadorDePerfil(nivel);

		expect(perfil.descripcion).toMatch(new RegExp(`^Level ${ nivel }: `));
		Object.entries(perfil.equipo ?? {}).forEach(([ranura, id]) => {
			expect(itemEn(jugador, ranura as Ranura)?.idDefinicion).toBe(id);
		});
		Object.entries(perfil.skills ?? {}).forEach(([skill, nivelDeSkill]) => {
			expect(nivelDeExperiencia(jugador.skills[skill])).toBe(nivelDeSkill);
		});
		(perfil.inventario ?? []).forEach((inicial) => {
			const id = typeof inicial === 'string' ? inicial : inicial.id;
			expect(jugador.inventarioComp.items.some((item) => item.idDefinicion === id)).toBe(true);
		});
	});

	test('lo que reemplaza el equipo del perfil | no lo lleva encima', () => {
		const jugador = jugadorDePerfil(2);

		expect(jugador.inventarioComp.items.map((item) => item.idDefinicion)).not.toContain('short_sword');
		expect(jugador.inventarioComp.items.map((item) => item.idDefinicion)).not.toContain('leather_armor');
	});

	test('el de nivel 1 (HBP-3) | es el soldado de personajes.json sin cambios', () => {
		const jugador = jugadorDePerfil(1);

		expect(jugador.raza).toBe('human');
		expect(jugador.trasfondo).toBe('deserter');
		expect(jugador.atributos).toEqual({ STR: 2, CON: 2 });
		expect(itemEn(jugador, 'manoPrincipal')?.idDefinicion).toBe('short_sword');
		expect(itemEn(jugador, 'torso')?.idDefinicion).toBe('leather_armor');
	});

});

describe('los errores de los perfiles (HBP-2)', () => {

	test('un item que no existe | da un error que nombra el nivel y el item', () => {
		expect(() => cargarPerfiles([{ nivel: 3, descripcion: 'Level 3: x.', equipo: { torso: 'iron_mail' } }]))
			.toThrow('Perfil de nivel 3, equipo.torso: no existe el item iron_mail');
		expect(() => cargarPerfiles([{ nivel: 5, descripcion: 'Level 5: x.', inventario: ['elixir_of_life'] }]))
			.toThrow('Perfil de nivel 5, inventario.0: no existe el item elixir_of_life');
	});

	test('un item en otra ranura, una skill que no existe o un campo de más | nombran el nivel y el campo', () => {
		expect(() => cargarPerfiles([{ nivel: 2, descripcion: 'Level 2: x.', equipo: { cabeza: 'chain_mail' } }]))
			.toThrow('Perfil de nivel 2, equipo.cabeza: el item chain_mail va en torso');
		expect(() => cargarPerfiles([{ nivel: 4, descripcion: 'Level 4: x.', skills: { swordplay: 3 } }]))
			.toThrow('Perfil de nivel 4, skills.swordplay: no existe la skill swordplay');
		expect(() => cargarPerfiles([{ nivel: 6, descripcion: 'Level 6: x.', armas: [] }]))
			.toThrow(/^Perfil de nivel 6, perfil: /);
	});

});

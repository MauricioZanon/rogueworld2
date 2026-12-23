import Actor from '../../src/entidades/Actor';
import { RegistroDeRecetas } from '../../src/entidades/crafteo/RegistroDeRecetas';
import Definiciones from '../../src/entidades/Definiciones';
import EntidadFactory from '../../src/entidades/EntidadFactory';
import { Skills } from '../../src/entidades/skills/Skills';
import { IdEntidad } from '../../src/types/types';
import { EventManager } from '../../src/utils/event-manager/eventManager';
import { NOMBRES_DE_CATEGORIAS, categoriasDeLaPantalla } from '../../src/vistas/gamescreen/controllers/controlCrafteo';
import { describirDefinicionDeItem } from '../../src/vistas/gamescreen/utils/describirItem';
import { conociendoTodasLasRecetas } from '../recetasDePrueba';

/** La interfaz de los materiales y el equipo (spec `specs/archivo/60-materiales-y-equipo.md`, punto 7). */

const lineas = (id: string): string[] => describirDefinicionDeItem(Definiciones.obtener(id), jugador);

let jugador: Actor;

beforeEach(() => {
	EventManager.reiniciar();
	jugador = EntidadFactory.crearEntidad('player');
});

test('un manual (MATI-1) | dice qué skill enseña, hasta qué nivel y en cuál está el jugador', () => {
	Skills.subirHasta(jugador, 'smithing', 3);

	expect(lineas('journeymans_anvil')).toContain('Teaches smithing up to level 5. You\'re at 3.');
	expect(lineas('smiths_primer')).toContain('Teaches smithing up to level 2. You\'re at 3: you\'ve learned all it can teach you.');
});

test('un arma o una flecha de plata, una ballesta y una herramienta | dicen lo suyo', () => {
	['silver_sword', 'silver_dagger', 'silver_arrow'].forEach((id) => expect(lineas(id)).toContain('Silver: deals more damage to the undead.'));
	expect(lineas('steel_longsword')).not.toContain('Silver: deals more damage to the undead.');
	expect(lineas('crossbow')).toContain('Slow to reload.');
	expect(lineas('longbow')).not.toContain('Slow to reload.');
	expect(lineas('skinning_knife')).toContain('Tool: butcher 2, cut 1.');
	expect(lineas('steel_arrow')).toContain('Ammunition: damage +2.');
});

test('la herrería (MATI-2) | se agrupa en Metalwork y Arms & armor', () => {
	conociendoTodasLasRecetas(jugador);
	const nombre = (id: string): string => NOMBRES_DE_CATEGORIAS[RegistroDeRecetas.obtener(id).categoria];

	['iron_ingot', 'bronze_ingot', 'steel_ingot', 'mithril_ingot'].forEach((id) => expect([id, nombre(id)]).toEqual([id, 'Metalwork']));
	['short_sword', 'steel_longsword', 'plate_armor', 'chain_coif'].forEach((id) => expect([id, nombre(id)]).toEqual([id, 'Arms & armor']));
	expect(categoriasDeLaPantalla(jugador)).toEqual(expect.arrayContaining(['metales', 'armeria']));
	expect(EntidadFactory.crearItem('iron_ingot' as IdEntidad).apilable).toBe(true);
});

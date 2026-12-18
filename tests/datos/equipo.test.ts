import { cargarDefiniciones } from '../../src/datos/cargarDefiniciones';
import Entidad from '../../src/entidades/Entidad';

/**
 * Los datos del equipo (spec `specs/archivo/10-equipo.md`, punto 1): `armaComp` y `armaduraComp` en los items y
 * `inventarioComp.equipoInicial` en los actores.
 */

/** Carga los items y, si hay, un actor, cada uno en el archivo de su tipo. */
/** Las skills de las armas y del escudo de prueba (ver `tests/datos/skills.test.ts`). */
const SKILLS = [
	{ id: 'short_blades', nombre: 'armas cortas', descripcion: 'Dagas.', aplica: 'ataque', porNivel: [{ stat: 'punteria', valor: 1 }] },
	{ id: 'spears', nombre: 'lanzas', descripcion: 'Lanzas.', aplica: 'ataque', porNivel: [{ stat: 'punteria', valor: 1 }] },
];

function cargar(items: Record<string, unknown>[], actor?: Record<string, unknown>): Entidad[] {
	const archivos = [{ ruta: 'skills.json', datos: SKILLS as unknown[] }, { ruta: 'items.json', datos: items as unknown[] }];
	if (actor) archivos.push({ ruta: 'actores.json', datos: [actor] });
	return cargarDefiniciones(archivos).definiciones;
}

function item(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id,
		tipo: 'ITEM',
		nombreComp: { nombre: id },
		renderComp: { simbolo: ')', colorSimbolo: '#fff' },
		peso: 1,
		...extra,
	};
}

const ESPADA = item('espada', { armaComp: { daño: { min: 3, max: 7 }, skill: 'short_blades' } });
const LANZA = item('spear', { armaComp: { daño: { min: 4, max: 9 }, skill: 'spears', dosManos: true } });
const ESCUDO = item('escudo', { armaduraComp: { ranura: 'manoSecundaria', modificadores: [{ stat: 'esquiva', tipo: 'suma', valor: 2 }] } });
const COTA = item('cota', { armaduraComp: { ranura: 'torso', armadura: 2 } });
const PAN = item('bread');

function actorCon(equipoInicial: string[]): Record<string, unknown> {
	return {
		id: 'goblin',
		tipo: 'ACTOR',
		nombreComp: { nombre: 'goblin' },
		renderComp: { simbolo: 'g', colorSimbolo: '#0f0' },
		statsComp: { base: { STR: 6, DEX: 9, INT: 5, CUN: 9, WIS: 5, CON: 5 } },
		inventarioComp: { equipoInicial },
	};
}

describe('armaComp y armaduraComp (EQD-1)', () => {

	test('un arma, un arma a dos manos y armaduras con modificadores | los acepta', () => {
		const [espada, lanza, escudo, cota] = cargar([ESPADA, LANZA, ESCUDO, COTA]);

		expect(espada.armaComp.daño).toEqual({ min: 3, max: 7 });
		expect(lanza.armaComp.dosManos).toBe(true);
		expect(escudo.armaduraComp.ranura).toBe('manoSecundaria');
		expect(escudo.armaduraComp.modificadores).toEqual([{ stat: 'esquiva', tipo: 'suma', valor: 2 }]);
		expect(cota.armaduraComp.armadura).toBe(2);
	});

	test('un item con armaComp y armaduraComp | error con el id', () => {
		const lasDos = item('raro', { armaComp: { daño: { min: 1, max: 2 }, skill: 'short_blades' }, armaduraComp: { ranura: 'torso', armadura: 1 } });

		expect(() => cargar([lasDos])).toThrow(/items\.json: raro: .*armaComp.*armaduraComp/);
	});

	test('un item apilable con armaComp | error', () => {
		const flechas = item('arrows', { apilable: true, armaComp: { daño: { min: 1, max: 2 }, skill: 'short_blades' } });

		expect(() => cargar([flechas])).toThrow(/items\.json: arrows: .*apilable/);
	});

	test('armaComp.daño.min mayor que el max | error con el campo', () => {
		const rara = item('rara', { armaComp: { daño: { min: 5, max: 2 } } });

		expect(() => cargar([rara])).toThrow(/items\.json: rara: armaComp\.daño\.min: .*mayor que el máximo/);
	});

	test('armaduraComp en la mano principal o en una ranura que no existe | error con el campo', () => {
		const enLaMano = item('guante', { armaduraComp: { ranura: 'manoPrincipal', armadura: 1 } });
		const enLaCola = item('cola', { armaduraComp: { ranura: 'cola', armadura: 1 } });

		expect(() => cargar([enLaMano])).toThrow(/items\.json: guante: armaduraComp\.ranura/);
		expect(() => cargar([enLaCola])).toThrow(/items\.json: cola: armaduraComp\.ranura/);
	});

	test('un modificador con un stat desconocido | error con el campo', () => {
		const rara = item('rara', { armaComp: { daño: { min: 1, max: 2 }, modificadores: [{ stat: 'suerte', tipo: 'suma', valor: 1 }] } });

		expect(() => cargar([rara])).toThrow(/items\.json: rara: armaComp\.modificadores\.0\.stat/);
	});

});

describe('equipoInicial (EQD-2)', () => {

	test('un arma y armaduras de ranuras distintas | los acepta', () => {
		const definiciones = cargar([ESPADA, ESCUDO, COTA], actorCon(['espada', 'escudo', 'cota']));

		expect(definiciones[3].inventarioComp.equipoInicial).toEqual(['espada', 'escudo', 'cota']);
	});

	test('un item que no es equipable o que no existe | error con el actor y el campo', () => {
		expect(() => cargar([PAN], actorCon(['bread']))).toThrow(/actores\.json: goblin: inventarioComp\.equipoInicial: bread no se puede equipar/);
		expect(() => cargar([PAN], actorCon(['axe']))).toThrow(/actores\.json: goblin: inventarioComp\.equipoInicial: .*axe/);
	});

	test('dos items de la misma ranura | error que nombra la ranura', () => {
		const daga = item('daga', { armaComp: { daño: { min: 2, max: 6 }, skill: 'short_blades' } });

		expect(() => cargar([ESPADA, daga], actorCon(['espada', 'daga']))).toThrow(/goblin: inventarioComp\.equipoInicial: .*manoPrincipal/);
	});

	test('un arma a dos manos y un escudo | error que nombra la mano secundaria', () => {
		expect(() => cargar([LANZA, ESCUDO], actorCon(['spear', 'escudo']))).toThrow(/goblin: inventarioComp\.equipoInicial: .*manoSecundaria/);
	});

});
